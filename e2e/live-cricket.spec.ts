import path from 'node:path';
import { expect, test } from '@playwright/test';
import { attachConsoleAndNetworkGuard } from './helpers/console-guard.js';
import { SCREENSHOTS_DIR } from './helpers/state.js';

function makeExternalMatch(
  index: number,
  overrides: Record<string, unknown> = {},
) {
  return {
    source: 'sportscore',
    slug: `team-a-${index}-vs-team-b-${index}`,
    providerId: null,
    homeTeam: `Home ${index}`,
    awayTeam: `Away ${index}`,
    homeLogo: null,
    awayLogo: null,
    homeScore: `${120 + index}/3`,
    awayScore: '0/0',
    homeInnings: [{ runs: 120 + index, wickets: 3, overs: '20', superOver: false }],
    awayInnings: [{ runs: 0, wickets: 0, overs: '0', superOver: false }],
    status: 'live',
    statusText: '1st innings (home)',
    competition: 'Domestic Cup',
    competitionLogo: null,
    competitionPopular: false,
    country: 'India',
    startTime: '2026-12-27T03:15:00+00:00',
    resultText: null,
    winner: '',
    hasBallByBall: false,
    ...overrides,
  };
}

const TRIPURA_MATCH = makeExternalMatch(1, {
  slug: 'tripura-vs-bengal',
  homeTeam: 'Tripura',
  awayTeam: 'Bengal',
  homeScore: '199/6',
  homeInnings: [{ runs: 199, wickets: 6, overs: '45', superOver: false }],
  competition: 'Vijay Hazare Trophy',
});

const KERALA_MATCH = makeExternalMatch(2, {
  slug: 'kerala-vs-odisha',
  homeTeam: 'Kerala',
  awayTeam: 'Odisha',
  homeScore: '165/9',
  homeInnings: [{ runs: 165, wickets: 9, overs: '41.2', superOver: false }],
  competition: 'Vijay Hazare Trophy',
});

const MOCK_EXTERNAL_LIST_7_LIVE = {
  provider: 'sportscore',
  attribution: {
    label: 'Powered by SportScore',
    url: 'https://sportscore.com/',
  },
  updatedAt: '2026-12-27T09:50:00+00:00',
  fetchedAt: '2026-12-27T09:51:00+00:00',
  cached: false,
  matches: [
    TRIPURA_MATCH,
    KERALA_MATCH,
    makeExternalMatch(3),
    makeExternalMatch(4),
    makeExternalMatch(5),
    makeExternalMatch(6),
    makeExternalMatch(7),
    makeExternalMatch(8, {
      slug: 'mumbai-vs-delhi-upcoming',
      homeTeam: 'Mumbai',
      awayTeam: 'Delhi',
      homeScore: '0/0',
      awayScore: '0/0',
      homeInnings: [],
      awayInnings: [],
      status: 'upcoming',
      statusText: 'Starts soon',
    }),
  ],
};

const MOCK_DETAIL_TRIPURA = {
  provider: 'sportscore',
  attribution: {
    label: 'Powered by SportScore',
    url: 'https://sportscore.com/',
  },
  fetchedAt: '2026-12-27T09:51:05+00:00',
  cached: false,
  match: {
    ...TRIPURA_MATCH,
    providerId: '8yomo3c6x9w8m0j',
    providerUpdatedAt: '2026-12-27T09:50:21+00:00',
    scorecard: [
      {
        inning: 1,
        battingRuns: 199,
        battingBalls: 270,
        extras: 10,
        batting: [
          {
            name: 'Mandeep Singh',
            isUnlisted: false,
            runs: 65,
            balls: 88,
            fours: 6,
            sixes: 0,
            strikeRate: '73.86',
            out: true,
            dismissal: 'c Soumyadip Mandal b Sayed Irfan Aaftab',
          },
          {
            name: 'Unlisted player',
            isUnlisted: true,
            runs: 12,
            balls: 10,
            fours: 1,
            sixes: 0,
            strikeRate: '120.0',
            out: false,
            dismissal: 'not out',
          },
        ],
        bowling: [
          {
            name: 'Sayed Irfan Aaftab',
            isUnlisted: false,
            overs: '8',
            maidens: 0,
            runs: 39,
            wickets: 2,
            economy: '4.88',
          },
        ],
      },
    ],
  },
};

