import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { attachConsoleAndNetworkGuard } from './helpers/console-guard.js';
import { readRunState, SCREENSHOTS_DIR } from './helpers/state.js';
import { loginViaModal, openMatchCentre, selectMatchByText, selectTab } from './helpers/ui.js';

const VIEWPORTS = [
  { width: 1440, height: 900, label: 'desktop-1440' },
  { width: 1280, height: 800, label: 'laptop-1280' },
  { width: 1024, height: 768, label: 'landscape-1024' },
  { width: 768, height: 1024, label: 'tablet-768' },
  { width: 390, height: 844, label: 'mobile-390' },
  { width: 375, height: 812, label: 'small-mobile-375' },
] as const;

async function assertNoHorizontalOverflow(page: Page, contextLabel: string): Promise<void> {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(
    metrics.scrollWidth,
    `${contextLabel}: horizontal overflow (scrollWidth=${metrics.scrollWidth}, clientWidth=${metrics.clientWidth})`,
  ).toBeLessThanOrEqual(metrics.clientWidth + 1);
}

async function assertStickyTabAlignment(page: Page, contextLabel: string): Promise<void> {
  // Scroll far enough down that the hero scrolls past and StickyMatchTabs docks under TopNav
  await page.evaluate(() => window.scrollTo(0, 720));
  await page.waitForTimeout(150);

  const rects = await page.evaluate(() => {
    const header = document.querySelector('header');
    const tabNav = document.querySelector('nav[aria-label="Match centre views"]');
    const stickyBar = tabNav?.parentElement?.parentElement;
    if (!header || !stickyBar) return null;
    const h = header.getBoundingClientRect();
    const s = stickyBar.getBoundingClientRect();
    return {
      headerBottom: h.bottom,
      headerHeight: h.height,
      stickyTop: s.top,
      stickyHeight: s.height,
    };
  });

  expect(rects, `${contextLabel}: missing header or sticky tabs`).not.toBeNull();
  if (rects) {
    // Allow 1px rounding tolerance for fractional DPR
    expect(
      rects.stickyTop,
      `${contextLabel}: sticky tabs clipped under header (headerBottom=${rects.headerBottom}, stickyTop=${rects.stickyTop})`,
    ).toBeGreaterThanOrEqual(rects.headerBottom - 1.5);
  }

  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(100);
}

