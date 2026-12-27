import { CHAT_MESSAGE_MAX_LENGTH, type ChatMessageDto } from '@krikbuzz/shared';
import { AlertCircle, MessagesSquare, Send, ShieldCheck } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useAuth } from '../../context/AuthContext';
import { ApiError, sendChatMessage } from '../../services/api';

interface ChatPanelProps {
  matchId: string;
  messages: ChatMessageDto[];
  onMessageConfirmed: (message: ChatMessageDto) => void;
  onRequireLogin: () => void;
}

const QUICK_REACTIONS = [
  'What a shot!',
  'Massive over coming up',
  'Brilliant bowling',
  'Close finish ahead!',
];

const AVATAR_TONES = [
  'bg-ember-muted text-ember-soft',
  'bg-live-muted text-[#065f46]',
  'bg-surface-elevated text-ink-muted',
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'F';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase();
}

export function ChatPanel({
  matchId,
  messages,
  onMessageConfirmed,
  onRequireLogin,
}: ChatPanelProps) {
  const { user, token, isFan, isAdmin, handleAuthError } = useAuth();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (messages.length > 0) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [messages.length]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    if (!token) {
      onRequireLogin();
      return;
    }

    const trimmed = text.trim();
    if (!trimmed) {
      setError('Message cannot be empty.');
      return;
    }
    if (trimmed.length > CHAT_MESSAGE_MAX_LENGTH) {
      setError(`Message must be at most ${CHAT_MESSAGE_MAX_LENGTH} characters.`);
      return;
    }

    setSending(true);
    try {
      const saved = await sendChatMessage(matchId, trimmed, token);
      onMessageConfirmed(saved);
      setText('');
    } catch (err) {
      if (handleAuthError(err)) return;
      if (err instanceof ApiError) {
        if (err.status === 422) {
          setError(`Blocked by moderation: ${err.message}`);
        } else if (err.status === 429) {
          const wait = err.retryAfterSeconds ? ` Wait ${err.retryAfterSeconds}s.` : '';
          setError(`Rate limit reached (max 5 messages per 10s).${wait}`);
        } else if (err.status === 503) {
          setError('Chat moderation is temporarily unavailable. Please try again shortly.');
        } else {
          setError(err.message);
        }
      } else {
        setError("We couldn't send your message. Please try again.");
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <section
      aria-label="Live fan chat"
      className="flex flex-col gap-3.5 rounded-xl border border-line bg-surface p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessagesSquare className="h-4 w-4 text-ember" aria-hidden="true" />
          <h2 className="font-display text-lg font-bold tracking-[-0.01em] text-ink">Fan Chat</h2>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-live-muted px-2.5 py-0.5 text-[11px] font-semibold text-[#065f46]">
          <ShieldCheck className="h-3 w-3" aria-hidden="true" />
          Moderated · 5/10s
        </span>
      </div>

      {messages.length === 0 ? (
        <div className="flex items-center gap-3 rounded-xl border border-dashed border-line-navy bg-canvas px-4 py-4">
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-elevated text-ink-subtle"
            aria-hidden="true"
          >
            <MessagesSquare className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-ink">Start the live thread</p>
            <p className="text-xs text-ink-subtle">
              Approved messages appear here immediately for everyone watching this match.
            </p>
          </div>
        </div>
      ) : (
        <div
          className="flex max-h-[360px] flex-col divide-y divide-line overflow-y-auto rounded-xl border border-line bg-surface"
          aria-live="polite"
          aria-label="Live fan chat messages"
        >
          {messages.map((msg, idx) => (
            <div key={msg.id} className="flex gap-3 px-3.5 py-3 text-xs">
              <span
                aria-hidden="true"
                className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-display text-[11px] font-bold ${AVATAR_TONES[idx % AVATAR_TONES.length]}`}
              >
                {getInitials(msg.displayName)}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-semibold text-ink">{msg.displayName}</span>
                  <time dateTime={msg.createdAt} className="font-mono text-[11px] text-ink-subtle">
                    {new Date(msg.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </time>
                </div>
                <p className="mt-0.5 break-words text-[13px] leading-relaxed text-ink-muted">
                  {msg.text}
                </p>
              </div>
            </div>
          ))}
          <div ref={listEndRef} />
        </div>
      )}

      {!user ? (
        <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-line bg-canvas p-3.5 sm:flex-row sm:items-center">
          <div>
            <p className="text-[13px] font-semibold text-ink">Join the conversation</p>
            <p className="mt-0.5 text-xs text-ink-subtle">
              Sign in as a fan to post live reactions (AI-moderated).
            </p>
          </div>
          <button
            type="button"
            onClick={onRequireLogin}
            className="h-9 shrink-0 rounded-lg bg-ember px-4 text-xs font-semibold text-white transition duration-120 hover:bg-ember-dark"
          >
            Log in to chat
          </button>
        </div>
      ) : isAdmin ? (
        <p className="rounded-lg border border-line bg-canvas px-3 py-2.5 text-xs text-ink-muted">
          Chat posting is restricted to fan accounts.
        </p>
      ) : (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="space-y-2.5 rounded-xl border border-line bg-canvas p-3"
        >
          <div className="flex flex-wrap gap-1.5">
            {QUICK_REACTIONS.map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={sending}
                onClick={() => {
                  setText(chip);
                  setError(null);
                }}
                className="rounded-full border border-line bg-surface px-2.5 py-1 text-[11px] font-medium text-ink-muted transition duration-120 hover:border-ember/50 hover:text-ember-soft disabled:opacity-50"
              >
                {chip}
              </button>
            ))}
          </div>

          <label htmlFor="chat-input" className="sr-only">
            Fan chat message
          </label>
          <textarea
            id="chat-input"
            rows={2}
            maxLength={CHAT_MESSAGE_MAX_LENGTH}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (error) setError(null);
            }}
            placeholder="Drop your take on the match…"
            className="w-full resize-none rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-ember"
          />

          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] tabular-nums text-ink-subtle">
              {text.length}/{CHAT_MESSAGE_MAX_LENGTH}
            </span>
            <button
              type="submit"
              disabled={!isFan || sending || text.trim().length === 0}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-ember px-4 text-xs font-semibold text-white transition duration-120 hover:bg-ember-dark disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              {sending ? 'Moderating…' : 'Send message'}
            </button>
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
        </form>
      )}
    </section>
  );
}
