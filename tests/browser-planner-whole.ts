// Export in the Track Planner: the window with the print kit and the whole track
// in one piece. In a fresh offline browser profile.
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const executablePath = process.env.SLOT_FORGE_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, offline: true, acceptDownloads: true })).newPage();
page.setDefaultTimeout(Number(process.env.SLOT_FORGE_TIMEOUT) || 30000);
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
const output = new URL('../test-results/planner-whole/', import.meta.url);
await mkdir(output, { recursive: true });
const shot = (name: string) => page.screenshot({ path: fileURLToPath(new URL(name + '.png', output)) });
const planIdle = () => page.waitForFunction(() => !document.querySelector('#track-planner')!.hasAttribute('aria-busy'));
const planner = async () => {
  for (let i = 0; i < 20 && !(await page.locator('#track-planner').isVisible()); i++) {
    await page.locator('[data-action="mode-planner"]').first().click();
    await page.waitForTimeout(500);
  }
  await page.locator('#track-planner .pl-card').first().waitFor();
  await planIdle();
};
const open = async () => {
  await page.locator('[data-action="export-menu"]').first().click();
  await page.locator('.pl-export').waitFor();
};
const save = async () => {
  const wait = page.waitForEvent('download', { timeout: 120000 });
  await page.locator('[data-pl="export-whole"]').click();
  const got = await wait;
  await planIdle();
  return { name: got.suggestedFilename(), bytes: await readFile((await got.path())!) };
};
const message = () => page.locator('#track-planner .pl-message').first().innerText();
try {
  await page.goto(process.env.SLOT_FORGE_PAGE ?? new URL('../dist/index.html', import.meta.url).href);
  await planner();
  await page.locator('[data-action="export-menu"]').first().click();
  await planIdle();
  assert.match(await message(), /Place a track piece/);
  assert.equal(await page.locator('.pl-export').count(), 0);
  for (let half = 0; half < 2; half++)
    for (const [name, n] of [['Full straight', 2], ['R1 corner', 6]] as const)
      for (let i = 0; i < n; i++) {
        await page.locator('#track-planner .pl-card').filter({ hasText: name }).first().click();
        await planIdle();
      }
  await open();
  assert.match(await page.locator('.pl-export .pl-segment-note').innerText(), /does not fit your 200 × 200 mm plate/);
  await shot('01-window');
  await page.locator('[data-pl="export-cancel"]').click();
  assert.equal(await page.locator('.pl-export').count(), 0);
  // No cutting to the plate first: the pieces are joined again anyway.
  await open();
  const plain = await save();
  assert.match(plain.name, /-whole-track\.stl$/);
  assert.equal(plain.bytes.length, 84 + 50 * plain.bytes.readUInt32LE(80));
  assert.match(await message(), /Exported the whole track: [\d.,]+ × [\d.,]+ × [\d.,]+ mm\.$/);
  await open();
  await page.locator('[data-pl-field="wholeSolid"]').check();
  const solid = await save();
  assert.ok(solid.bytes.length < plain.bytes.length, 'no hollow and no ribs');
  await shot('02-done');
  console.log('✓ The whole track is exported as one STL, hollow or solid underneath');
  // The print kit asks for the plate first, as before.
  await open();
  await page.locator('[data-pl="export-kit"]').click();
  await page.locator('[data-pl="segment-confirm"]').waitFor();
  assert.equal(await page.locator('#track-planner dialog').count(), 1);
  assert.equal(await page.locator('[data-pl-field="bedWidth"]').inputValue(), '200');
  await page.locator('[data-pl="segment-cancel"]').click();
  console.log('✓ The print kit still asks for the plate first');
  assert.deepEqual(errors, []);
} catch (err) {
  await shot('failed');
  throw err;
} finally {
  await browser.close();
}
