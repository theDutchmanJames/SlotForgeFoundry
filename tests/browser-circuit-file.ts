// SlotForge Circuit's track file in the app: a FreeForm loop as road and as a
// path to reshape on Track Set, and a track of pieces in the Track Planner.
// In a fresh offline browser profile.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium, type FileChooser } from 'playwright-core';

const executablePath = process.env.SLOT_FORGE_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, offline: true })).newPage();
page.setDefaultTimeout(60000);
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
const output = new URL('../test-results/circuit-file/', import.meta.url);
await mkdir(output, { recursive: true });
const shot = (name: string) => page.screenshot({ path: fileURLToPath(new URL(name + '.png', output)) });
const idle = () => page.waitForFunction(() => document.querySelector('#app')?.getAttribute('aria-busy') === 'false');
const planIdle = () => page.waitForFunction(() => !document.querySelector('#track-planner')!.hasAttribute('aria-busy'));
const piece = (definitionId: string, x: number, y: number, angle: number, i: number) => ({ id: 'p' + i, definitionId, x, y, angle, flip: false });
const wrap = (name: string, definitions: object[], pieces: object[]) => ({
  name: name + '.slotforge.json',
  mimeType: 'application/json',
  buffer: Buffer.from(JSON.stringify({ format: 'slotforge.layout', version: 1, title: name, definitions, pieces })),
});
const K = 0.5523 * 450;
const node = (x: number, y: number, tx: number, ty: number) => ({ p: [x, y], out: [tx * K, ty * K], in: [-tx * K, -ty * K] });
const routed = { laneCount: 2, laneSpacingMm: 80, slotWidthMm: 3, slotDepthMm: 6, conductor: 'braid', conductorWidthMm: 5, conductorGapMm: 0.6, recessDepthMm: 0.5 };
const loop = wrap('FreeForm loop', [{ id: 'f', name: 'FreeForm', parameters: { type: 'freeform', routed, freeform: { version: 1, closed: true, laneCount: 2, referenceLane: 1, side: 1, nodes: [node(0, -400, 1, 0), node(650, 0, 0, 1), node(0, 400, -1, 0), node(-650, 0, 0, -1)] } } }], [piece('f', 0, 0, 0, 0)]);
const lanes = { laneCount: 2, laneSpacingMm: 80, widthMm: 160 };
// An oval: two straights a side, three corners of 60 degrees at each end, and a border.
const oval = wrap('Oval', [
  { id: 's', name: 'Straight', parameters: { type: 'straight', lengthMm: 200, ...lanes } },
  { id: 'c', name: 'Curve', parameters: { type: 'curve', innerRadiusMm: 220, angleDeg: 60, ...lanes } },
  { id: 'b', name: 'Border', parameters: { type: 'straight-border', lengthMm: 200, widthMm: 40, side: 'outer' } },
], [
  piece('s', 0, 0, 0, 0), piece('s', 200, 0, 0, 1),
  ...[0, 60, 120].map((a, i) => piece('c', 400, 380, a, 2 + i)),
  piece('s', 400, 760, 180, 5), piece('s', 200, 760, 180, 6),
  ...[180, 240, 300].map((a, i) => piece('c', 0, 380, a, 7 + i)),
  piece('b', 0, -40, 0, 10),
]);
const choose = async (click: () => Promise<unknown>, file: Parameters<FileChooser['setFiles']>[0]) => {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), click()]);
  await chooser.setFiles(file);
};
try {
  await page.goto(new URL('../dist/index.html?ui-test#track', import.meta.url).href);
  await idle();
  const home = () => page.locator('[data-action="mode-home"], [data-action="home"]').first().click();
  await home();
  const tile = page.locator('[data-home="circuit"]');
  await choose(() => tile.click(), loop);
  const dialog = page.locator('#flat-import');
  await dialog.waitFor();
  assert.match((await dialog.textContent())!, /One road, without crossings/);
  assert.equal(await dialog.locator('[name="passageWidth"]').inputValue(), '160');
  await shot('1-dialog');
  await dialog.locator('[data-flat-install]').click();
  await dialog.waitFor({ state: 'hidden' });
  await page.waitForFunction(() => /FreeForm loop/.test(document.body.innerText));
  await idle();
  await page.waitForTimeout(500);
  assert.equal(await page.locator('.workspace').getByText('.json').count(), 0, 'the piece is named without the file type');
  await shot('2-road');
  await home();
  await choose(() => tile.click(), loop);
  await dialog.waitFor();
  await dialog.locator('[data-flat-reshape]').click();
  const editor = page.locator('dialog.custom-track-editor');
  await editor.waitFor();
  assert.equal(await editor.locator('[data-ct-shape]').inputValue(), 'bezier');
  assert.equal(await editor.locator('[data-ct-closed]').isChecked(), true);
  await shot('3-path');
  await editor.locator('[data-close], [data-custom="close"], [data-custom="cancel"]').first().click();
  await home();
  await choose(() => tile.click(), oval);
  const panel = page.locator('#track-planner');
  await panel.locator('.pl-message').filter({ hasText: 'Opened' }).waitFor();
  await planIdle();
  const said = (await panel.locator('.pl-message').textContent())!;
  assert.match(said, /Opened “Oval” from Circuit: 10 pieces\. Left out: Border\./);
  await shot('4-planner');
  assert.match((await panel.textContent())!, /Closed loop/);
  // The layout that was open is one Undo away.
  await choose(() => page.locator('[data-action="open"]').first().click(), { ...oval, name: 'Second.slotforge.json', buffer: Buffer.from(oval.buffer.toString().replace('"title":"Oval"', '"title":"Second"')) });
  await panel.locator('.pl-message').filter({ hasText: 'Second' }).waitFor();
  await page.keyboard.press('Control+z');
  await page.waitForFunction(() => [...document.querySelectorAll<HTMLInputElement>('#track-planner input')].some((i) => i.value === 'Oval'));
  assert.deepEqual(errors, []);
  console.log('Circuit track files open in the app: ' + said);
} catch (error) {
  await shot('failed');
  console.log('Page errors:', errors);
  throw error;
} finally {
  await browser.close();
}
