import { Search, Sparkles, WifiOff } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type { ApiConnectionStatus } from '../../hooks/useApiHealth';
import type { WsConnectionState } from '../../hooks/useMatchRealtime';
import { AccountMenu } from '../auth/AccountMenu';
import { BrandMark } from '../ui/BrandMark';

export type AppPage =
  | 'live-cricket'
  | 'match-centre'
  | 'previous-matches'
  | 'profile'
  | 'about'
  | 'contact'
  | 'help'
  | 'faqs'
  | 'privacy'
  | 'terms';

interface TopNavProps {
  apiStatus: ApiConnectionStatus;
  wsState: WsConnectionState;
  hasSelectedMatch: boolean;
  activePage: AppPage;
  onNavigate: (page: AppPage) => void;
  onOpenSearch: () => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
  onOpenProfile: () => void;
  onLogout: () => void;
  onOpenAsk: () => void;
}

const LIVE_STATUS_LABELS: Record<WsConnectionState, { label: string; dot: string; badge: string }> =
  {
    idle: {
      label: 'Ready',
      dot: 'bg-ink-subtle',
      badge: 'border-line bg-surface-elevated text-ink-muted',
    },
    connecting: {
      label: 'Updating…',
      dot: 'bg-warning animate-pulse motion-reduce:animate-none',
      badge: 'border-warning/30 bg-warning-muted text-warning',
    },
    connected: {
      label: 'Live updates',
      dot: 'bg-live',
      badge: 'border-live/25 bg-live-muted text-[#065f46]',
    },
    reconnecting: {
      label: 'Updating…',
      dot: 'bg-warning animate-pulse motion-reduce:animate-none',
      badge: 'border-warning/30 bg-warning-muted text-warning',
    },
    disconnected: {
      label: 'Offline',
      dot: 'bg-danger',
      badge: 'border-danger/30 bg-danger-muted text-danger',
    },
  };

export function TopNav({
  apiStatus,
  wsState,
  hasSelectedMatch,
  activePage,
  onNavigate,
  onOpenSearch,
  onOpenAuth,
  onOpenProfile,
  onLogout,
  onOpenAsk,
}: TopNavProps) {
  const { user } = useAuth();
  const statusMeta = LIVE_STATUS_LABELS[wsState];

  return (
    <header className="sticky top-0 z-30 h-[65px] border-b border-line bg-surface">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3 sm:gap-5">
          <button
            type="button"
            onClick={() => onNavigate('live-cricket')}
            aria-label="KrikBuzz home"
            className="inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-ember"
          >
            <BrandMark showTagline />
          </button>

          <nav
            role="tablist"
            aria-label="KrikBuzz sections"
            className="hidden items-center gap-1 sm:flex"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activePage === 'live-cricket'}
              onClick={() => onNavigate('live-cricket')}
              className={`h-9 rounded-lg px-3 text-[13px] font-semibold transition duration-120 ${
                activePage === 'live-cricket'
                  ? 'bg-ember-muted text-ember-soft'
                  : 'text-ink-muted hover:bg-surface-elevated hover:text-ink'
              }`}
            >
              Live Cricket
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activePage === 'match-centre'}
              onClick={() => onNavigate('match-centre')}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold transition duration-120 ${
                activePage === 'match-centre'
                  ? 'bg-ember-muted text-ember-soft'
                  : 'text-ink-muted hover:bg-surface-elevated hover:text-ink'
              }`}
            >
              <span>Match Centre</span>
              <span className="rounded bg-warning-muted px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-warning">
                Simulation
              </span>
            </button>
          </nav>

          <div className="hidden items-center gap-2 lg:flex">
            {activePage === 'match-centre' ? (
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.badge}`}
                role="status"
                aria-live="polite"
              >
                <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dot}`} aria-hidden="true" />
                {statusMeta.label}
              </span>
            ) : null}
            {apiStatus === 'error' ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-danger/30 bg-danger-muted px-2.5 py-0.5 text-[11px] font-semibold text-danger">
                <WifiOff className="h-3 w-3" aria-hidden="true" />
                Offline
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search matches"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-[13px] font-semibold text-ink-muted transition duration-120 hover:border-line-navy hover:bg-surface-elevated hover:text-ink"
          >
            <Search className="h-4 w-4 text-ink" aria-hidden="true" />
            <span className="hidden md:inline">Search</span>
          </button>

          {hasSelectedMatch ? (
            <button
              type="button"
              onClick={onOpenAsk}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-[13px] font-semibold text-ink transition duration-120 hover:border-line-navy hover:bg-surface-elevated sm:px-3"
            >
              <Sparkles className="h-3.5 w-3.5 text-ember" aria-hidden="true" />
              <span className="hidden sm:inline">Ask Match</span>
              <span className="sm:hidden">Ask</span>
            </button>
          ) : null}

          {user ? (
            <AccountMenu user={user} onOpenProfile={onOpenProfile} onLogout={onLogout} />
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="inline-flex h-9 items-center rounded-lg border border-line bg-surface px-2.5 text-[13px] font-semibold text-ink transition duration-120 hover:border-line-navy hover:bg-surface-elevated sm:px-3"
              >
                Log in
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('signup')}
                className="inline-flex h-9 items-center rounded-lg bg-ember px-2.5 text-[13px] font-semibold text-white transition duration-120 hover:bg-ember-dark sm:px-3"
              >
                Sign up
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
