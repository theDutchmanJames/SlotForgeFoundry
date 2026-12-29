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
page.setDefaultTimeout(Number(process.env.SLOT_FORGE_TIMEOUT) || 30000);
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
// A click while the app still starts is not taken: once more, then.
const planner = async () => {
  for (let i = 0; i < 20 && !(await page.locator('#track-planner').isVisible()); i++) {
    await page.locator('[data-action="mode-planner"]').first().click();
    await page.waitForTimeout(500);
  }
  await page.locator('#track-planner .pl-card').first().waitFor();
  await planIdle();
};
const card = async (name: RegExp) => {
  await page.locator('#track-planner .pl-card').filter({ hasText: name }).first().click();
  await planIdle();
};
const nodes = page.locator('.planner-map [data-node]');
const choose = async (i: number, more = false) => {
  await nodes.nth(i).locator('.pm-road').first().click(more ? { modifiers: ['Control'] } : {});
};
const pick = (name: string, value: string) => page.locator('.pl-selection [data-pick-for="' + name + '"] [data-pick="' + value + '"]').click();
const value = (field: string) => page.locator('.pl-selection [data-pl-field="' + field + '"]').inputValue();
const type = (field: string, v: string) => page.locator('.pl-selection [data-pl-field="' + field + '"]').fill(v);
const applied = () => page.locator('.pl-applied').textContent();
const state = () => page.locator('.pl-selection .scope-state').textContent();
const message = () => page.locator('.pl-message').textContent();
const back = async () => {
  await page.locator('#layout-return button').click();
  await page.locator('#track-planner').waitFor();
  await planIdle();
};
try {
  await page.goto(new URL('../dist/index.html', import.meta.url).href);
  await idle();
  await planner();
  await card(/Full straight/);
  for (const hand of ['right', 'right', 'right', 'left', 'left']) {
    await press(hand);
    await card(/R2 corner/);
  }
  await card(/Full straight/);
  assert.equal(await page.locator('.pl-overview').isVisible(), true, 'the whole layout after placing');
  await choose(0);
  await press('tab-borders');
  assert.equal(await value('borderSide'), 'none');
  assert.equal(await page.locator('[data-pl="apply"]').isDisabled(), true, 'nothing to apply yet');
  await press('scope-all');
  await pick('roadBorders', 'left');
  await type('borderWidth', '24');
  await type('borderMiddle', '36');
  // The map shows it before it is applied, on every chosen section.
  assert.equal(await page.locator('.pm-new-border').count(), 7);
  assert.equal(await page.locator('.pm-border').count(), 0);
  await shot('1-draft');
  await press('apply');
  assert.equal(await message(), '');
  assert.match((await applied())!, /Applied to all 7 sections/);
  assert.equal(await page.locator('.pm-new-border').count(), 0);
  assert.ok(await page.locator('.pm-border').count() >= 7);
  assert.equal(await value('borderMiddle'), '36', 'a straight remembers the width for corners');
  await press('fit');
  await shot('2-left');
  // A change put back is no change; the arrow drops what is not applied.
  await pick('roadBorders', 'both');
  assert.equal(await page.locator('[data-pl="apply"]').isDisabled(), false);
  await press('draft-undo');
  assert.equal(await value('borderSide'), 'left');
  // This one only, then two with Ctrl.
  await press('scope-one');
  await pick('roadBorders', 'both');
  await press('apply');
  assert.match((await applied())!, /Applied to this section/);
  assert.match((await state())!, /Changed here/);
  await choose(1);
  assert.equal(await value('borderSide'), 'left');
  await choose(2, true);
  assert.equal(await page.locator('.pl-selection .pl-who h2').textContent(), '2 sections');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.pl-overview').isVisible(), true, 'Escape goes back to the whole layout');
  await press('solid');
  await page.waitForTimeout(1500);
  await shot('3-solid');
  await press('plan');
  await press('undo');
  await choose(0);
  assert.equal(await value('borderSide'), 'left');
  // The layout is saved to the device just after an edit.
  await page.waitForTimeout(800);
  await page.reload();
  await idle();
  await planner();
  assert.equal(await page.locator('.pm-border').count(), 7, 'one side, as saved after the undo');
  // The shortcut proposes both sides of every section, not applied yet.
  await press('every-borders');
  assert.equal(await value('borderSide'), 'both');
  assert.equal(await page.locator('.pm-new-border').count(), 14);
  await pick('roadBorders', 'none');
  await press('apply');
  assert.equal(await page.locator('.pm-border').count(), 0);
  // Follow the pack again: nothing of its own is left.
  await press('scope-one');
  if (/Changed here/.test((await state())!)) await press('follow');
  assert.match((await state())!, /Follows the pack/);
  // The piece everywhere: changed in the pack, and in this layout.
  await press('tab-section');
  await press('edit-piece');
  await page.locator('#layout-return').waitFor();
  await idle();
  assert.match((await page.locator('#layout-return').textContent())!, /every layout that uses it/);
  await page.locator('#track-sections [data-tab="markings"]').click();
  await page.locator('[data-pick-for="roadKerbSide"] [data-pick="both"]').click();
  await back();
  await page.locator('.planner-map .pm-kerb').first().waitFor({ state: 'attached' });
  assert.equal(await nodes.filter({ has: page.locator('.pm-kerb') }).count(), 2, 'both straights took the kerbs of the pack');
  // Only here: a copy for this layout, the other straight stays.
  await choose(0);
  await press('how-here');
  await press('edit-piece');
  await page.locator('#layout-return').waitFor();
  await idle();
  assert.match((await page.locator('#layout-return').textContent())!, /The pack stays as it is/);
  await page.locator('#track-sections [data-tab="markings"]').click();
  await page.locator('[data-pick-for="roadKerbSide"] [data-pick="none"]').click();
  await back();
  await page.locator('.pl-message').filter({ hasText: 'in this layout only' }).waitFor();
  assert.equal(await nodes.filter({ has: page.locator('.pm-kerb') }).count(), 1);
  assert.equal(await page.locator('#layout-return').isVisible(), false);
  await shot('4-only-here');
  // A gantry: the room asked for is counted from the road, and so is what the message says.
  await press('tab-over');
  await pick('overKind', 'start');
  await type('overRoom', '65');
  await press('apply');
  assert.match((await message())!, /65 mm above the road/);
  assert.equal(await value('overRoom'), '65');
  assert.deepEqual(errors, []);
  console.log('Borders show before they are applied, follow the road through the whole layout, survive a reload and come off again; a piece edited in Track Set comes back everywhere or in this layout only');
} catch (err) {
  await shot('failed');
  console.log('Message:', await message().catch(() => ''), 'Page errors:', errors);
  throw err;
} finally {
  await browser.close();
}
