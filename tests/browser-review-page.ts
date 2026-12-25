// The Buildings page keeps what is being typed, and its fields follow what a
// button changed: a walkway's length and towers, a straight grandstand's
// length, a garage's band height, a vault's rise, a grandstand made curved
// and straight again, a gantry's type. In a fresh offline browser profile.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { unzipSync } from 'fflate';
import { buildingsPage } from './buildings-ui.ts';

const executablePath = process.env.SLOT_FORGE_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/chromium'].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--disable-webgl'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, offline: true, acceptDownloads: true })).newPage();
page.setDefaultTimeout(60000);
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
const host = buildingsPage(page);
const idle = async () => {
  try {
    await page.waitForFunction(() => { const h = document.querySelector('#buildings-page'); return h && h.querySelector<HTMLElement>('.bd-message')!.hidden && !h.querySelector<HTMLButtonElement>('[data-bd="save"]')!.disabled; }, null, { timeout: 60000 });
  } catch {
    throw Error('Not idle: ' + (await host.locator('.bd-error').textContent()));
  }
};
const setting = (name: string) => host.locator('[name="' + name + '"]');
const set = async (name: string, value: string | number) => {
  await setting(name).fill(String(value));
  await setting(name).press('Tab');
};
// A standard building, its group open or not.
const preset = async (id: string) => {
  await host.locator('[data-bd-preset="' + id + '"]').click();
  await idle();
};
const error = () => host.locator('.bd-error');
// Types part of a value, pauses past the rebuild, and checks it is still there.
const keepsTyped = async (name: string, partial: string | number) => {
  await setting(name).fill(String(partial));
  await page.waitForTimeout(600);
  assert.equal(await setting(name).inputValue(), String(partial), name + ' kept what was typed');
};
try {
  await page.goto(new URL('../dist/index.html?ui-test#track', import.meta.url).href);
  await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('aria-busy') === 'false');
  await page.locator('[data-action="mode-buildings"]').first().click();
  await idle();

  // A walkway: a half-typed length stays; towers ticked that cannot be stay ticked, their fields in view.
  await preset('walkway-towers');
  await keepsTyped('wLength', 9);
  await error().waitFor({ state: 'visible' });
  await set('wLength', 120);
  await idle();
  await setting('wTowers').uncheck();
  await idle();
  await set('wWidth', 55);
  await idle();
  await setting('wTowers').check();
  await error().waitFor({ state: 'visible' });
  await page.waitForTimeout(600);
  assert.equal(await setting('wTowers').isChecked(), true, 'the towers stay ticked');
  assert.equal(await host.locator('[data-bd-towers]').isVisible(), true, 'the tower fields stay in view');
  await set('wTowerDepth', 70);
  await idle();
  assert.equal(await setting('wTowers').isChecked(), true);
  // Its kit: the towers' parts ("Left tower: base plate") in files that unzip on Windows.
  const [download] = await Promise.all([page.waitForEvent('download'), host.locator('[data-bd="export"]').click()]);
  const names = Object.keys(unzipSync(new Uint8Array(await readFile(await download.path()))));
  assert.ok(names.some((n) => /^\d\d Left tower- /.test(n)), names.join(', '));
  for (const n of names) assert.doesNotMatch(n, /[\\/:*?"<>|]|[. ]$/, n);

  // A straight grandstand: a half-typed length stays.
  await preset('stand');
  await keepsTyped('gLength', 9);
  await set('gLength', 240);
  await idle();

  // A raised grandstand made curved, then straight: it keeps its frames, staircase and railings both ways.
  await preset('stand-raised');
  const had = await Promise.all(['gRaised', 'gUpper', 'gStairs'].map((n) => setting(n).inputValue()));
  assert.notEqual(had[0], '0');
  await host.locator('[data-bd-stand-shape="curved"]').click();
  await idle();
  assert.match(await host.locator('.bd-parts').textContent() as string, /stair[\s\S]*railing/i, 'round a bend too');
  await host.locator('[data-bd-stand-shape="straight"]').click();
  await idle();
  assert.deepEqual(await Promise.all(['gRaised', 'gUpper', 'gStairs'].map((n) => setting(n).inputValue())), had);
  assert.equal(await setting('gRailings').isChecked(), true);
  assert.equal(await setting('gLength').isDisabled(), false);
  // The next edit builds with them.
  await set('gRows', 4);
  await idle();
  assert.equal(await setting('gRaised').inputValue(), had[0]);

  // A half gantry with a box sign made a start gantry: its sign unticked.
  await preset('gantry-sign');
  assert.equal(await setting('tSign').isChecked(), true);
  await host.locator('[data-bd-gantry-type="start"]').click();
  await idle();
  assert.equal(await setting('tSign').isChecked(), false);

  // A garage: a half-typed band height stays.
  await preset('garage');
  await setting('fw-lowerTexture').selectOption('brick');
  await idle();
  await keepsTyped('fw-lowerHeight', 0);
  await error().waitFor({ state: 'visible' });
  await set('fw-lowerHeight', 25);
  await idle();
  assert.equal(await setting('fw-lowerHeight').inputValue(), '25');

  // A vault on a narrow garage: its rise shown as clamped, so the next edit builds.
  // Without its lettering, rooflights, windows and back door, which would not fit walls this short.
  await preset('garage');
  await host.locator('[data-bd-wall="front"]').click();
  await host.locator('[data-bd-remove-letters]').first().click();
  await idle();
  for (const light = host.locator('[data-bd-remove-light]').first(); await light.count(); await idle()) await light.click();
  for (const wall of ['back', 'left', 'right']) {
    await host.locator('[data-bd-wall="' + wall + '"]').click();
    for (const button = host.locator('[data-bd-remove]').first(); await button.count(); await idle()) await button.click();
  }
  await set('doorWidth', 45);
  await idle();
  await set('width', 70);
  await idle();
  await set('depth', 70);
  await idle();
  const rise = Number(await setting('rise').inputValue());
  assert.ok(rise > 35, 'rise ' + rise);
  await host.locator('[data-bd-roof="vault"]').click();
  await idle();
  assert.equal(await setting('rise').inputValue(), '35');
  await set('height', 80);
  await idle();
  assert.equal(await error().isHidden(), true);

  // The shop front and extras: each added where there is room, its fields read back, taken off again.
  await preset('shed');
  await host.locator('[data-bd-roof="flat"]').click();
  await idle();
  await set('height', 86);
  await idle();
  for (const type of ['front', 'annex', 'blade', 'unit', 'porch']) {
    await host.locator('[data-bd-add-extra="' + type + '"]').click();
    await idle();
    assert.equal(await error().isHidden(), true, type + ': ' + (await error().textContent()));
  }
  assert.equal(await setting('overhangFront').inputValue(), '0');
  assert.equal(await host.locator('[data-bd-remove-extra]').count(), 5);
  await setting('ex-0-text').fill('BAKERY');
  await setting('ex-0-text').press('Tab');
  await idle();
  await setting('ex-0-shape').selectOption('arch');
  await idle();
  assert.equal(await setting('ex-0-text').inputValue(), 'BAKERY');
  assert.match(await host.locator('.bd-parts').textContent() as string, /Shop front[\s\S]*Side building/);
  for (let n = 5; n; n--) {
    await host.locator('[data-bd-remove-extra]').first().click();
    await idle();
    assert.equal(await host.locator('[data-bd-remove-extra]').count(), n - 1);
  }

  // The stage's, the tent's, the shaped roofs' and the crane's new settings: shown as they are, kept when another field changes.
  const parts = async () => (await host.locator('.bd-parts').textContent()) as string;
  await preset('victory-lane');
  assert.deepEqual([await setting('sgPodium').isChecked(), await setting('sgFlags').isChecked(), await setting('sgEdge').isChecked(), await setting('sgBackdropTop').inputValue()], [true, true, true, 'arch']);
  await setting('sgPodium').uncheck();
  await idle();
  assert.doesNotMatch(await parts(), /Podium/);
  assert.match(await parts(), /Flag, left/);
  await setting('sgPortal').check();
  await idle();
  await setting('sgPortalStyle').selectOption('arch');
  await idle();
  assert.match(await parts(), /Start arch/);
  await preset('rally-service-tent');
  assert.deepEqual([await setting('cRoof').inputValue(), await setting('cStripes').isChecked(), await setting('cValance').isChecked(), await setting('cBrackets').isChecked()], ['peaks', true, true, true]);
  assert.ok(await setting('cPeak').isVisible());
  await setting('cRoof').selectOption('flat');
  await idle();
  assert.ok((await setting('cPeak').isHidden()) && (await setting('cStripes').isHidden()) && (await setting('cValance').isChecked()));
  await preset('paddock-diner');
  assert.deepEqual([await setting('fpCrown').isChecked(), await setting('fpRoofText').inputValue()], [true, 'DINER']);
  await setting('fpRoofText').fill('GRILL');
  await setting('fpRoofText').press('Tab');
  await idle();
  assert.match(await parts(), /Sign on the roof/);
  await setting('fpCrown').uncheck();
  await idle();
  assert.doesNotMatch(await parts(), /Roof crown/);
  assert.equal(await setting('fpRoofText').inputValue(), 'GRILL');
  await preset('research-habitat');
  assert.deepEqual([await setting('fpDomeStyle').inputValue(), await setting('fpLantern').isChecked(), await setting('fpCrown').isHidden()], ['panels', true, true]);
  await setting('fpLantern').uncheck();
  await idle();
  assert.doesNotMatch(await parts(), /Lantern/);
  await preset('container-crane');
  for (const part of [/Handrail/, /Container/]) assert.match(await parts(), part);

  assert.deepEqual(errors, []);
  console.log('PASS: half-typed values stay (walkway length, towers ticked, grandstand length, band height); a vault\'s rise, a grandstand curved and straight again, and a gantry\'s type show in their fields.');
} finally {
  await browser.close();
}
