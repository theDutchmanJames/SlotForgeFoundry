// The works yard on the Buildings page, in a fresh offline browser profile: the
// standard buildings of the group Industry, and a factory chimney added with
// the page's own button and changed there. Pictures in test-results/industry/.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { INDUSTRY_PRESETS } from '../src/building-presets-industry.ts';
import { buildingsPage } from './buildings-ui.ts';

const only = process.argv.slice(2);
const executablePath = process.env.SLOT_FORGE_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/chromium'].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, offline: true })).newPage();
page.setDefaultTimeout(60000);
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
const output = new URL('../test-results/industry/', import.meta.url);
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
  for (const p of INDUSTRY_PRESETS) {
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
  if (!only.length || only.includes('add-on')) {
    // Added to a building with the page's own button, then every shape and top of it.
    await host.locator('[data-bd-preset="works-office"]').first().click();
    await idle();
    await host.locator('[data-bd-add-extra="factorychimney"]').click();
    await idle();
    await noError('factory chimney added');
    const n = (await host.locator('[data-bd-remove-extra]').count()) - 1;
    assert.equal(await host.locator(`[name="ex-${n}-type"]`).inputValue(), 'factorychimney');
    await snap('add-on');
    for (const shape of ['square', 'eight', 'round']) { await set(`ex-${n}-shape`, shape); await snap('add-on-' + shape); }
    for (const crown of ['arcade', 'flare', 'plain', 'broken']) { await set(`ex-${n}-crown`, crown); await snap('add-on-' + crown); }
    // The height of the block goes with the block.
    await set(`ex-${n}-plinth`, 'steps');
    assert.equal(await host.locator(`[name="ex-${n}-plinthHeight"]`).evaluate((e) => !!e.closest('[hidden]')), true);
    await set(`ex-${n}-plinth`, 'panels');
    assert.equal(await host.locator(`[name="ex-${n}-plinthHeight"]`).evaluate((e) => !!e.closest('[hidden]')), false);
  }
  assert.deepEqual(errors, []);
  console.log('Industry: no errors');
} finally {
  await browser.close();
}
