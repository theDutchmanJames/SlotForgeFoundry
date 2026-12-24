// Floor textures on the Buildings page: chosen for a garage and a shaped
// building, kept with it, coloured on the Colours card by texture or in a
// colour of their own; and every texture swatch has its picture.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';

const executablePath = process.env.SLOT_FORGE_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/chromium'].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--disable-webgl'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 950 }, offline: true })).newPage();
page.setDefaultTimeout(30000);
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
// Run without WebGL, its own complaints aside.
page.on('console', (m) => m.type() === 'error' && !/WebGL/.test(m.text()) && errors.push(m.text()));
const bd = page.locator('#buildings-page');
const idle = () => page.waitForFunction(() => { const h = document.querySelector<HTMLElement>('#buildings-page'); return h && !h.hidden && h.querySelector<HTMLElement>('.bd-message')!.hidden && !h.querySelector<HTMLButtonElement>('[data-bd="save"]')!.disabled; });
const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('foundry.building')!));
const visible = (sel: string) => bd.locator(sel).evaluate((el: HTMLElement) => !el.hidden && el.offsetParent !== null);
try {
  await page.goto(new URL('../dist/index.html?ui-test', import.meta.url).href);
  await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('aria-busy') === 'false');
  await page.locator('[data-action="mode-buildings"]').first().click();
  await idle();
  // Every swatch has its picture.
  assert.equal(await bd.locator('.bd-swatches path[d="undefined"]').count(), 0, 'a swatch without its picture');
  // A garage: floorboards, kept with it, its parts listed as before.
  await bd.locator('[data-bd-preset="garage"]').click();
  await idle();
  assert.equal((await saved()).floorTexture, 'slabs');
  await bd.locator('[name="floorTexture"]').selectOption('boards');
  await idle();
  assert.equal((await saved()).floorTexture, 'boards');
  assert.match(await bd.locator('.bd-col').first().textContent() as string, /Base plate/);
  // Undone, it has its slabs again.
  await bd.locator('[data-bd="undo"]').click();
  await idle();
  assert.equal((await saved()).floorTexture, 'slabs');
  assert.equal(await bd.locator('[name="floorTexture"]').inputValue(), 'slabs');
  // The Colours card: the floor by its texture, or a colour of its own once unticked; the band too.
  assert.equal(await visible('[data-bd-col-auto="floor"]'), true);
  assert.equal(await bd.locator('[name="col-floor"]').isHidden(), true);
  await bd.locator('[name="col-auto"]').uncheck();
  assert.equal(await bd.locator('[name="col-floor"]').isVisible(), true);
  assert.equal(await bd.locator('[name="col-band"]').isVisible(), true, 'the band takes a colour of its own');
  assert.equal(await bd.locator('[name="col-set"]').inputValue(), 'custom');
  await bd.locator('[name="col-auto"]').check();
  assert.equal(await bd.locator('[name="col-floor"]').isHidden(), true);
  // A shaped building: flagstones, in its own select.
  await bd.locator('[data-bd-preset="footprint-l"]').click();
  await idle();
  await bd.locator('[name="fpFloorTexture"]').selectOption('flags');
  await idle();
  const b = await saved();
  assert.equal(b.kind, 'footprint');
  assert.equal(b.floorTexture, 'flags');
  // Halls and wings: floorboards, chosen under Whole kit.
  await bd.locator('[data-bd-preset="connected"]').click();
  await idle();
  await bd.locator('[name="cs-floorTexture"]').selectOption('boards');
  await idle();
  assert.equal((await saved()).kind, 'sections');
  assert.equal((await saved()).floorTexture, 'boards');
  assert.equal(await bd.locator('[name="cs-floorTexture"]').inputValue(), 'boards', 'kept when the card is drawn again');
  // A white pit row in team colours: a wall texture chosen shows in its own colours, the band's too.
  await bd.locator('[data-bd-preset="pitrow"]').click();
  await idle();
  await bd.locator('[name="col-set"]').selectOption('racing');
  await idle();
  assert.equal(await bd.locator('[name="col-set"]').inputValue(), 'racing');
  assert.equal(await bd.locator('[name="col-walls"]').isVisible(), true, 'walls in the team white');
  await bd.locator('[data-bd-wall-texture="planks"]').click();
  await idle();
  assert.equal(await bd.locator('[name="col-set"]').inputValue(), 'custom');
  assert.equal(await visible('[data-bd-col-auto="walls"]'), true, 'walls by their texture');
  assert.equal(await bd.locator('[name="col-trim"]').inputValue(), '#e5484d', 'the team red of the trim stays');
  // Walls given a colour of their own again: choosing the lower walls shows the textures once more.
  await bd.locator('[name="col-auto"]').uncheck();
  await bd.locator('[name="fw-lowerTexture"]').selectOption('brick');
  await idle();
  assert.equal(await visible('[data-bd-col-auto="walls"]'), true, 'the lower walls chosen: by texture again');
  assert.equal(await visible('[data-bd-col-auto="band"]'), true);
  // Back to a standard building: as it was drawn, plain.
  await bd.locator('[data-bd-preset="footprint-u"]').click();
  await idle();
  assert.equal(await bd.locator('[name="fpFloorTexture"]').inputValue(), 'plain');
  assert.deepEqual(errors, []);
  console.log('PASS: floor textures are chosen for a garage and a shaped building, kept, undone, and coloured by texture or a colour of their own.');
} finally {
  await browser.close();
}
