const rawApiUrl = import.meta.env.VITE_API_URL?.trim();
const rawWsUrl = import.meta.env.VITE_WS_URL?.trim();

function deriveWsBaseUrl(): string {
  if (rawWsUrl) {
    return rawWsUrl.replace(/\/+$/, '');
  }
  if (rawApiUrl) {
    const clean = rawApiUrl.replace(/\/+$/, '');
    if (clean.startsWith('https://')) {
      return `wss://${clean.slice('https://'.length)}`;
    }
    if (clean.startsWith('http://')) {
      return `ws://${clean.slice('http://'.length)}`;
    }
    return clean;
  }
  if (typeof window !== 'undefined') {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${window.location.host}`;
  }
  return '';
}

export const webEnv = {
  /** Empty string uses same-origin `/api` path (proxied by Vite during local dev). */
  apiBaseUrl: rawApiUrl ? rawApiUrl.replace(/\/+$/, '') : '',
  wsBaseUrl: deriveWsBaseUrl(),
} as const;

export function buildMatchWebSocketUrl(matchId: string, since?: number): string {
  const params = new URLSearchParams({ matchId });
  if (since !== undefined && since >= 0) {
    params.set('since', String(since));
  }
  return `${webEnv.wsBaseUrl}/ws?${params.toString()}`;
}
