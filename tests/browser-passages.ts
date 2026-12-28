// Passages and sloping ground on the Buildings page, in a fresh offline
// browser profile: the standard buildings that show them, and both add-ons
// added to a plain house with the page's own button and changed there.
// Pictures in test-results/passages/.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { PASSAGE_PRESETS } from '../src/building-presets-passages.ts';
import { buildingsPage } from './buildings-ui.ts';

const only = process.argv.slice(2);
const executablePath = process.env.SLOT_FORGE_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/chromium'].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, offline: true })).newPage();
page.setDefaultTimeout(20000);
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
const output = new URL('../test-results/passages/', import.meta.url);
await mkdir(output, { recursive: true });
const host = buildingsPage(page);
const idle = () => page.waitForFunction(() => { const h = document.querySelector('#buildings-page'); return h && h.querySelector<HTMLElement>('.bd-message')!.hidden && !h.querySelector<HTMLButtonElement>('[data-bd="save"]')!.disabled; });
const snap = async (name: string, all = false) => { await page.waitForTimeout(400); await (all ? page : host.locator('.bd-centre')).screenshot({ path: fileURLToPath(new URL(name + '.png', output)) }); };
/** Turn the view: right and up, in pixels dragged. */
const turn = async (dx: number, dy: number, zoom = 0) => {
  const b = (await page.locator('#buildings-page .bd-model').boundingBox())!, x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + dy, { steps: 6 }); await page.mouse.up();
  for (let i = 0; i < Math.abs(zoom); i++) { await page.mouse.wheel(0, zoom > 0 ? -200 : 200); await page.waitForTimeout(60); }
};
const noError = async (what: string) => assert.equal(await host.locator('.bd-error').isVisible(), false, what + ': ' + (await host.locator('.bd-error').textContent()));
const put = async (name: string, value: string) => {
  await host.locator(`[name="${name}"]`).evaluate((e: HTMLInputElement, v) => { e.value = v; for (const t of ['input', 'change']) e.dispatchEvent(new Event(t, { bubbles: true })); }, value);
  await page.waitForTimeout(300);
};
const set = async (name: string, value: string) => { await put(name, value); await idle(); await noError(name + ' ' + value); };
try {
  await page.goto(new URL('../dist/index.html', import.meta.url).href + '?ui-test#track');
  await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('aria-busy') === 'false');
  await page.locator('[data-action="mode-buildings"]').first().click();
  await idle();
  for (const p of PASSAGE_PRESETS) {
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
    // Each added to a plain house with the page's own button, then changed there.
    const add = async (type: string) => {
      await host.locator('[data-bd-preset="' + (type === 'passage' ? 'stall-twin' : 'village-tall-house') + '"]').first().click();
      await idle();
      await host.locator(`[data-bd-add-extra="${type}"]`).click();
      await idle();
      await noError(type + ' added');
      const n = (await host.locator('[data-bd-remove-extra]').count()) - 1;
      assert.equal(await host.locator(`[name="ex-${n}-type"]`).inputValue(), type);
      await host.locator(`[name="ex-${n}-${type === 'slope' ? 'low' : 'way'}"]`).evaluate((e) => e.scrollIntoView({ block: 'start' }));
      await snap('add-' + type, true);
      return (key: string) => `ex-${n}-${key}`;
    };
    const hidden = (name: string) => host.locator(`[name="${name}"]`).evaluate((e) => !!e.closest('[hidden]'));
    let at = await add('passage');
    for (const top of ['segment', 'pointed', 'square']) { await set(at('top'), top); await snap('passage-' + top); }
    await set(at('edge'), 'none');
    assert.equal(await hidden(at('edgeWide')), true, 'without stones they have no width');
    await set(at('edge'), 'key');
    await set(at('track'), 'yes');
    await snap('passage-track');
    // Too high: the message says how high it can be, and that works.
    await put(at('height'), '300');
    await host.locator('.bd-error').waitFor({ state: 'visible' });
    const most = /at most ([\d.]+) mm/.exec((await host.locator('.bd-error').textContent()) ?? '')?.[1];
    assert.ok(most, 'it says how high it can be');
    await set(at('height'), most);
    at = await add('slope');
    for (const shape of ['slope', 'level', 'steps']) { await set(at('shape'), shape); assert.equal(await hidden(at('steps')), shape !== 'steps'); await snap('slope-' + shape); }
    for (const low of ['left', 'back', 'right']) { await set(at('low'), low); await snap('slope-' + low); }
  }
  if (!only.length || only.includes('planner')) {
    // On the Track Planner: the road through the clubhouse, and the ground up to the house on a hillside.
    for (const id of ['clubhouse-over-track', 'hillside-house']) {
      await host.locator(`[data-bd-preset="${id}"]`).first().click();
      await idle();
      await host.locator('[data-bd="save"]').click();
      await idle();
    }
    const panel = page.locator('#track-planner'), planIdle = () => page.waitForFunction(() => !document.querySelector('#track-planner')!.hasAttribute('aria-busy'));
    const cmd = async (key: string) => { await panel.locator(`[data-pl="${key}"]`).first().click(); await planIdle(); };
    const field = (key: string) => panel.locator(`[data-pl-field="${key}"]`);
    const place = async (name: RegExp, x: string, y: string, turn: string) => {
      await cmd('shelf-homes');
      const home = panel.locator('.pl-homes [data-home]').filter({ hasText: name });
      // Leaving a field draws the panels again: the shelf may need another click.
      if (!(await home.isVisible())) await cmd('shelf-homes');
      await home.click();
      await planIdle();
      for (const [key, value] of [['homeX', x], ['homeY', y], ['homeA', turn]]) await field(key).fill(value);
      await cmd('b-place');
    };
    await page.locator('[data-action="mode-planner"]').first().click();
    await panel.waitFor();
    await cmd('new');
    await panel.locator('[data-pl="pack-menu"]').click();
    await panel.locator('[data-pl-pack]').filter({ has: page.getByText('SlotForge Basic', { exact: true }) }).click();
    for (let i = 0; i < 3; i++) { await panel.getByRole('button', { name: /^Full straight/ }).click(); await planIdle(); }
    await place(/Clubhouse/, '330', '12', '80');
    await cmd('b-snap');
    assert.equal(await field('homeA').inputValue(), '90', 'it stands square over the road');
    assert.match((await panel.locator('.pl-home-place').textContent())!, /spans the track, [\d.]+ mm clear above the road/);
    await cmd('shelf-ground');
    await panel.locator('[data-ground-add="outside"]').click();
    await planIdle();
    await cmd('ground-tab-shape');
    await field('g-width').fill('330');
    await field('g-width').press('Enter');
    await planIdle();
    await place(/hillside/i, '110', '-290', '0');
    await snap('planner-plan', true);
    await cmd('solid');
    // The gravel comes piece by piece, 48 of them; it shows as it comes.
    const stones = () => page.evaluate(() => performance.now());
    const from = await stones();
    await page.waitForFunction(() => !document.querySelector('.planner-solid')!.hasAttribute('data-dressing'), null, { timeout: 450000 });
    console.log('The gravel took ' + (((await stones()) - from) / 1000).toFixed(0) + ' s');
    await page.waitForTimeout(1500);
    await snap('planner-3d', true);
  }
  assert.deepEqual(errors, []);
  console.log('Passages: no errors');
} finally {
  await browser.close();
}
