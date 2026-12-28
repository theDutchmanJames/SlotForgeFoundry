// The Broken walls card of a shaped and of a connected building: the breaks of
// the storey or the section chosen, with rubble, one step to undo, removed
// again, and the same after opening again. In a fresh offline browser profile.
// With --gl it also takes pictures.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { buildingsPage, partsText } from './buildings-ui.ts';

const executablePath = process.env.SLOT_FORGE_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/chromium'].find(existsSync);
const gl = process.argv.includes('--gl');
const browser = await chromium.launch({ executablePath, headless: true, args: gl ? [] : ['--disable-webgl'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, offline: true })).newPage();
page.setDefaultTimeout(60000);
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
const host = buildingsPage(page);
const output = new URL('../test-results/shell-breaks/', import.meta.url);
await mkdir(output, { recursive: true });
const snap = async (name: string) => { if (gl) { await page.waitForTimeout(1500); await page.screenshot({ path: fileURLToPath(new URL(name + '.png', output)) }); } };
const idle = async () => {
  await page.waitForTimeout(250);
  try {
    await page.waitForFunction(() => { const h = document.querySelector('#buildings-page'); return h && h.querySelector<HTMLElement>('.bd-message')?.hidden && !h.querySelector<HTMLButtonElement>('[data-bd="save"]')!.disabled; });
  } catch {
    throw Error('Not idle: ' + (await host.locator('.bd-error').textContent()));
  }
};
const kept = () => page.evaluate(() => { const b = JSON.parse(localStorage.getItem('foundry.building')!); return b.building ?? b; });
const open = async () => {
  await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('aria-busy') === 'false');
  for (let i = 0; i < 20 && !(await page.locator('#buildings-page .bd-form').count()); i++) {
    await page.locator('[data-action="mode-buildings"]').first().click();
    await page.waitForTimeout(500);
  }
  await idle();
};
const rows = host.locator('.bd-breaches [name^="br-kind-"]');
const set = async (name: string, value: string) => { await host.locator(`[name="${name}"]`).fill(value); await host.locator(`[name="${name}"]`).press('Tab'); await idle(); };
try {
  await page.goto(process.env.SLOT_FORGE_PAGE ?? new URL('../dist/index.html', import.meta.url).href);
  await open();
  await host.locator('[data-bd-preset="footprint-l"]').click();
  await idle();
  assert.equal(await rows.count(), 0);
  await host.locator('[data-bd-add-breach]').click();
  await idle();
  assert.equal(await rows.count(), 1, 'a broken piece in a wall of the L');
  assert.deepEqual(await host.locator('[name="br-kind-0"] option').evaluateAll((o: HTMLOptionElement[]) => o.map((q) => q.value)), ['hole', 'skin'], 'its roof is always on');
  assert.equal(await host.locator('[name="br-storey-0"]').isVisible(), false);
  await set('br-rubble-0', '24');
  assert.match(await partsText(page), /Rubble 1\n/);
  assert.equal((await kept()).damage[0].rubble, 24);
  await snap('shaped');
  await host.locator('[name="br-kind-0"]').selectOption('skin');
  await idle();
  assert.equal((await kept()).damage[0].kind, 'skin');
  await host.locator('[data-bd-back]').click();
  await idle();
  assert.equal(await host.locator('[name="br-kind-0"]').inputValue(), 'hole', 'one step back');
  // A wrong place is said in words, and put right again.
  await host.locator('[name="br-at-0"]').fill('1');
  await page.waitForFunction(() => /reaches into a corner/.test(document.querySelector('#buildings-page .bd-error')?.textContent ?? ''));
  await set('br-at-0', String((await kept()).damage[0].at));
  const before = (await kept()).damage;
  await page.reload();
  await open();
  assert.deepEqual((await kept()).damage, before, 'the same after opening again');
  assert.equal(await rows.count(), 1);
  await host.locator('[data-bd-remove-breach="0"]').click();
  await idle();
  assert.equal(await rows.count(), 0);
  assert.ok(!('damage' in (await kept())), 'nothing of it is saved');
  assert.doesNotMatch(await partsText(page), /Rubble/);
  console.log('✓ A shaped building: holes and fallen plaster, rubble, one step to undo, kept and removed');

  await host.locator('[data-bd-preset="connected"]').click();
  await idle();
  await host.locator('[data-bd-add-breach]').click();
  await idle();
  assert.equal(await rows.count(), 1);
  assert.equal((await kept()).sections[0].damage.length, 1);
  await host.locator('[data-bd-section="1"]').click();
  await idle();
  assert.equal(await rows.count(), 0, 'the wing has none of its own');
  await host.locator('[data-bd-add-breach]').click();
  await idle();
  await set('br-rubble-0', '20');
  await snap('connected');
  const b = await kept();
  assert.deepEqual([b.sections[0].damage.length, b.sections[1].damage.length, b.sections[1].damage[0].rubble], [1, 1, 20], 'each section keeps its own');
  await host.locator('[data-bd-section="0"]').click();
  await idle();
  assert.equal(await host.locator('[name="br-rubble-0"]').inputValue(), '0', 'back at the hall, its own break');
  console.log('✓ A connected building: each section its own broken pieces');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
