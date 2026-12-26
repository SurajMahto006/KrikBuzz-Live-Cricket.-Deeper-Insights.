import type { ReactNode } from 'react';
import type { ApiConnectionStatus } from '../../hooks/useApiHealth';
import { BrandMark } from '../ui/BrandMark';
import { StatusIndicator } from '../ui/StatusIndicator';

interface AppShellProps {
  apiStatus: ApiConnectionStatus;
  children: ReactNode;
}

export function AppShell({ apiStatus, children }: AppShellProps) {
  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <header className="sticky top-0 z-10 border-b border-line-subtle bg-canvas/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:px-8">
          <BrandMark />
          <StatusIndicator status={apiStatus} />
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-12 sm:px-8 sm:py-16">
        {children}
      </main>

      <footer className="border-t border-line-subtle">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-5 py-6 text-xs text-ink-subtle sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p>Krikbuzz Live — India AI Open Round 2</p>
          <p>Phase 1 · Project Foundation</p>
        </div>
      </footer>
    </div>
  );
}
