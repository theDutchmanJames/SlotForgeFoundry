// The Off-road section of Track Set: a surface chosen by its picture, its
// settings, your car, undoing it, and a piece that cannot take one.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { OFFROAD_KINDS, OFFROAD_TYPES, offroadStart } from '../src/geometry/offroad.ts';

const executablePath = process.env.SLOT_FORGE_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find((p) => existsSync(p));
const browser = await chromium.launch({ executablePath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, offline: true })).newPage();
page.setDefaultTimeout(20000);
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
const output = new URL('../test-results/offroad/', import.meta.url);
await mkdir(output, { recursive: true });
const shot = (name: string) => page.screenshot({ path: fileURLToPath(new URL(name + '.png', output)) });
const idle = async () => {
  await page.waitForTimeout(250);
  await page.waitForFunction(() => {
    const app = document.querySelector('#app')!;
    return app.getAttribute('aria-busy') !== 'true' && !app.hasAttribute('data-acting') && !/Updating/.test(document.body.innerText);
  });
};
try {
  await page.goto(process.env.SLOT_FORGE_PAGE ?? new URL('../dist/index.html', import.meta.url).href);
  // The first click can come while the app still starts.
  for (let i = 0; i < 20 && !(await page.locator('[data-tab="offroad"]').first().isVisible()); i++) {
    await page.locator('[data-action="mode-track"]').first().click();
    await page.waitForTimeout(500);
  }
  await idle();
  await page.locator('[data-tab="offroad"]').first().click();
  const field = (name: string) => page.locator('#settings-form [name="' + name + '"]'), value = (name: string) => field(name).inputValue();
  const pick = async (name: string, id: string) => { await page.locator('[data-pick-for="' + name + '"] [data-pick="' + id + '"]').click(); await idle(); };
  const shown = (name: string) => page.locator('[data-offroad="' + name + '"]').isVisible();
  assert.equal(await page.locator('[data-pick-for="offroadKind"] button').count(), OFFROAD_KINDS.length);
  // A plain piece shows the surfaces, and how it could be held: nothing of the ground.
  assert.equal(await shown('offroadHeight'), false);
  // Every surface: its types with a picture, and the values they start with.
  for (const [kind] of OFFROAD_KINDS.slice(1)) {
    await pick('offroadKind', kind);
    const art = page.locator('[data-pick-for="offroadType"] img.offroad-art');
    await page.waitForFunction((n) => document.querySelectorAll('[data-pick-for="offroadType"] img.offroad-art').length === n, OFFROAD_TYPES[kind].length);
    assert.equal(new Set(await art.evaluateAll((all) => all.map((el) => (el as HTMLImageElement).src))).size, OFFROAD_TYPES[kind].length, kind);
    assert.equal(await page.locator('.property-scroll').evaluate((el) => el.scrollWidth <= el.clientWidth), true, kind + ' fits its width');
  }
  // How it is held stays when the surface changes; the shape does not.
  await field('offroadSpare').fill('5');
  await field('offroadHeight').fill('9');
  await pick('offroadKind', 'dunes');
  assert.deepEqual([await value('offroadSpare'), await value('offroadHeight'), await value('offroadType')], ['5', String(offroadStart('dunes', 'flow').offroadHeight), 'flow']);
  // Undoing the surface undoes all it brought.
  const undo = page.locator('[data-offroad="offroadKind"] [data-restore-field="offroadKind"]');
  await undo.click();
  await idle();
  assert.deepEqual([await value('offroadKind'), await value('offroadType')], ['none', 'none']);
  await pick('offroadKind', 'dunes');
  // One big rise: its own settings show, it starts as high as the car manages, and stays under another ground.
  await pick('offroadForm', 'rise');
  assert.ok(await page.locator('[name="offroadTop"]').first().isVisible() && !(await page.locator('[name="offroadWave"]').first().isVisible()));
  const risen = Number(await value('offroadHeight'));
  assert.ok(risen > 5 && risen < 20, 'starts at ' + risen);
  // The travel of the drop arm stands by the height: a longer one takes higher ground.
  const arm = page.locator('[data-offroad-size="drop"]'), manages = async () => { await page.waitForFunction(() => /should manage/.test(document.querySelector('[data-offroad-top]')!.textContent!)); return Number(/up to ([\d.]+) mm/.exec(await page.locator('[data-offroad-top]').innerText())?.[1] ?? 0); };
  assert.equal(await arm.count(), 1);
  const usual = await arm.inputValue();
  await arm.fill('3');
  await arm.press('Tab');
  await page.waitForTimeout(400);
  const short = await manages();
  await arm.fill('14');
  await arm.press('Tab');
  await page.waitForTimeout(400);
  assert.ok((await manages()) > short, 'a longer arm manages more than ' + short);
  await arm.fill(usual);
  await arm.press('Tab');
  await pick('offroadKind', 'rocky');
  assert.equal(await value('offroadForm'), 'rise');
  await pick('offroadForm', 'waves');
  await pick('offroadKind', 'dunes');
  // Another shape, one lane, and never none.
  const seed = await value('offroadSeed');
  await page.locator('[data-offroad-act="seed"]').click();
  assert.notEqual(await value('offroadSeed'), seed);
  await page.locator('[data-offroad-lane="1"]').click();
  assert.equal(await value('offroadLanes'), '2');
  await page.locator('[data-offroad-lane="2"]').click();
  assert.equal(await value('offroadLanes'), '2');
  await page.locator('[data-offroad-lane="1"]').click();
  assert.equal(await value('offroadLanes'), 'all');
  await idle();
  // The car: a side view, a verdict, and the highest it manages.
  await page.locator('[data-offroad-car="rally"]').click();
  await page.waitForFunction(() => /up to|Even the lowest/.test(document.querySelector('[data-offroad-top]')!.textContent!));
  assert.ok(await page.locator('[data-offroad-side] svg').isVisible());
  assert.ok(await page.locator('.offroad-finding').count());
  const side = await page.locator('[data-offroad-side]').innerHTML();
  await page.locator('[data-offroad-place]').fill('100');
  assert.notEqual(await page.locator('[data-offroad-side]').innerHTML(), side);
  await page.locator('[data-offroad-car="raid"]').click();
  await page.waitForFunction(() => /up to/.test(document.querySelector('[data-offroad-top]')!.textContent!));
  await page.locator('[data-offroad-act="highest"]').click();
  await idle();
  assert.ok((await page.locator('[data-offroad-top]').innerText()).includes('up to ' + (await value('offroadHeight')) + ' mm'));
  // Your own size makes it your own car, and it is kept for the next start.
  await page.locator('[data-offroad-size="wide"]').evaluate((el: HTMLInputElement) => { el.closest('details')!.open = true; });
  await page.locator('[data-offroad-size="wide"]').fill('58');
  await page.locator('[data-offroad-size="wide"]').press('Tab');
  assert.equal(await page.locator('[data-offroad-car="own"]').getAttribute('aria-pressed'), 'true');
  assert.match((await page.evaluate(() => localStorage.getItem('foundry.offroad.car')))!, /"wide":58/);
  await page.locator('[data-offroad-side]').scrollIntoViewIfNeeded();
  await shot('car');
  // Applied, the settings are the piece's.
  await page.getByRole('button', { name: 'Apply changes', exact: true }).click();
  await idle();
  await page.locator('[data-tab="offroad"]').first().click();
  assert.equal(await value('offroadKind'), 'dunes');
  // A sloped piece says what to change, and leads there.
  await page.evaluate(() => {
    const el = document.querySelector<HTMLSelectElement>('#settings-form [name="offroadKind"]')!;
    el.value = 'none';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await idle();
  await page.locator('[data-tab="geometry"]').first().click();
  await page.locator('#settings-form [name="kind"]').evaluate((el: HTMLSelectElement) => {
    el.value = 'straight';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await idle();
  const slope = await page.locator('#settings-form [name="slopeForm"]').evaluate((el: HTMLSelectElement) => {
    el.value = [...el.options].find((o) => !['none', 'flat', 'level', ''].includes(o.value))!.value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return el.value;
  });
  await idle();
  await page.locator('[data-tab="offroad"]').first().click();
  await idle();
  assert.equal(await page.locator('[data-offroad-blocked]').isVisible(), true, 'blocked by ' + slope);
  assert.equal(await page.locator('[data-offroad-page]').isVisible(), false);
  await shot('blocked');
  await page.locator('[data-offroad-blocked] [data-offroad-go="slopeForm"]').click();
  await page.waitForFunction(() => document.activeElement?.closest('label, .pick, .restorable-field, fieldset')?.innerHTML.includes('slopeForm'));
  // Narrow: nothing runs out of the panel.
  await page.locator('[data-tab="offroad"]').first().click();
  await page.setViewportSize({ width: 390, height: 844 });
  await idle();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await shot('narrow');
  assert.deepEqual(errors, []);
  console.log('✓ Off-road: every surface with its picture and settings, your car, undone and blocked in plain words');
} finally {
  await shot('last').catch(() => {});
  await browser.close();
}
