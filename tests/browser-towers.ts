// Towers and glass roofs on the Buildings page, in a fresh offline browser
// profile: the standard buildings that show them, and each of the four add-ons
// added with the page's own button and changed there. Pictures in test-results/towers/.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { TOWER_PRESETS } from '../src/building-presets-towers.ts';
import { buildingsPage } from './buildings-ui.ts';

const only = process.argv.slice(2);
const executablePath = process.env.SLOT_FORGE_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/chromium'].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, offline: true })).newPage();
page.setDefaultTimeout(60000);
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
const output = new URL('../test-results/towers/', import.meta.url);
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
  for (const p of TOWER_PRESETS) {
    if (only.length && !only.includes(p.id)) continue;
    await host.locator(`[data-bd-preset="${p.id}"]`).first().click();
    await idle();
    await noError(p.id);
    await snap(p.id);
    await turn(-260, -20, 4);
    await snap(p.id + '-side');
    await turn(420, 60, 3);
    await snap(p.id + '-close');
    await host.locator('[data-bd-look="front"]').click();
    await snap(p.id + '-front');
    await host.locator('[data-bd-look="iso"]').click();
  }
  if (!only.length || only.includes('add-on')) {
    // Each added to a building with the page's own button, then changed there.
    const add = async (type: string) => {
      await host.locator('[data-bd-preset="' + (type === 'lantern' ? 'classic' : 'works-office') + '"]').first().click();
      await idle();
      await host.locator(`[data-bd-add-extra="${type}"]`).click();
      await idle();
      await noError(type + ' added');
      const n = (await host.locator('[data-bd-remove-extra]').count()) - 1;
      assert.equal(await host.locator(`[name="ex-${n}-type"]`).inputValue(), type);
      await snap('add-' + type);
      return (key: string) => `ex-${n}-${key}`;
    };
    const hidden = (name: string) => host.locator(`[name="${name}"]`).evaluate((e) => !!e.closest('[hidden]'));
    let at = await add('cornertower');
    assert.equal(await hidden(at('start')), true, 'on the ground it has no start height');
    for (const shape of ['square', 'eight', 'round']) { await set(at('shape'), shape); await snap('corner-' + shape); }
    for (const roof of ['dome', 'bell', 'flat']) { await set(at('roof'), roof); await snap('corner-' + roof); }
    assert.equal(await hidden(at('finial')), true, 'battlements have no finial');
    at = await add('clocktower');
    for (const belfry of ['open', 'bell']) { await set(at('belfry'), belfry); await snap('clock-' + belfry); }
    at = await add('lantern');
    for (const roof of ['gable', 'glass', 'flat']) { await set(at('roof'), roof); await snap('lantern-' + roof); }
    await add('glassroof');
  }
  assert.deepEqual(errors, []);
  console.log('Towers: no errors');
} finally {
  await browser.close();
}
