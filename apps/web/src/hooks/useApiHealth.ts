import { useCallback, useEffect, useState } from 'react';
import { fetchApiHealth } from '../services/api';

export type ApiConnectionStatus = 'loading' | 'connected' | 'error';

export interface ApiHealthState {
  status: ApiConnectionStatus;
  errorMessage: string | null;
  lastCheckedAt: Date | null;
  retry: () => void;
}

export function useApiHealth(): ApiHealthState {
  const [status, setStatus] = useState<ApiConnectionStatus>('loading');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastCheckedAt, setLastCheckedAt] = useState<Date | null>(null);

  const checkHealth = useCallback(async () => {
    setStatus('loading');
    setErrorMessage(null);

    try {
      await fetchApiHealth();
      setStatus('connected');
      setLastCheckedAt(new Date());
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to reach the Krikbuzz Live API';
      setStatus('error');
      setErrorMessage(message);
      setLastCheckedAt(new Date());
    }
  }, []);

  useEffect(() => {
    void checkHealth();
  }, [checkHealth]);

  return {
    status,
    errorMessage,
    lastCheckedAt,
    retry: () => {
      void checkHealth();
    },
  };
}
