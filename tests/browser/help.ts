// Help in the page: the pill and F1 on every page, the drawer that follows, the Help window and its search.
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
  await box.locator('[data-help-search]').fill('round resize');
  await box.locator('.help-hit', { hasText: 'Round & resize' }).first().click();
  await box.locator('[data-help-tool]').click();
  assert.equal(await box.isVisible(), false);
  await page.locator('#workspace-nav [data-tab="reshape"].active').waitFor();
  await ready();
  await page.locator('#workspace-nav [data-tab="select"]').click();

  // The top bar keeps its buttons apart down to the smallest window of the app.
  const size = page.viewportSize()!;
  for (const width of [1440, 1361, 1360, 1241, 1240, 1101, 1100, 981, 980, 900]) {
    await page.setViewportSize({ width, height: 800 });
    const [nav, actions] = [await page.locator('[data-action="mode-settings"]').boundingBox(), await page.locator('.app-actions').boundingBox()];
    assert.ok(nav!.x + nav!.width <= actions!.x + 1, `the top bar fits at ${width} px: ${nav!.x + nav!.width} and ${actions!.x}`);
    assert.ok(actions!.x + actions!.width <= width + 1, `the top bar ends in the window at ${width} px`);
  }
  await page.setViewportSize(size);
  await go('track');
}
