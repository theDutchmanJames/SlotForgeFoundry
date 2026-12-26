// Buildings made for slot cars, in a fresh offline browser profile: one that
// lifts off the track, half depth against a backdrop, and one fitted in a bend
// of the Track Planner. Pictures in test-results/slot-car-buildings/.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { BEHIND_IDS } from '../src/building-presets-behind.ts';
import { buildingsPage } from './buildings-ui.ts';

const only = process.argv.slice(2);
const executablePath = process.env.SLOT_FORGE_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/chromium'].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, offline: true })).newPage();
page.setDefaultTimeout(20000);
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
const output = new URL('../test-results/slot-car-buildings/', import.meta.url);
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
/** What had to go stays on the screen until the next change: read, and put away. */
const said = async () => { const text = (await host.locator('.bd-message').textContent())!; await host.locator('.bd-message').evaluate((e: HTMLElement) => { e.hidden = true; }); return text; };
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
  const hidden = (name: string) => host.locator(`[name="${name}"]`).evaluate((e) => !!e.closest('[hidden]'));
  const start = async (id: string) => { await host.locator(`[data-bd-preset="${id}"]`).first().click(); await idle(); await noError(id); };
  const go = (tab: string) => host.locator(`[data-bd-go="${tab}"]`).click();
  if (!only.length || only.includes('behind')) {
    for (const id of BEHIND_IDS) {
      await start(id);
      await snap(id);
      await turn(-560, 20, 3);
      await snap(id + '-back');
      await host.locator('[data-bd-look="front"]').click();
      await snap(id + '-front');
      await host.locator('[data-bd-look="iso"]').click();
    }
    // Any box building, by its card.
    await start('townhouse');
    await go('walls');
    assert.equal(await hidden('hdDeep'), true, 'a free building has no depth to keep');
    await put('hdSide', 'back');
    await host.locator('.bd-message').filter({ hasText: 'Left out' }).waitFor();
    console.log(await said());
    await idle();
    await noError('cut');
    assert.equal(await hidden('hdDeep'), false);
    await set('hdBack', 'holes');
    await host.locator('[data-bd-card="backdrop"]').scrollIntoViewIfNeeded();
    await snap('card-backdrop', true);
    await turn(-560, 20, 2);
    await snap('townhouse-back');
    await host.locator('[data-bd-look="iso"]').click();
    await set('hdDeep', '70');
    assert.equal(await host.locator('[name="depth"]').inputValue(), '70');
    await put('hdDeep', '4');
    await host.locator('.bd-error').waitFor({ state: 'visible' });
    assert.match((await host.locator('.bd-error').textContent())!, /at least 16 mm deep/);
    assert.equal(await host.locator('[name="hdDeep"]').inputValue(), '70', 'the field shows what the building has');
    await set('hdSide', 'none');
    await start('townhouse');
    await go('walls');
    await put('hdSide', 'left');
    await host.locator('.bd-message').filter({ hasText: 'Left out' }).waitFor();
    console.log(await said());
    await idle();
    await noError('cut at the left');
    await snap('townhouse-end-off');
  }
  if (!only.length || only.includes('lift')) {
    await start('clubhouse-over-track');
    await snap('lift-plates');
    await put('apart', '100');
    await turn(-40, -70, 1);
    await snap('lift-plates-apart');
    await put('apart', '0');
    const seat = host.locator('[name$="-seat"]').first();
    await seat.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    const name = (await seat.getAttribute('name'))!;
    await set(name, 'feet');
    assert.equal(await hidden(name + 'Play'), false);
    await set(name, 'none');
    assert.equal(await hidden(name + 'Play'), true, 'play only with something to drop over');
  }
  if (!only.length || only.includes('planner')) {
    await start('clubhouse-over-track');
    await host.locator('[data-bd="save"]').click();
    await idle();
    const panel = page.locator('#track-planner'), planIdle = () => page.waitForFunction(() => !document.querySelector('#track-planner')!.hasAttribute('aria-busy'), null, { timeout: 120000 });
    const cmd = async (key: string) => { await panel.locator(`[data-pl="${key}"]`).first().click(); await planIdle(); };
    const field = (key: string) => panel.locator(`[data-pl-field="${key}"]`);
    const type = async (key: string, value: string) => { await field(key).fill(value); await field(key).press('Tab'); await page.waitForTimeout(100); await planned(); };
    const note = async () => (await panel.locator('[data-pl-infill]').textContent())!;
    const planned = () => page.waitForFunction(() => { const n = document.querySelector('[data-pl-infill]'); return !!n && !/Finding/.test(n.textContent!); }, null, { timeout: 90000 });
    await page.locator('[data-action="mode-planner"]').first().click();
    await panel.waitFor();
    await cmd('new');
    await panel.locator('[data-pl="pack-menu"]').click();
    await panel.locator('[data-pl-pack]').filter({ has: page.getByText('SlotForge Basic', { exact: true }) }).click();
    const add = async (what: RegExp) => { await panel.getByRole('button', { name: what }).first().click(); await planIdle(); };
    // Two straights, half a turn, two straights back.
    const pieces = await panel.locator('.pl-cards').innerText();
    console.log(pieces.replace(/\n+/g, ' | ').slice(0, 600));
    for (let i = 0; i < 2; i++) await add(/^Full straight/);
    for (let i = 0; i < 6; i++) await add(/^R1 corner/);
    for (let i = 0; i < 2; i++) await add(/^Full straight/);
    await cmd('fit');
    await cmd('shelf-homes');
    assert.equal(await panel.locator('[data-infill^="bend-"]').count(), 1, 'one bend');
    await panel.locator('[data-infill="bend-0"]').click();
    await planIdle();
    await planned();
    console.log(await note());
    await snap('bend-settings', true);
    await type('fill-gap', '20');
    await type('fill-walls', '12');
    console.log(await note());
    await type('fill-gap', '195');
    await page.waitForTimeout(500);
    assert.match(await note(), /too tight for a building 195 mm from the track: a gap of at most \d+ mm/);
    await type('fill-walls', '8');
    await type('fill-gap', '10');
    await page.waitForTimeout(500);
    await field('fill-roof').evaluate((e: HTMLSelectElement) => { e.value = 'hip'; e.dispatchEvent(new Event('change', { bubbles: true })); });
    await planned();
    await page.waitForTimeout(600);
    assert.ok(await field('fill-pitch').isVisible());
    await snap('bend-hip', true);
    await cmd('fill-make');
    assert.match((await panel.locator('.pl-home-place').textContent())!, /./);
    await snap('bend-plan', true);
    await cmd('solid');
    await page.waitForTimeout(2500);
    await snap('bend-3d', true);
    await cmd('plan');
    // Opened in Buildings and brought back.
    await cmd('b-edit');
    await idle();
    await noError('opened');
    await snap('bend-in-buildings', true);
    await page.locator('[data-action="mode-planner"]').first().click();
    await planIdle();
    // From a piece of the bend itself.
    await cmd('undo');
    await panel.locator('.planner-map [data-node]').nth(3).click({ force: true }).catch(() => {});
    await planIdle();
    if (await panel.locator('[data-pl="fill-here"]').isVisible()) { await cmd('fill-here'); await planned(); console.log('from the piece: ' + (await note())); await cmd('fill-cancel'); assert.equal(await panel.locator('[data-pl-infill]').count(), 0); } else console.log('NO PIECE CHOSEN');
    // Over the track: whether the cars fit.
    await cmd('shelf-homes');
    await panel.locator('.pl-homes [data-home]').filter({ hasText: /Clubhouse/ }).click();
    await planIdle();
    for (const [key, value] of [['homeX', '200'], ['homeY', '12'], ['homeA', '80']]) await field(key).fill(value);
    await cmd('b-place');
    await cmd('b-snap');
    const says = (await panel.locator('[data-pl-headroom]').first().textContent())!;
    console.log(says);
    assert.match(says, /spans the track, [\d.]+ mm clear above the road over the cars/);
    await snap('over-track', true);
    await cmd('solid');
    await page.waitForTimeout(2000);
    await snap('over-track-3d', true);
  }
  assert.deepEqual(errors, []);
  console.log('Buildings for slot cars: no errors');
} finally {
  await browser.close();
}
