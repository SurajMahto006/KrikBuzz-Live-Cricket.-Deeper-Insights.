import { ASK_QUESTION_MAX_LENGTH, ASK_QUESTION_MIN_LENGTH } from '@krikbuzz/shared';
import { AlertTriangle, ArrowUpRight, Send, Sparkles } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ApiError, askMatchQuestion } from '../../services/api';

interface AskMatchPanelProps {
  matchId: string;
  embedded?: boolean;
}

interface QaItem {
  id: string;
  question: string;
  answer: string;
}

const SUGGESTED_QUESTIONS = [
  'What is the current score and run rate?',
  'How many boundaries have been hit so far?',
  'Who leads the prediction leaderboard?',
];

export function AskMatchPanel({ matchId, embedded = false }: AskMatchPanelProps) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [pendingQuestion, setPendingQuestion] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<QaItem[]>([]);

  async function submitQuestion(rawQuestion: string) {
    setError(null);
    const trimmed = rawQuestion.trim();
    if (trimmed.length < ASK_QUESTION_MIN_LENGTH) {
      setError(`Question must be at least ${ASK_QUESTION_MIN_LENGTH} characters.`);
      return;
    }
    if (trimmed.length > ASK_QUESTION_MAX_LENGTH) {
      setError(`Question must be at most ${ASK_QUESTION_MAX_LENGTH} characters.`);
      return;
    }

    setLoading(true);
    setPendingQuestion(trimmed);
    try {
      const result = await askMatchQuestion(matchId, trimmed);
      setHistory((prev) => [
        { id: `${Date.now()}-${prev.length}`, question: trimmed, answer: result.answer },
        ...prev,
      ]);
      setQuestion('');
    } catch (err) {
      if (err instanceof ApiError && err.status === 503) {
        setError('Match Q&A is temporarily unavailable. Please try again shortly.');
      } else if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Couldn't load an answer right now. Please try again.");
      }
    } finally {
      setLoading(false);
      setPendingQuestion(null);
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void submitQuestion(question);
  }

  return (
    <section
      aria-label="Ask the Match AI assistant"
      className={
        embedded
          ? 'flex flex-col gap-4'
          : 'overflow-hidden rounded-xl border border-line bg-surface'
      }
    >
      {!embedded ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-canvas px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-ember-muted text-ember"
              aria-hidden="true"
            >
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold leading-none tracking-[-0.01em] text-ink">
                Ask the Match
              </h2>
              <p className="mt-1 text-xs text-ink-subtle">
                Answers from recorded match details
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-live-muted px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#065f46]">
            <span className="h-1.5 w-1.5 rounded-full bg-live" aria-hidden="true" />
            Grounded
          </span>
        </div>
      ) : null}

      <div className={embedded ? 'flex flex-col gap-4' : 'space-y-4 p-4 sm:p-5'}>
        <form onSubmit={handleSubmit} className="space-y-2.5">
          <div className="flex flex-col gap-2 sm:flex-row">
            <label htmlFor={embedded ? 'ask-drawer-input' : 'ask-inline-input'} className="sr-only">
              Ask a question about this match
            </label>
            <input
              id={embedded ? 'ask-drawer-input' : 'ask-inline-input'}
              type="text"
              maxLength={ASK_QUESTION_MAX_LENGTH}
              value={question}
              onChange={(e) => {
                setQuestion(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Ask about score, boundaries, or leaders…"
              className="h-11 w-full rounded-lg border border-line bg-canvas px-3.5 text-sm text-ink placeholder:text-ink-subtle focus:border-ember sm:flex-1"
            />
            <button
              type="submit"
              disabled={loading || question.trim().length < ASK_QUESTION_MIN_LENGTH}
              className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-ember px-5 text-xs font-semibold text-white transition duration-120 hover:bg-ember-dark disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              {loading ? 'Analyzing…' : 'Ask AI'}
            </button>
          </div>

          <div className="flex flex-col gap-1.5">
            {SUGGESTED_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={loading}
                onClick={() => {
                  setQuestion(q);
                  void submitQuestion(q);
                }}
                className="flex w-full items-center justify-between gap-2 rounded-lg border border-line bg-surface-elevated px-3 py-2 text-left text-xs font-medium text-ink transition duration-120 hover:border-ember/50 hover:bg-[#fff7ed] hover:text-ember-soft disabled:opacity-50"
              >
                <span>{q}</span>
                <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-ink-subtle" aria-hidden="true" />
              </button>
            ))}
          </div>
        </form>

        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-warning/35 bg-warning-muted px-3.5 py-2.5 text-xs font-medium text-warning"
          >
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        ) : null}

        {loading && pendingQuestion ? (
          <div className="space-y-2.5 rounded-xl border border-line bg-canvas p-3.5">
            <div className="ml-auto w-fit max-w-[85%] rounded-lg bg-ember-muted px-3 py-2 text-xs font-medium text-ember-soft">
              {pendingQuestion}
            </div>
            <div className="flex items-center gap-2.5 rounded-lg border border-line bg-surface px-3.5 py-2.5 text-xs text-ink-muted">
              <span className="flex gap-1" aria-hidden="true">
                <span className="h-1.5 w-1.5 rounded-full bg-ember animate-pulse motion-reduce:animate-none" />
                <span className="h-1.5 w-1.5 rounded-full bg-ember animate-pulse [animation-delay:150ms] motion-reduce:animate-none" />
                <span className="h-1.5 w-1.5 rounded-full bg-ember animate-pulse [animation-delay:300ms] motion-reduce:animate-none" />
              </span>
              <span>Checking match details…</span>
            </div>
          </div>
        ) : null}

        {history.length > 0 ? (
          <ul className="space-y-3 border-t border-line pt-3">
            {history.map((item) => (
              <li
                key={item.id}
                className="space-y-2.5 rounded-xl border border-line bg-canvas p-3.5"
              >
                <div className="ml-auto w-fit max-w-[88%] rounded-lg bg-ember-muted px-3 py-2 text-xs font-semibold text-ember-soft">
                  {item.question}
                </div>
                <div className="flex gap-2.5">
                  <div
                    className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-ember text-white"
                    aria-hidden="true"
                  >
                    <Sparkles className="h-3 w-3" />
                  </div>
                  <div className="min-w-0 flex-1 rounded-lg border border-line border-l-2 border-l-ember bg-surface px-3.5 py-2.5">
                    <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-ember-soft">
                      KrikBuzz Analyst
                    </span>
                    <p className="text-sm leading-relaxed text-ink">{item.answer}</p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  );
}
