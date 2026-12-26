// The Broken walls card of a box building: a hole with rubble, only the outer
// layer, on a storey above, that storey removed again, one step to undo, and
// the same after opening again. In a fresh offline browser profile.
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
const kept = () => page.evaluate(() => { const b = JSON.parse(localStorage.getItem('foundry.building')!); return (b.building ?? b).damage; });
const open = async () => {
  await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('aria-busy') === 'false');
  for (let i = 0; i < 20 && !(await page.locator('#buildings-page .bd-form').count()); i++) {
    await page.locator('[data-action="mode-buildings"]').first().click();
    await page.waitForTimeout(500);
  }
  await idle();
};
try {
  await page.goto(process.env.SLOT_FORGE_PAGE ?? new URL('../dist/index.html', import.meta.url).href);
  await open();
  const rows = host.locator('.bd-breaches [name^="br-kind-"]');
  assert.equal(await rows.count(), 0);
  await host.locator('[data-bd-add-breach]').click();
  await idle();
  assert.equal(await rows.count(), 1);
  let [hole] = await kept();
  assert.equal(hole.kind, 'hole', 'the roof is on: a hole');
  assert.equal(hole.edge, 'bricks');
  await host.locator('[name="br-rubble-0"]').fill('24');
  await host.locator('[name="br-rubble-0"]').press('Tab');
  await idle();
  assert.match(await partsText(page), /Rubble 1\n/);
  await host.locator('[name="br-kind-0"]').selectOption('skin');
  await idle();
  [hole] = await kept();
  assert.deepEqual([hole.kind, hole.rubble], ['skin', 24]);
  console.log('✓ A hole or a fallen outer layer in any wall, with its rubble');
  await host.locator('[data-bd-back]').click();
  await idle();
  assert.equal(await host.locator('[name="br-kind-0"]').inputValue(), 'hole', 'one step back');
  // Only with the roof off does the top of a wall break; the page says so and keeps what it was.
  await host.locator('[name="br-kind-0"]').selectOption('top');
  await page.waitForFunction(() => /leave the roof out first/.test(document.querySelector('#buildings-page .bd-error')?.textContent ?? ''));
  await host.locator('[name="br-kind-0"]').selectOption('hole');
  await idle();
  const before = await kept();
  await page.reload();
  await open();
  assert.deepEqual(await kept(), before, 'the same after opening again');
  assert.equal(await rows.count(), 1);
  await host.locator('[data-bd-remove-breach="0"]').click();
  await idle();
  assert.equal(await rows.count(), 0);
  assert.doesNotMatch(await partsText(page), /Rubble/);
  console.log('✓ One step to undo, kept after opening again, and removed');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
