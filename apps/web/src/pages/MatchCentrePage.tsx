import type {
  ChatMessageDto,
  InningsSummaryDto,
  LeaderboardEntry,
  MatchBall,
  MatchSummary,
  PredictionDto,
} from '@krikbuzz/shared';
import { AlertTriangle, Globe, Radio, Sparkles, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AuthModal } from '../components/auth/AuthModal';
import { LiveCricketView } from '../components/external/LiveCricketView';
import { MatchSearchView } from '../components/external/MatchSearchView';
import { Footer } from '../components/layout/Footer';
import { TopNav, type AppPage } from '../components/layout/TopNav';
import {
  AboutPage,
  ContactPage,
  FaqsPage,
  HelpCentrePage,
  PrivacyPolicyPage,
  TermsPage,
} from '../components/pages/InfoPages';
import { ProfilePage } from '../components/pages/ProfilePage';
import { AskDrawer } from '../components/match/AskDrawer';
import { AskMatchPanel } from '../components/match/AskMatchPanel';
import { BallFeed } from '../components/match/BallFeed';
import { ChatPanel } from '../components/match/ChatPanel';
import { LeaderboardPanel } from '../components/match/LeaderboardPanel';
import { MatchAnalystPanel } from '../components/match/MatchAnalystPanel';
import { MatchSelector } from '../components/match/MatchSelector';
import { MatchWinnerModal, type WinnerCelebrationData } from '../components/match/MatchWinnerModal';
import { PredictionPanel } from '../components/match/PredictionPanel';
import { ScoreboardBanner } from '../components/match/ScoreboardBanner';
import { StickyMatchTabs, type MatchTabId } from '../components/match/StickyMatchTabs';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { FeedSkeleton, MatchHeroSkeleton } from '../components/ui/MatchSkeletons';
import { useAuth } from '../context/AuthContext';
import { useApiHealth } from '../hooks/useApiHealth';
import { useMatchRealtime } from '../hooks/useMatchRealtime';
import {
  ApiError,
  fetchInningsSummaries,
  fetchLeaderboard,
  fetchMatch,
  fetchMatchBalls,
  fetchMatches,
  simulateNextBall,
} from '../services/api';
import {
  applyBallToMatchSummary,
  mergeBalls,
  mergeChatMessages,
  mergeInningsSummaries,
} from '../utils/match-state';

const PAGE_PATHS: Record<AppPage, string> = {
  'live-cricket': '/',
  'match-centre': '/match-centre',
  'previous-matches': '/previous-matches',
  profile: '/profile',
  about: '/about',
  contact: '/contact',
  help: '/help',
  faqs: '/faqs',
  privacy: '/privacy',
  terms: '/terms',
};

function resolveInitialPage(): AppPage {
  const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
  const found = (Object.entries(PAGE_PATHS) as Array<[AppPage, string]>).find(
    ([, path]) => path === pathname,
  );
  return found?.[0] ?? 'live-cricket';
}

