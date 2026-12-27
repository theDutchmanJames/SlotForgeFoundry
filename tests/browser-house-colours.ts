// House colours on the Colours tab, and the sets in one style on Browse buildings.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { BUILDING_SETS } from '../src/building-sets.ts';
import { browse, buildingsPage } from './buildings-ui.ts';

const executablePath = process.env.SLOT_FORGE_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/chromium'].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1500, height: 950 }, offline: true })).newPage();
page.setDefaultTimeout(60000);
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
const output = new URL('../test-results/house-colours/', import.meta.url);
await mkdir(output, { recursive: true });
const host = buildingsPage(page);
const idle = () => page.waitForFunction(() => { const h = document.querySelector('#buildings-page'); return h && h.querySelector<HTMLElement>('.bd-message')!.hidden && !h.querySelector<HTMLButtonElement>('[data-bd="export"]')?.disabled; });
const shot = (name: string) => page.screenshot({ path: fileURLToPath(new URL(name + '.png', output)) });
const value = (name: string) => page.locator(`[name="${name}"]`).inputValue();
const pick = (name: string, v: string) => page.locator(`[name="${name}"]`).evaluate((e, v) => { (e as HTMLInputElement).value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, v);
try {
  await page.goto(new URL('../dist/index.html?ui-test#track', import.meta.url).href);
  await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('aria-busy') === 'false');
  await page.locator('[data-action="mode-buildings"]').first().click();
  await idle();
  await host.locator('[data-bd-go="colours"]').click();
  // Changed before they are used: the building stays as it is.
  const before = await value('col-trim');
  await pick('hc-strong', '#2050a0');
  assert.equal(await value('col-trim'), before);
  await page.locator('[data-bd-house-use]').click();
  assert.deepEqual([await value('col-set'), await value('col-trim'), await value('col-doors')], ['house', '#2050a0', '#2050a0']);
  // From now on it follows them, one step to go back over each.
  await pick('hc-strong', '#a02020');
  assert.equal(await value('col-trim'), '#a02020');
  await page.locator('[name="hc-use-roof"]').selectOption('strong');
  assert.equal(await value('col-roof'), '#a02020');
  await shot('card');
  // A colour of its own for one surface: no longer in the house colours, and left alone by them.
  await pick('col-doors', '#101010');
  assert.equal(await value('col-set'), 'custom');
  await pick('hc-strong', '#20a040');
  assert.equal(await value('col-doors'), '#101010');
  assert.equal(await value('col-trim'), '#a02020');
  // Every standard building opened from now on, and after opening the app again.
  await host.locator('[name="hc-every"]').check();
  await host.locator('[data-bd-preset="shed"]').click();
  await idle();
  assert.deepEqual([await value('col-set'), await value('col-trim')], ['house', '#20a040']);
  await host.locator('[name="hc-every"]').uncheck();
  await host.locator('[data-bd-preset="garage"]').click();
  await idle();
  assert.equal(await value('col-set'), 'material');

  // The sets.
  await browse(page);
  await page.locator('[data-bw-group="sets"]').click();
  assert.equal(await page.locator('.bw-set').count(), BUILDING_SETS.length);
  assert.ok(await page.locator('.bw-filter').isHidden());
  await shot('sets');
  const club = BUILDING_SETS[0];
  assert.equal(await page.locator('[data-bw-member]').count(), club.buildings.length);
  await page.locator('[data-bw-save-set]').click();
  await page.locator('[data-bw-save-set]', { hasText: 'Saved' }).waitFor();
  assert.ok(await page.locator('[data-bw-save-set]').isDisabled());
  assert.equal(await page.locator('[data-bw-group="mine"] span').textContent(), String(club.buildings.length));
  await page.locator('[data-bw-group="mine"]').click();
  assert.equal(await page.locator('.bw-card').count(), club.buildings.length);
  assert.ok(await page.locator('.bw-filter').isVisible());
  // One opened, in my house colours.
  await page.locator('[data-bw-group="sets"]').click();
  await page.locator('[data-bw-house="1"]').click();
  await page.locator('[data-bw-member="stall-kiosk"]').click();
  await page.locator('.bd-browse').waitFor({ state: 'hidden' });
  await idle();
  assert.deepEqual([await value('col-set'), await value('col-trim')], ['house', '#20a040']);
  // A narrow window.
  await page.setViewportSize({ width: 760, height: 900 });
  await browse(page);
  await shot('sets-narrow');
  assert.deepEqual(errors, []);
  console.log('House colours and sets: ok');
} finally {
  await browser.close();
}
