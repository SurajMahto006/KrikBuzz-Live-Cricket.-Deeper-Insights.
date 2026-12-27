import { UpdateProfileRequestSchema } from '@krikbuzz/shared';
import {
  AlertCircle,
  CheckCircle2,
  ImageOff,
  LogOut,
  Shield,
  User as UserIcon,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../../context/AuthContext';
import { ApiError } from '../../services/api';
import { getUserInitials } from '../auth/AccountMenu';

interface ProfilePageProps {
  onRequireLogin: () => void;
  onLogout: () => void;
}

export function ProfilePage({ onRequireLogin, onLogout }: ProfilePageProps) {
  const { user, updateProfileName, handleAuthError } = useAuth();
  const [name, setName] = useState(user?.name ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setName(user?.name ?? '');
    setError(null);
    setSavedNotice(false);
    // Reset form only when switching authenticated account, not right after saving name.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  if (!user) {
    return (
      <section className="mx-auto max-w-xl rounded-2xl border border-line bg-surface p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-surface-elevated text-ink-subtle">
          <UserIcon className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="mt-4 font-display text-2xl font-bold text-ink">Your profile</h1>
        <p className="mt-1.5 text-xs text-ink-muted">
          Sign in to view your account details and update your display name.
        </p>
        <button
          type="button"
          onClick={onRequireLogin}
          className="mt-5 h-10 rounded-lg bg-ember px-5 text-xs font-semibold text-white transition hover:bg-ember-dark"
        >
          Log in
        </button>
      </section>
    );
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSavedNotice(false);

    const parsed = UpdateProfileRequestSchema.safeParse({ name });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Please enter a valid display name.');
      return;
    }

    setSaving(true);
    try {
      await updateProfileName(parsed.data.name);
      setSavedNotice(true);
    } catch (err) {
      if (handleAuthError(err)) return;
      if (err instanceof ApiError && err.status >= 400 && err.status < 500) {
        setError(err.message);
      } else {
        setError("We couldn't update your profile. Please try again.");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-label="Your profile" className="mx-auto max-w-3xl space-y-5">
      <div className="rounded-xl border border-line bg-surface p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <span
              aria-hidden="true"
              className="inline-flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-ember-muted font-display text-xl font-extrabold text-ember-soft"
            >
              {getUserInitials(user.name)}
            </span>
            <div className="min-w-0">
              <h1 className="truncate font-display text-2xl font-bold text-ink">{user.name}</h1>
              <p className="truncate text-xs text-ink-subtle">{user.email}</p>
              <span
                className={`mt-1.5 inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                  user.role === 'admin'
                    ? 'bg-ember-muted text-ember-soft'
                    : 'bg-live-muted text-[#065f46]'
                }`}
              >
                {user.role === 'admin' ? (
                  <Shield className="h-2.5 w-2.5" aria-hidden="true" />
                ) : null}
                {user.role}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-line bg-surface px-4 text-xs font-semibold text-danger transition hover:border-danger/35 hover:bg-danger-muted"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Log out
          </button>
        </div>
      </div>

      <div className="grid gap-5 md:grid-cols-12">
        <div className="rounded-xl border border-line bg-surface p-5 sm:p-6 md:col-span-7">
          <h2 className="font-display text-lg font-bold text-ink">Account details</h2>
          <p className="mt-1 text-xs text-ink-muted">
            Your display name appears in fan chat and the Match Centre leaderboard.
          </p>

          <form onSubmit={(e) => void handleSave(e)} className="mt-4 space-y-4" noValidate>
            <div className="space-y-1.5">
              <label htmlFor="profile-page-name" className="block text-xs font-semibold text-ink-muted">
                Display name
              </label>
              <input
                id="profile-page-name"
                type="text"
                maxLength={100}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (savedNotice) setSavedNotice(false);
                  if (error) setError(null);
                }}
                className="h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink focus:border-ember"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="profile-page-email" className="block text-xs font-semibold text-ink-muted">
                Registered email
              </label>
              <input
                id="profile-page-email"
                type="email"
                value={user.email}
                readOnly
                className="h-10 w-full cursor-not-allowed rounded-lg border border-line bg-surface-elevated px-3 text-sm text-ink-subtle"
              />
            </div>

            {error ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger-muted px-3 py-2 text-xs text-danger"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            ) : null}

            {savedNotice ? (
              <div
                role="status"
                className="flex items-center gap-2 rounded-lg bg-live-muted px-3 py-2 text-xs font-semibold text-[#065f46]"
              >
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Display name updated.</span>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={saving || name.trim() === user.name}
              className="h-10 rounded-lg bg-ember px-5 text-xs font-semibold text-white transition hover:bg-ember-dark disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </form>
        </div>

        <div className="rounded-xl border border-line bg-surface p-5 sm:p-6 md:col-span-5">
          <div className="flex items-center gap-2">
            <ImageOff className="h-4 w-4 text-ink-subtle" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-ink">Profile photo</h2>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-ink-muted">
            Profile photo uploads aren&apos;t enabled yet because persistent cloud image storage
            (such as S3, Cloudflare R2, or Cloudinary) has not been configured.
          </p>
          <p className="mt-2 text-xs leading-relaxed text-ink-subtle">
            For now, KrikBuzz displays your crisp initials avatar across navigation, chat, and
            your profile.
          </p>
        </div>
      </div>
    </section>
  );
}
