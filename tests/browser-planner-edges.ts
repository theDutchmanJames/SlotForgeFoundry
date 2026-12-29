// The edges of a ground in the Track Planner: a slope, a step, a terrace with a
// stone wall and a flowing outline, holes for lamps with their wires, a fence
// with concrete posts over the hills, 3D and the print kit.
// In a fresh offline browser profile.
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { strFromU8, unzipSync } from 'fflate';

const executablePath = process.env.SLOT_FORGE_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, offline: true, acceptDownloads: true })).newPage();
page.setDefaultTimeout(Number(process.env.SLOT_FORGE_TIMEOUT) || 30000);
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
const output = new URL('../test-results/planner-edges/', import.meta.url);
await mkdir(output, { recursive: true });
const shot = (name: string) => page.screenshot({ path: fileURLToPath(new URL(name + '.png', output)) });
const planIdle = () => page.waitForFunction(() => !document.querySelector('#track-planner')!.hasAttribute('aria-busy'));
const press = async (key: string) => {
  await page.locator('#track-planner [data-pl="' + key + '"]').click();
  await planIdle();
};
const planner = async () => {
  for (let i = 0; i < 20 && !(await page.locator('#track-planner').isVisible()); i++) {
    await page.locator('[data-action="mode-planner"]').first().click();
    await page.waitForTimeout(500);
  }
  await page.locator('#track-planner .pl-card').first().waitFor();
  await planIdle();
};
const field = (name: string) => page.locator('.pl-selection [data-pl-field="g-' + name + '"]');
const type = async (name: string, value: string) => {
  await field(name).fill(value);
  await field(name).press('Enter');
  await page.waitForTimeout(150);
  await planIdle();
};
try {
  await page.goto(process.env.SLOT_FORGE_PAGE ?? new URL('../dist/index.html', import.meta.url).href);
  await planner();
  for (let half = 0; half < 2; half++)
    for (const [name, n] of [['Full straight', 2], ['R1 corner', 6]] as const)
      for (let i = 0; i < n; i++) {
        await page.locator('#track-planner .pl-card').filter({ hasText: name }).first().click();
        await planIdle();
      }
  await press('shelf-ground');
  await page.locator('[data-ground-add="0"]').click();
  await planIdle();
  const open = async (part: string) => { const at = page.locator('.pl-ground-' + part); if (!(await at.evaluate((d) => (d as HTMLDetailsElement).open))) await at.locator('summary').click(); };
  const to = async (tab: string) => { await press('ground-tab-' + tab); await page.locator('[data-pl="ground-tab-' + tab + '"][aria-pressed="true"]').waitFor(); await page.waitForTimeout(60); await planIdle(); };
  const choose = async (name: string, value: string) => { const button = page.locator('[data-pick-for="g-' + name + '"] [data-pick="' + value + '"]'); if (await button.count()) await button.click(); else await field(name).selectOption(value); await page.waitForTimeout(150); await planIdle(); };
  const tick = async (name: string, on = true) => { await field(name).setChecked(on); await page.waitForTimeout(150); await planIdle(); };
  const dressed = async () => { await page.waitForFunction(() => !document.querySelector('.planner-solid')!.hasAttribute('data-dressing'), null, { timeout: 120000 }); await page.waitForTimeout(1200); };
  await choose('texture', 'lawn');

  // Outside: a slope first, then a step built of stone.
  await page.locator('[data-ground-add="outside"]').click();
  await planIdle();
  await choose('texture', 'pavingmixed');
  await to('shape');
  await type('width', '80');
  await open('edges');
  await choose('outer', 'slope');
  assert.equal(await page.locator('.pm-heat image').count(), 1, 'the slope shows in the colours of its height');
  await shot('01-slope');
  await choose('outer', 'step');
  await type('outerWide', '30');
  await type('outerFoot', '4');
  await choose('rim', 'round');
  assert.equal(await page.locator('.pm-ground-ledge').count(), 1);
  await to('props');
  await choose('plugs', 'track');
  await tick('plugThrough');
  await tick('wires');
  assert.equal(await page.locator('.pm-ground-wires').count(), 1);
  assert.equal(await field('plugDepth').count(), 0, 'no depth for a hole that goes through');
  await press('undo');
  assert.equal(await page.locator('.pm-ground-wires').count(), 0);
  await press('redo');
  await shot('02-step');
  console.log('\u2713 The outer edge slopes or steps down; holes go through, with a channel for wires');

  // A terrace: an area in the infield, higher than the road, that takes its place there.
  await page.locator('[data-ground-add="area"]').click();
  const map = (await page.locator('.planner-map').boundingBox())!, b = (await page.locator('.pm-ground').first().boundingBox())!;
  for (const [x, y] of [[0.36, 0.36], [0.62, 0.36], [0.64, 0.62], [0.36, 0.64]]) await page.mouse.click(b.x + b.width * x, b.y + b.height * y, { delay: 20 });
  await page.keyboard.press('Enter');
  await planIdle();
  assert.ok(map.width > 0);
  await to('shape');
  await tick('curved');
  assert.equal(await field('corner').count(), 0);
  await field('levelWithRoad').uncheck();
  await planIdle();
  await type('height', '38');
  await to('look');
  await choose('texture', 'flags');
  await to('shape');
  await open('edges');
  await choose('face', process.env.SLOT_FORGE_FACE ?? 'stone');
  await to('fence');
  await choose('fence', 'boards');
  await choose('fenceOn', 'outer');
  await tick('fenceConcrete');
  await to('shape');
  await page.locator('.pl-ground-edges').scrollIntoViewIfNeeded();
  await shot('03-terrace');
  assert.equal(await page.locator('.pl-note.warn').count(), 0);
  console.log('\u2713 A terrace with a flowing outline cuts into the infield, with a wall and a fence');

  await press('solid');
  await dressed();
  await shot('04-solid');
  const view = (await page.locator('.planner-solid').boundingBox())!;
  await page.mouse.move(view.x + view.width * 0.5, view.y + view.height * 0.5);
  for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -240);
  await page.waitForTimeout(1000);
  await shot('05-close');
  await page.mouse.down();
  await page.mouse.move(view.x + view.width * 0.56, view.y + view.height * 0.44, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(1000);
  await shot('06-low');
  await press('plan');
  const wait = page.waitForEvent('download', { timeout: 200000 });
  await page.locator('[data-action="export-menu"]').first().click();
  await page.locator('[data-pl="export-kit"]').click();
  const confirm = page.locator('[data-pl="segment-confirm"]');
  await confirm.waitFor({ timeout: 8000 }).then(async () => {
    await confirm.click();
    await planIdle();
    await page.locator('[data-action="export-menu"]').first().click();
    await page.locator('[data-pl="export-kit"]').click();
  }, () => {});
  const files = unzipSync(new Uint8Array(await readFile((await (await wait).path())!))), notes = Object.keys(files).filter((n) => n.startsWith('ground/') && n.endsWith('README.txt')).map((n) => strFromU8(files[n]));
  assert.equal(notes.length, 3);
  assert.ok(notes.some((t) => /Lay the wires in the channel/.test(t)) && notes.some((t) => /The sides are a wall/.test(t)));
  console.log('\u2713 The print kit has every ground, with notes on its wall and its wires');
  assert.deepEqual(errors, []);
} catch (err) {
  await shot('failed');
  throw err;
} finally {
  await browser.close();
}
