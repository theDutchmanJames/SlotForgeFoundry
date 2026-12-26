// Loading docks, pipes and ducts, and conveyor bridges on the Buildings page, in
// a fresh offline browser profile: the standard buildings of the group Industry,
// and both extras added with the page's own button and changed there. Pictures in
// test-results/docks/.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { DOCK_PRESETS } from '../src/building-presets-docks.ts';
import { buildingsPage } from './buildings-ui.ts';

const only = process.argv.slice(2);
const executablePath = process.env.SLOT_FORGE_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/chromium'].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, offline: true })).newPage();
page.setDefaultTimeout(60000);
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
const output = new URL('../test-results/docks/', import.meta.url);
await mkdir(output, { recursive: true });
const host = buildingsPage(page);
const idle = () => page.waitForFunction(() => { const h = document.querySelector('#buildings-page'); return h && h.querySelector<HTMLElement>('.bd-message')!.hidden && !h.querySelector<HTMLButtonElement>('[data-bd="save"]')!.disabled; });
const snap = async (name: string) => { await page.waitForTimeout(400); await host.locator('.bd-centre').screenshot({ path: fileURLToPath(new URL(name + '.png', output)) }); };
/** Turn the view: right and up, in pixels dragged. */
const turn = async (dx: number, dy: number, zoom = 0) => {
  const b = (await page.locator('#buildings-page .bd-model').boundingBox())!, x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + dy, { steps: 6 }); await page.mouse.up();
  for (let i = 0; i < Math.abs(zoom); i++) { await page.mouse.wheel(0, zoom > 0 ? -200 : 200); await page.waitForTimeout(60); }
};
const noError = async (what: string) => assert.equal(await host.locator('.bd-error').isVisible(), false, what + ': ' + (await host.locator('.bd-error').textContent()));
const set = async (name: string, value: string) => {
  await host.locator(`[name="${name}"]`).evaluate((e: HTMLInputElement, v) => { e.value = v; for (const t of ['input', 'change']) e.dispatchEvent(new Event(t, { bubbles: true })); }, value);
  await page.waitForTimeout(300);
  await idle();
  await noError(name + ' ' + value);
};
try {
  await page.goto(new URL('../dist/index.html', import.meta.url).href + '?ui-test#track');
  await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('aria-busy') === 'false');
  await page.locator('[data-action="mode-buildings"]').first().click();
  await idle();
  for (const p of DOCK_PRESETS) {
    if (only.length && !only.includes(p.id)) continue;
    await host.locator(`[data-bd-preset="${p.id}"]`).first().click();
    await idle();
    await noError(p.id);
    await snap(p.id);
    await turn(-260, -20, 4);
    await snap(p.id + '-side');
    await turn(420, -60, 3);
    await snap(p.id + '-close');
  }
  if (!only.length || only.includes('added')) {
    // Added to a plain garage with the page's own button, then changed: a field that says nothing stays away.
    await host.locator('[data-bd-preset="garage"]').first().click();
    await idle();
    const shown = (name: string) => host.locator(`[name="${name}"]`).evaluate((e) => !e.closest('label')!.hidden);
    await host.locator('[data-bd-add-extra="dock"]').click();
    await idle();
    await noError('loading dock added');
    assert.equal(await host.locator('[name="ex-0-type"]').inputValue(), 'dock');
    assert.equal(await shown('ex-0-headroom'), false);
    await snap('dock-added');
    await set('ex-0-canopy', 'flat');
    assert.equal(await shown('ex-0-headroom'), true);
    await set('ex-0-held', 'posts');
    await snap('dock-canopy');
    await host.locator('[data-bd-add-extra="pipes"]').click();
    await idle();
    await noError('pipes added');
    assert.equal(await shown('ex-1-length'), false);
    await snap('pipes-added');
    await set('ex-1-kind', 'duct');
    assert.equal(await shown('ex-1-count'), false);
    await host.locator('[data-bd-add-extra="buttress"]').click();
    await idle();
    await noError('buttresses added');
    assert.equal(await host.locator('[name="ex-2-type"]').inputValue(), 'buttress');
    await snap('buttress-added');
    // One alone would stand across the window in the middle of this wall: refused, with a place where it can go.
    await host.locator('[name="ex-2-count"]').evaluate((e: HTMLInputElement) => { e.value = '1'; for (const t of ['input', 'change']) e.dispatchEvent(new Event(t, { bubbles: true })); });
    await page.waitForFunction(() => /across a window or a door/.test(document.querySelector('#buildings-page .bd-error')!.textContent!));
    const place = /at (\d+) mm from the left end/.exec((await host.locator('.bd-error').textContent())!)![1];
    await set('ex-2-at', place);
    assert.equal(await shown('ex-2-spacing'), false);
    await snap('one-buttress');
    await snap('duct');
  }
  assert.deepEqual(errors, []);
  console.log('Docks, pipes and conveyors: no errors');
} finally {
  await browser.close();
}
