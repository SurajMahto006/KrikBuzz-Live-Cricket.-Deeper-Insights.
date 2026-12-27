import type { LoginRequest, PublicUser, SignupRequest } from '@krikbuzz/shared';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { ApiError, loginApi, signupApi, updateMyProfile } from '../services/api';
import { isJwtExpired } from '../utils/match-state';

const STORAGE_KEY = 'krikbuzz_live_auth';

interface StoredAuth {
  token: string;
  user: PublicUser;
  rememberMe: boolean;
}

interface AuthContextValue {
  user: PublicUser | null;
  token: string | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isFan: boolean;
  sessionMessage: string | null;
  clearSessionMessage: () => void;
  login: (input: LoginRequest) => Promise<void>;
  signup: (input: SignupRequest) => Promise<void>;
  updateProfileName: (name: string) => Promise<PublicUser>;
  logout: () => void;
  handleAuthError: (err: unknown) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function parseStored(raw: string | null, rememberMe: boolean): StoredAuth | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredAuth>;
    if (
      typeof parsed.token !== 'string' ||
      !parsed.user ||
      typeof parsed.user.id !== 'string' ||
      (parsed.user.role !== 'fan' && parsed.user.role !== 'admin')
    ) {
      return null;
    }
    if (isJwtExpired(parsed.token)) {
      return null;
    }
    return { token: parsed.token, user: parsed.user, rememberMe };
  } catch {
    return null;
  }
}

function loadStoredAuth(): StoredAuth | null {
  try {
    const fromSession = parseStored(sessionStorage.getItem(STORAGE_KEY), false);
    if (fromSession) return fromSession;
    const fromLocal = parseStored(localStorage.getItem(STORAGE_KEY), true);
    if (fromLocal) return fromLocal;
    localStorage.removeItem(STORAGE_KEY);
    sessionStorage.removeItem(STORAGE_KEY);
    return null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [auth, setAuth] = useState<StoredAuth | null>(() => loadStoredAuth());
  const [sessionMessage, setSessionMessage] = useState<string | null>(null);

  const persistAuth = useCallback((next: StoredAuth | null) => {
    setAuth(next);
    try {
      localStorage.removeItem(STORAGE_KEY);
      sessionStorage.removeItem(STORAGE_KEY);
      if (next) {
        const target = next.rememberMe ? localStorage : sessionStorage;
        target.setItem(
          STORAGE_KEY,
          JSON.stringify({ token: next.token, user: next.user, rememberMe: next.rememberMe }),
        );
      }
    } catch {
      // Ignore storage errors (private browsing, quota exceeded)
    }
  }, []);

  const logout = useCallback(() => {
    persistAuth(null);
    setSessionMessage(null);
  }, [persistAuth]);

  const login = useCallback(
    async (input: LoginRequest) => {
      const result = await loginApi(input);
      persistAuth({
        token: result.token,
        user: result.user,
        rememberMe: Boolean(input.rememberMe),
      });
      setSessionMessage(null);
    },
    [persistAuth],
  );

  const signup = useCallback(
    async (input: SignupRequest) => {
      const result = await signupApi(input);
      persistAuth({ token: result.token, user: result.user, rememberMe: false });
      setSessionMessage(null);
    },
    [persistAuth],
  );

  const updateProfileName = useCallback(
    async (name: string): Promise<PublicUser> => {
      if (!auth) {
        throw new ApiError('Please sign in to update your profile.', 401, 'AUTH_REQUIRED');
      }
      const updatedUser = await updateMyProfile(name, auth.token);
      persistAuth({ token: auth.token, user: updatedUser, rememberMe: auth.rememberMe });
      return updatedUser;
    },
    [auth, persistAuth],
  );

  const handleAuthError = useCallback(
    (err: unknown): boolean => {
      if (
        err instanceof ApiError &&
        err.status === 401 &&
        (err.code === 'TOKEN_EXPIRED' || err.code === 'INVALID_TOKEN' || err.code === 'AUTH_REQUIRED')
      ) {
        persistAuth(null);
        setSessionMessage(
          err.code === 'TOKEN_EXPIRED'
            ? 'Your session expired. Please sign in again.'
            : 'Authentication required. Please sign in.',
        );
        return true;
      }
      return false;
    },
    [persistAuth],
  );

  useEffect(() => {
    if (!auth) return;
    const check = () => {
      if (isJwtExpired(auth.token)) {
        persistAuth(null);
        setSessionMessage('Your session expired. Please sign in again.');
      }
    };
    const interval = window.setInterval(check, 30_000);
    return () => window.clearInterval(interval);
  }, [auth, persistAuth]);

  return (
    <AuthContext.Provider
      value={{
        user: auth?.user ?? null,
        token: auth?.token ?? null,
        isAuthenticated: Boolean(auth),
        isAdmin: auth?.user.role === 'admin',
        isFan: auth?.user.role === 'fan',
        sessionMessage,
        clearSessionMessage: () => setSessionMessage(null),
        login,
        signup,
        updateProfileName,
        logout,
        handleAuthError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
