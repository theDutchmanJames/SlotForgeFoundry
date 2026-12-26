// The Steelwork card of a box building: steel frames inside, a building with
// no walls and no roof left, columns outside, one step to undo each, and the
// building as it was after saving and opening again. In a fresh offline
// browser profile.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { buildingsPage, partsText } from './buildings-ui.ts';

const executablePath = process.env.SLOT_FORGE_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/chromium'].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--disable-webgl'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, offline: true })).newPage();
page.setDefaultTimeout(60000);
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
const host = buildingsPage(page);
const idle = async () => {
  await page.waitForTimeout(250);
  try {
    await page.waitForFunction(() => { const h = document.querySelector('#buildings-page'); return h && h.querySelector<HTMLElement>('.bd-message')?.hidden && !h.querySelector<HTMLButtonElement>('[data-bd="save"]')!.disabled; });
  } catch {
    throw Error('Not idle: ' + (await host.locator('.bd-error').textContent()));
  }
};
const tick = async (name: string, on = true) => {
  await host.locator('[name="' + name + '"]').setChecked(on, { force: true });
  await idle();
};
try {
  await page.goto(process.env.SLOT_FORGE_PAGE ?? new URL('../dist/index.html', import.meta.url).href);
  await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('aria-busy') === 'false');
  for (let i = 0; i < 20 && !(await page.locator('#buildings-page .bd-form').count()); i++) {
    await page.locator('[data-action="mode-buildings"]').first().click();
    await page.waitForTimeout(500);
  }
  await idle();
  assert.equal(await host.locator('[data-bd-steel-inside]').isVisible(), false, 'its sizes show once there is steel');
  assert.doesNotMatch(await partsText(page), /Steel/);
  await tick('steelInside');
  assert.match(await partsText(page), /Steel frame 1\n/);
  await host.locator('[name="steelTop"]').selectOption('cross');
  await idle();
  await host.locator('[name="door"]').selectOption('none');
  await idle();
  for (const k of ['roof', 'front', 'back', 'left', 'right']) await tick('leave-' + k);
  const bare = await partsText(page);
  assert.doesNotMatch(bare, /wall|roof/i, 'all four walls and the roof are left out');
  assert.match(bare, /Steel eaves beam/);
  assert.match(bare, /Steel cross/);
  console.log('✓ Steel frames stand in a building, and carry it with its walls and roof left out');
  for (const k of ['roof', 'front', 'back', 'left', 'right']) await tick('leave-' + k, false);
  await tick('steelInside', false);
  assert.doesNotMatch(await partsText(page), /Steel/);
  await tick('steel-left');
  assert.match(await partsText(page), /Steel column, left 1\n/);
  assert.equal(await host.locator('[data-bd-steel-size]').isVisible(), true);
  await page.locator('#buildings-page [data-bd-back]').click();
  await idle();
  assert.doesNotMatch(await partsText(page), /Steel/, 'Undo takes the columns away');
  assert.equal(await host.locator('[name="steel-left"]').isChecked(), false);
  await tick('steelInside');
  await host.locator('[name="steelTop"]').selectOption('cross');
  await idle();
  await host.locator('[name="steelBeam"]').fill('9');
  await host.locator('[name="steelBeam"]').press('Tab');
  await idle();
  await host.locator('[name="buildingName"]').fill('Steel hall');
  await host.locator('[data-bd="save"]').click();
  await idle();
  await host.locator('[data-bd-preset="shed"]').click();
  await idle();
  assert.equal(await host.locator('[name="steelInside"]').isChecked(), false);
  await page.locator('#buildings-page .pack-add[data-bd-browse]').click();
  await page.locator('.bd-browse [data-bw-group="mine"]').click();
  await page.locator('.bw-card').filter({ hasText: 'Steel hall' }).click();
  await page.locator('[data-bd-open-chosen]').click();
  await idle();
  assert.equal(await host.locator('[name="steelInside"]').isChecked(), true);
  assert.equal(await host.locator('[name="steelBeam"]').inputValue(), '9');
  assert.equal(await host.locator('[name="steelTop"]').inputValue(), 'cross');
  assert.deepEqual(errors, []);
  console.log('✓ Steel columns outside, Undo, and a saved steel building opens as it was');
} finally {
  await browser.close();
}
