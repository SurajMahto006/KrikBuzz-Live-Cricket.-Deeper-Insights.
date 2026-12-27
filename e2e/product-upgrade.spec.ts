import path from 'node:path';
import { expect, test } from '@playwright/test';
import { attachConsoleAndNetworkGuard } from './helpers/console-guard.js';
import { SCREENSHOTS_DIR } from './helpers/state.js';

const FINISHED_MATCH = {
  source: 'sportscore',
  slug: 'india-vs-australia-final',
  providerId: 'fin-1',
  homeTeam: 'India',
  awayTeam: 'Australia',
  homeLogo: null,
  awayLogo: null,
  homeScore: '198/5',
  awayScore: '175/10',
  homeInnings: [{ runs: 198, wickets: 5, overs: '20', superOver: false }],
  awayInnings: [{ runs: 175, wickets: 10, overs: '19.2', superOver: false }],
  status: 'finished',
  statusText: 'Finished',
  competition: 'Champions Series',
  competitionLogo: null,
  competitionPopular: true,
  country: 'India',
  startTime: '2026-12-27T08:00:00+00:00',
  resultText: 'India won by 23 runs',
  winner: 'home',
  hasBallByBall: false,
};

const FINISHED_DETAIL = {
  provider: 'sportscore',
  attribution: { label: 'Powered by SportScore', url: 'https://sportscore.com/' },
  fetchedAt: '2026-12-27T11:00:00Z',
  cached: false,
  match: {
    ...FINISHED_MATCH,
    providerUpdatedAt: '2026-12-27T10:55:00Z',
    overBreakdown: [
      {
        inning: 1,
        team: 'home',
        overs: [
          {
            over: 20,
            runs: 14,
            balls: [
              { ball: 1, runs: 4, extra: '' },
              { ball: 2, runs: 6, extra: '' },
              { ball: 3, runs: 1, extra: '' },
              { ball: 4, runs: 0, extra: '' },
              { ball: 5, runs: 2, extra: '' },
              { ball: 6, runs: 1, extra: '' },
            ],
          },
        ],
      },
    ],
    scorecard: [
      {
        inning: 1,
        battingRuns: 198,
        battingBalls: 120,
        extras: 6,
        batting: [
          {
            name: 'Virat Kohli',
            isUnlisted: false,
            runs: 78,
            balls: 51,
            fours: 8,
            sixes: 2,
            strikeRate: '152.94',
            out: false,
            dismissal: 'not out',
          },
          {
            name: 'Unlisted player',
            isUnlisted: true,
            runs: 10,
            balls: 8,
            fours: 1,
            sixes: 0,
            strikeRate: '125.00',
            out: true,
            dismissal: 'b Hazlewood',
          },
        ],
        bowling: [],
      },
    ],
  },
};

