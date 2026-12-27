import {
  evaluatePasswordRules,
  ForgotPasswordRequestSchema,
  LoginRequestSchema,
  SignupRequestSchema,
} from '@krikbuzz/shared';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Eye,
  EyeOff,
  Lock,
  Mail,
  User,
  X,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../../context/AuthContext';
import { ApiError, forgotPasswordApi } from '../../services/api';
import { BrandMark } from '../ui/BrandMark';

type AuthMode = 'login' | 'signup' | 'forgot';

interface AuthModalProps {
  open: boolean;
  initialMode: 'login' | 'signup';
  onClose: () => void;
}

export function AuthModal({ open, initialMode, onClose }: AuthModalProps) {
  const { login, signup } = useAuth();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
    setError(null);
    setNotice(null);
    setShowPassword(false);
    setShowConfirmPassword(false);
  }, [initialMode, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const passwordRules = evaluatePasswordRules(password);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    if (mode === 'forgot') {
      const parsed = ForgotPasswordRequestSchema.safeParse({ email });
      if (!parsed.success) {
        setError(parsed.error.issues[0]?.message ?? 'Please enter a valid email address.');
        return;
      }
      setSubmitting(true);
      try {
        await forgotPasswordApi(parsed.data);
        setNotice(
          'If an account exists for that email, a password reset link has been sent.',
        );
      } catch (err) {
        if (err instanceof ApiError && err.status === 503) {
          setError(
            'Password reset emails are not configured yet on this server. No email was sent.',
          );
        } else if (err instanceof ApiError) {
          setError(err.message);
        } else {
          setError("We couldn't process that request right now. Please try again.");
        }
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (mode === 'signup') {
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      const parsed = SignupRequestSchema.safeParse({ name, email, password });
      if (!parsed.success) {
        setError(parsed.error.issues[0]?.message ?? 'Please check your details.');
        return;
      }
      setSubmitting(true);
      try {
        await signup(parsed.data);
        setName('');
        setEmail('');
        setPassword('');
        setConfirmPassword('');
        onClose();
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Unable to create account.');
      } finally {
        setSubmitting(false);
      }
    } else {
      const parsed = LoginRequestSchema.safeParse({ email, password, rememberMe });
      if (!parsed.success) {
        setError(parsed.error.issues[0]?.message ?? 'Please check your details.');
        return;
      }
      setSubmitting(true);
      try {
        await login(parsed.data);
        setEmail('');
        setPassword('');
        setConfirmPassword('');
        onClose();
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Unable to sign in.');
      } finally {
        setSubmitting(false);
      }
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-ink/35 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={onClose}
    >
      <div
        className="my-auto w-full max-w-md overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line bg-canvas px-6 py-5">
          <div>
            <div className="mb-2.5">
              <BrandMark variant="horizontal" size="sm" />
            </div>
            <h2
              id="auth-modal-title"
              className="font-display text-2xl font-bold tracking-[-0.02em] text-ink"
            >
              {mode === 'login'
                ? 'Welcome Back'
                : mode === 'signup'
                  ? 'Join KrikBuzz'
                  : 'Reset Password'}
            </h2>
            <p className="mt-1 text-xs text-ink-muted">
              {mode === 'login'
                ? 'Sign in for over predictions and live moderated fan chat.'
                : mode === 'signup'
                  ? 'Create a fan account to predict overs and climb the leaderboard.'
                  : 'Enter your registered email to check password recovery availability.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication modal"
            className="rounded-lg border border-transparent p-1.5 text-ink-subtle transition hover:border-line hover:bg-surface hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6">
          {mode !== 'forgot' ? (
            <div className="grid grid-cols-2 rounded-lg border border-line bg-surface-elevated p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                  setNotice(null);
                }}
                className={`h-9 rounded-md text-xs font-semibold transition duration-120 ${
                  mode === 'login' ? 'bg-ember text-white' : 'text-ink-muted hover:text-ink'
                }`}
              >
                Log in
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setError(null);
                  setNotice(null);
                }}
                className={`h-9 rounded-md text-xs font-semibold transition duration-120 ${
                  mode === 'signup' ? 'bg-ember text-white' : 'text-ink-muted hover:text-ink'
                }`}
              >
                Sign up
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
                setNotice(null);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted hover:text-ink"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to log in
            </button>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4" noValidate>
            {mode === 'signup' ? (
              <div className="space-y-1.5">
                <label htmlFor="auth-name" className="block text-xs font-medium text-ink-muted">
                  Display name
                </label>
                <div className="relative">
                  <User
                    className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-subtle"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-name"
                    type="text"
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Aarav Sharma"
                    className="h-10 w-full rounded-lg border border-line bg-canvas pr-3 pl-9 text-sm text-ink placeholder:text-ink-subtle focus:border-ember"
                    required
                  />
                </div>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <label htmlFor="auth-email" className="block text-xs font-medium text-ink-muted">
                Email address
              </label>
              <div className="relative">
                <Mail
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-subtle"
                  aria-hidden="true"
                />
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="h-10 w-full rounded-lg border border-line bg-canvas pr-3 pl-9 text-sm text-ink placeholder:text-ink-subtle focus:border-ember"
                  required
                />
              </div>
            </div>

            {mode !== 'forgot' ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="auth-password" className="block text-xs font-medium text-ink-muted">
                    Password
                  </label>
                  {mode === 'login' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('forgot');
                        setError(null);
                        setNotice(null);
                      }}
                      className="text-xs font-semibold text-ember hover:underline"
                    >
                      Forgot password?
                    </button>
                  ) : null}
                </div>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-subtle"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      mode === 'signup' ? 'Create a strong password (12+ chars)' : 'Enter password'
                    }
                    className="h-10 w-full rounded-lg border border-line bg-canvas pr-10 pl-9 text-sm text-ink placeholder:text-ink-subtle focus:border-ember"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-ink-subtle hover:text-ink"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
            ) : null}

            {mode === 'signup' ? (
              <>
                <div className="space-y-1.5">
                  <label
                    htmlFor="auth-confirm-password"
                    className="block text-xs font-medium text-ink-muted"
                  >
                    Confirm password
                  </label>
                  <div className="relative">
                    <Lock
                      className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-subtle"
                      aria-hidden="true"
                    />
                    <input
                      id="auth-confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your password"
                      className="h-10 w-full rounded-lg border border-line bg-canvas pr-10 pl-9 text-sm text-ink placeholder:text-ink-subtle focus:border-ember"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-ink-subtle hover:text-ink"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                <ul
                  aria-label="Password requirements"
                  className="grid grid-cols-1 gap-1 rounded-lg border border-line bg-canvas px-3 py-2.5 text-[11px] sm:grid-cols-2"
                >
                  {passwordRules.map((rule) => (
                    <li
                      key={rule.id}
                      className={`flex items-center gap-1.5 ${
                        rule.met ? 'font-semibold text-[#065f46]' : 'text-ink-subtle'
                      }`}
                    >
                      <Check
                        className={`h-3 w-3 shrink-0 ${rule.met ? 'text-live' : 'text-line-navy'}`}
                        aria-hidden="true"
                      />
                      <span>{rule.label}</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}

            {mode === 'login' ? (
              <label className="flex cursor-pointer items-center gap-2 text-xs text-ink-muted select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-4 w-4 rounded border-line text-ember accent-ember"
                />
                <span>Keep me signed in on this device (30 days)</span>
              </label>
            ) : null}

            {error ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-danger/35 bg-danger-muted px-3 py-2.5 text-xs text-danger"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            ) : null}

            {notice ? (
              <div
                role="status"
                className="rounded-lg bg-live-muted px-3 py-2.5 text-xs font-medium text-[#065f46]"
              >
                {notice}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={submitting}
              className="h-10 w-full rounded-lg bg-ember text-sm font-semibold text-white transition duration-120 hover:bg-ember-dark disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting
                ? mode === 'login'
                  ? 'Signing in…'
                  : mode === 'signup'
                    ? 'Creating account…'
                    : 'Checking…'
                : mode === 'login'
                  ? 'Log in'
                  : mode === 'signup'
                    ? 'Create fan account'
                    : 'Request reset link'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
