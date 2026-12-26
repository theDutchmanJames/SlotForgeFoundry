// The texture pictures on the Buildings page: in headed groups, folded out
// under the button of a list; a floor for a storey, a balcony, a room and a
// section; the Wear slider of every kind that has it. Kept, undone, reopened.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { buildingsPage } from './buildings-ui.ts';

const executablePath = process.env.SLOT_FORGE_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/chromium'].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--disable-webgl'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 950 }, offline: true })).newPage();
page.setDefaultTimeout(30000);
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && !/WebGL/.test(m.text()) && errors.push(m.text()));
const bd = buildingsPage(page);
const idle = () => page.waitForFunction(() => { const h = document.querySelector<HTMLElement>('#buildings-page'); return h && !h.hidden && h.querySelector<HTMLElement>('.bd-message')!.hidden && !h.querySelector<HTMLButtonElement>('[data-bd="save"]')!.disabled; });
const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('foundry.building')!));
const box = (name: string) => page.locator(`#buildings-page [data-tx-for="${name}"]`);
// As a person does it: the button, the picture, and what the button says then.
async function pick(name: string, id: string, label: string) {
  if ((await box(name).locator('.tx-now').getAttribute('aria-expanded')) !== 'true') await box(name).locator('.tx-now').click();
  await box(name).locator(`[data-tx="${id}"]`).click();
  await idle();
  assert.equal(await box(name).locator('.tx-now span').textContent(), label);
  assert.equal(await box(name).locator('[aria-pressed="true"]').getAttribute('data-tx'), id);
}
const wear = async (name: string, value: string) => {
  await bd.locator(`[name="${name}"]`).fill(value);
  await page.waitForFunction((v) => String(JSON.parse(localStorage.getItem('foundry.building')!).wear) === v, value);
  await idle();
  assert.equal(await page.locator(`#buildings-page [name="${name}"] + output`).textContent(), value + ' %');
};
const go = (tab: string) => page.locator(`[data-bd-go="${tab}"]`).click();
try {
  await page.goto(new URL('../dist/index.html?ui-test', import.meta.url).href);
  await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('aria-busy') === 'false');
  await page.locator('[data-action="mode-buildings"]').first().click();
  await idle();
  await bd.locator('[data-bd-preset="garage"]').click();
  await idle();

  // The floors: folded in, a picture and a name; folded out, in three groups.
  await go('size');
  assert.equal(await box('floorTexture').locator('[data-tx]').count(), 0);
  await pick('floorTexture', 'boards', 'Floorboards');
  assert.deepEqual(await box('floorTexture').locator('h4').allTextContents(), ['Workshop', 'Indoors', 'Outdoors']);
  assert.equal((await saved()).floorTexture, 'boards');
  // Every name fits its button.
  const long = await box('floorTexture').locator('.tx-group > button').evaluateAll((l) => l.filter((b) => b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1).map((b) => b.textContent));
  assert.deepEqual(long, [], 'names that do not fit');
  await box('floorTexture').locator('.tx-now').click();
  assert.equal(await box('floorTexture').locator('[data-tx]').count(), 0, 'folded in again');
  assert.equal(await page.locator('[data-bd-floors] [data-tx-open]').count(), 0, 'one room, one storey: no floors of their own');

  // Two rooms by a partition: a plan with their numbers, a floor for one.
  await page.locator('[data-bd-add-partition]').click();
  await idle();
  assert.equal(await page.locator('[data-bd-room-floor]').count(), 2);
  await page.locator('[data-bd-room-floor="2"] text').click();
  assert.equal(await box('flRoom-2').locator('.tx-now').getAttribute('aria-expanded'), 'true', 'the plan opens it');
  await pick('flRoom-2', 'tiles', 'Square tiles');
  assert.deepEqual((await saved()).floorTextures, { 2: 'tiles' });
  assert.match((await page.locator('[data-bd-room-floor="2"]').getAttribute('class'))!, /on/);
  // The keyboard stays on the picture chosen.
  assert.equal(await page.evaluate(() => (document.activeElement as HTMLElement).dataset.tx), 'tiles');

  // A storey with a floor of its own, and its balcony; back on the ground floor nothing has changed.
  await page.locator('[data-bd-add-storey]').click();
  await idle();
  await pick('flStorey', 'slabs', 'Concrete slabs');
  assert.equal(await box('flBalcony').count(), 0);
  await bd.locator('[name="upBalcony"]').fill('20');
  await bd.locator('[name="upBalcony"]').press('Tab');
  await idle();
  await pick('flBalcony', 'flags', 'Flagstones');
  let b = await saved();
  assert.deepEqual([b.upper[0].floorTexture, b.upper[0].floorTextures, b.floorTextures, b.floorTexture], ['slabs', { balcony: 'flags' }, { 2: 'tiles' }, 'boards']);
  await page.locator('[data-bd-storey="0"]').click();
  await idle();
  assert.equal(await box('flRoom-2').locator('.tx-now span').textContent(), 'Square tiles');
  assert.equal(await box('flRoom-1').locator('.tx-now span').textContent(), 'Same as the rest');

  // Wear: beside the joints, undone, and there again when the app is opened again.
  await wear('wear', '40');
  await page.locator('#buildings-page [data-bd="undo"]').click();
  await idle();
  assert.equal(await bd.locator('[name="wear"]').inputValue(), '0');
  await page.locator('#buildings-page [data-bd="redo"]').click();
  await idle();
  await page.reload();
  await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('aria-busy') === 'false');
  await page.locator('[data-action="mode-buildings"]').first().click();
  await idle();
  assert.equal(await bd.locator('[name="wear"]').inputValue(), '40');
  assert.equal(await page.locator('#buildings-page [name="wear"] + output').textContent(), '40 %');
  b = await saved();
  assert.deepEqual([b.wear, b.floorTextures, b.upper[0].floorTexture], [40, { 2: 'tiles' }, 'slabs']);

  // The walls' material in groups, "Same as the rest" only for one wall; the band under it folds out.
  await go('walls');
  const heads = page.locator('[data-bd-card="material"] h4');
  assert.deepEqual(await heads.allTextContents(), ['Brick', 'Stone', 'Concrete and render', 'Tiles', 'Metal', 'Wood']);
  assert.equal(await page.locator('[data-bd-wall-texture=""]').isVisible(), false);
  await page.locator('[data-bd-wall="front"]').click();
  assert.equal(await page.locator('[data-bd-wall-texture=""]').isVisible(), true);
  await page.locator('[data-bd-wall="all"]').click();
  await pick('fw-lowerTexture', 'ashlar', 'Dressed stone blocks');
  assert.equal((await saved()).lowerTexture, 'ashlar');
  assert.equal(await page.locator('[name="fw-lowerHeight"]').isVisible(), true, 'the height of the band');

  // A shaped building: a storey, its roof and its wear.
  await bd.locator('[data-bd-preset="footprint-l"]').click();
  await idle();
  await go('size');
  if (!(await saved()).upper.length) await page.locator('[data-bd-fp-add-storey]').click();
  await idle();
  await page.locator('[data-bd-fp-storey="1"]').click();
  await pick('fp-st-floor', 'boards', 'Floorboards');
  assert.equal((await saved()).upper[0].floorTexture, 'boards');
  await wear('fp-wear', '25');

  // A connected one: a floor for the wing.
  await bd.locator('[data-bd-preset="connected"]').click();
  await idle();
  await go('size');
  await page.locator('[data-bd-section="1"]').click();
  await idle();
  await pick('cs-ownFloor', 'tiles', 'Square tiles');
  assert.deepEqual((await saved()).sections.map((s: { floorTexture: string }) => s.floorTexture).slice(0, 2), ['', 'tiles']);
  await wear('cs-wear', '15');

  // A free-standing wall has the slider too, and its list of textures is pictures.
  await bd.locator('[data-bd-preset="wall-brick"]').click();
  await idle();
  await wear('rk-freewall-wear', '60');
  assert.ok((await page.locator('#buildings-page .tx:visible').count()) > 0, 'built of: pictures');
  // Its concrete panels are concrete, not metal as a building's are.
  await box('rk-freewall-texture').locator('.tx-now').click();
  assert.equal(await box('rk-freewall-texture').locator('[data-tx="panels"]').evaluate((b) => b.closest('.tx-group')!.querySelector('h4')!.textContent), 'Concrete and render');

  // The other kinds: pictures for the roof as for the walls, and their own slider.
  await bd.locator('[data-bd-preset="rally-hunting-tower"]').click();
  await idle();
  await pick('rk-huntingtower-roof', 'thatch', 'Thatch');
  await wear('rk-huntingtower-wear', '45');
  assert.deepEqual(errors, []);
  console.log('PASS: textures are chosen from pictures in groups, storeys, balconies, rooms and sections have floors of their own, and Wear is kept with every kind that has it.');
} finally {
  await browser.close();
}
