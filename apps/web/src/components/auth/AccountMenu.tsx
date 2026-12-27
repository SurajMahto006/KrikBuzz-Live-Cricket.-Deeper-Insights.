import type { PublicUser } from '@krikbuzz/shared';
import { LogOut, Shield, User } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface AccountMenuProps {
  user: PublicUser;
  onOpenProfile: () => void;
  onLogout: () => void;
}

export function getUserInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase();
}

export function AccountMenu({ user, onOpenProfile, onLogout }: AccountMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const initials = getUserInitials(user.name);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account menu for ${user.name}`}
        className="inline-flex h-9 items-center gap-2 rounded-full border border-line bg-surface p-0.5 pr-1 transition duration-120 hover:border-line-navy sm:pr-2.5"
      >
        <span
          aria-hidden="true"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ember-muted font-display text-xs font-bold text-ember-soft"
        >
          {initials}
        </span>
        <span className="hidden max-w-[110px] truncate text-xs font-semibold text-ink sm:inline">
          {user.name}
        </span>
      </button>

      {open ? (
        <div
          role="menu"
          aria-label="Account options"
          className="absolute right-0 z-40 mt-2 w-64 overflow-hidden rounded-xl border border-line bg-surface shadow-lg"
        >
          <div className="flex items-center gap-3 border-b border-line bg-canvas px-4 py-3">
            <span
              aria-hidden="true"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ember-muted font-display text-sm font-bold text-ember-soft"
            >
              {initials}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink">{user.name}</p>
              <p className="truncate text-xs text-ink-subtle">{user.email}</p>
              <span
                className={`mt-1 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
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

          <div className="p-1.5">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onOpenProfile();
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-ink transition hover:bg-surface-elevated"
            >
              <User className="h-3.5 w-3.5 text-ink-subtle" aria-hidden="true" />
              Your profile
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onLogout();
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-danger transition hover:bg-danger-muted"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              Log out
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