test.describe('Responsive layout sweep & screenshot capture', () => {
  for (const vp of VIEWPORTS) {
    test(`checks ${vp.label} (${vp.width}x${vp.height}) across Live, Insights, Predictions, Engage, Modal & Drawer`, async ({
      page,
    }) => {
      const state = readRunState();
      const guard = attachConsoleAndNetworkGuard(page);

      await page.setViewportSize({ width: vp.width, height: vp.height });
      await openMatchCentre(page);
      await selectMatchByText(page, 'MUM vs BEN');

      // 1. Live tab
      await assertNoHorizontalOverflow(page, `${vp.label}/live`);
      await assertStickyTabAlignment(page, `${vp.label}/live`);

      // Check header elements don't clip horizontally
      const headerBox = await page.evaluate(() => {
        const header = document.querySelector('header');
        if (!header) return null;
        return { scrollWidth: header.scrollWidth, clientWidth: header.clientWidth };
      });
      if (headerBox) {
        expect(
          headerBox.scrollWidth,
          `${vp.label}: header clips horizontally`,
        ).toBeLessThanOrEqual(headerBox.clientWidth + 1);
      }

      // Check primary interactive buttons in header + sticky nav have usable touch height
      const smallButtons = await page.evaluate(() => {
        const els = Array.from(
          document.querySelectorAll('header button, nav[aria-label="Match centre views"] button'),
        );
        return els
          .filter((el) => {
            const style = window.getComputedStyle(el);
            const r = el.getBoundingClientRect();
            return style.display !== 'none' && r.width > 0 && r.height > 0 && r.height < 34;
          })
          .map((el) => `${el.textContent?.trim() ?? 'btn'}: ${Math.round(el.getBoundingClientRect().height)}px`);
      });
      expect(smallButtons, `${vp.label}: undersized nav/header buttons`).toEqual([]);

      // Capture primary screenshots for key viewports
      if (vp.width === 1440 || vp.width === 768 || vp.width === 390 || vp.width === 375) {
        await page.screenshot({
          path: path.join(SCREENSHOTS_DIR, `${vp.label}-live.png`),
          fullPage: true,
        });
      }

      // 2. Insights tab
      await selectTab(page, 'Insights');
      await assertNoHorizontalOverflow(page, `${vp.label}/insights`);
      if (vp.width === 1440 || vp.width === 390) {
        await page.screenshot({
          path: path.join(SCREENSHOTS_DIR, `${vp.label}-insights.png`),
          fullPage: true,
        });
      }

      // 3. Predictions tab
      await selectTab(page, 'Predictions');
      await assertNoHorizontalOverflow(page, `${vp.label}/predictions`);

      // 4. Engage tab (logged in so chat composer is rendered & checked)
      await loginViaModal(page, state.fanUser.email, state.fanUser.password);
      await selectTab(page, 'Engage');
      await assertNoHorizontalOverflow(page, `${vp.label}/engage`);
      await expect(page.locator('#chat-input')).toBeVisible();
      const composerBox = await page.locator('#chat-input').boundingBox();
      expect(composerBox, `${vp.label}: chat composer missing`).not.toBeNull();
      if (composerBox) {
        expect(composerBox.x + composerBox.width).toBeLessThanOrEqual(vp.width + 1);
      }
      if (vp.width === 1440 || vp.width === 390) {
        await page.screenshot({
          path: path.join(SCREENSHOTS_DIR, `${vp.label}-engage.png`),
          fullPage: true,
        });
      }

      // 5. Ask Drawer fits viewport
      await page.getByRole('banner').getByRole('button', { name: /Ask/i }).click();
      const drawer = page.getByRole('dialog');
      await expect(drawer).toBeVisible();
      const drawerPanelBox = await drawer.locator('> div').first().boundingBox();
      expect(drawerPanelBox).not.toBeNull();
      if (drawerPanelBox) {
        expect(drawerPanelBox.x).toBeGreaterThanOrEqual(-1);
        expect(drawerPanelBox.x + drawerPanelBox.width).toBeLessThanOrEqual(vp.width + 1);
        expect(drawerPanelBox.height).toBeLessThanOrEqual(vp.height + 1);
      }
      if (vp.width === 1440 || vp.width === 390) {
        await page.screenshot({
          path: path.join(SCREENSHOTS_DIR, `${vp.label}-ask-drawer.png`),
        });
      }
      await page.keyboard.press('Escape');
      await expect(drawer).toBeHidden();

      // 6. Auth Modal fits viewport (check after logout on desktop & mobile)
      if (vp.width === 1440 || vp.width === 375) {
        await page.getByRole('banner').getByRole('button', { name: /Account menu for/i }).click();
        await page.getByRole('menuitem', { name: 'Log out' }).click();
        await page.getByRole('banner').getByRole('button', { name: 'Log in' }).click();
        const modal = page.getByRole('dialog');
        await expect(modal).toBeVisible();
        const modalBox = await modal.locator('> div').first().boundingBox();
        expect(modalBox).not.toBeNull();
        if (modalBox) {
          expect(modalBox.x).toBeGreaterThanOrEqual(-1);
          expect(modalBox.x + modalBox.width).toBeLessThanOrEqual(vp.width + 1);
          expect(modalBox.y + modalBox.height).toBeLessThanOrEqual(vp.height + 1);
        }
        await page.keyboard.press('Escape');
      }

      guard.assertClean();
    });
  }
});
