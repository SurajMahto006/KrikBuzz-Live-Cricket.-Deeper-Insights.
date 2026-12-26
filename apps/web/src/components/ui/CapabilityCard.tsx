interface CapabilityCardProps {
  title: string;
  description: string;
  stage: 'Foundation ready' | 'Planned';
}

export function CapabilityCard({ title, description, stage }: CapabilityCardProps) {
  const isReady = stage === 'Foundation ready';

  return (
    <article className="flex h-full flex-col justify-between rounded-xl border border-line-subtle bg-surface/80 p-5 transition hover:border-line">
      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-ink">{title}</h3>
        <p className="text-sm leading-relaxed text-ink-muted">{description}</p>
      </div>
      <div className="mt-5">
        <span
          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${
            isReady
              ? 'border-accent/25 bg-accent-muted/70 text-accent-hover'
              : 'border-line bg-canvas/60 text-ink-subtle'
          }`}
        >
          {stage}
        </span>
      </div>
    </article>
  );
}