const MOCK_DETAIL_KERALA = {
  provider: 'sportscore',
  attribution: {
    label: 'Powered by SportScore',
    url: 'https://sportscore.com/',
  },
  fetchedAt: '2026-12-27T09:51:10+00:00',
  cached: false,
  match: {
    ...KERALA_MATCH,
    providerId: 'kerala-id-1',
    providerUpdatedAt: '2026-12-27T09:50:30+00:00',
    scorecard: [],
  },
};

test.describe('Real Live Cricket homepage, AI match insight & Match Centre separation (mocked external API)', () => {
  test('caps live list at 5 with See more/Show fewer, displays AI analysis safely, handles refresh error warmly, and keeps Match Centre separate', async ({
    page,
  }) => {
    const guard = attachConsoleAndNetworkGuard(page);
    guard.allowHttpStatus('/api/external/matches', 502);

    let shouldFailRefresh = false;
    await page.route('**/api/external/matches', async (route) => {
      if (shouldFailRefresh) {
        shouldFailRefresh = false;
        await route.fulfill({
          status: 502,
          contentType: 'application/json',
          body: JSON.stringify({
            error: {
              code: 'EXTERNAL_PROVIDER_ERROR',
              message: 'Upstream returned HTTP 502.',
            },
          }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_EXTERNAL_LIST_7_LIVE),
      });
    });

    await page.route('**/api/external/matches/tripura-vs-bengal', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_DETAIL_TRIPURA),
      });
    });

    await page.route('**/api/external/matches/tripura-vs-bengal/commentary', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'available',
          reason: null,
          commentary: {
            slug: 'tripura-vs-bengal',
            fingerprint: 'abc123',
            headline: 'Mandeep guides Tripura to 199/6 after 45 overs',
            insight: 'Tripura reached 199/6 with Mandeep Singh scoring 65 off 88 balls.',
            sourceLabel: 'AI analysis based on official scorecard',
            generatedAt: '2026-12-27T09:51:06+00:00',
            cached: false,
          },
        }),
      });
    });

    await page.route('**/api/external/matches/kerala-vs-odisha', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_DETAIL_KERALA),
      });
    });

    await page.route('**/api/external/matches/kerala-vs-odisha/commentary', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'unavailable',
          reason: 'Match analysis is temporarily unavailable.',
          commentary: null,
        }),
      });
    });

    // Root URL opens directly on Live Cricket
    await page.goto('/');
    const section = page.getByRole('region', { name: 'Live Cricket external scores' });
    await expect(section).toBeVisible();
    await expect(section).toContainText('Featured Live Match');
    await expect(section).toContainText('Tripura');
    await expect(section).toContainText('199/6');
    await expect(section).toContainText("Delivery-by-delivery updates aren't available");

    // Live list initially capped at 5 matches with See more live matches (2 more)
    await expect(section).toContainText('Home 5');
    await expect(section).not.toContainText('Home 6');
    await section.getByRole('button', { name: /See more live matches \(2 more\)/i }).click();
    await expect(section).toContainText('Home 6');
    await expect(section).toContainText('Home 7');
    await section.getByRole('button', { name: /Show fewer/i }).click();
    await expect(section).not.toContainText('Home 6');

    // Upcoming section shown separately
    await expect(section).toContainText('Upcoming matches');
    await expect(section).toContainText('Mumbai');

    // Scorecard + AI Match Insight shown cleanly
    const detail = page.getByRole('article', { name: 'External match detail' });
    await expect(detail).toContainText('Mandeep Singh');
    await expect(detail).toContainText('Unlisted player');
    const insight = detail.getByLabel('AI match analysis');
    await expect(insight).toContainText('AI analysis');
    await expect(insight).toContainText('Mandeep guides Tripura to 199/6 after 45 overs');
    await expect(section.getByRole('link', { name: /Powered by SportScore/i }).first()).toBeVisible();

    // Switching matches clears previous match's insight and shows honest unavailable state
    await section.getByRole('button', { name: /Kerala/i }).click();
    await expect(detail).toContainText('Kerala');
    await expect(detail).toContainText('165/9');
    await expect(insight).not.toContainText('Mandeep guides Tripura');
    await expect(insight).toContainText('Match analysis is temporarily unavailable.');

    // Capture screenshots for visual verification
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.screenshot({
      path: path.join(SCREENSHOTS_DIR, 'homepage-desktop-1440-live-cricket.png'),
      fullPage: true,
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({
      path: path.join(SCREENSHOTS_DIR, 'homepage-mobile-390-live-cricket.png'),
      fullPage: true,
    });
    await page.setViewportSize({ width: 1440, height: 900 });

    // Refresh failure keeps last loaded scores with friendly copy (no HTTP 502 / API jargon)
    shouldFailRefresh = true;
    await section.getByRole('button', { name: /^Refresh$/i }).click();
    await expect(section).toContainText('Last update');
    await expect(section).toContainText('Showing the last available update from');
    await expect(section).not.toContainText('HTTP 502');
    await expect(section).toContainText('Kerala');

    // Retry clears warning banner
    await section.getByRole('button', { name: /^Try again$/i }).click();
    await expect(section).not.toContainText('Showing the last available update from');

    // Switch to Match Centre -> single clean Simulation badge, completely separate from Live Cricket
    await page.getByRole('banner').getByRole('tab', { name: /Match Centre/i }).click();
    await expect(page.getByRole('note')).toContainText('Simulation');
    await expect(page.getByRole('region', { name: 'Match discovery' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Match discovery' })).not.toContainText('Tripura');

    guard.assertClean();
  });

  test('does not show See more button when 5 or fewer live matches exist', async ({ page }) => {
    const guard = attachConsoleAndNetworkGuard(page);

    await page.route('**/api/external/matches', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ...MOCK_EXTERNAL_LIST_7_LIVE,
          matches: [TRIPURA_MATCH, KERALA_MATCH],
        }),
      });
    });
    await page.route('**/api/external/matches/tripura-vs-bengal', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_DETAIL_TRIPURA),
      });
    });
    await page.route('**/api/external/matches/tripura-vs-bengal/commentary', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'insufficient',
          reason: 'Match analysis will appear once scoring gets underway.',
          commentary: null,
        }),
      });
    });

    await page.goto('/');
    const section = page.getByRole('region', { name: 'Live Cricket external scores' });
    await expect(section).toContainText('Tripura');
    await expect(section.getByRole('button', { name: /See more live matches/i })).toHaveCount(0);

    guard.assertClean();
  });

  test('shows friendly unavailable error and never falls back to simulated match on initial failure', async ({
    page,
  }) => {
    const guard = attachConsoleAndNetworkGuard(page);
    guard.allowHttpStatus('/api/external/matches', 502);

    await page.route('**/api/external/matches', async (route) => {
      await route.fulfill({
        status: 502,
        contentType: 'application/json',
        body: JSON.stringify({
          error: {
            code: 'EXTERNAL_PROVIDER_UNAVAILABLE',
            message: 'Unable to reach external cricket data provider.',
          },
        }),
      });
    });

    await page.goto('/');
    const section = page.getByRole('region', { name: 'Live Cricket external scores' });
    await expect(section.getByRole('alert')).toContainText('Live scores are temporarily unavailable');
    await expect(section.getByRole('button', { name: /^Try again$/i })).toBeVisible();
    await expect(section).not.toContainText('Australia');
    await expect(section).not.toContainText('IND vs AUS');
    await expect(section).not.toContainText('provider');

    guard.assertClean();
  });
});
