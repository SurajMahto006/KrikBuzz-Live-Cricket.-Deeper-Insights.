import { expect, test } from '@playwright/test';
import { attachConsoleAndNetworkGuard } from './helpers/console-guard.js';
import { readRunState } from './helpers/state.js';
import {
  loginViaModal,
  openMatchCentre,
  selectMatchByText,
  selectTab,
} from './helpers/ui.js';

test.describe('Fan engagement, Ask the Match & AI Match Analyst', () => {
  test('renders AI Match Analyst innings recap, KPI strip, chart, and key moments from persisted DB', async ({
    page,
  }) => {
    const guard = attachConsoleAndNetworkGuard(page);

    await openMatchCentre(page);
    await selectMatchByText(page, 'MUM vs BEN');
    await selectTab(page, 'Insights');

    const analyst = page.getByRole('region', { name: 'AI Match Analyst innings recaps' });
    await expect(analyst).toContainText('Innings 1 Recap');
    await expect(analyst).toContainText('Mumbai post a brisk 28/1 anchored by Over 2 surge');
    await expect(analyst).toContainText('Runs by Over');
    await expect(analyst).toContainText('Opening six sparks Over 2');
    await expect(analyst).toContainText('Ov 1.1 · #7');
    await expect(analyst).toContainText('Ov 1.2 · #8');
    await expect(analyst.getByRole('img', { name: /Over-by-over runs chart/i })).toBeVisible();

    guard.assertClean();
  });

  test('chat quick-reactions, mocked moderation 422, rate limit 429, and unavailable 503 feedback', async ({
    page,
  }) => {
    const state = readRunState();
    const guard = attachConsoleAndNetworkGuard(page);
    guard.allowHttpStatus('/chat', 422);
    guard.allowHttpStatus('/chat', 429);
    guard.allowHttpStatus('/chat', 503);

    // Deterministic mocked chat moderation responses (avoids flaky live Gemini bursts in CI)
    let callIdx = 0;
    await page.route(`**/api/matches/${state.liveMatchId}/chat`, async (route) => {
      callIdx += 1;
      const body = route.request().postDataJSON() as { text: string };
      if (callIdx === 1) {
        await route.fulfill({
          status: 422,
          contentType: 'application/json',
          body: JSON.stringify({
            error: {
              code: 'MESSAGE_REJECTED',
              message: 'Message violates community guidelines.',
            },
          }),
        });
      } else if (callIdx === 2) {
        await route.fulfill({
          status: 429,
          headers: { 'Retry-After': '7' },
          contentType: 'application/json',
          body: JSON.stringify({
            error: {
              code: 'RATE_LIMIT_EXCEEDED',
              message: 'Too many messages.',
            },
          }),
        });
      } else if (callIdx === 3) {
        await route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({
            error: {
              code: 'MODERATION_UNAVAILABLE',
              message: 'Moderation provider temporarily unavailable.',
            },
          }),
        });
      } else {
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({
            message: {
              id: 'e2e-mock-chat-1',
              matchId: state.liveMatchId,
              userId: state.fanUser.id,
              displayName: state.fanUser.name,
              text: body.text,
              createdAt: new Date().toISOString(),
            },
          }),
        });
      }
    });

    await openMatchCentre(page);
    await selectMatchByText(page, 'MUM vs BEN');
    await selectTab(page, 'Engage');

    const chat = page.getByRole('region', { name: 'Live fan chat' });
    await expect(chat).toContainText('Start the live thread');

    await loginViaModal(page, state.fanUser.email, state.fanUser.password);

    const input = chat.locator('#chat-input');
    const sendBtn = chat.getByRole('button', { name: /Send message/i });

    // 422 moderation rejection — must NOT display message as sent
    await input.fill('mocked blocked message');
    await sendBtn.click();
    await expect(chat.getByRole('alert')).toContainText('Blocked by moderation:');
    await expect(chat.getByRole('log')).toHaveCount(0);

    // 429 rate limit with Retry-After seconds
    await input.fill('mocked throttled message');
    await sendBtn.click();
    await expect(chat.getByRole('alert')).toContainText(
      'Rate limit reached (max 5 messages per 10s). Wait 7s.',
    );

    // 503 fail-closed provider unavailable
    await input.fill('mocked unavailable message');
    await sendBtn.click();
    await expect(chat.getByRole('alert')).toContainText('Moderation unavailable:');

    // Quick-reaction chip fills composer and 201 appends confirmed message
    await chat.getByRole('button', { name: 'What a shot!' }).click();
    await expect(input).toHaveValue('What a shot!');
    await sendBtn.click();
    await expect(chat).toContainText('What a shot!');
    await expect(chat).toContainText(state.fanUser.name);

    guard.assertClean();
  });

  test('Ask the Match conversational flow, thinking state, 503 fallback, and drawer Escape handling (mocked AI)', async ({
    page,
  }) => {
    const state = readRunState();
    const guard = attachConsoleAndNetworkGuard(page);
    guard.allowHttpStatus('/ask', 503);

    let askCount = 0;
    await page.route(`**/api/matches/${state.liveMatchId}/ask`, async (route) => {
      askCount += 1;
      await new Promise((resolve) => setTimeout(resolve, 250));
      if (askCount === 1) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            answer: 'Bengaluru are 15/0 after 1.2 overs, needing 14 runs from 10 balls.',
          }),
        });
      } else {
        await route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({
            error: {
              code: 'ASK_UNAVAILABLE',
              message: 'Gemini temporarily unavailable.',
            },
          }),
        });
      }
    });

    await openMatchCentre(page);
    await selectMatchByText(page, 'MUM vs BEN');
    await selectTab(page, 'Engage');

    const ask = page.getByRole('region', { name: 'Ask the Match AI assistant' });
    await expect(ask).toContainText('Grounded');
    await ask.getByRole('button', { name: /What is the current score and run rate\?/i }).click();

    await expect(ask).toContainText('Checking persisted match facts…');
    await expect(ask).toContainText('KrikBuzz Analyst');
    await expect(ask).toContainText('Bengaluru are 15/0 after 1.2 overs');

    // Ask Drawer from header handles 503 honestly and closes on Escape
    await page.getByRole('banner').getByRole('button', { name: /Ask/i }).click();
    const drawer = page.getByRole('dialog');
    await expect(drawer).toBeVisible();
    await drawer.locator('#ask-drawer-input').fill('Will it rain later?');
    await drawer.getByRole('button', { name: 'Ask AI' }).click();
    await expect(drawer.getByRole('alert')).toContainText(
      'Ask the Match AI service is temporarily unavailable.',
    );
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();

    guard.assertClean();
  });
});
