import { SportScoreAttribution } from '../external/SportScoreAttribution';
import { BrandMark } from '../ui/BrandMark';
import type { AppPage } from './TopNav';

interface FooterProps {
  showSportScoreAttribution?: boolean;
  onNavigate: (page: AppPage) => void;
}

const FOOTER_GROUPS: Array<{
  heading: string;
  links: Array<{ label: string; page: AppPage }>;
}> = [
  {
    heading: 'Explore',
    links: [
      { label: 'Live Cricket', page: 'live-cricket' },
      { label: 'Match Centre', page: 'match-centre' },
      { label: 'Previous Matches', page: 'previous-matches' },
    ],
  },
  {
    heading: 'Company',
    links: [
      { label: 'About Us', page: 'about' },
      { label: 'Contact Us', page: 'contact' },
    ],
  },
  {
    heading: 'Support',
    links: [
      { label: 'Help Centre', page: 'help' },
      { label: 'FAQs', page: 'faqs' },
    ],
  },
  {
    heading: 'Legal',
    links: [
      { label: 'Privacy Policy', page: 'privacy' },
      { label: 'Terms of Service', page: 'terms' },
    ],
  },
];

export function Footer({ showSportScoreAttribution = false, onNavigate }: FooterProps) {
  return (
    <footer className="mt-10 border-t border-line bg-surface">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-4">
            <button
              type="button"
              onClick={() => onNavigate('live-cricket')}
              className="inline-flex items-center rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-ember"
              aria-label="KrikBuzz home"
            >
              <BrandMark variant="horizontal" size="sm" />
            </button>
            <p className="max-w-xs text-xs leading-relaxed text-ink-muted">
              Live cricket scores, scorecards, grounded AI match analysis, and an interactive match
              simulation for predictions and moderated fan chat.
            </p>
            {showSportScoreAttribution ? <SportScoreAttribution compact /> : null}
          </div>

          <div className="grid grid-cols-2 gap-6 sm:grid-cols-4 lg:col-span-8">
            {FOOTER_GROUPS.map((group) => (
              <div key={group.heading} className="space-y-2.5">
                <h2 className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink">
                  {group.heading}
                </h2>
                <ul className="space-y-1.5">
                  {group.links.map((link) => (
                    <li key={link.page}>
                      <button
                        type="button"
                        onClick={() => onNavigate(link.page)}
                        className="text-left text-xs font-medium text-ink-muted transition hover:text-ember"
                      >
                        {link.label}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-8 flex flex-col gap-2 border-t border-line pt-5 text-xs text-ink-subtle sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} KrikBuzz. All rights reserved.</p>
          <p>Live Cricket. Deeper Insights.</p>
        </div>
      </div>
    </footer>
  );
}
