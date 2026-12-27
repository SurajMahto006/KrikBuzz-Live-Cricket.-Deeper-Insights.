import { expect, test } from '@playwright/test';
import { attachConsoleAndNetworkGuard } from './helpers/console-guard.js';
import { readRunState } from './helpers/state.js';
import {
  loginViaModal,
  openMatchCentre,
  selectMatchByText,
  selectTab,
} from './helpers/ui.js';

test.describe('Predictions & Leaderboard (real API & DB)', () => {
  test('renders ranked leaderboard, locks started overs, submits prediction, and blocks duplicates', async ({
    page,
    request,
  }) => {
    const state = readRunState();
    const guard = attachConsoleAndNetworkGuard(page);

    await openMatchCentre(page);
    await selectMatchByText(page, 'MUM vs BEN');
    await selectTab(page, 'Predictions');

    // Leaderboard reflects seeded Innings 1 scored predictions
    const board = page.getByRole('region', { name: 'Match leaderboard' });
    await expect(board).toContainText('Aarav Predictor');
    await expect(board).toContainText('20');
    await expect(board).toContainText('Rohan Calls');
    await expect(board).toContainText('3');

    // Signed-out prompt shown
    const panel = page.getByRole('region', { name: 'Over predictions' });
    await expect(panel.getByRole('button', { name: 'Log in to predict' })).toBeVisible();

    // Sign in as fan
    await loginViaModal(page, state.fanUser.email, state.fanUser.password);

    // Started over (Over 2 / index 1) shows locked state
    await panel.locator('#pred-over').selectOption('1');
    await expect(panel).toContainText('This over has started and is locked.');
    await expect(panel.getByRole('button', { name: 'Locked' })).toBeDisabled();

    // Open over (Over 3 / index 2) accepts a real persisted prediction
    await panel.locator('#pred-over').selectOption('2');
    await panel.getByRole('button', { name: /11\+/ }).click();
    await panel.getByRole('button', { name: /Lock "11\+" for Over 3/i }).click();

    await expect(panel).toContainText('Prediction already locked for this over in this session.', {
      timeout: 20_000,
    });
    await expect(panel).toContainText('Inn 2 · Over 3');
    await expect(panel).toContainText('11+');

    // Verify backend enforces duplicate rejection (409)
    const loginRes = await request.post(`${state.apiURL}/api/auth/login`, {
      data: { email: state.fanUser.email, password: state.fanUser.password },
    });
    const { token } = (await loginRes.json()) as { token: string };
    const dupRes = await request.post(`${state.apiURL}/api/matches/${state.liveMatchId}/predictions`, {
      headers: { Authorization: `Bearer ${token}` },
      data: { innings: 2, over: 2, bucket: '0-5' },
    });
    expect(dupRes.status()).toBe(409);

    guard.assertClean();
  });

  test('shows admin restriction notice inside Predictions panel', async ({ page }) => {
    const state = readRunState();
    const guard = attachConsoleAndNetworkGuard(page);

    await openMatchCentre(page);
    await selectMatchByText(page, 'MUM vs BEN');
    await loginViaModal(page, state.adminUser.email, state.adminUser.password);
    await selectTab(page, 'Predictions');

    const panel = page.getByRole('region', { name: 'Over predictions' });
    await expect(panel).toContainText('Predictions are restricted to fan accounts.');

    guard.assertClean();
  });
});
