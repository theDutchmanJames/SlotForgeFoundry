// The buildings of the old airfield, opened from Browse buildings in a fresh
// offline browser profile: each fits, and is pictured whole and apart.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { AIRFIELD_PRESETS } from '../src/building-presets-airfield.ts';
import { buildingsPage } from './buildings-ui.ts';

const executablePath = process.env.SLOT_FORGE_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/chromium'].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, offline: true });
const page = await context.newPage();
page.setDefaultTimeout(60000);
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
const output = new URL('../test-results/airfield/', import.meta.url);
await mkdir(output, { recursive: true });
const host = buildingsPage(page), only = process.argv.slice(2);
const idle = () => page.waitForFunction(() => { const h = document.querySelector('#buildings-page'); return h && h.querySelector<HTMLElement>('.bd-message')!.hidden && !h.querySelector<HTMLButtonElement>('[data-bd="save"]')!.disabled; });
const snap = (name: string) => host.locator('.bd-centre').screenshot({ path: fileURLToPath(new URL(name + '.png', output)) });
try {
  await page.goto(new URL('../dist/index.html', import.meta.url).href + '?ui-test#track');
  await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('aria-busy') === 'false');
  await page.locator('[data-action="mode-buildings"]').first().click();
  await idle();
  for (const { id } of AIRFIELD_PRESETS) {
    if (only.length && !only.includes(id)) continue;
    await host.locator('[data-bd-preset="' + id + '"]').click();
    await idle();
    assert.equal(await host.locator('.bd-error').isVisible(), false, id);
    assert.match((await host.locator('[data-bd-fit]').textContent()) as string, /^Fits/, id);
    await snap(id);
    // Seen from the back, then in parts.
    const box = (await host.locator('.bd-model').boundingBox())!, [x, y] = [box.x + box.width / 2, box.y + box.height * 0.7];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 330, y, { steps: 6 });
    await page.mouse.up();
    await host.locator('.bd-centre button').filter({ hasText: /^Fit$/ }).click();
    await page.waitForTimeout(400);
    await snap(id + '-back');
    await host.locator('[data-bd-view="apart"]').click();
    await page.waitForTimeout(400);
    await snap(id + '-apart');
    await host.locator('[data-bd-view="model"]').click();
  }
  // The doors' settings go with the doors.
  if (!only.length) {
    await host.locator('[data-bd-preset="airfield-hangar"]').click();
    await idle();
    const hidden = () => page.locator('[name="rk-hangar-count"]').evaluate((e) => e.closest('label')!.hidden);
    assert.equal(await hidden(), false);
    await host.locator('[name="rk-hangar-doors"]').selectOption('none');
    await idle();
    assert.equal(await hidden(), true, 'no doors, no leaves to choose');
  }
  assert.deepEqual(errors, []);
  console.log('PASS: the airfield buildings open, fit and show.');
} finally {
  await browser.close();
}
