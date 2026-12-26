import type { ApiHealthState } from '../hooks/useApiHealth';
import { CapabilityCard } from '../components/ui/CapabilityCard';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { LoadingState } from '../components/ui/LoadingState';

interface LandingPageProps {
  health: ApiHealthState;
}

const CAPABILITIES = [
  {
    title: 'Core API & Data Model',
    description:
      'Express + TypeScript backend, centralized error handling, environment validation, and Prisma PostgreSQL schema for users, matches, and sequenced ball events.',
    stage: 'Foundation ready',
  },
  {
    title: 'Native WebSocket Channel',
    description:
      'Dedicated ws endpoint reserved at /ws?matchId=<id>&since=<seq> for ordered ball broadcasts and deterministic reconnect replay.',
    stage: 'Foundation ready',
  },
  {
    title: 'Auth & Role Controls',
    description:
      'Fan, Scorer, and Admin roles with password-hash storage ready in the schema; sign-in and authorization flows ship in the next phase.',
    stage: 'Planned',
  },
  {
    title: 'Live Scoreboard & Commentary',
    description:
      'Real-time scoreboard, ball-by-ball timeline, and match simulation will stream once match ingestion is connected.',
    stage: 'Planned',
  },
  {
    title: 'Predictions & Leaderboard',
    description:
      'Over-based fan predictions with real-time scoring and rankings backed by persisted match ball sequences.',
    stage: 'Planned',
  },
  {
    title: 'Fan Chat & AI Assistance',
    description:
      'Moderated realtime fan chat, AI-generated commentary, and Ask the Match powered by Gemini credentials when enabled.',
    stage: 'Planned',
  },
] as const;

export function LandingPage({ health }: LandingPageProps) {
  return (
    <div className="space-y-16">
      <section className="max-w-3xl space-y-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-ink-muted">
          <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
          <span>Phase 1 Foundation</span>
        </div>

        <h1 className="text-3xl font-semibold tracking-tight text-ink sm:text-5xl sm:leading-[1.1]">
          Real-time cricket match centre, built from the ground up.
        </h1>

        <p className="max-w-2xl text-base leading-relaxed text-ink-muted sm:text-lg">
          Krikbuzz Live establishes the monorepo, typed API contract, PostgreSQL ball-sequence
          schema, and native WebSocket endpoint for upcoming live scoring, replay, predictions,
          moderated chat, and AI commentary.
        </p>
      </section>

      <section
        aria-labelledby="system-status-heading"
        className="rounded-xl border border-line bg-surface p-6"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <h2 id="system-status-heading" className="text-sm font-semibold text-ink">
              Backend Connection
            </h2>
            <p className="text-xs text-ink-muted">
              Live check against <code className="font-mono text-ink">GET /api/health</code>. No
              match feeds or simulated scores are active in Phase 1.
            </p>
          </div>
          <button
            type="button"
            onClick={health.retry}
            disabled={health.status === 'loading'}
            className="inline-flex shrink-0 items-center justify-center rounded-md border border-line bg-surface-elevated px-3.5 py-2 text-xs font-medium text-ink transition hover:border-accent/40 hover:text-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
          >
            {health.status === 'loading' ? 'Checking…' : 'Check again'}
          </button>
        </div>

        <div className="mt-5 border-t border-line-subtle pt-5">
          {health.status === 'loading' ? <LoadingState /> : null}

          {health.status === 'connected' ? (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2.5 text-sm text-ink">
                <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
                <span>
                  API is reachable and returned{' '}
                  <code className="rounded bg-canvas px-1.5 py-0.5 font-mono text-xs text-accent-hover">
                    {'{"status":"ok"}'}
                  </code>
                </span>
              </div>
              {health.lastCheckedAt ? (
                <span className="font-mono text-xs text-ink-subtle">
                  Checked {health.lastCheckedAt.toLocaleTimeString()}
                </span>
              ) : null}
            </div>
          ) : null}

          {health.status === 'error' ? (
            <ErrorBanner
              title="Cannot connect to the Krikbuzz Live API"
              message={
                health.errorMessage ??
                'Start the backend server on port 4000 and try checking again.'
              }
              onRetry={health.retry}
            />
          ) : null}
        </div>
      </section>

      <section aria-labelledby="architecture-heading" className="space-y-6">
        <div className="space-y-1.5">
          <h2 id="architecture-heading" className="text-lg font-semibold tracking-tight text-ink">
            Platform Roadmap
          </h2>
          <p className="text-sm text-ink-muted">
            Clean boundaries between Phase 1 infrastructure and upcoming match-centre modules.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {CAPABILITIES.map((capability) => (
            <CapabilityCard
              key={capability.title}
              title={capability.title}
              description={capability.description}
              stage={capability.stage}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
