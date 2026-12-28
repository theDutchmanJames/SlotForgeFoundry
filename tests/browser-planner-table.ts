// Other shapes of table in the Track Planner: L, U, T, oval, and one of your own.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const executablePath = process.env.SLOT_FORGE_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, offline: true, acceptDownloads: true })).newPage();
page.setDefaultTimeout(60000);
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
const output = new URL('../test-results/planner-table/', import.meta.url);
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
const pick = async (name: string, value: string) => {
  await field(name).selectOption(value);
  await page.waitForTimeout(200);
  await planIdle();
};
const text = (at: string) => page.locator('#track-planner ' + at).first().innerText();
try {
  await page.goto(process.env.SLOT_FORGE_PAGE ?? new URL('../dist/index.html', import.meta.url).href);
  await planner();
  for (let half = 0; half < 2; half++)
    for (const [name, n] of [['Full straight', 2], ['R1 corner', 6]] as const)
      for (let i = 0; i < n; i++) {
        await page.locator('#track-planner .pl-card').filter({ hasText: name }).first().click();
        await planIdle();
      }
  assert.equal(await text('[data-pl-pill]'), 'Closed loop');
  await press('shelf-ground');
  await page.locator('[data-ground-add="0"]').click();
  await planIdle();
  const panel = () => page.locator('.pl-selection').innerText();

  // Another shape of table.
  await press('shelf-ground');
  await page.locator('[data-ground-add="outside"]').click();
  await page.waitForTimeout(300);
  await planIdle();
  await press('ground-tab-shape');
  await page.locator('.pl-selection label', { has: page.locator('[data-pl-field="g-toTable"]') }).click();
  await page.waitForTimeout(300);
  await planIdle();
  await type('tableWidth', '2000');
  await type('tableDepth', '1500');
  for (const shape of ['u', 't', 'oval', 'l']) {
    await pick('tableShape', shape);
    assert.doesNotMatch(await panel(), /NaN|undefined/);
  }
  await type('tableCutWide', '350');
  await type('tableCutDeep', '300');
  await shot('table-l');
  await pick('tableShape', 'own');
  assert.equal(await page.locator('[data-corner]').count(), 6);
  await shot('table-own');
  console.log('✓ A table can be L-, U- or T-shaped, oval, or a shape of your own with corners to drag');
  assert.deepEqual(errors, []);
} catch (err) {
  await shot('failed');
  console.log(await text('.pl-message').catch(() => ''));
  throw err;
} finally {
  await browser.close();
}
