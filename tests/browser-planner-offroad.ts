// Off-road in the Track Planner: the tab with its settings, a hill that only
// straights take, and a plain road again.
// In a fresh offline browser profile.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const executablePath = process.env.SLOT_FORGE_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, offline: true })).newPage();
page.setDefaultTimeout(20000);
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
const output = new URL('../test-results/planner-offroad/', import.meta.url);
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
  await card(/Full straight/);
  await card(/R2 corner/);
  await node(0).locator('.pm-road').first().click();
  await press('tab-offroad');
  assert.equal(await field('offKind').inputValue(), 'none');
  assert.equal(await field('offHeight').isVisible(), false);
  assert.equal(await page.locator('[data-pl="apply"]').isDisabled(), true, 'nothing to apply yet');
  await field('offKind').selectOption('dunes/flow');
  await field('offHeight').waitFor();
  assert.equal(await field('offHill').isVisible(), false);
  await field('offHeight').fill('7');
  await shot('1-dunes');
  await press('apply');
  await page.waitForFunction(() => /Dunes/.test(document.querySelector('.planner-map')!.textContent!));
  assert.equal(await field('offHeight').inputValue(), '7');
  // A hill over all sections: the straight takes it, the corner stays flat.
  await press('scope-all');
  await field('offKind').selectOption('cross/crest');
  await field('offHill').waitFor();
  assert.equal(await field('offHeight').isVisible(), false);
  await press('apply');
  await page.locator('.planner-map .pm-offroad').first().waitFor();
  assert.equal(await node(0).locator('.pm-offroad').count(), 1);
  assert.equal(await node(1).locator('.pm-offroad').count(), 0);
  await shot('2-hill');
  // And off again.
  await field('offKind').selectOption('none');
  await press('apply');
  await page.waitForFunction(() => !document.querySelector('.planner-map .pm-offroad'));

  // A new pack has it too: off, until a surface is chosen, with its own height.
  await press('edit-pack');
  await page.locator('[data-action="pack-menu"]').click();
  await page.locator('[data-action="new-pack"]').click();
  await page.getByLabel('Pack name').fill('Rally');
  await page.getByLabel('Start with').selectOption({ index: 1 });
  await page.locator('[data-np-go="offroad"]').click();
  const step = page.locator('.np-step[data-step="offroad"]'), surface = step.locator('[name="offroadSurface"]');
  assert.equal(await surface.inputValue(), 'none');
  assert.equal(await step.locator('[name="offroadHeight"]').isVisible(), false);
  await surface.selectOption('cross/crest');
  assert.equal(await step.locator('[name="offroadHill"]').isVisible(), true);
  await surface.selectOption('dunes/flow');
  assert.equal(await step.locator('[name="offroadHeight"]').isVisible(), true);
  assert.equal(await step.locator('[name="offroadHill"]').isVisible(), false);
  await step.locator('[name="offroadHeight"]').fill('8');
  await shot('3-new-pack');
  assert.match((await page.locator('[data-np-go="offroad"] [data-np-sum]').textContent())!, /Dunes: flowing · 8 mm/);
  await page.locator('[data-lib="commit-new"]').click();
  await page.locator('[data-lib="commit-new"]').waitFor({ state: 'detached', timeout: 60000 });
  await page.waitForTimeout(1500);
  await shot('4-made');

  assert.deepEqual(errors, []);
  console.log('Off-road in the planner: passed');
} catch (e) {
  await shot('failed');
  console.log((await page.locator('.pl-message').textContent().catch(() => '')) + ' | ' + errors.join(' | '));
  throw e;
} finally {
  await browser.close();
}
