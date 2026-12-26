// Patches of another material on a wall of the Buildings page, in a fresh offline
// browser profile: added with the page's own button, given a place with one click
// and in millimetres, on a storey above, refused where two overlap, removed and
// undone. Pictures in test-results/wall-patches/.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { buildingsPage } from './buildings-ui.ts';

const executablePath = process.env.SLOT_FORGE_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/chromium'].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, offline: true })).newPage();
page.setDefaultTimeout(60000);
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
const output = new URL('../test-results/wall-patches/', import.meta.url);
await mkdir(output, { recursive: true });
const host = buildingsPage(page);
const idle = () => page.waitForFunction(() => { const h = document.querySelector('#buildings-page'); return h && h.querySelector<HTMLElement>('.bd-message')!.hidden && !h.querySelector<HTMLButtonElement>('[data-bd="save"]')!.disabled; });
const snap = async (name: string, whole = false) => { await page.waitForTimeout(400); await (whole ? page : host.locator('.bd-centre')).screenshot({ path: fileURLToPath(new URL(name + '.png', output)) }); };
const noError = async (what: string) => assert.equal(await host.locator('.bd-error').isVisible(), false, what + ': ' + (await host.locator('.bd-error').textContent()));
const put = (name: string, value: string) => host.locator(`[name="${name}"]`).evaluate((e: HTMLInputElement, v) => { e.value = v; for (const t of ['input', 'change']) e.dispatchEvent(new Event(t, { bubbles: true })); }, value);
const set = async (name: string, value: string) => {
  await put(name, value);
  await page.waitForTimeout(300);
  await idle();
  await noError(name + ' ' + value);
};
const click = async (selector: string) => {
  await host.locator(selector).click();
  await page.waitForTimeout(200);
  await idle();
  await noError(selector);
};
const read = (name: string) => host.locator(`[name="${name}"]`).inputValue();
const place = async (i: number) => (await Promise.all(['start', 'end', 'from', 'to'].map((k) => read('pa-' + k + '-' + i)))).map(Number);
try {
  await page.goto(new URL('../dist/index.html', import.meta.url).href + '?ui-test#track');
  await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('aria-busy') === 'false');
  await page.locator('[data-action="mode-buildings"]').first().click();
  await idle();
  await host.locator('[data-bd-preset="garage"]').first().click();
  await idle();
  await set('door', 'none');
  await click('[data-bd-go="walls"]');
  await click('[data-bd-wall-texture="brick"]');
  const L = Number(await read('width')), H = Number(await read('height'));
  // The right half in boards, then higher up, with a strip round it.
  await click('[data-bd-add-patch]');
  assert.equal(await read('pa-texture-0'), 'boards');
  assert.deepEqual(await place(0), [L / 2, L, 0, H]);
  assert.equal(await host.locator('[data-bd-patch-place="0:right"]').getAttribute('aria-pressed'), 'true');
  await snap('right-half', true);
  await click('[data-bd-patch-place="0:upper"]');
  assert.deepEqual(await place(0), [0, L, Math.round(H * 5) / 10, H]);
  assert.equal(await host.locator('[data-bd-patch-place="0:upper"]').getAttribute('aria-pressed'), 'true');
  await snap('upper-half');
  await click('[data-bd-patch-place="0:right"]');
  // A second, over the first: refused, and right again once it is moved.
  await click('[data-bd-add-patch]');
  assert.deepEqual(await place(1), [0, L / 2, 0, H], 'the half that is free');
  await put('pa-end-1', String(L));
  await page.waitForFunction(() => /Patch 2.*lies over patch 1 on the front wall/.test(document.querySelector('#buildings-page .bd-error')!.textContent!));
  await set('pa-end-1', '40');
  await set('pa-start-1', '12');
  await set('pa-from-1', '14');
  await set('pa-to-1', '50');
  await set('pa-texture-1', 'plain');
  await set('pa-strip-1', '3');
  await snap('panel');
  await host.locator('[data-bd-look="front"]').click();
  await snap('panel-front');
  await host.locator('[data-bd-look="iso"]').click();
  // The same patches wait on the ground floor while a storey above has its own.
  await host.locator('[data-bd-add-storey]').click();
  await idle();
  await click('[data-bd-go="walls"]');
  assert.equal(await host.locator('[data-bd-remove-patch]').count(), 0);
  await click('[data-bd-add-patch]');
  assert.equal(await read('pa-texture-0'), 'brick', 'bricks on a plain wall');
  await set('pa-texture-0', 'stone');
  await click('[data-bd-patch-place="0:bay"]');
  await snap('two-storeys', true);
  await host.locator('[data-bd-storey="0"]').click();
  await idle();
  await click('[data-bd-go="walls"]');
  assert.equal(await host.locator('[data-bd-remove-patch]').count(), 2);
  assert.deepEqual(await place(1), [12, 40, 14, 50]);
  // Off again, and back with Undo.
  await click('[data-bd-remove-patch="1"]');
  assert.equal(await host.locator('[data-bd-remove-patch]').count(), 1);
  await page.keyboard.press('Control+z');
  await page.waitForFunction(() => document.querySelectorAll('[data-bd-remove-patch]').length === 2);
  await idle();
  await noError('undo');
  assert.deepEqual(errors, []);
  console.log('Patches on a wall: no errors');
} finally {
  await browser.close();
}
