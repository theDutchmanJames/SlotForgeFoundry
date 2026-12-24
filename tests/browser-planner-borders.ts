// Borders on a layout in the Track Planner: one choice for the whole layout,
// on the same side through corners both ways, in the plan, in 3D and after a
// reload. In a fresh offline browser profile.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const executablePath = process.env.SLOT_FORGE_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, offline: true })).newPage();
page.setDefaultTimeout(60000);
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
const output = new URL('../test-results/planner-borders/', import.meta.url);
await mkdir(output, { recursive: true });
const shot = (name: string) => page.screenshot({ path: fileURLToPath(new URL(name + '.png', output)) });
const idle = () => page.waitForFunction(() => document.querySelector('#app')?.getAttribute('aria-busy') === 'false');
const planIdle = () => page.waitForFunction(() => !document.querySelector('#track-planner')!.hasAttribute('aria-busy'));
const press = async (key: string) => {
  await page.locator('#track-planner [data-pl="' + key + '"]').click();
  await planIdle();
};
const card = async (name: RegExp) => {
  await page.locator('#track-planner .pl-cards button').filter({ hasText: name }).first().click();
  await planIdle();
};
const summary = () => page.locator('.pl-borders summary small').textContent();
const message = () => page.locator('.pl-message').textContent();
const set = (field: string, value: string) => page.locator('.pl-borders [data-pl-field="' + field + '"]').evaluate((el, v) => {
  (el as HTMLInputElement).value = v;
}, value);
const open = () => page.locator('.pl-borders').evaluate((el) => { (el as HTMLDetailsElement).open = true; });
try {
  await page.goto(new URL('../dist/index.html', import.meta.url).href);
  await idle();
  await page.getByRole('button', { name: 'Track Planner', exact: true }).first().click();
  await planIdle();
  await card(/Full straight/);
  for (const hand of ['right', 'right', 'right', 'left', 'left']) {
    await press(hand);
    await card(/R2 corner/);
  }
  await card(/Full straight/);
  assert.equal(await summary(), 'None');
  await open();
  await shot('1-panel');
  await set('borderSide', 'left');
  await set('borderWidth', '24');
  await set('borderMiddle', '36');
  await press('borders-all');
  assert.equal(await message(), '');
  assert.equal(await summary(), 'Left');
  assert.equal(await page.locator('[data-pl-field="borderMiddle"]').inputValue(), '36', 'a straight remembers the width for corners');
  await press('fit');
  await shot('2-left');
  await set('borderSide', 'both');
  await press('borders');
  assert.equal(await summary(), 'Both sides');
  await press('solid');
  await page.waitForTimeout(1500);
  await shot('3-solid');
  await press('plan');
  await press('undo');
  assert.equal(await summary(), 'Left');
  // The layout is saved to the device just after an edit.
  await page.waitForTimeout(800);
  await page.reload();
  await idle();
  await page.getByRole('button', { name: 'Track Planner', exact: true }).first().click();
  await planIdle();
  assert.equal(await summary(), 'Left');
  await open();
  await set('borderSide', 'none');
  await press('borders-all');
  assert.equal(await summary(), 'None');
  assert.deepEqual(errors, []);
  console.log('Borders follow the road through the whole layout, survive a reload and come off again');
} catch (err) {
  await shot('failed');
  console.log('Message:', await message().catch(() => ''), 'Page errors:', errors);
  throw err;
} finally {
  await browser.close();
}
