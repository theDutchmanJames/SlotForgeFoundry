// Dressing the walls on the Buildings page, in a fresh offline browser profile:
// rows of brick, a painted advert in one's own words, a climbing plant, shutters
// and window boxes on one window and on all, a rounded awning; refused where they
// cannot be, taken off and undone. Pictures in test-results/dressing/.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { buildingsPage } from './buildings-ui.ts';

const executablePath = process.env.SLOT_FORGE_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/chromium'].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, offline: true })).newPage();
page.setDefaultTimeout(120000);
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
const output = new URL('../test-results/dressing/', import.meta.url);
await mkdir(output, { recursive: true });
const host = buildingsPage(page);
const idle = () => page.waitForFunction(() => { const h = document.querySelector('#buildings-page'); return h && h.querySelector<HTMLElement>('.bd-message')!.hidden && !h.querySelector<HTMLButtonElement>('[data-bd="save"]')!.disabled; });
const snap = async (name: string) => { await page.waitForTimeout(400); await page.screenshot({ path: fileURLToPath(new URL('page-' + name + '.png', output)) }); };
const noError = async (what: string) => assert.equal(await host.locator('.bd-error').isVisible(), false, what + ': ' + (await host.locator('.bd-error').textContent()));
const put = (name: string, value: string) => host.locator(`[name="${name}"]`).evaluate((e: HTMLInputElement, v) => { if (e.type === 'checkbox') e.checked = v === 'on'; else e.value = v; for (const t of ['input', 'change']) e.dispatchEvent(new Event(t, { bubbles: true })); }, value);
const set = async (name: string, value: string) => {
  await put(name, value);
  await page.waitForTimeout(300);
  await idle();
  await noError(name + ' ' + value);
};
const click = async (selector: string) => {
  await host.locator(selector).click();
  await page.waitForTimeout(200);
  await idle();
  await noError(selector);
};
const read = (name: string) => host.locator(`[name="${name}"]`).inputValue();
const refuses = (why: RegExp) => page.waitForFunction((s) => new RegExp(s).test(document.querySelector('#buildings-page .bd-error')!.textContent!), why.source);
const count = (selector: string) => host.locator(selector).count();
try {
  await page.goto(new URL('../dist/index.html', import.meta.url).href + '?ui-test#track');
  await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('aria-busy') === 'false');
  await page.locator('[data-action="mode-buildings"]').first().click();
  await idle();
  await host.locator('[data-bd-preset="garage"]').first().click();
  await idle();
  await set('door', 'none');
  await click('[data-bd-go="walls"]');
  // Rows of brick ask for bricks first.
  await click('[data-bd-wall-texture="boards"]');
  await host.locator('[data-bd-add-dress="brickBands"]').click();
  await refuses(/needs bricks: choose bricks/);
  await click('[data-bd-wall-texture="brick"]');
  await click('[data-bd-add-dress="brickBands"]');
  assert.deepEqual([await read('bb-style-0'), await read('bb-colour-0'), await read('bb-every-0')], ['colour', 'buff', '6']);
  await click('[data-bd-add-dress="brickBands"]');
  await set('bb-style-1', 'tooth');
  assert.equal(await count('[name="bb-colour-1"] option[value="same"]'), 1);
  assert.equal(await count('[name="bb-colour-0"] option[value="same"]'), 0, 'flat in the wall it needs another colour');
  await snap('bands');
  // An advert in one's own words, worn or not.
  await click('[data-bd-wall="back"]');
  await click('[data-bd-add-dress="climbers"]');
  assert.equal(await read('cl-wall-0'), 'back');
  await click('[data-bd-remove-dress="climbers:0"]');
  await click('[data-bd-wall="front"]');
  await click('[data-bd-add-dress="adverts"]');
  await set('ad-line0-0', 'garage');
  await set('ad-line1-0', '');
  await set('ad-ground-0', 'fadedRed');
  assert.equal(await count('[name="ad-number-0"]'), 1);
  await put('ad-ink-0', 'fadedRed');
  await refuses(/one colour, so they would not show/);
  await set('ad-ink-0', 'cream');
  await set('ad-wear-0', '0');
  assert.equal(await count('[name="ad-number-0"]'), 0, 'nothing worn, no pattern of it');
  await set('ad-wear-0', '40');
  await snap('advert');
  // Ivy.
  await click('[data-bd-add-dress="climbers"]');
  await set('cl-coverage-0', '90');
  const ground = (await read('cl-root-0')) === 'ground';
  assert.equal(await count('[name="cl-at-0"]'), ground ? 1 : 0);
  await set('cl-root-0', ground ? 'left' : 'ground');
  assert.equal(await count('[name="cl-at-0"]'), ground ? 0 : 1);
  await snap('ivy');
  // One window, then all of them.
  await click('[data-bd-remove-dress="adverts:0"]');
  await click('[data-bd-go="open"]');
  await click('[data-bd-wall="front"]');
  await click('[data-bd-add="window"]');
  await set('at', '63');
  await set('opShutters', 'on');
  await set('opShutterStyle', 'panels');
  await set('opShut', 'on');
  await set('opShutters', '');
  assert.equal(await count('[name="opShut"]'), 0);
  await set('opBoxed', 'on');
  await set('opFlowers', 'mixed');
  await snap('window');
  await put('dsWhat', 'open');
  await idle();
  assert.deepEqual([await host.locator('[name="dsStyle"]').isVisible(), await host.locator('[name="dsFlowers"]').isVisible(), await host.locator('[name="dsReach"]').isVisible()], [true, false, false]);
  await set('dsStyle', 'boards');
  await click('[data-bd-dress]');
  assert.ok(await host.locator('[name="opShutters"]').first().evaluate((e: HTMLInputElement) => e.checked));
  assert.equal(await host.locator('[name="opShutterStyle"]').first().inputValue(), 'boards');
  await snap('all-shutters');
  await put('dsWhat', 'noShutters');
  await click('[data-bd-dress]');
  await put('dsWhat', 'round');
  await click('[data-bd-dress]');
  assert.equal(await host.locator('[name="awningShape"]').first().inputValue(), 'round');
  await snap('all-awnings');
  // Off again, and back with Undo.
  await click('[data-bd-go="walls"]');
  await click('[data-bd-remove-dress="climbers:0"]');
  assert.equal(await count('[data-bd-remove-dress^="climbers"]'), 0);
  await page.keyboard.press('Control+z');
  await page.waitForFunction(() => document.querySelectorAll('[data-bd-remove-dress^="climbers"]').length === 1);
  await idle();
  await noError('undo');
  assert.deepEqual(errors, []);
  console.log('Dressed walls: no errors');
} finally {
  await browser.close();
}
