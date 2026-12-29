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
// A Policar oval: a crossover on one straight, borders in some places only.
const wide = { laneCount: 2, laneSpacingMm: 90, widthMm: 179 };
const policar = wrap('Policar', [
  { id: 'x', name: 'Analogue crossover · 358 mm', parameters: { type: 'straight', lengthMm: 358, ...wide, laneRoutes: [[[0, 44.5], [1, 134.5]], [[0, 134.5], [1, 44.5]]] } },
  { id: 's', name: 'Two-lane straight · 358 mm', parameters: { type: 'straight', lengthMm: 358, ...wide } },
  { id: 'c', name: 'R1 curve · 45°', parameters: { type: 'curve', innerRadiusMm: 89.5, angleDeg: 45, ...wide } },
  { id: 'b', name: 'Straight border · 179 mm', parameters: { type: 'straight-border', lengthMm: 179, widthMm: 60, side: 'outer' } },
  { id: 'e', name: 'End border · left', parameters: { type: 'straight-border', lengthMm: 90, widthMm: 60, side: 'outer', taper: 'out' } },
  { id: 'o', name: 'R1 outer border · 22.5°', parameters: { type: 'curve-border', innerRadiusMm: 268.5, widthMm: 60, angleDeg: 22.5, side: 'outer' } },
], [
  piece('x', 0, 0, 0, 0),
  ...[0, 45, 90, 135].map((a, i) => piece('c', 358, 268.5, a, 1 + i)),
  piece('s', 358, 537, 180, 5),
  ...[180, 225, 270, 315].map((a, i) => piece('c', 0, 268.5, a, 6 + i)),
  // Round the right-hand corner, and tapering out along the first half of the straight behind it.
  ...[0, 22.5, 45, 67.5, 90, 112.5, 135, 157.5].map((a, i) => piece('o', 358, 268.5, a, 20 + i)),
  { ...piece('b', 358, 537, 180, 40), flip: true },
  { ...piece('e', 179, 537, 180, 41), flip: true },
]);
const choose = async (click: () => Promise<unknown>, file: Parameters<FileChooser['setFiles']>[0]) => {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), click()]);
  // What the file window shows: a file type missing here stays hidden from the user.
  const shown = (await chooser.element().getAttribute('accept'))!.split(',');
  for (const type of ['.slotforge', '.json', '.svg', '.dxf']) assert.ok(shown.includes(type), 'the file window hides ' + type);
  await chooser.setFiles(file);
};
try {
  await page.goto(new URL((process.env.SLOT_FORGE_PAGE ?? '../dist/index.html') + '?ui-test#track', import.meta.url).href);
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
  assert.match(said, /Opened “Oval” from Circuit: 10 pieces, 1 with borders\.$/);
  await shot('4-planner');
  assert.match((await panel.textContent())!, /Closed loop/);
  await home();
  await choose(() => tile.click(), policar);
  await panel.locator('.pl-message').filter({ hasText: 'Policar' }).waitFor();
  await planIdle();
  const beardy = (await panel.locator('.pl-message').textContent())!;
  console.log('Policar:', beardy);
  await shot('5-policar');
  assert.match(beardy, /Opened “Policar” from Circuit: 10 pieces, 5 with borders\.$/);
  assert.match((await panel.textContent())!, /Closed loop/);
  await home();
  await choose(() => tile.click(), oval);
  await panel.locator('.pl-message').filter({ hasText: 'Oval' }).waitFor();
  await planIdle();
  // The layout that was open is one Undo away.
  await choose(() => page.locator('[data-action="open"]').first().click(), { ...oval, name: 'Second.slotforge.json', buffer: Buffer.from(oval.buffer.toString().replace('"title":"Oval"', '"title":"Second"')) });
  await panel.locator('.pl-message').filter({ hasText: 'Second' }).waitFor();
  await page.keyboard.press('Control+z');
  await page.waitForFunction(() => [...document.querySelectorAll<HTMLInputElement>('#track-planner input')].some((i) => i.value === 'Oval'));
  // A track saved as plain .slotforge, from Open and with Ctrl+O; the same file dropped on the page.
  const plain = (title: string) => ({ name: title + '.slotforge', mimeType: '', buffer: Buffer.from(oval.buffer.toString().replace('"title":"Oval"', '"title":"' + title + '"')) });
  const opened = (title: string) => panel.locator('.pl-message').filter({ hasText: 'Opened “' + title + '”' }).waitFor();
  await planIdle();
  await choose(() => page.locator('[data-action="open"]').first().click(), plain('Third'));
  await opened('Third');
  await planIdle();
  await choose(() => page.keyboard.press('Control+o'), plain('Fourth'));
  await opened('Fourth');
  await planIdle();
  await page.evaluate((text) => {
    const data = new DataTransfer();
    data.items.add(new File([text], 'Fifth.slotforge'));
    window.dispatchEvent(new DragEvent('drop', { dataTransfer: data, bubbles: true, cancelable: true }));
  }, plain('Fifth').buffer.toString());
  await opened('Fifth');
  await planIdle();
  // A FreeForm loop keeps its name without the file type.
  await home();
  await choose(() => tile.click(), { ...loop, name: 'Garden loop.slotforge' });
  await dialog.waitFor();
  await dialog.locator('[data-flat-install]').click();
  await dialog.waitFor({ state: 'hidden' });
  await page.waitForFunction(() => /Garden loop/.test(document.body.innerText));
  await idle();
  assert.equal(await page.locator('.workspace').getByText('.slotforge').count(), 0, 'the piece is named without the file type');
  // Another .slotforge file, or a damaged one, says so and changes nothing.
  for (const [content, says] of [['{"format":"slotforge.workspace"}', /is not a track/], ['{broken', /cannot be read/]] as const) {
    await page.locator('[data-action="open"]').first().click();
    await choose(() => page.locator('[data-action="browse"]').click(), { name: 'Other.slotforge', mimeType: '', buffer: Buffer.from(content) });
    await page.waitForFunction((s) => new RegExp(s).test(document.body.innerText), says.source);
  }
  // The user's own track file, when one is named.
  if (process.env.CIRCUIT_FILE) {
    await home();
    await choose(() => tile.click(), process.env.CIRCUIT_FILE);
    await panel.locator('.pl-message').filter({ hasText: 'pieces' }).filter({ hasNotText: 'Fifth' }).waitFor();
    await planIdle();
    console.log((await panel.locator('.pl-message').textContent())!);
    await shot('5-own-file');
  }
  assert.deepEqual(errors, []);
  console.log('Circuit track files open in the app: ' + said);
} catch (error) {
  await shot('failed');
  console.log('Page errors:', errors);
  throw error;
} finally {
  await browser.close();
}
