import type { MatchSummary } from '@krikbuzz/shared';
import { MessagesSquare, Radio, Sparkles, Target } from 'lucide-react';
import { useEffect, useState, type ComponentType, type RefObject } from 'react';
import { getTeamCode } from '../../utils/match-state';

export type MatchTabId = 'live' | 'insights' | 'predictions' | 'engage';

interface StickyMatchTabsProps {
  activeTab: MatchTabId;
  onSelect: (tab: MatchTabId) => void;
  match: MatchSummary;
  heroRef: RefObject<HTMLDivElement | null>;
  summaryCount: number;
}

const TABS: Array<{ id: MatchTabId; label: string; icon: ComponentType<{ className?: string }> }> = [
  { id: 'live', label: 'Live', icon: Radio },
  { id: 'insights', label: 'Insights', icon: Sparkles },
  { id: 'predictions', label: 'Predictions', icon: Target },
  { id: 'engage', label: 'Engage', icon: MessagesSquare },
];

export function StickyMatchTabs({
  activeTab,
  onSelect,
  match,
  heroRef,
  summaryCount,
}: StickyMatchTabsProps) {
  const [heroHidden, setHeroHidden] = useState(false);

  useEffect(() => {
    const el = heroRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setHeroHidden(!entry.isIntersecting);
        }
      },
      { rootMargin: '-65px 0px 0px 0px', threshold: 0.05 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [heroRef]);

  return (
    <div className="sticky top-[65px] z-20 -mx-4 border-b border-line bg-surface px-4 sm:mx-0 sm:rounded-xl sm:border sm:px-3">
      <div className="flex items-center justify-between gap-2 overflow-x-auto">
        <nav aria-label="Match centre views" className="flex items-center gap-1 sm:gap-2">
          {TABS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelect(id)}
                aria-current={active ? 'page' : undefined}
                className={`relative inline-flex h-11 shrink-0 items-center gap-1 border-b-2 px-2.5 text-[11px] font-semibold transition duration-120 sm:gap-1.5 sm:px-3.5 sm:text-[13px] ${
                  active
                    ? 'border-ember text-ink'
                    : 'border-transparent text-ink-muted hover:text-ink'
                }`}
              >
                <Icon
                  className={`h-3.5 w-3.5 ${active ? 'text-ember' : 'text-ink-subtle'}`}
                  aria-hidden="true"
                />
                <span>{label}</span>
                {id === 'insights' && summaryCount > 0 ? (
                  <span className="ml-0.5 rounded bg-ember-muted px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-ember-soft">
                    {summaryCount}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        {/* Compact pinned score shows once hero scrolls out of view */}
        {heroHidden ? (
          <div className="hidden shrink-0 items-center gap-2 pr-2 sm:flex">
            {match.status === 'LIVE' ? (
              <span
                className="h-1.5 w-1.5 rounded-full bg-live animate-pulse motion-reduce:animate-none"
                aria-hidden="true"
              />
            ) : null}
            <span className="font-mono text-xs font-bold tabular-nums text-ink">
              {getTeamCode(match.battingTeam)} {match.runs}/{match.wickets}
            </span>
            <span className="font-mono text-xs tabular-nums text-ink-subtle">
              ({match.oversDisplay})
            </span>
          </div>
        ) : null}
      </div>
    </div>
  );
}
