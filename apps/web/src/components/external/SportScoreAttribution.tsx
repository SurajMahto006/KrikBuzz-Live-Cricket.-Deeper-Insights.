import { EXTERNAL_ATTRIBUTION_LABEL, EXTERNAL_ATTRIBUTION_URL } from '@krikbuzz/shared';
import { ExternalLink } from 'lucide-react';

interface SportScoreAttributionProps {
  compact?: boolean;
}

export function SportScoreAttribution({ compact = false }: SportScoreAttributionProps) {
  return (
    <a
      href={EXTERNAL_ATTRIBUTION_URL}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className={`inline-flex items-center gap-1.5 font-medium text-ink-muted transition hover:text-ember-soft ${
        compact
          ? 'text-[11px]'
          : 'rounded-lg border border-line bg-surface px-2.5 py-1 text-[11px] hover:border-ember/40'
      }`}
    >
      <span>{EXTERNAL_ATTRIBUTION_LABEL}</span>
      <ExternalLink className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
    </a>
  );
}
