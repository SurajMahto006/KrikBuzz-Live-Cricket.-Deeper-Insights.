import crypto from 'node:crypto';
import { expect, test } from '@playwright/test';
import { attachConsoleAndNetworkGuard } from './helpers/console-guard.js';
import { readRunState } from './helpers/state.js';
import { loginViaModal, logoutViaHeader, openMatchCentre, selectMatchByText } from './helpers/ui.js';

test.describe('Authentication & role-based access (real API)', () => {
  test('rejects invalid credentials, closes modal on Escape, and handles signup/logout/login', async ({
    page,
  }) => {
    const state = readRunState();
    const guard = attachConsoleAndNetworkGuard(page);
    guard.allowHttpStatus('/api/auth/login', 401);

    await openMatchCentre(page);

    // Open and dismiss via Escape key
    await page.getByRole('banner').getByRole('button', { name: 'Log in' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    // Invalid credentials error
    await page.getByRole('banner').getByRole('button', { name: 'Log in' }).click();
    await expect(dialog).toBeVisible();
    await dialog.locator('#auth-email').fill(state.fanUser.email);
    await dialog.locator('#auth-password').fill('WrongPassword!123');
    await dialog.getByRole('button', { name: 'Log in' }).last().click();
    await expect(dialog.getByRole('alert')).toBeVisible();
    await expect(dialog).toBeVisible();

    // Switch to signup and create a fresh isolated fan account (cleaned up by globalTeardown)
    const signupEmail = `${state.emailPrefix}signup-${crypto.randomBytes(3).toString('hex')}@krikbuzz.test`;
    const signupPassword = `E2eSignup!${crypto.randomBytes(8).toString('hex')}`;
    await dialog.getByRole('button', { name: 'Sign up' }).click();
    await dialog.locator('#auth-name').fill('E2E New Fan');
    await dialog.locator('#auth-email').fill(signupEmail);
    await dialog.locator('#auth-password').fill(signupPassword);
    await dialog.locator('#auth-confirm-password').fill(signupPassword);
    await dialog.getByRole('button', { name: 'Create fan account' }).click();
    await expect(dialog).toBeHidden();
    await expect(
      page.getByRole('banner').getByRole('button', { name: /Account menu for E2E New Fan/i }),
    ).toBeVisible();

    // Open account menu, navigate to dedicated Your profile page, edit display name, and verify persistence
    await page
      .getByRole('banner')
      .getByRole('button', { name: /Account menu for E2E New Fan/i })
      .click();
    await expect(page.getByRole('menuitem', { name: 'Your profile' })).toBeVisible();
    await expect(page.getByRole('menu')).toContainText('fan');
    await page.getByRole('menuitem', { name: 'Your profile' }).click();

    const profileSection = page.getByRole('region', { name: 'Your profile' });
    await expect(profileSection).toBeVisible();
    await expect(profileSection).toContainText('Profile photo');
    await profileSection.locator('#profile-page-name').fill('E2E Updated Fan');
    await profileSection.getByRole('button', { name: 'Save changes' }).click();
    await expect(profileSection).toContainText('Display name updated.');

    // Updated name persists in header
    await expect(
      page.getByRole('banner').getByRole('button', { name: /Account menu for E2E Updated Fan/i }),
    ).toBeVisible();

    // Logout clears session and returns to public Live Cricket homepage
    await logoutViaHeader(page);
    await expect(
      page.getByRole('region', { name: 'Live Cricket external scores' }),
    ).toBeVisible();

    // Login back with the newly created account
    await openMatchCentre(page);
    await loginViaModal(page, signupEmail, signupPassword);
    await expect(page.getByRole('banner')).toContainText('E2E Updated Fan');

    // Fan must NOT see admin-only Next Ball control
    await selectMatchByText(page, 'DEL vs CHE');
    await expect(
      page.getByRole('region', { name: 'Live scoreboard' }).getByRole('button', { name: /Next Ball/i }),
    ).toHaveCount(0);

    guard.assertClean();
  });

  test('enforces admin-only simulate endpoint and UI control on isolated match', async ({
    page,
    request,
  }) => {
    const state = readRunState();
    const guard = attachConsoleAndNetworkGuard(page);

    // Unauthenticated API call -> 401
    const unauthRes = await request.post(`${state.apiURL}/api/matches/${state.simMatchId}/simulate`);
    expect(unauthRes.status()).toBe(401);

    // Fan API call -> 403
    const fanLogin = await request.post(`${state.apiURL}/api/auth/login`, {
      data: { email: state.fanUser.email, password: state.fanUser.password },
    });
    expect(fanLogin.status()).toBe(200);
    const fanBody = (await fanLogin.json()) as { token: string };
    const fanSimRes = await request.post(`${state.apiURL}/api/matches/${state.simMatchId}/simulate`, {
      headers: { Authorization: `Bearer ${fanBody.token}` },
    });
    expect(fanSimRes.status()).toBe(403);

    // Admin UI sees Next Ball button and triggers a real ball on the isolated sim match (never demo!)
    await openMatchCentre(page);
    await loginViaModal(page, state.adminUser.email, state.adminUser.password);
    await page
      .getByRole('banner')
      .getByRole('button', { name: /Account menu for/i })
      .click();
    await expect(page.getByRole('menu')).toContainText('admin');
    await page.keyboard.press('Escape');

    await selectMatchByText(page, 'DEL vs CHE');
    const scoreboard = page.getByRole('region', { name: 'Live scoreboard' });
    const nextBallBtn = scoreboard.getByRole('button', { name: /Next Ball/i });
    await expect(nextBallBtn).toBeVisible();
    await nextBallBtn.click();

    await expect(scoreboard).toContainText('Seq #1', { timeout: 20_000 });
    await expect(page.getByRole('region', { name: 'Ball-by-ball commentary' })).toContainText(
      '1 delivery',
    );

    guard.assertClean();
  });
});
