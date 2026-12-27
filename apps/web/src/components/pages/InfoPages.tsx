import { ContactRequestSchema } from '@krikbuzz/shared';
import { AlertCircle, CheckCircle2, HelpCircle, Info, Mail, ShieldCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ApiError, submitContactApi } from '../../services/api';
import { SportScoreAttribution } from '../external/SportScoreAttribution';

function PageHeader({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-xl border border-line bg-surface p-5 sm:p-6">
      <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-ember">{eyebrow}</p>
      <h1 className="mt-1 font-display text-2xl font-bold tracking-[-0.02em] text-ink sm:text-3xl">
        {title}
      </h1>
      <p className="mt-1.5 max-w-2xl text-sm text-ink-muted">{description}</p>
    </div>
  );
}

export function HelpCentrePage() {
  const topics = [
    {
      title: 'Following live matches',
      body: 'Open Live Cricket from the navigation bar to view current fixtures, innings scores, and scorecards. Live lists update automatically every minute and selected scorecards refresh every 45 seconds.',
    },
    {
      title: 'Exploring previous matches',
      body: 'Use the Search icon in the top bar or open Previous Matches from the footer to filter matches by team, date, competition, or status.',
    },
    {
      title: 'Using AI match analysis',
      body: 'Real match cards show concise scorecard-based AI insights when scoring is underway. Inside Match Centre, you can also explore over-by-over recaps, innings summaries, and Ask the Match.',
    },
    {
      title: 'Creating an account',
      body: 'Choose Sign up from the header, provide your display name and email, and create a strong password (12+ characters with uppercase, lowercase, number, and special character).',
    },
    {
      title: 'Updating your profile',
      body: 'Once signed in, click your initials avatar in the top-right corner and select Your profile to update your display name or sign out.',
    },
    {
      title: 'Resetting a password',
      body: 'Automated password reset emails require an email delivery service to be configured by the administrator. Use Forgot password on the sign-in dialog to check availability.',
    },
  ];

  return (
    <section className="mx-auto max-w-4xl space-y-5">
      <PageHeader
        eyebrow="Support"
        title="Help Centre"
        description="Quick guides for following live cricket, exploring scores, and managing your KrikBuzz account."
      />
      <div className="grid gap-4 sm:grid-cols-2">
        {topics.map((topic) => (
          <article key={topic.title} className="rounded-xl border border-line bg-surface p-5">
            <div className="flex items-center gap-2">
              <HelpCircle className="h-4 w-4 shrink-0 text-ember" aria-hidden="true" />
              <h2 className="font-display text-base font-bold text-ink">{topic.title}</h2>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-ink-muted">{topic.body}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

export function FaqsPage() {
  const items = [
    {
      q: 'How often do live scores update?',
      a: 'The Live Cricket match list refreshes automatically every 60 seconds, and the selected match scorecard refreshes every 45 seconds while the page is open. You can also select Refresh manually.',
    },
    {
      q: 'Where do live cricket scores come from?',
      a: 'Live fixtures, innings scores, scorecards, and available player details come from SportScore. The Match Centre simulation uses internal synthetic data clearly marked with a Simulation badge.',
    },
    {
      q: 'How does AI commentary work?',
      a: 'AI insights are generated strictly from verified scorecard data (or recorded simulation balls in Match Centre). KrikBuzz never invents shots, player names, or ball-by-ball events.',
    },
    {
      q: 'Why can I only see today’s fixtures in Search?',
      a: 'The current public SportScore feed returns today’s fixtures and does not provide a multi-date historical archive endpoint. KrikBuzz only displays matches actually returned by the provider.',
    },
    {
      q: 'How are account passwords protected?',
      a: 'Passwords require at least 12 characters with mixed case, numbers, and symbols, and are hashed with bcrypt before storage. Plaintext passwords are never stored or returned.',
    },
    {
      q: 'Can I upload a profile picture?',
      a: 'Not yet. Persistent cloud object storage (such as S3, Cloudflare R2, or Cloudinary) is not configured yet, so KrikBuzz shows your initials avatar instead of using temporary local storage.',
    },
  ];

  return (
    <section className="mx-auto max-w-4xl space-y-5">
      <PageHeader
        eyebrow="Support"
        title="Frequently Asked Questions"
        description="Straight answers about live score updates, data sources, AI analysis, and account security."
      />
      <div className="space-y-3">
        {items.map((item) => (
          <details
            key={item.q}
            className="group rounded-xl border border-line bg-surface px-5 py-4 open:border-line-navy"
          >
            <summary className="cursor-pointer list-none font-display text-sm font-bold text-ink">
              {item.q}
            </summary>
            <p className="mt-2 text-xs leading-relaxed text-ink-muted">{item.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

export function AboutPage() {
  return (
    <section className="mx-auto max-w-4xl space-y-5">
      <PageHeader
        eyebrow="Company"
        title="About KrikBuzz"
        description="Live Cricket. Deeper Insights. A focused match-centre product built for real-time cricket coverage and grounded AI analysis."
      />

      <div className="grid gap-4 md:grid-cols-2">
        <article className="space-y-2 rounded-xl border border-line bg-surface p-5">
          <div className="flex items-center gap-2">
            <Info className="h-4 w-4 text-ember" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-ink">What we focus on</h2>
          </div>
          <p className="text-xs leading-relaxed text-ink-muted">
            KrikBuzz separates real live cricket scores from interactive match simulation so fans
            always know what they are viewing. Real matches display official innings scores,
            scorecards, and concise scorecard-based AI insights powered by SportScore data.
          </p>
        </article>

        <article className="space-y-2 rounded-xl border border-line bg-surface p-5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-live" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-ink">Match intelligence</h2>
          </div>
          <p className="text-xs leading-relaxed text-ink-muted">
            Our interactive Match Centre lets fans explore live simulated updates, over-by-over
            predictions, leaderboard rankings, moderated fan chat, Ask the Match, and automated
            innings recaps built only from recorded match data.
          </p>
        </article>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-canvas px-5 py-4 text-xs text-ink-muted">
        <span>Real cricket fixtures and scorecards are supplied by SportScore.</span>
        <SportScoreAttribution compact />
      </div>
    </section>
  );
}

export function ContactPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    const parsed = ContactRequestSchema.safeParse({ name, email, subject, message });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Please check your message details.');
      return;
    }

    setSubmitting(true);
    try {
      await submitContactApi(parsed.data);
      setNotice('Your message has been sent.');
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
    } catch (err) {
      if (err instanceof ApiError && err.status === 503) {
        setError(
          'Message delivery is not configured yet on this server. No email was sent. Connect an email provider (SMTP or Resend) to enable contact form delivery.',
        );
      } else if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("We couldn't submit your message right now. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="mx-auto max-w-2xl space-y-5">
      <PageHeader
        eyebrow="Company"
        title="Contact Us"
        description="Send feedback or report an issue with KrikBuzz."
      />

      <div className="rounded-xl border border-line bg-surface p-5 sm:p-6">
        <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-warning/35 bg-warning-muted px-3.5 py-2.5 text-xs text-warning">
          <Mail className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Email delivery is not configured in this environment yet. Form inputs are validated on
            the server and rate-limited, and will deliver once an email provider is connected.
          </span>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="contact-name" className="block text-xs font-semibold text-ink-muted">
                Name
              </label>
              <input
                id="contact-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink focus:border-ember"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="contact-email" className="block text-xs font-semibold text-ink-muted">
                Email
              </label>
              <input
                id="contact-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink focus:border-ember"
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="contact-subject" className="block text-xs font-semibold text-ink-muted">
              Subject
            </label>
            <input
              id="contact-subject"
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="How can we help?"
              className="h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink focus:border-ember"
              required
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="contact-message" className="block text-xs font-semibold text-ink-muted">
              Message
            </label>
            <textarea
              id="contact-message"
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Share details about your question or feedback…"
              className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink focus:border-ember"
              required
            />
          </div>

          {error ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger-muted px-3 py-2.5 text-xs text-danger"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          ) : null}

          {notice ? (
            <div
              role="status"
              className="flex items-center gap-2 rounded-lg bg-live-muted px-3 py-2.5 text-xs font-semibold text-[#065f46]"
            >
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{notice}</span>
            </div>
          ) : null}

          <button
            type="submit"
            disabled={submitting}
            className="h-10 rounded-lg bg-ember px-5 text-xs font-semibold text-white transition hover:bg-ember-dark disabled:opacity-50"
          >
            {submitting ? 'Submitting…' : 'Send message'}
          </button>
        </form>
      </div>
    </section>
  );
}

export function PrivacyPolicyPage() {
  return (
    <section className="mx-auto max-w-3xl space-y-5">
      <PageHeader
        eyebrow="Legal"
        title="Privacy Policy"
        description="How KrikBuzz handles account data, match data sources, and AI requests."
      />
      <article className="space-y-4 rounded-xl border border-line bg-surface p-5 text-xs leading-relaxed text-ink-muted sm:p-6">
        <div>
          <h2 className="font-display text-base font-bold text-ink">Account information</h2>
          <p className="mt-1">
            When you create an account, KrikBuzz stores your display name, email address, role
            (`fan` or `admin`), and a bcrypt-hashed password in PostgreSQL. Plaintext passwords are
            never stored or returned. Authentication tokens are stored in your browser’s
            `sessionStorage` by default, or `localStorage` if you choose “Keep me signed in”.
          </p>
        </div>
        <div>
          <h2 className="font-display text-base font-bold text-ink">User-generated content</h2>
          <p className="mt-1">
            Predictions and approved fan chat messages posted in the Match Centre simulation are
            stored in PostgreSQL. Public responses display your display name only — never your
            email address or account credentials.
          </p>
        </div>
        <div>
          <h2 className="font-display text-base font-bold text-ink">AI processing</h2>
          <p className="mt-1">
            Submitted chat messages, match questions, and public scorecard snapshots may be sent
            server-side to Google Gemini for moderation, Q&amp;A, or concise match analysis. API keys,
            passwords, tokens, and email addresses are never sent to AI providers.
          </p>
        </div>
        <div>
          <h2 className="font-display text-base font-bold text-ink">External match data</h2>
          <p className="mt-1">
            Live cricket scores and scorecards displayed in Live Cricket are retrieved server-side
            from SportScore and cached briefly to reduce upstream requests.
          </p>
        </div>
      </article>
    </section>
  );
}

export function TermsPage() {
  return (
    <section className="mx-auto max-w-3xl space-y-5">
      <PageHeader
        eyebrow="Legal"
        title="Terms of Service"
        description="Plain-language terms for using KrikBuzz."
      />
      <article className="space-y-4 rounded-xl border border-line bg-surface p-5 text-xs leading-relaxed text-ink-muted sm:p-6">
        <div>
          <h2 className="font-display text-base font-bold text-ink">Scores and simulations</h2>
          <p className="mt-1">
            Live Cricket displays third-party match data from SportScore as provided, without
            warranty of uninterrupted availability or accuracy. The Match Centre displays clearly
            labeled simulated match data for interactive predictions, chat, and AI demonstrations.
          </p>
        </div>
        <div>
          <h2 className="font-display text-base font-bold text-ink">Community conduct</h2>
          <p className="mt-1">
            Fan chat messages must be respectful. Messages are screened automatically before being
            posted and are limited to 5 messages per user every 10 seconds. Abusive content is
            rejected.
          </p>
        </div>
        <div>
          <h2 className="font-display text-base font-bold text-ink">AI-generated content</h2>
          <p className="mt-1">
            Match insights, recaps, and Ask the Match answers are generated automatically from
            available match data and are labeled clearly. Always rely on the official scorecard for
            authoritative match results.
          </p>
        </div>
      </article>
    </section>
  );
}
