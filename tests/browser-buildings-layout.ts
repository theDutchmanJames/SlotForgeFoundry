// The Buildings page as laid out: the parts in groups with a picture each, the
// section buttons over the picture, a part clicked opening its settings, and
// Browse buildings with a space to fit and a building opened in that size.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { BUILDING_PRESETS, PRESET_GROUPS } from '../src/building-presets.ts';
import { browse, buildingsPage } from './buildings-ui.ts';

const executablePath = process.env.SLOT_FORGE_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/chromium'].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--disable-webgl'] });
const context = await browser.newContext({ viewport: { width: 1500, height: 950 }, offline: true });
const page = await context.newPage();
page.setDefaultTimeout(30000);
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
const output = new URL('../test-results/layout/', import.meta.url);
await mkdir(output, { recursive: true });
const host = buildingsPage(page);
const idle = () => page.waitForFunction(() => { const h = document.querySelector('#buildings-page'); return h && h.querySelector<HTMLElement>('.bd-message')!.hidden && !h.querySelector<HTMLButtonElement>('[data-bd="save"]')!.disabled; });
const open = async () => {
  await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('aria-busy') === 'false');
  await page.locator('[data-action="mode-buildings"]').first().click();
  await idle();
};
try {
  await page.goto(new URL('../dist/index.html?ui-test#track', import.meta.url).href);
  await open();
  const shot = (name: string) => page.screenshot({ path: fileURLToPath(new URL(name + '.png', output)) });
  const aside = page.locator('.bd-browse');
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('foundry.building')!));
  // Browse: every standard building a picture with its name, in its group.
  await browse(page);
  assert.equal(await aside.locator('[data-bd-preset]').count(), BUILDING_PRESETS.length);
  assert.equal(await aside.locator('[data-bd-preset] img').count(), BUILDING_PRESETS.length, 'each has its picture');
  assert.ok(await aside.locator('[data-bd-preset] img').first().evaluate((img: HTMLImageElement) => img.src.startsWith('data:image/webp')), 'packed into the app');
  for (const [title, ids] of PRESET_GROUPS) {
    await aside.locator('[data-bw-group="' + title + '"]').click();
    assert.equal(await aside.locator('[data-bd-preset]').count(), ids.length, title as string);
  }
  await browse(page);
  // Found by name; nothing found says so; Clear brings them all back.
  await aside.locator('[data-bw="text"]').fill('zeppelin hangar');
  assert.match((await aside.locator('.bw-none').textContent())!, /No building like that/);
  await aside.locator('[data-bw="text"]').fill('gantry');
  const gantries = await aside.locator('[data-bd-preset]').count();
  assert.ok(gantries > 3 && gantries < 40, gantries + ' gantries');
  await aside.locator('[data-bw-clear]').click();
  assert.equal(await aside.locator('[data-bd-preset]').count(), BUILDING_PRESETS.length);
  // My space: fewer, and one that can be made to fit opens in that size, with the size on the table under it.
  await aside.locator('[data-bw="length"]').fill('200');
  await aside.locator('[data-bw="width"]').fill('150');
  assert.ok((await aside.locator('[data-bd-preset]').count()) < BUILDING_PRESETS.length);
  await aside.locator('[data-bd-preset="townhouse"]').click();
  assert.equal(await aside.locator('[data-bw-size="depth"]').inputValue(), '150');
  await shot('browse');
  await aside.locator('[data-bd-open-chosen]').click();
  await idle();
  assert.equal(await aside.isVisible(), false);
  assert.match((await host.locator('[data-bd-table]').textContent())!, /^187 × 150 mm on the table/);
  assert.equal((await saved()).depth, 144, 'the walls, inside its base');
  // Undo takes back the building opened.
  await host.locator('[data-bd="undo"]').click();
  await idle();
  assert.notEqual((await saved()).depth, 144);
  // A size no building of its kind can have is refused, in words, and the page stays.
  await browse(page);
  await aside.locator('[data-bd-preset="garage"]').click();
  await aside.locator('[data-bw-mine="1"]').click();
  await aside.locator('[data-bw-size="width"]').fill('4');
  await aside.locator('[data-bd-open-chosen]').click();
  await aside.locator('[data-bw-error]').waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await aside.isVisible(), false, 'Escape goes back');
  // Also after a click beside the buttons.
  await browse(page);
  await aside.locator('.bw-count').click();
  await page.keyboard.press('Escape');
  assert.equal(await aside.isVisible(), false, 'Escape after a click on nothing');

  // Its parts: in groups that fold, those the same on one line, with a picture.
  await host.locator('[data-bd-preset="race-control"]').click();
  await idle();
  assert.match((await host.locator('[data-bd-name]').textContent())!, /Race control/);
  assert.ok(Number(await page.locator('[data-bd-part-count]').textContent()) > 30);
  const listed = await page.locator('[data-bd-part]').evaluateAll((l: HTMLElement[]) => l.flatMap((b) => b.dataset.bdIds!.split(' ')));
  assert.equal(new Set(listed).size, listed.length);
  assert.equal(listed.length, Number(await page.locator('[data-bd-part-count]').textContent()), 'every part is on a line');
  await page.locator('[data-bd-group="Walls"]').click();
  assert.equal(await page.locator('[data-bd-ids~="front"]').count(), 0, 'folded away');
  await page.locator('[data-bd-group="Walls"]').click();
  // The list has the room: Browse and the check stay under it, on the page's foot.
  const foot = (await page.locator('.bd-foot').boundingBox())!,
    column = (await page.locator('.bd-col').boundingBox())!;
  assert.ok(Math.abs(foot.y + foot.height - column.y - column.height) < 2);

  // The section buttons: only the settings of that one show, each setting on one of them.
  for (const id of await page.locator('[data-bd-go]:visible').evaluateAll((l: HTMLElement[]) => l.map((b) => b.dataset.bdGo!))) {
    await page.locator('[data-bd-go="' + id + '"]').click();
    const tabs = await page.locator('.bd-form [data-bd-tab]:visible').evaluateAll((l: HTMLElement[]) => l.map((b) => b.dataset.bdTab));
    assert.ok(tabs.length, id + ' has settings');
    assert.deepEqual([...new Set(tabs)], [id]);
    assert.ok((await page.locator('.bd-form .property-scroll').evaluate((e: HTMLElement) => e.scrollWidth - e.clientWidth)) <= 1, id + ' fits the menu');
  }
  // A part clicked: marked, named on top, and its settings open; the wall stays chosen among its windows.
  await page.locator('[data-bd-ids~="right"]').click();
  assert.equal(await page.locator('[data-bd-go="walls"]').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('[data-bd-wall="right"]').getAttribute('aria-pressed'), 'true');
  assert.match((await page.locator('[data-bd-chosen]').textContent())!, /^Right wall/);
  await page.locator('[data-bd-go="open"]').click();
  assert.equal(await page.locator('[data-bd-wall="right"]').getAttribute('aria-pressed'), 'true');
  await shot('chosen');
  await page.locator('[data-bd-done]').click();
  assert.equal(await page.locator('[data-bd-chosen]').textContent(), 'Whole building');
  // A material for that wall alone, then for them all.
  await page.locator('[data-bd-go="walls"]').click();
  await page.locator('[data-bd-wall="right"]').click();
  await page.locator('[data-bd-wall-texture="planks"]').click();
  await idle();
  assert.equal((await saved()).wallTextures.right, 'planks');
  assert.notEqual((await saved()).wallTexture, 'planks');
  await page.locator('[data-bd-wall="all"]').click();
  await page.locator('[data-bd-wall-texture="brick"]').click();
  await idle();
  assert.equal((await saved()).wallTexture, 'brick');
  assert.equal((await saved()).wallTextures?.right ?? '', '', 'all walls: the one with its own too');
  assert.deepEqual(errors, []);
  console.log('PASS: every building in Browse, found by name and by space, opened in that size; parts in groups with pictures; each section its own settings; a part clicked opens its own.');
} finally {
  await browser.close();
}
