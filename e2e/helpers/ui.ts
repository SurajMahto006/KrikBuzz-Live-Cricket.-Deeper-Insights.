import { expect, type Page } from '@playwright/test';

export async function openMatchCentre(page: Page): Promise<void> {
  await page.goto('/');
  // Homepage opens on real Live Cricket; switch explicitly into Match Centre (Simulation).
  const desktopTab = page.getByRole('banner').getByRole('tab', { name: /Match Centre/i });
  const mobileTab = page.getByRole('main').getByRole('tab', { name: /Match Centre/i });
  if (await desktopTab.isVisible().catch(() => false)) {
    await desktopTab.click();
  } else {
    await mobileTab.click();
  }
  await expect(page.getByRole('note')).toContainText('Simulation');
  await expect(page.getByRole('region', { name: 'Match discovery' })).toBeVisible();
}

export async function selectMatchByText(page: Page, snippet: string): Promise<void> {
  const discovery = page.getByRole('region', { name: 'Match discovery' });
  const card = discovery.getByRole('button', { name: new RegExp(snippet, 'i') });
  await expect(card).toBeVisible();
  await card.click();
  await expect(card).toHaveAttribute('aria-pressed', 'true');
}

export async function loginViaModal(page: Page, email: string, password: string): Promise<void> {
  await page.getByRole('banner').getByRole('button', { name: 'Log in' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.locator('#auth-email').fill(email);
  await dialog.locator('#auth-password').fill(password);
  await dialog.getByRole('button', { name: 'Log in' }).last().click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('banner').getByRole('button', { name: /Account menu for/i })).toBeVisible();
}

export async function logoutViaHeader(page: Page): Promise<void> {
  await page.getByRole('banner').getByRole('button', { name: /Account menu for/i }).click();
  await page.getByRole('menuitem', { name: 'Log out' }).click();
  await expect(page.getByRole('banner').getByRole('button', { name: 'Log in' })).toBeVisible();
}

export async function selectTab(
  page: Page,
  label: 'Live' | 'Insights' | 'Predictions' | 'Engage',
): Promise<void> {
  const nav = page.getByRole('navigation', { name: 'Match centre views' });
  const button = nav.getByRole('button', { name: new RegExp(`^${label}\\b`) });
  await button.click();
  await expect(button).toHaveAttribute('aria-current', 'page');
}

