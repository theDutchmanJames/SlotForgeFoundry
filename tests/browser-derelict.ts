// Empty buildings on the Buildings page, in a fresh offline browser profile:
// the two standard ones, every state of a window and every damage of a roof
// close by, and their cards: set, undone, saved and opened again. Pictures in
// test-results/derelict/. Give names (presets, windows, roofs, cards) to run
// only those.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { DERELICT_PRESETS } from '../src/building-presets-derelict.ts';
import { buildingsPage } from './buildings-ui.ts';

const only = process.argv.slice(2), wanted = (name: string) => !only.length || only.includes(name);
const executablePath = process.env.SLOT_FORGE_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/chromium'].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, offline: true })).newPage();
page.setDefaultTimeout(30000);
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
const output = new URL('../test-results/derelict/', import.meta.url);
await mkdir(output, { recursive: true });
const host = buildingsPage(page);
const idle = async () => {
  await page.waitForTimeout(300);
  await page.waitForFunction(() => { const h = document.querySelector('#buildings-page'); return h && h.querySelector<HTMLElement>('.bd-message')!.hidden && !h.querySelector<HTMLButtonElement>('[data-bd="save"]')!.disabled; });
};
const noError = async (what: string) => assert.equal(await host.locator('.bd-error').isVisible(), false, what + ': ' + (await host.locator('.bd-error').textContent()));
const snap = async (name: string) => { await page.waitForTimeout(400); await host.locator('.bd-centre').screenshot({ path: fileURLToPath(new URL(name + '.png', output)) }); };
/** Turn the view, in pixels dragged, and come closer. */
const turn = async (dx: number, dy: number, zoom = 0) => {
  const b = (await page.locator('#buildings-page .bd-model').boundingBox())!, x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + dy, { steps: 6 }); await page.mouse.up();
  for (let i = 0; i < Math.abs(zoom); i++) { await page.mouse.wheel(0, zoom > 0 ? -200 : 200); await page.waitForTimeout(60); }
};
const KEY = 'foundry.building';
/** The page opened on a building of its own. */
const open = async (building: object | null) => {
  await page.goto(new URL('../dist/index.html', import.meta.url).href + '?ui-test#track');
  await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('aria-busy') === 'false');
  if (building) {
    await page.evaluate(([key, b]) => localStorage.setItem(key as string, JSON.stringify(b)), [KEY, building] as const);
    await page.reload();
    await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('aria-busy') === 'false');
  }
  await page.locator('[data-action="mode-buildings"]').first().click();
  await idle();
  await noError('open');
};
const FLAT = { overhangFront: 2, overhangBack: 2, overhangLeft: 2, overhangRight: 2 };
const WINDOWS = [
  { wall: 'front', type: 'window', at: 34, width: 34, height: 38, sill: 20, sash: 'sash', across: 2, up: 4, ledge: true, lintel: true, head: 'bricks' },
  { wall: 'front', type: 'window', at: 84, width: 30, height: 42, sill: 18, sash: 'industrial', across: 3, up: 4, shape: 'arch', lintel: true, head: 'keystone' },
  { wall: 'front', type: 'window', at: 134, width: 34, height: 34, sill: 22, frame: true, across: 3, up: 3 },
];
const ROOFS: [string, object][] = [
  ['missing-tiles', { roof: 'gable', pitch: 35, roofTexture: 'pantiles', ridgeTiles: true, chimney: { x: 95, y: 30, width: 12, depth: 10, height: 18, brick: true }, roofDamage: { missing: 30 } }],
  ['bare-rafters', { roof: 'gable', pitch: 30, roofTexture: 'slates', ridgeTiles: true, roofDamage: { missing: 12, bare: 50, bareFrom: 'front' } }],
  ['all-rafters', { roof: 'hip', pitch: 30, roofTexture: 'tile', roofDamage: { bare: 100 } }],
  ['collapsed-corner', { roof: 'gable', pitch: 30, roofTexture: 'tile', roofDamage: { corner: 'front-right', cornerSize: 42 } }],
  ['flat-corner', { roof: 'flat', felt: true, roofDamage: { corner: 'front-right', cornerSize: 45, missing: 20 } }],
  ['sheets', { roof: 'slope', rises: 'back', pitch: 20, roofTexture: 'metal', roofDamage: { missing: 25, bare: 25, bareFrom: 'left' } }],
  ['shingles', { roof: 'gambrel', roofTexture: 'shingle', roofDamage: { missing: 25, corner: 'front-right', cornerSize: 32 } }],
];
try {
  if (wanted('presets')) {
    await open(null);
    for (const p of DERELICT_PRESETS) {
      await host.locator(`[data-bd-preset="${p.id}"]`).first().click();
      await idle();
      await noError(p.id);
      await snap(p.id);
      await turn(-260, 10, 3);
      await snap(p.id + '-side');
      await turn(-420, 90, 2);
      await snap(p.id + '-back');
    }
  }
  if (wanted('windows'))
    for (const state of ['boarded', 'bricked', 'broken']) {
      await open({ width: 168, depth: 90, height: 72, door: 'none', wallTexture: state === 'bricked' ? 'oldbrick' : 'brick', roof: 'flat', ...FLAT, openings: WINDOWS.map((o, i) => ({ ...o, state, statePattern: i + 1 })) });
      await turn(55, -75, 6);
      await snap('windows-' + state);
    }
  if (wanted('roofs'))
    for (const [name, more] of ROOFS) {
      await open({ width: 130, depth: 110, height: 50, door: 'none', wallTexture: 'brick', openings: [], ...FLAT, ...more });
      await turn(0, 60, 4);
      await snap('roof-' + name);
    }
  if (wanted('cards')) await cards();
  assert.deepEqual(errors, []);
  console.log('Empty buildings: no errors');
} finally {
  await browser.close();
}
async function cards() {
  await open({ width: 150, depth: 100, height: 66, door: 'none', roof: 'gable', pitch: 30, wallTexture: 'brick', roofTexture: 'tile', openings: [{ wall: 'front', type: 'window', at: 45, width: 32, height: 32, sill: 20, sash: 'sash' }, { wall: 'back', type: 'window', at: 75, width: 32, height: 32, sill: 20, frame: true }] });
  // The page's own copy of the building, saved at every change.
  const now = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), KEY);
  const press = async (selector: string) => { await host.locator(selector).click(); await idle(); };
  const undo = async () => { await page.locator('#buildings-page [data-bd-back]').click(); await idle(); };
  const fill = async (name: string, v: string) => { await host.locator(`[name="${name}"]`).fill(v); await host.locator(`[name="${name}"]`).press('Tab'); await idle(); };
  const states = async () => (await now()).openings.map((o: { state?: string }) => o.state ?? 'none');
  await press('[data-bd-all-state="boarded"]');
  await noError('all boarded');
  assert.deepEqual(await states(), ['boarded', 'boarded']);
  assert.equal(await host.locator('[data-bd-all-state="boarded"]').getAttribute('aria-pressed'), 'true');
  await host.locator('[data-bd-all-state="boarded"]').scrollIntoViewIfNeeded();
  await page.screenshot({ path: fileURLToPath(new URL('card-windows.png', output)) });
  await undo();
  assert.deepEqual(await states(), ['none', 'none'], 'one step undoes all windows');
  await press('[data-bd-all-state="broken"]');
  await press('[data-bd-all-state="none"]');
  assert.deepEqual(await states(), ['none', 'none'], 'As new clears them all');
  await press('[data-bd-all-state="bricked"]');
  assert.equal(await host.locator('[name="rdMissing"]').isVisible(), false, 'its amounts show once it is on');
  await press('[data-bd-roof-damage="missing"]');
  await press('[data-bd-roof-damage="corner"]');
  await noError('missing and corner');
  assert.equal(await host.locator('[name="rdMissing"]').isVisible(), true);
  assert.equal(await host.locator('[name="rdBare"]').isVisible(), false);
  await fill('rdMissing', '45');
  await fill('rdPattern', '7');
  await host.locator('[name="rdCorner"]').selectOption('back-left', { force: true });
  await idle();
  let rd = (await now()).roofDamage;
  assert.deepEqual([rd.missing, rd.corner, rd.pattern, rd.bare], [45, 'back-left', 7, 0]);
  await host.locator('[data-bd-roof-damage="corner"]').scrollIntoViewIfNeeded();
  await page.screenshot({ path: fileURLToPath(new URL('card-roof.png', output)) });
  await undo();
  assert.equal((await now()).roofDamage.corner, 'front-right');
  assert.equal(await host.locator('[name="rdCorner"]').inputValue(), 'front-right');
  await press('[data-bd-roof-damage="corner"]');
  assert.equal((await now()).roofDamage.corner, 'none');
  await press('[data-bd-roof-damage="bare"]');
  await press('[data-bd-roof-damage="none"]');
  assert.equal((await now()).roofDamage, null, 'Mend the roof clears it');
  assert.equal(await host.locator('[data-bd-roof-damage="none"]').isVisible(), false);
  await undo();
  rd = (await now()).roofDamage;
  assert.ok(rd.missing === 45 && rd.bare > 0);
  // Left off, the roof has no damage; put back, it has what it had.
  await host.locator('[name="leave-roof"]').setChecked(true, { force: true });
  await idle();
  await noError('roof left off');
  assert.equal((await now()).roofDamage, null);
  await host.locator('[name="leave-roof"]').setChecked(false, { force: true });
  await idle();
  assert.deepEqual((await now()).roofDamage, rd);
  await host.locator('[name="buildingName"]').fill('Empty house');
  await press('[data-bd="save"]');
  await press('[data-bd-preset="shed"]');
  assert.equal((await now()).roofDamage ?? null, null);
  await page.locator('#buildings-page .pack-add[data-bd-browse]').click();
  await page.locator('.bd-browse [data-bw-group="mine"]').click();
  await page.locator('.bw-card').filter({ hasText: 'Empty house' }).click();
  await page.locator('[data-bd-open-chosen]').click();
  await idle();
  assert.deepEqual((await now()).roofDamage, rd, 'opened as it was saved');
  assert.deepEqual(await states(), ['bricked', 'bricked']);
  // A vault has no damage: the damage goes with the change of roof.
  await press('[data-bd-roof="vault"]');
  await noError('vault');
  assert.equal((await now()).roofDamage, null);
  console.log('✓ The cards set, undo, clear, save and open the damage');
}