export function MatchCentrePage() {
  const health = useApiHealth();
  const { token, isAdmin, logout, sessionMessage, clearSessionMessage, handleAuthError } = useAuth();
  const heroRef = useRef<HTMLDivElement | null>(null);

  const [authModal, setAuthModal] = useState<{ open: boolean; mode: 'login' | 'signup' }>({
    open: false,
    mode: 'login',
  });
  const [searchOpen, setSearchOpen] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  const [activePage, setActivePage] = useState<AppPage>(() => resolveInitialPage());
  const [externalSelectedSlug, setExternalSelectedSlug] = useState<string | null>(null);
  const [winnerCelebration, setWinnerCelebration] = useState<WinnerCelebrationData | null>(null);
  const [activeTab, setActiveTab] = useState<MatchTabId>('live');
  const viewMode: 'live-cricket' | 'match-centre' =
    activePage === 'match-centre' ? 'match-centre' : 'live-cricket';

  const navigate = useCallback((page: AppPage) => {
    setActivePage(page);
    setSearchOpen(false);
    const nextPath = PAGE_PATHS[page];
    if (window.location.pathname !== nextPath) {
      window.history.pushState({ page }, '', nextPath);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const onPopState = () => setActivePage(resolveInitialPage());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (!searchOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSearchOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [searchOpen]);

  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [matchesLoading, setMatchesLoading] = useState(true);
  const [matchesError, setMatchesError] = useState<string | null>(null);
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);

  const [balls, setBalls] = useState<MatchBall[]>([]);
  const [ballsLoading, setBallsLoading] = useState(false);
  const [commentaryBySeq, setCommentaryBySeq] = useState<Record<number, string>>({});
  const [chatMessages, setChatMessages] = useState<ChatMessageDto[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [leaderboardError, setLeaderboardError] = useState<string | null>(null);
  const [summaries, setSummaries] = useState<InningsSummaryDto[]>([]);
  const [summariesLoading, setSummariesLoading] = useState(false);

  const [simulating, setSimulating] = useState(false);
  const [simulateError, setSimulateError] = useState<string | null>(null);

  const selectedMatch = matches.find((m) => m.id === selectedMatchId) ?? null;

  const loadMatches = useCallback(async () => {
    setMatchesLoading(true);
    setMatchesError(null);
    try {
      const list = await fetchMatches();
      setMatches(list);
      setSelectedMatchId((prev) => {
        if (prev && list.some((m) => m.id === prev)) return prev;
        const demo = list.find((m) => m.id === 'demo');
        return demo?.id ?? list[0]?.id ?? null;
      });
    } catch (err) {
      setMatchesError(err instanceof ApiError ? err.message : 'Unable to load matches.');
    } finally {
      setMatchesLoading(false);
    }
  }, []);

  const loadLeaderboard = useCallback(async (matchId: string) => {
    setLeaderboardLoading(true);
    setLeaderboardError(null);
    try {
      const rows = await fetchLeaderboard(matchId);
      setLeaderboard(rows);
    } catch (err) {
      setLeaderboardError(err instanceof ApiError ? err.message : 'Unable to load leaderboard.');
    } finally {
      setLeaderboardLoading(false);
    }
  }, []);

  // Load internal simulation matches ONLY when Demo Match Centre is active.
  useEffect(() => {
    if (viewMode !== 'match-centre') return;
    void loadMatches();
  }, [viewMode, loadMatches]);

  useEffect(() => {
    if (viewMode !== 'match-centre') return;
    if (!selectedMatchId) {
      setBalls([]);
      setChatMessages([]);
      setCommentaryBySeq({});
      setLeaderboard([]);
      setSummaries([]);
      return;
    }

    let cancelled = false;
    setBallsLoading(true);
    setSummariesLoading(true);
    setBalls([]);
    setChatMessages([]);
    setCommentaryBySeq({});
    setSummaries([]);
    setSimulateError(null);

    Promise.all([
      fetchMatchBalls(selectedMatchId, 0),
      fetchMatch(selectedMatchId),
      fetchLeaderboard(selectedMatchId),
      fetchInningsSummaries(selectedMatchId).catch(() => [] as InningsSummaryDto[]),
    ])
      .then(([persistedBalls, freshMatch, freshBoard, persistedSummaries]) => {
        if (cancelled) return;
        setBalls((prev) => mergeBalls(prev, persistedBalls));
        setMatches((prev) =>
          prev.map((m) => {
            if (m.id !== freshMatch.id) return m;
            // Never regress scoreboard state if a newer live WebSocket ball arrived during hydration.
            return m.lastSequenceNumber > freshMatch.lastSequenceNumber ? m : freshMatch;
          }),
        );
        setLeaderboard(freshBoard);
        setLeaderboardError(null);
        setMatchesError(null);
        setSummaries(mergeInningsSummaries([], persistedSummaries));
      })
      .catch((err) => {
        if (cancelled) return;
        setMatchesError(
          err instanceof ApiError ? err.message : 'Unable to load selected match data.',
        );
      })
      .finally(() => {
        if (!cancelled) {
          setBallsLoading(false);
          setSummariesLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [viewMode, selectedMatchId]);

  const handleRealtimeBall = useCallback(
    (ball: MatchBall) => {
      setBalls((prev) => mergeBalls(prev, [ball]));
      setMatches((prev) =>
        prev.map((m) => (m.id === ball.matchId ? applyBallToMatchSummary(m, ball) : m)),
      );

      if ((ball.isLegal && ball.totalLegalBalls % 6 === 0) || ball.isWicket) {
        void fetchMatch(ball.matchId)
          .then((fresh) => {
            setMatches((prev) => prev.map((m) => (m.id === fresh.id ? fresh : m)));
            setMatchesError(null);
          })
          .catch(() => {});
        void loadLeaderboard(ball.matchId);
      }
    },
    [loadLeaderboard],
  );

  const handleRealtimeChat = useCallback((message: ChatMessageDto) => {
    setChatMessages((prev) => mergeChatMessages(prev, [message]));
  }, []);

  const handleRealtimeCommentary = useCallback((seq: number, commentary: string) => {
    setCommentaryBySeq((prev) => ({ ...prev, [seq]: commentary }));
  }, []);

  const handleRealtimeInningsSummary = useCallback((summary: InningsSummaryDto) => {
    setSummaries((prev) => mergeInningsSummaries(prev, [summary]));
  }, []);

  const initialSince = balls.length > 0 ? balls[balls.length - 1]!.sequenceNumber : 0;

  const { connectionState, lastError: wsError } = useMatchRealtime({
    matchId: viewMode === 'match-centre' ? selectedMatchId : null,
    initialSince,
    onBall: handleRealtimeBall,
    onChat: handleRealtimeChat,
    onCommentary: handleRealtimeCommentary,
    onInningsSummary: handleRealtimeInningsSummary,
  });

  async function handleSimulate() {
    if (!selectedMatchId || !token) return;
    setSimulating(true);
    setSimulateError(null);
    try {
      const result = await simulateNextBall(selectedMatchId, token);
      setMatches((prev) => prev.map((m) => (m.id === result.match.id ? result.match : m)));
      setBalls((prev) => mergeBalls(prev, [result.ball]));
      if (result.ball.isLegal && result.ball.totalLegalBalls % 6 === 0) {
        void loadLeaderboard(selectedMatchId);
      }
    } catch (err) {
      if (!handleAuthError(err)) {
        setSimulateError(err instanceof ApiError ? err.message : 'Simulation failed.');
      }
    } finally {
      setSimulating(false);
    }
  }

  function handlePredictionCreated(_prediction: PredictionDto) {
    if (selectedMatchId) {
      void loadLeaderboard(selectedMatchId);
    }
  }

  // Trigger winner celebration once per completed internal match cycle per session.
  useEffect(() => {
    if (
      activePage !== 'match-centre' ||
      !selectedMatch ||
      selectedMatch.status !== 'COMPLETED' ||
      !selectedMatch.resultSummary
    ) {
      return;
    }
    const celebrationKey = `krikbuzz_winner_seen:sim:${selectedMatch.id}:c${selectedMatch.cycleNumber ?? 1}`;
    try {
      if (sessionStorage.getItem(celebrationKey) === '1') return;
      sessionStorage.setItem(celebrationKey, '1');
    } catch {
      return;
    }
    const winningName = selectedMatch.resultSummary.startsWith(selectedMatch.teamA)
      ? selectedMatch.teamA
      : selectedMatch.resultSummary.startsWith(selectedMatch.teamB)
        ? selectedMatch.teamB
        : selectedMatch.battingTeam;
    setWinnerCelebration({
      key: celebrationKey,
      winnerName: winningName,
      resultText: selectedMatch.resultSummary,
      competition: `${selectedMatch.title} · Simulation`,
    });
  }, [activePage, selectedMatch]);

  const openAuth = (mode: 'login' | 'signup') => setAuthModal({ open: true, mode });
  const handleLogout = () => {
    logout();
    navigate('live-cricket');
  };

  const handleSelectExternalFromSearch = (slug: string) => {
    setExternalSelectedSlug(slug);
    navigate('live-cricket');
  };

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <TopNav
        apiStatus={health.status}
        wsState={connectionState}
        hasSelectedMatch={activePage === 'match-centre' && Boolean(selectedMatch)}
        activePage={activePage}
        onNavigate={navigate}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenAuth={openAuth}
        onOpenProfile={() => navigate('profile')}
        onLogout={handleLogout}
        onOpenAsk={() => setAskOpen(true)}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-4 px-4 pt-4 pb-8 sm:px-6 sm:pt-5">
        {/* Mobile-only compact section switcher (desktop uses TopNav pills) */}
        <div className="flex items-center sm:hidden">
          <div
            role="tablist"
            aria-label="KrikBuzz sections"
            className="inline-flex rounded-lg border border-line bg-surface p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activePage === 'live-cricket'}
              onClick={() => navigate('live-cricket')}
              className={`inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-xs font-semibold transition duration-120 ${
                activePage === 'live-cricket'
                  ? 'bg-ember-muted text-ember-soft'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <Globe className="h-3 w-3 shrink-0" aria-hidden="true" />
              Live Cricket
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activePage === 'match-centre'}
              onClick={() => navigate('match-centre')}
              className={`inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-xs font-semibold transition duration-120 ${
                activePage === 'match-centre'
                  ? 'bg-ember-muted text-ember-soft'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <Radio className="h-3 w-3 shrink-0" aria-hidden="true" />
              Match Centre
            </button>
          </div>
        </div>

        {activePage === 'live-cricket' ? (
          <LiveCricketView initialSelectedSlug={externalSelectedSlug} />
        ) : activePage === 'previous-matches' ? (
          <MatchSearchView onSelectMatch={handleSelectExternalFromSearch} variant="page" />
        ) : activePage === 'profile' ? (
          <ProfilePage onRequireLogin={() => openAuth('login')} onLogout={handleLogout} />
        ) : activePage === 'about' ? (
          <AboutPage />
        ) : activePage === 'contact' ? (
          <ContactPage />
        ) : activePage === 'help' ? (
          <HelpCentrePage />
        ) : activePage === 'faqs' ? (
          <FaqsPage />
        ) : activePage === 'privacy' ? (
          <PrivacyPolicyPage />
        ) : activePage === 'terms' ? (
          <TermsPage />
        ) : (
          <>
        {/* Single clear simulation label for the interactive Match Centre */}
        <div
          role="note"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning/35 bg-warning-muted px-4 py-2.5 text-xs text-warning"
        >
          <div className="flex items-center gap-2 font-medium">
            <span className="rounded bg-warning px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
              Simulation
            </span>
            <span>
              Interactive simulation for testing predictions, moderated chat, and live match
              updates.
            </span>
          </div>
        </div>

        {sessionMessage ? (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-xl border border-warning/40 bg-warning-muted/70 px-4 py-2.5 text-xs text-warning"
          >
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              {sessionMessage}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openAuth('login')}
                className="font-semibold underline hover:text-ink"
              >
                Log in
              </button>
              <button
                type="button"
                onClick={clearSessionMessage}
                aria-label="Dismiss notification"
                className="rounded p-0.5 text-ink-subtle hover:text-ink"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ) : null}

        {wsError && connectionState === 'reconnecting' ? (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-warning/35 bg-warning-muted/50 px-4 py-2 text-xs text-warning"
          >
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Live updates were interrupted. Catching up automatically…</span>
          </div>
        ) : null}

        {matchesError ? (
          <ErrorBanner
            title="Could not load match data"
            message={matchesError}
            onRetry={() => void loadMatches()}
          />
        ) : null}

        {matchesLoading && matches.length === 0 ? (
          <div className="space-y-5">
            <MatchHeroSkeleton />
            <FeedSkeleton />
          </div>
        ) : matches.length === 0 ? (
          <section className="rounded-xl border border-line bg-surface px-6 py-16 text-center">
            <h1 className="font-display text-3xl font-bold tracking-[-0.02em] text-ink">
              No Live Matches Right Now
            </h1>
            <p className="mx-auto mt-2 max-w-md text-sm text-ink-muted">
              Check back shortly for live scores, updates, and match insights.
            </p>
            <button
              type="button"
              onClick={() => void loadMatches()}
              className="mt-6 h-10 rounded-lg bg-ember px-5 text-xs font-semibold text-white transition duration-120 hover:bg-ember-dark"
            >
              Try again
            </button>
          </section>
        ) : (
          <>
            <MatchSelector
              matches={matches}
              selectedMatchId={selectedMatchId}
              loading={matchesLoading}
              onSelect={setSelectedMatchId}
              onRefresh={() => void loadMatches()}
            />

            {selectedMatch ? (
              <>
                <div ref={heroRef}>
                  <ScoreboardBanner
                    match={selectedMatch}
                    balls={balls}
                    isAdmin={isAdmin}
                    simulating={simulating}
                    simulateError={simulateError}
                    onSimulate={() => void handleSimulate()}
                  />
                </div>

                <StickyMatchTabs
                  activeTab={activeTab}
                  onSelect={setActiveTab}
                  match={selectedMatch}
                  heroRef={heroRef}
                  summaryCount={summaries.length}
                />

                {/* LIVE VIEW: Ball-by-ball broadcast + balanced supporting rail */}
                {activeTab === 'live' ? (
                  <div className="grid gap-5 lg:grid-cols-12">
                    <div className="lg:col-span-8">
                      <BallFeed
                        balls={balls}
                        commentaryBySeq={commentaryBySeq}
                        loading={ballsLoading}
                      />
                    </div>

                    <aside className="space-y-4 lg:col-span-4">
                      {summaries.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => setActiveTab('insights')}
                          className="flex w-full items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3.5 text-left transition duration-120 hover:border-ember/50"
                        >
                          <div className="flex items-center gap-3">
                            <span
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-ember-muted text-ember"
                              aria-hidden="true"
                            >
                              <Sparkles className="h-4 w-4" />
                            </span>
                            <div>
                              <p className="text-[13px] font-semibold text-ink">
                                {summaries.length} Innings{' '}
                                {summaries.length === 1 ? 'Recap' : 'Recaps'} Ready
                              </p>
                              <p className="text-xs text-ink-subtle">
                                Over-by-over breakdown &amp; turning points
                              </p>
                            </div>
                          </div>
                          <span className="shrink-0 text-xs font-semibold text-ember">
                            Insights
                          </span>
                        </button>
                      ) : null}

                      <ChatPanel
                        matchId={selectedMatch.id}
                        messages={chatMessages}
                        onMessageConfirmed={handleRealtimeChat}
                        onRequireLogin={() => openAuth('login')}
                      />

                      <LeaderboardPanel
                        entries={leaderboard}
                        loading={leaderboardLoading}
                        error={leaderboardError}
                        onRefresh={() => void loadLeaderboard(selectedMatch.id)}
                        compact
                      />
                    </aside>
                  </div>
                ) : null}

                {/* INSIGHTS VIEW: Dedicated AI Match Analyst + Ask the Match */}
                {activeTab === 'insights' ? (
                  <div className="space-y-5">
                    <MatchAnalystPanel
                      match={selectedMatch}
                      summaries={summaries}
                      loading={summariesLoading}
                    />
                    <AskMatchPanel matchId={selectedMatch.id} />
                  </div>
                ) : null}

                {/* PREDICTIONS VIEW: Spacious split predictions + leaderboard */}
                {activeTab === 'predictions' ? (
                  <div className="grid gap-5 lg:grid-cols-12">
                    <div className="lg:col-span-5">
                      <PredictionPanel
                        key={`${selectedMatch.id}-${selectedMatch.cycleNumber ?? 1}-${selectedMatch.currentInnings}`}
                        match={selectedMatch}
                        balls={balls}
                        onRequireLogin={() => openAuth('login')}
                        onPredicted={handlePredictionCreated}
                      />
                    </div>
                    <div className="lg:col-span-7">
                      <LeaderboardPanel
                        entries={leaderboard}
                        loading={leaderboardLoading}
                        error={leaderboardError}
                        onRefresh={() => void loadLeaderboard(selectedMatch.id)}
                      />
                    </div>
                  </div>
                ) : null}

                {/* ENGAGE VIEW: Live Fan Chat + Ask the Match assistant */}
                {activeTab === 'engage' ? (
                  <div className="grid items-start gap-5 lg:grid-cols-12">
                    <div className="lg:col-span-6">
                      <ChatPanel
                        matchId={selectedMatch.id}
                        messages={chatMessages}
                        onMessageConfirmed={handleRealtimeChat}
                        onRequireLogin={() => openAuth('login')}
                      />
                    </div>
                    <div className="lg:col-span-6">
                      <AskMatchPanel matchId={selectedMatch.id} />
                    </div>
                  </div>
                ) : null}
              </>
            ) : null}
          </>
        )}
          </>
        )}
      </main>

      <Footer
        showSportScoreAttribution={
          activePage === 'live-cricket' || activePage === 'previous-matches'
        }
        onNavigate={navigate}
      />

      <AuthModal
        open={authModal.open}
        initialMode={authModal.mode}
        onClose={() => setAuthModal((prev) => ({ ...prev, open: false }))}
      />

      {searchOpen ? (
        <MatchSearchView
          variant="modal"
          onClose={() => setSearchOpen(false)}
          onSelectMatch={handleSelectExternalFromSearch}
        />
      ) : null}

      <MatchWinnerModal
        winner={winnerCelebration}
        onDismiss={() => setWinnerCelebration(null)}
        onViewScorecard={() => {
          setWinnerCelebration(null);
          setActiveTab('insights');
        }}
      />

      {selectedMatch ? (
        <AskDrawer
          open={askOpen}
          matchId={selectedMatch.id}
          matchTitle={selectedMatch.title}
          onClose={() => setAskOpen(false)}
        />
      ) : null}
    </div>
  );
}
