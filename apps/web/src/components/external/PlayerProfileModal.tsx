import type { ExternalPlayerProfile } from '@krikbuzz/shared';
import { AlertCircle, Info, User, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ApiError, fetchExternalPlayer } from '../../services/api';
import { SportScoreAttribution } from './SportScoreAttribution';

interface PlayerProfileModalProps {
  playerName: string | null;
  onClose: () => void;
}

export function slugifyPlayerName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function PlayerProfileModal({ playerName, onClose }: PlayerProfileModalProps) {
  const [profile, setProfile] = useState<ExternalPlayerProfile | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!playerName) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [playerName, onClose]);

  useEffect(() => {
    if (!playerName) {
      setProfile(null);
      setError(null);
      return;
    }

    const slug = slugifyPlayerName(playerName);
    if (!slug) {
      setError('Player profile lookup is not available for this name.');
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setProfile(null);

    fetchExternalPlayer(slug, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) setProfile(res.player);
      })
      .catch((err) => {
        if (controller.signal.aborted || (err instanceof ApiError && err.code === 'ABORTED')) return;
        if (err instanceof ApiError && err.status === 404) {
          setError('No detailed player profile is available from SportScore for this player yet.');
        } else {
          setError('Player profile information is temporarily unavailable.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [playerName]);

  if (!playerName) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="player-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/35 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-line bg-canvas px-5 py-4">
          <div className="min-w-0">
            <h2 id="player-modal-title" className="truncate font-display text-xl font-bold text-ink">
              {profile?.name ?? playerName}
            </h2>
            <p className="mt-0.5 text-xs text-ink-subtle">Player profile &amp; available history</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close player profile"
            className="rounded-lg border border-transparent p-1.5 text-ink-subtle hover:border-line hover:bg-surface hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {loading ? (
            <div className="py-8 text-center text-xs text-ink-muted">Loading player details…</div>
          ) : error ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-line bg-canvas px-3.5 py-3 text-xs text-ink-muted"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
              <span>{error}</span>
            </div>
          ) : profile ? (
            <>
              <div className="flex items-center gap-4">
                {profile.logo ? (
                  <img
                    src={profile.logo}
                    alt=""
                    className="h-14 w-14 rounded-full border border-line bg-canvas object-cover"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-elevated text-ink-subtle"
                  >
                    <User className="h-6 w-6" />
                  </span>
                )}
                <div className="space-y-0.5 text-xs">
                  {profile.country ? (
                    <p className="font-semibold text-ink">{profile.country}</p>
                  ) : null}
                  {profile.position ? (
                    <p className="text-ink-muted">{profile.position}</p>
                  ) : null}
                  {profile.age ? (
                    <p className="text-ink-subtle">
                      Age {profile.age}
                      {profile.birthday ? ` · Born ${profile.birthday}` : ''}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="flex items-start gap-2 rounded-lg border border-line bg-surface-elevated px-3 py-2.5 text-xs text-ink-muted">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ember" aria-hidden="true" />
                <span>
                  Career averages, strike rates, and bowling economy across past matches are not
                  supplied by the current SportScore player endpoint.
                </span>
              </div>

              {profile.recentMatches.length > 0 ? (
                <div className="space-y-2">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-ink-subtle">
                    Recent matches
                  </h3>
                  <ul className="space-y-1.5">
                    {profile.recentMatches.map((m, i) => (
                      <li
                        key={i}
                        className="rounded-lg border border-line bg-canvas px-3 py-2 text-xs"
                      >
                        <p className="font-semibold text-ink">
                          {m.homeTeam ?? 'Team A'} vs {m.awayTeam ?? 'Team B'}
                        </p>
                        <p className="text-[11px] text-ink-subtle">
                          {m.competition ?? 'Cricket'}
                          {m.startTime ? ` · ${m.startTime.slice(0, 10)}` : ''}
                        </p>
                        {m.resultText ? (
                          <p className="mt-0.5 text-[11px] font-medium text-[#065f46]">
                            {m.resultText}
                          </p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="text-center text-xs text-ink-subtle">
                  No recent match history was returned for this player.
                </p>
              )}
            </>
          ) : null}

          <div className="flex justify-end border-t border-line pt-3">
            <SportScoreAttribution compact />
          </div>
        </div>
      </div>
    </div>
  );
}
