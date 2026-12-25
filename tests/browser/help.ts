// Help in the page: the pill and F1 on every page, the drawer that follows, the Help window and its search.
import { openTool } from './edit-menu.ts';
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';

export async function checkHelp({ page, snap }: { page: Page; snap: (name: string) => Promise<void> }) {
  const drawer = page.locator('.help-drawer');
  const title = drawer.locator('.help-article h3');
  const shows = async (name: string) => {
    await page.waitForFunction((n) => document.querySelector('.help-drawer .help-article h3')?.textContent === n, name).catch(async (e) => {
      throw Error('The drawer shows ' + (await title.textContent().catch(() => 'nothing')) + ', not ' + name, { cause: e });
    });
    assert.equal(await drawer.isVisible(), true, name + ' shows in the drawer');
  };
  const ready = () => page.waitForFunction(() => document.querySelector('#app')?.getAttribute('aria-busy') !== 'true' && !document.querySelector('#app')?.hasAttribute('data-acting'));
  const go = async (mode: string) => {
    await ready();
    await page.locator(`.appbar [data-action="mode-${mode}"]`).click();
  };

  // The pill opens the drawer, and the drawer follows from page to page.
  await go('home');
  await page.locator('#home .help-pill').click();
  await shows('Home');
  for (const [mode, name] of [['library', 'Library'], ['settings', 'Settings'], ['planner', 'Track Planner'], ['buildings', 'Buildings'], ['editor', 'STL Edit']]) {
    await go(mode);
    await shows(name);
  }
  // Track Set opens again on the section it was left at.
  await go('track');
  await ready();
  await page.locator('#track-sections [data-tab="geometry"]').click();
  await shows('Shape of a piece');
  // It stands beside the settings it explains, not over them.
  const [help, panel] = [await drawer.boundingBox(), await page.locator('.inspector').boundingBox()];
  assert.ok(help!.x + help!.width <= panel!.x + 1, 'the drawer leaves the settings free');
  await ready();
  await page.locator('#track-sections [data-tab="joints"]').click();
  await shows('Joints');
  await snap('help-drawer');

  // Escape closes the drawer; F1 opens and closes it. Typing in its search stays in it.
  await page.keyboard.press('Escape');
  assert.equal(await drawer.isVisible(), false);
  await page.keyboard.press('F1');
  await shows('Joints');
  await drawer.locator('[data-help-dsearch]').fill('mould');
  assert.match((await drawer.locator('.help-hit').first().textContent())!, /Make a mould/);
  await drawer.locator('.help-hit').first().click();
  assert.equal(await title.textContent(), 'Make a mould');
  await page.keyboard.press('F1');
  assert.equal(await drawer.isVisible(), false);

  // In a window in front, Help opens in that window, stays when it draws itself again, and outlives it.
  await ready();
  await page.locator('[data-action="new-custom"]').first().click();
  await page.locator('.track-library .help-pill').click();
  await shows('Track packs and pack rules');
  assert.equal(await page.locator('.track-library .help-drawer').count(), 1);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.track-library').isVisible(), true, 'Escape closed Help first');
  await page.locator('.track-library [data-lib="close"]').click();

  // The Help window, and an article that opens its tool.
  await page.locator('[data-help-open]').click();
  const box = page.locator('.help-dialog');
  assert.equal(await box.locator('.help-steps li').count(), 5);
  await snap('help-window');
  await box.locator('[data-help-search]').fill('push pull');
  await box.locator('.help-hit', { hasText: 'Push / pull' }).first().click();
  assert.equal(await box.locator('[data-help-tool]').count(), 0, 'a face tool needs a face first');
  await box.locator('[data-help-search]').fill('move turn');
  await box.locator('.help-hit', { hasText: 'Move, turn and size' }).first().click();
  await box.locator('[data-help-tool]').click();
  assert.equal(await box.isVisible(), false);
  await page.locator('#inspector [data-tab="transform"][aria-pressed="true"]').waitFor();
  await ready();
  await openTool(page, 'select');

  // The top bar keeps its buttons apart down to the smallest window of the app.
  const size = page.viewportSize()!;
  // Also with the wider letters of another system, and on Home, which has fewer buttons.
  for (const font of ['', 'Verdana, "DejaVu Sans", sans-serif'])
    for (const width of [1440, 1361, 1280, 1180, 1100, 1024, 980, 900, 390]) {
      await page.evaluate((f) => document.documentElement.style.setProperty('--font-ui', f), font);
      await page.setViewportSize({ width, height: 800 });
      // The bar adjusts on the resize event, a frame after the window has its new size.
      await page.waitForFunction((w) => innerWidth === w, width);
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
      const [nav, actions] = [await page.locator('[data-action="mode-settings"]').boundingBox(), await page.locator('.app-actions').boundingBox()];
      const where = `at ${width} px${font && ' in a wide font'}`;
      // At phone width the pages have a row of their own.
      if (width > 610) assert.ok(nav!.x + nav!.width <= actions!.x, `the top bar fits ${where}: ${nav!.x + nav!.width} and ${actions!.x}`);
      assert.ok(actions!.x + actions!.width <= width, `the top bar ends in the window ${where}`);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `nothing sticks out ${where}`);
    }
  await page.evaluate(() => document.documentElement.style.removeProperty('--font-ui'));
  await page.setViewportSize(size);
  await go('track');
}
