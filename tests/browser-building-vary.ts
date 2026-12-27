// The section Age and variations of the Buildings page, in a fresh offline
// browser profile: an age and back, a surprise with Undo, choosing what may
// change, a street of one building, and the same from Browse. Pictures in
// test-results/vary/. node tests/browser-building-vary.ts
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const executablePath = process.env.SLOT_FORGE_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/chromium'].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, offline: true })).newPage();
page.setDefaultTimeout(180000);
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
const output = new URL('../test-results/vary/', import.meta.url), file = (name: string) => fileURLToPath(new URL(name + '.png', output));
await mkdir(output, { recursive: true });
const host = page.locator('#buildings-page');
const idle = () => page.waitForFunction(() => { const h = document.querySelector('#buildings-page'); return h && h.querySelector<HTMLElement>('.bd-message')!.hidden && !h.querySelector<HTMLButtonElement>('[data-bd="save"]')!.disabled && !h.querySelector('.bd-varying'); });
const snap = async (name: string, whole = false) => { await page.waitForTimeout(400); await (whole ? page : host.locator('.bd-centre')).screenshot({ path: file(name) }); };
const noError = async (what: string) => assert.equal(await host.locator('.bd-error').isVisible(), false, what + ': ' + (await host.locator('.bd-error').textContent()));
const click = async (selector: string) => { await host.locator(selector).click(); await page.waitForTimeout(80); await idle(); await noError(selector); };
const kept = () => page.evaluate(() => { const { savedId, ...rest } = JSON.parse(localStorage.getItem('foundry.building')!); return rest; });
const pressed = () => host.locator('[data-vary-age][aria-pressed="true"]').evaluateAll((l) => l.map((e) => (e as HTMLElement).dataset.varyAge).join());
const openPreset = async (id: string, button = '[data-bd-open-chosen]') => {
  await host.locator('.bd-foot [data-bd-browse]').click();
  await page.locator('.bd-browse [data-bw-group="all"]').click();
  await page.locator(`.bw-card[data-bd-preset="${id}"]`).click();
  await page.locator(button).click();
  await page.waitForTimeout(200);
  await page.locator('.bd-browse').waitFor({ state: 'hidden' });
  await idle();
};
try {
  await page.goto(new URL('../dist/index.html', import.meta.url).href + '?ui-test#track');
  await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('aria-busy') === 'false');
  await page.locator('[data-action="mode-buildings"]').first().click();
  await idle();

  // An age, the settings it made, and one step back.
  await openPreset('village-corner-house');
  await click('[data-bd-go="vary"]');
  const first = await kept();
  assert.equal(await pressed(), 'new');
  await snap('new', true);
  await click('[data-vary-age="worn"]');
  assert.equal(await pressed(), 'worn');
  await snap('worn', true);
  assert.ok(Number(await host.locator('[name="wear"]').inputValue()) > 0, 'the wear shows in its own setting');
  await click('[data-vary-age="ruined"]');
  await snap('ruined');
  await click('[data-bd="undo"]');
  assert.equal(await pressed(), 'worn');
  await click('[data-bd="undo"]');
  assert.deepEqual(await kept(), first, 'Undo gives all of it back, colours included');

  // Surprises: each differs, Undo goes back over them one by one.
  const seen = [first];
  for (let i = 1; i <= 3; i++) {
    await click('[data-vary-surprise]');
    assert.match((await host.locator('[data-vary-line]').textContent())!, new RegExp('Variation ' + i));
    seen.push(await kept());
    await snap('surprise-' + i);
  }
  assert.equal(new Set(seen.map((s) => JSON.stringify(s))).size, 4);
  for (let i = 2; i >= 0; i--) {
    await click('[data-bd="undo"]');
    assert.deepEqual(await kept(), seen[i], 'back to ' + i);
  }

  // Only the colours may change.
  for (const e of await host.locator('[data-vary-may]').all()) if ((await e.getAttribute('data-vary-may')) !== 'colours') await e.evaluate((el: HTMLInputElement) => el.click());
  await click('[data-vary-surprise]');
  const { colours: paint, ...house } = await kept(), { colours: before, ...own } = first;
  assert.deepEqual(house, own);
  assert.notDeepEqual(paint, before);
  await snap('colours-only', true);
  await click('[data-bd="undo"]');
  // A colour set chosen by hand is a step of its own.
  await host.locator('[name="col-set"]').evaluate((e: HTMLSelectElement) => { e.selectedIndex = e.selectedIndex === 2 ? 3 : 2; e.dispatchEvent(new Event('change', { bubbles: true })); });
  await idle();
  assert.notDeepEqual((await kept()).colours, before);
  await click('[data-bd="undo"]');
  assert.deepEqual(await kept(), first);

  // Dragged through the colour picker it is one step, from the first shade to the last.
  await host.locator('[name="col-roof"]').evaluate((e: HTMLInputElement) => {
    for (const v of ['#224466', '#225577', '#226688']) { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }
    e.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await idle();
  assert.equal((await kept()).colours.roof, 0x226688);
  await click('[data-bd="undo"]');
  assert.deepEqual(await kept(), first, 'one step back over a dragged colour');
  // So is another texture on walls that had a colour of their own.
  await host.locator('[name="col-walls"]').evaluate((e: HTMLInputElement) => { e.value = '#a05040'; e.dispatchEvent(new Event('change', { bubbles: true })); });
  await idle();
  const coloured = await kept();
  await host.locator('[name="fw-wall-front"]').evaluate((e: HTMLSelectElement) => { e.value = 'brick'; if (e.value !== 'brick') throw Error('no brick in ' + e.name); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForTimeout(600);
  await idle();
  assert.equal((await kept()).colours.walls, null, 'the brick shows');
  await click('[data-bd="undo"]');
  assert.deepEqual(await kept(), coloured, 'one step back over a texture and its colour');
  await click('[data-bd="redo"]');
  assert.equal((await kept()).colours.walls, null, 'and forward again with the colour of the brick');
  await click('[data-bd="undo"]');
  await click('[data-bd="undo"]');
  assert.deepEqual(await kept(), first);

  // A street of it, and back to the house.
  await host.locator('[data-vary-street="count"]').fill('3');
  await host.locator('[data-vary-street="age"]').selectOption('mixed');
  await click('[data-vary-make]');
  assert.equal((await kept()).kind, 'terrace');
  assert.equal(await host.locator('[data-row-house]').count(), 3);
  assert.equal(await host.locator('[data-bd-card="age"]').isVisible(), false);
  await host.locator('[data-bd-zoom]').click();
  await snap('street', true);
  // A house of it is aged by itself, and has no street of its own.
  await click('[data-row-open]');
  await click('[data-bd-go="vary"]');
  assert.equal(await host.locator('[data-bd-card="age"]').isVisible(), true);
  assert.equal(await host.locator('[data-bd-card="street"]').isVisible(), false);
  await click('[data-row-back]');
  assert.equal((await kept()).kind, 'terrace');
  await openPreset('village-corner-house');
  await click('[data-bd-go="vary"]');
  await click('[data-vary-make]');
  await click('[data-bd="undo"]');
  assert.deepEqual(await kept(), first, 'Undo brings the house back');
  assert.equal(await host.locator('[data-bd="undo"]').isEnabled(), true);

  // From Browse; a building with nothing to age or vary has no cards.
  await openPreset('hut-brick', '[data-bw-street]');
  assert.equal((await kept()).kind, 'terrace');
  await host.locator('[data-bd-zoom]').click();
  await snap('street-browse');
  await openPreset('fit-test');
  assert.equal(await host.locator('[data-bd-go="vary"]').isVisible(), false);
  assert.deepEqual(errors, []);
  console.log('Age and variations: all as it should be');
} finally {
  await browser.close();
}
