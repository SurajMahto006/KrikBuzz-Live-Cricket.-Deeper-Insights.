const rawApiUrl = import.meta.env.VITE_API_URL?.trim();

export const webEnv = {
  /** Empty string uses the same-origin `/api` path (proxied to localhost:4000 in Vite dev). */
  apiBaseUrl: rawApiUrl ? rawApiUrl.replace(/\/+$/, '') : '',
} as const;
