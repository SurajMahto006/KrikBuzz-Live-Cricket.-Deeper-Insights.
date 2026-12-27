import type { Page } from '@playwright/test';

export interface NetworkConsoleGuard {
  consoleErrors: string[];
  pageErrors: string[];
  failedRequests: string[];
  /** Allows specific expected HTTP failure statuses (e.g., 401/403/409/422/429/503) during negative tests. */
  allowHttpStatus: (urlSubstring: string, status: number) => void;
  /** Allows specific expected console error text patterns (e.g., browser logging 401/422 failed resource loads). */
  allowConsolePattern: (pattern: RegExp) => void;
  assertClean: () => void;
}

export function attachConsoleAndNetworkGuard(page: Page): NetworkConsoleGuard {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const failedRequests: string[] = [];
  const allowedStatuses: Array<{ urlSubstring: string; status: number }> = [];
  const allowedConsolePatterns: RegExp[] = [];

  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const text = msg.text();
    if (allowedConsolePatterns.some((re) => re.test(text))) return;
    // Ignore browser's generic failed-resource log when the corresponding HTTP response is explicitly allowed.
    if (text.startsWith('Failed to load resource: the server responded with a status of ')) {
      const match = text.match(/status of (\d{3})/);
      if (match) {
        const status = Number(match[1]);
        if (allowedStatuses.some((entry) => entry.status === status)) return;
      }
    }
    consoleErrors.push(text);
  });

  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });

  page.on('response', (res) => {
    const status = res.status();
    if (status < 400) return;
    const url = res.url();
    const allowed = allowedStatuses.some(
      (entry) => url.includes(entry.urlSubstring) && entry.status === status,
    );
    if (!allowed) {
      failedRequests.push(`${status} ${res.request().method()} ${url}`);
    }
  });

  return {
    consoleErrors,
    pageErrors,
    failedRequests,
    allowHttpStatus(urlSubstring, status) {
      allowedStatuses.push({ urlSubstring, status });
    },
    allowConsolePattern(pattern) {
      allowedConsolePatterns.push(pattern);
    },
    assertClean() {
      const problems: string[] = [];
      if (pageErrors.length > 0) {
        problems.push(`Uncaught page errors:\n  - ${pageErrors.join('\n  - ')}`);
      }
      if (consoleErrors.length > 0) {
        problems.push(`Console errors:\n  - ${consoleErrors.join('\n  - ')}`);
      }
      if (failedRequests.length > 0) {
        problems.push(`Unexpected HTTP >=400 responses:\n  - ${failedRequests.join('\n  - ')}`);
      }
      if (problems.length > 0) {
        throw new Error(problems.join('\n'));
      }
    },
  };
}

