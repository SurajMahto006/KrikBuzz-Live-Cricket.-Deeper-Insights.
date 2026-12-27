import { UpdateProfileRequestSchema } from '@krikbuzz/shared';
import { AlertCircle, CheckCircle2, LogOut, Shield, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../../context/AuthContext';
import { ApiError } from '../../services/api';
import { getUserInitials } from './AccountMenu';

interface ProfileModalProps {
  open: boolean;
  onClose: () => void;
  onLogout: () => void;
}

export function ProfileModal({ open, onClose, onLogout }: ProfileModalProps) {
  const { user, updateProfileName, handleAuthError } = useAuth();
  const [name, setName] = useState(user?.name ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (open) {
      setName(user?.name ?? '');
      setError(null);
      setSavedNotice(false);
    }
    // Reset form only when the modal opens or switches user, not immediately after saving.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, user?.id]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !user) return null;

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
      if (handleAuthError(err)) {
        onClose();
        return;
      }
      if (err instanceof ApiError && err.status >= 400 && err.status < 500) {
        setError(err.message);
      } else {
        setError("We couldn't update your profile. Try again.");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/35 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line bg-canvas px-6 py-4">
          <div>
            <h2
              id="profile-modal-title"
              className="font-display text-xl font-bold tracking-[-0.01em] text-ink"
            >
              Your profile
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">Manage your display name and account.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile"
            className="rounded-lg border border-transparent p-1.5 text-ink-subtle transition hover:border-line hover:bg-surface hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          <div className="flex items-center gap-4">
            <span
              aria-hidden="true"
              className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-ember-muted font-display text-lg font-extrabold text-ember-soft"
            >
              {getUserInitials(user.name)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-bold text-ink">{user.name}</p>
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

          <p className="rounded-lg border border-line bg-surface-elevated px-3 py-2 text-xs text-ink-muted">
            Profile photos aren&apos;t available yet. Your initials avatar is shown across KrikBuzz.
          </p>

          <form onSubmit={(e) => void handleSave(e)} className="space-y-3" noValidate>
            <div className="space-y-1.5">
              <label htmlFor="profile-name" className="block text-xs font-semibold text-ink-muted">
                Display name
              </label>
              <input
                id="profile-name"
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

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onLogout();
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-semibold text-danger transition hover:border-danger/35 hover:bg-danger-muted"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Log out
              </button>

              <button
                type="submit"
                disabled={saving || name.trim() === user.name}
                className="h-9 rounded-lg bg-ember px-4 text-xs font-semibold text-white transition duration-120 hover:bg-ember-dark disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
