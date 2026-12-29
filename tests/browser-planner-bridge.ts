// A long bridge in the Track Planner: from a row of straights, with its height
// and its angle, its parts in the layout, undo, and taken away again.
// In a fresh offline browser profile.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const executablePath = process.env.SLOT_FORGE_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, offline: true })).newPage();
page.setDefaultTimeout(Number(process.env.SLOT_FORGE_TIMEOUT) || 30000);
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
const output = new URL('../test-results/planner-bridge/', import.meta.url);
await mkdir(output, { recursive: true });
const shot = (name: string) => page.screenshot({ path: fileURLToPath(new URL(name + '.png', output)) });
const planIdle = () => page.waitForFunction(() => !document.querySelector('#track-planner')!.hasAttribute('aria-busy'));
const press = async (key: string) => {
  await page.locator('#track-planner [data-pl="' + key + '"]:visible').first().click();
  await planIdle();
};
const field = (name: string) => page.locator('.pl-selection [data-pl-field="' + name + '"]');
const card = async (name: RegExp) => {
  await page.locator('#track-planner .pl-card').filter({ hasText: name }).first().click();
  await planIdle();
};
const node = (i: number) => page.locator('.planner-map [data-node]').nth(i);
try {
  await page.goto(process.env.SLOT_FORGE_PAGE ?? new URL('../dist/index.html', import.meta.url).href);
  for (let i = 0; i < 20 && !(await page.locator('#track-planner').isVisible()); i++) {
    await page.locator('[data-action="mode-planner"]').first().click();
    await page.waitForTimeout(500);
  }
  await page.locator('#track-planner .pl-card').first().waitFor();
  await planIdle();
  await card(/R2 corner/);
  for (let i = 0; i < 4; i++) await card(/Full straight/);
  await card(/R2 corner/);
  // A corner is no part of a bridge, and one straight already is.
  await node(1).locator('.pm-road').first().click();
  await press('tab-height');
  await page.locator('[data-pl="bridge-new"]').waitFor();
  await node(0).locator('.pm-road').first().click({ modifiers: ['Control'] });
  await page.waitForFunction(() => /Only plain straights/.test(document.querySelector('.pl-selection')!.textContent!));
  await node(0).locator('.pm-road').first().click({ modifiers: ['Control'] });
  for (const i of [2, 3, 4]) await node(i).locator('.pm-road').first().click({ modifiers: ['Control'] });
  await press('bridge-new');
  assert.equal(await field('brB').inputValue(), '112');
  const parts = async () => Number(/([\d,]+) printable parts/.exec(await page.locator('#track-planner').innerText())![1]), many = await parts();
  // The angle and the height follow each other.
  await field('brDeg').fill('6');
  assert.equal(await field('brB').inputValue(), '84.1');
  await field('brB').fill('150');
  assert.equal(await field('brDeg').inputValue(), '10.6');
  // Stone to begin with; its settings show, and another kind brings its own pillars.
  assert.equal(await field('brTruss').inputValue(), 'stone');
  assert.equal(await field('brEvery').inputValue(), '2');
  await field('brStone').selectOption('rubble');
  await field('brCrown').fill('15');
  await press('apply');
  assert.deepEqual([await field('brStone').inputValue(), await field('brCrown').inputValue()], ['rubble', '15']);
  assert.equal(await field('brDepth').isVisible(), false);
  await shot('0-stone-plan');
  await press('solid');
  await page.waitForTimeout(1500);
  await shot('0-stone-solid');
  await press('plan');
  // Wood and steel bring their own pillars and show what belongs to them.
  for (const [truss, pillar] of [['wood', 'timber'], ['iron', 'steel']] as const) {
    await field('brTruss').selectOption(truss);
    assert.deepEqual([await field('brPillar').inputValue(), await field('brEvery').inputValue(), await field('brSize').inputValue()], [pillar, '2', '20']);
    assert.deepEqual([await field('brStone').isVisible(), await field('brBrace').isVisible(), await field('brJoint').isVisible()], [false, true, truss === 'wood']);
    await press('apply');
    assert.equal(await field('brTruss').inputValue(), truss);
    assert.equal(await field('brPillar').inputValue(), pillar);
    await press('solid');
    await page.waitForTimeout(1500);
    await shot('0-' + truss);
    await press('plan');
  }
  await field('brTruss').selectOption('timber');
  assert.deepEqual([await field('brPillar').inputValue(), await field('brEvery').inputValue(), await field('brSize').inputValue()], ['steel', '2', '14']);
  assert.equal(await field('brStone').isVisible(), false);
  await press('apply');
  const fewer = await parts();
  await field('brEvery').selectOption('1');
  await press('apply');
  assert.ok((await parts()) > fewer, 'a pillar under every connection');
  assert.equal(await field('brTruss').inputValue(), 'timber');
  await shot('1-plan');
  await press('solid');
  await page.waitForTimeout(1500);
  await shot('2-solid');
  await press('plan');
  await press('undo');
  assert.equal(await field('brEvery').inputValue(), '2');
  await press('undo');
  assert.equal(await field('brTruss').inputValue(), 'iron');
  await press('redo');
  await press('redo');
  await press('bridge-turn');
  await press('bridge-off');
  await page.locator('[data-pl="bridge-new"]').waitFor();
  assert.ok((await parts()) < many);
  assert.deepEqual(errors, []);
  console.log('✓ a long bridge in the Track Planner');
} catch (err) {
  await shot('failed');
  throw err;
} finally {
  await browser.close();
}
