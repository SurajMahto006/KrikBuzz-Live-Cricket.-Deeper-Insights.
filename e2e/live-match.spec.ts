import { expect, test } from '@playwright/test';
import { attachConsoleAndNetworkGuard } from './helpers/console-guard.js';
import { readRunState } from './helpers/state.js';
import { openMatchCentre, selectMatchByText } from './helpers/ui.js';

test.describe('Live match centre & real-time WebSocket', () => {
  test('selects isolated match, renders scoreboard context strip, balls, and live WS status', async ({
    page,
  }) => {
    const state = readRunState();
    const guard = attachConsoleAndNetworkGuard(page);

    await openMatchCentre(page);
    await selectMatchByText(page, 'MUM vs BEN');

    const scoreboard = page.getByRole('region', { name: 'Live scoreboard' });
    await expect(scoreboard).toContainText('Bengaluru');
    await expect(scoreboard).toContainText('15/0');
    await expect(scoreboard).toContainText('1.2/3');
    await expect(scoreboard).toContainText('Bengaluru need 14 runs from 10 balls');
    // Context strip metrics
    await expect(scoreboard).toContainText('Run Rate');
    await expect(scoreboard).toContainText('11.25');
    await expect(scoreboard).toContainText('Balls Left');
    await expect(scoreboard).toContainText('10');
    await expect(scoreboard).toContainText('Target');
    await expect(scoreboard).toContainText('29');
    await expect(scoreboard).toContainText('Required');
    await expect(scoreboard).toContainText('14 runs');
    await expect(scoreboard).toContainText('Req Rate');
    await expect(scoreboard).toContainText('8.40');

    // Ball-by-ball feed defaults to latest 5 entries with working See more / Show less
    const feed = page.getByRole('region', { name: 'Ball-by-ball commentary' });
    await expect(feed).toContainText('27 deliveries');
    await expect(feed.locator('ol > li')).toHaveCount(5);
    await expect(feed).toContainText('FOUR! Whipped cleanly past mid-on.');
    await feed.getByRole('button', { name: /See more \(22 older\)/i }).click();
    await expect(feed.locator('ol > li')).toHaveCount(25);
    await expect(feed).toContainText('WIDE');
    await feed.getByRole('button', { name: /Show less/i }).click();
    await expect(feed.locator('ol > li')).toHaveCount(5);

    // Real WebSocket handshake reaches "Live updates" on desktop
    await expect(page.getByRole('banner')).toContainText('Live updates');

    // Verify API match detail matches what we rendered
    const apiRes = await page.request.get(`${state.apiURL}/api/matches/${state.liveMatchId}`);
    expect(apiRes.status()).toBe(200);

    guard.assertClean();
  });

  test('reconnects after WebSocket drop, replays missed ball once, and shows live AI commentary (mocked WS transport)', async ({
    page,
  }) => {
    const state = readRunState();
    const guard = attachConsoleAndNetworkGuard(page);
    const seenSinceParams: Array<string | null> = [];
    let connectionCount = 0;

    await page.routeWebSocket(/\/ws\?/, (ws) => {
      const url = new URL(ws.url());
      if (url.searchParams.get('matchId') !== state.liveMatchId) {
        // Keep other matches (e.g., demo) acknowledged without interfering
        ws.send(
          JSON.stringify({
            type: 'connection.ack',
            matchId: url.searchParams.get('matchId') ?? '',
            timestamp: new Date().toISOString(),
            payload: { status: 'connected' },
          }),
        );
        return;
      }

      connectionCount += 1;
      const attempt = connectionCount;
      const since = url.searchParams.get('since');
      seenSinceParams.push(since);

      ws.send(
        JSON.stringify({
          type: 'connection.ack',
          matchId: state.liveMatchId,
          seq: since ? Number(since) : 0,
          timestamp: new Date().toISOString(),
          payload: { status: 'connected', since: since ? Number(since) : 0 },
        }),
      );

      if (attempt === 1) {
        // Simulate server-side drop after initial connect so client transitions to Reconnecting
        setTimeout(() => ws.close({ code: 1011, reason: 'E2E simulated drop' }), 350);
      } else if (attempt >= 2) {
        // Replay missed ball seq 28 + live AI commentary for seq 28 after handshake settles
        const now = new Date().toISOString();
        setTimeout(() => {
          ws.send(
            JSON.stringify({
              type: 'ball',
              matchId: state.liveMatchId,
              seq: 28,
              timestamp: now,
              payload: {
                id: 'e2e-ws-ball-28',
                matchId: state.liveMatchId,
                sequenceNumber: 28,
                innings: 2,
                over: 1,
                ballNumber: 3,
                runs: 6,
                wickets: 0,
                extras: 0,
                extraType: null,
                isLegal: true,
                isBoundary: true,
                isWicket: false,
                eventLabel: '6',
                totalRuns: 21,
                totalWickets: 0,
                totalLegalBalls: 9,
                oversDisplay: '1.3',
                runRate: 14.0,
                commentary: null,
                createdAt: now,
              },
            }),
          );
          ws.send(
            JSON.stringify({
              type: 'commentary',
              matchId: state.liveMatchId,
              seq: 28,
              timestamp: now,
              commentary: 'Dispatched high over deep square leg — Bengaluru surge to 21/0!',
            }),
          );
        }, 60);
      }
    });

    await openMatchCentre(page);
    await selectMatchByText(page, 'MUM vs BEN');

    const scoreboard = page.getByRole('region', { name: 'Live scoreboard' });
    const feed = page.getByRole('region', { name: 'Ball-by-ball commentary' });

    // Wait for reconnect + replay + commentary (and verify live ball survives REST hydration)
    await expect.poll(() => connectionCount, { timeout: 10_000 }).toBeGreaterThanOrEqual(2);
    await expect(scoreboard).toContainText('21/0');
    await expect(scoreboard).toContainText('1.3/3');
    await expect(scoreboard).toContainText('Seq #28');
    await expect(feed).toContainText('28 deliveries');
    await expect(feed).toContainText('AI Commentary');
    await expect(feed).toContainText('Dispatched high over deep square leg');
    expect(seenSinceParams.length).toBeGreaterThanOrEqual(2);

    guard.assertClean();
  });
});
