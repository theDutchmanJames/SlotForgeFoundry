// Roofs and floors that lift off, cable exits, air slots, places for a device and
// for cars on the Buildings page, in a fresh offline browser profile: the standard
// buildings that show them, and each switched on with the page's own controls.
// Pictures in test-results/slot-car-rooms/.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { ROOM_PRESETS } from '../src/building-presets-rooms.ts';
import { buildingsPage } from './buildings-ui.ts';

const only = process.argv.slice(2);
const executablePath = process.env.SLOT_FORGE_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/chromium'].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, offline: true })).newPage();
page.setDefaultTimeout(30000);
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
const output = new URL('../test-results/slot-car-rooms/', import.meta.url);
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
  await page.waitForTimeout(600);
  await noError(name + ' ' + value);
  await idle();
  await noError(name + ' ' + value);
};
try {
  await page.goto(new URL('../dist/index.html', import.meta.url).href + '?ui-test#track');
  await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('aria-busy') === 'false');
  await page.locator('[data-action="mode-buildings"]').first().click();
  await idle();
  for (const p of ROOM_PRESETS) {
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
  const hidden = (name: string) => host.locator(`[name="${name}"]`).evaluate((e) => !!e.closest('[hidden]'));
  const card = (name: string) => host.locator('.bd-form').screenshot({ path: fileURLToPath(new URL(name + '.png', output)) });
  if (!only.length || only.includes('inside')) {
    // The roof hidden, to look in.
    for (const p of ROOM_PRESETS) {
      await host.locator(`[data-bd-preset="${p.id}"]`).first().click();
      await idle();
      // The eye of the whole group.
      for (const eye of await host.locator('.bd-eye').all()) if (/(^| )roof/.test((await eye.getAttribute('data-bd-eye')) ?? '') && (await eye.getAttribute('aria-pressed')) === 'false') await eye.click();
      await turn(0, 90, 2);
      await snap(p.id + '-open');
    }
  }
  if (!only.length || only.includes('add-on')) {
    await host.locator('[data-bd-preset="classic"]').first().click();
    await idle();
    assert.equal(await hidden('liftPlay'), true, 'glued, there is no play');
    assert.equal(await hidden('liftFloors'), true, 'one storey, no floors');
    await set('liftRoof', 'lift');
    assert.equal(await hidden('liftPlay'), false);
    await set('liftPlay', '0.4');
    await host.getByRole('tab', { name: 'Roof' }).or(host.getByRole('button', { name: 'Roof', exact: true })).first().click();
    await host.locator('[name="liftRoof"]').scrollIntoViewIfNeeded();
    await card('fields-lift');
    for (const type of ['cable', 'vents', 'device', 'cars']) {
      await host.locator('[data-bd-preset="classic"]').first().click();
      await idle();
      await host.locator(`[data-bd-add-extra="${type}"]`).click();
      await idle();
      await noError(type + ' added');
      const n = (await host.locator('[data-bd-remove-extra]').count()) - 1, at = (key: string) => `ex-${n}-${key}`;
      assert.equal(await host.locator(`[name="${at('type')}"]`).inputValue(), type);
      await host.locator(`[name="${at(type === 'vents' ? 'in' : type === 'cable' ? 'kind' : 'storey')}"]`).scrollIntoViewIfNeeded();
      await card('fields-' + type);
      await snap('add-' + type);
      if (type === 'cable') { assert.equal(await hidden(at('above')), true); await set(at('kind'), 'hole'); assert.equal(await hidden(at('above')), false); assert.equal(await hidden(at('cableHigh')), true); }
      if (type === 'vents') { await set(at('rows'), '3'); assert.equal(await hidden(at('x')), true); }
      if (type === 'device') { await set(at('held'), 'none'); assert.equal(await hidden(at('gap')), true); }
      if (type === 'cars') assert.equal(await hidden(at('sides')), true, 'one level has no uprights');
    }
  }
  assert.deepEqual(errors, []);
  console.log('Slot car rooms: no errors');
} catch (e) {
  await page.screenshot({ path: fileURLToPath(new URL('failed.png', output)) });
  throw e;
} finally {
  await browser.close();
}