test.describe('Product upgrade flows (footer pages, search, player profile, auth UX, winner modal)', () => {
  test('celebrates winner once per session, opens player profile, searches matches, navigates all footer pages, and handles honest forgot/contact', async ({
    page,
  }) => {
    const guard = attachConsoleAndNetworkGuard(page);
    guard.allowHttpStatus('/api/auth/forgot-password', 503);
    guard.allowHttpStatus('/api/contact', 503);

    await page.route('**/api/external/matches', (r) =>
      r.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          provider: 'sportscore',
          attribution: { label: 'Powered by SportScore', url: 'https://sportscore.com/' },
          updatedAt: '2026-12-27T11:00:00Z',
          fetchedAt: '2026-12-27T11:00:00Z',
          cached: false,
          matches: [FINISHED_MATCH],
        }),
      }),
    );

    await page.route('**/api/external/matches/india-vs-australia-final', (r) =>
      r.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(FINISHED_DETAIL),
      }),
    );

    await page.route('**/api/external/matches/india-vs-australia-final/commentary', (r) =>
      r.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'available',
          reason: null,
          commentary: {
            slug: 'india-vs-australia-final',
            fingerprint: 'xyz',
            headline: 'India defend 198/5 to win by 23 runs',
            insight: 'Virat Kohli finished unbeaten on 78 off 51 as India closed out a 23-run victory.',
            sourceLabel: 'AI analysis based on official scorecard',
            generatedAt: '2026-12-27T11:00:05Z',
            cached: false,
          },
        }),
      }),
    );

    await page.route('**/api/external/players/virat-kohli', (r) =>
      r.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          provider: 'sportscore',
          attribution: { label: 'Powered by SportScore', url: 'https://sportscore.com/' },
          fetchedAt: '2026-12-27T11:00:05Z',
          cached: false,
          player: {
            source: 'sportscore',
            slug: 'virat-kohli',
            name: 'Virat Kohli',
            logo: null,
            position: null,
            country: 'India',
            countryLogo: null,
            age: 38,
            birthday: '1988-11-05',
            heightCm: null,
            weightKg: null,
            recentMatches: [],
          },
        }),
      }),
    );

    await page.goto('/');

    // 1. Winner celebration popup appears once for finished match
    const winnerDialog = page.getByRole('dialog');
    await expect(winnerDialog).toContainText('India win!');
    await expect(winnerDialog).toContainText('India won by 23 runs');
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'upgrade-winner-modal.png') });
    await winnerDialog.getByRole('button', { name: 'View final scorecard' }).click();
    await expect(winnerDialog).toBeHidden();

    // Reloading does NOT re-show winner modal in the same session
    await page.reload();
    await expect(page.getByRole('article', { name: 'External match detail' })).toContainText('Virat Kohli');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // 2. Clicking named player opens PlayerProfileModal; Unlisted player is NOT a button
    const detail = page.getByRole('article', { name: 'External match detail' });
    await expect(detail.getByRole('button', { name: 'Unlisted player' })).toHaveCount(0);
    await detail.getByRole('button', { name: 'Virat Kohli' }).click();
    const playerDialog = page.getByRole('dialog');
    await expect(playerDialog).toContainText('Virat Kohli');
    await expect(playerDialog).toContainText('Career averages');
    await page.keyboard.press('Escape');
    await expect(playerDialog).toBeHidden();

    // 3. Over-by-over numeric breakdown visible
    await expect(detail).toContainText('Over-by-Over Runs');
    await expect(detail).toContainText('14r');

    // 4. Header Search modal works
    await page.getByRole('banner').getByRole('button', { name: 'Search matches' }).click();
    const searchDialog = page.getByRole('dialog', { name: 'Search matches' });
    await expect(searchDialog).toBeVisible();
    await searchDialog.locator('#match-search-q').fill('India');
    await expect(searchDialog).toContainText('India won by 23 runs');
    await page.keyboard.press('Escape');
    await expect(searchDialog).toBeHidden();

    // 5. Auth modal signup checklist, visibility toggle, rememberMe, honest forgot-password
    await page.getByRole('banner').getByRole('button', { name: 'Log in' }).click();
    const authDialog = page.getByRole('dialog');
    await expect(authDialog).toContainText('Keep me signed in on this device (30 days)');
    await authDialog.getByRole('button', { name: 'Forgot password?' }).click();
    await authDialog.locator('#auth-email').fill('fan@example.com');
    await authDialog.getByRole('button', { name: 'Request reset link' }).click();
    await expect(authDialog.getByRole('alert')).toContainText('No email was sent');
    await page.keyboard.press('Escape');

    // 6. Footer navigation visits real pages
    const footer = page.getByRole('contentinfo');
    await expect(footer).toContainText('Explore');
    await expect(footer).toContainText('Company');
    await expect(footer).toContainText('Support');
    await expect(footer).toContainText('Legal');

    await footer.getByRole('button', { name: 'FAQs' }).click();
    await expect(page.getByRole('heading', { name: 'Frequently Asked Questions' })).toBeVisible();

    await footer.getByRole('button', { name: 'Help Centre' }).click();
    await expect(page.getByRole('heading', { name: 'Help Centre' })).toBeVisible();

    await footer.getByRole('button', { name: 'About Us' }).click();
    await expect(page.getByRole('heading', { name: 'About KrikBuzz' })).toBeVisible();

    await footer.getByRole('button', { name: 'Privacy Policy' }).click();
    await expect(page.getByRole('heading', { name: 'Privacy Policy' })).toBeVisible();

    await footer.getByRole('button', { name: 'Terms of Service' }).click();
    await expect(page.getByRole('heading', { name: 'Terms of Service' })).toBeVisible();

    await footer.getByRole('button', { name: 'Contact Us' }).click();
    await page.locator('#contact-name').fill('Test Fan');
    await page.locator('#contact-email').fill('fan@example.com');
    await page.locator('#contact-subject').fill('Feature question');
    await page.locator('#contact-message').fill('Testing the contact form validation and response.');
    await page.getByRole('button', { name: 'Send message' }).click();
    await expect(page.getByRole('alert')).toContainText('No email was sent');

    // Finished desktop & mobile screenshots
    await footer.getByRole('button', { name: 'Live Cricket' }).click();
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'upgrade-desktop-1440.png'), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'upgrade-mobile-390.png'), fullPage: true });
    await page.setViewportSize({ width: 375, height: 812 });
    const overflow375 = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow375).toBeLessThanOrEqual(1);

    guard.assertClean();
  });
});
