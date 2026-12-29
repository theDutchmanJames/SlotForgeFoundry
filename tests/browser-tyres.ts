// The Tyres page in the app: a ready-made tyre, another size, a tread drawn
// by hand, undo, the Library, and the mould as files. Offline, in a fresh profile.
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { unzipSync, strFromU8 } from 'fflate';
import { chromium } from 'playwright-core';

const executablePath = process.env.SLOT_FORGE_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => existsSync(p));
const browser = await chromium.launch({ executablePath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, offline: true, acceptDownloads: true })).newPage();
page.setDefaultTimeout(Number(process.env.SLOT_FORGE_TIMEOUT) || 60000);
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
const output = new URL('../test-results/tyres/', import.meta.url);
await mkdir(output, { recursive: true });
const shot = (name: string) => page.screenshot({ path: fileURLToPath(new URL(name + '.png', output)) });
const T = page.locator('#tyres-page');
const idle = async () => {
  await page.waitForTimeout(350);
  await page.waitForFunction(() => document.querySelector('[data-ty-pill]')?.textContent !== 'Working it out…' && (document.querySelector('#tyres-page .bd-message') as HTMLElement).hidden);
};
const kept = () => page.evaluate(() => JSON.parse(localStorage.getItem('foundry.tyre')!));
const text = async (s: string) => (await T.locator(s).innerText()).trim();
try {
  await page.goto(new URL((process.env.SLOT_FORGE_PAGE ?? '../dist/index.html') + '?ui-test#track', import.meta.url).href);
  await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('aria-busy') === 'false');
  await page.locator('[data-action="mode-home"]').click();
  await page.locator('[data-home="tyres"]').click();
  await T.waitFor();
  await idle();
  assert.equal(await text('[data-ty-pill]'), 'Ready to print');
  assert.match(await text('[data-ty-cast]'), /Cast 20\.1\d mm across, 13\.7\d mm inside, with a channel of 15\.8\d mm for the ridge/);

  // Another size: worked out again; one that cannot be made is said in words, and nothing is lost.
  await T.locator('[name="diameter"]').fill('21');
  await idle();
  assert.match(await text('[data-ty-cast]'), /Cast 21\.\d+ mm across/);
  await T.locator('[name="diameter"]').fill('16');
  await idle();
  assert.match(await text('.bd-error'), /thick on this rim/);
  assert.equal(await T.locator('[data-ty="export"]').isDisabled(), true);
  await T.locator('[name="diameter"]').fill('21');
  await idle();
  assert.equal(await T.locator('.bd-error').isHidden(), true);
  await T.locator('[data-ty-tab="rim"]').click();
  assert.equal(await T.locator('[data-ty-view="open"]').getAttribute('aria-pressed'), 'true', 'the rim is shown cut open');
  await T.locator('[data-ty-rim="edges"]').click();
  await idle();
  assert.match(await text('[data-ty-cast]'), /at both edges/);
  // An air rim: its trough has settings of its own, and the rib in the tyre can fill less of it.
  await T.locator('[data-ty-rim="air"]').click();
  await idle();
  assert.match(await text('[data-ty-cast]'), /and a rib in it/);
  for (const field of ['rim.airWidth', 'rim.airDepth', 'rim.airSlope', 'fill']) assert.equal(await T.locator('[name="' + field + '"]').count(), 1, field);
  await shot('1-air-rim');
  await T.locator('[name="fill"]').fill('50');
  await idle();
  assert.match(await text('[data-ty-notes]'), /50 % of the trough/);
  await T.locator('[data-ty-rim="flat"]').click();
  await idle();
  assert.equal(await T.locator('[name="rim.ridgeWidth"]').count(), 0);
  await T.locator('[data-ty-rim="large"]').click();
  await idle();
  assert.equal(await T.locator('[name="rim.diameter"]').inputValue(), '17.2');
  assert.equal(await T.locator('[name="rim.ridgeHeight"]').inputValue(), '1.1');
  await shot('1-rim');

  // A tread of one's own: a groove drawn with three clicks, then one all round, then one moved.
  await T.locator('[data-ty-tab="tread"]').click();
  await T.locator('.ty-wide').click();
  const strip = T.locator('.ty-draw');
  await strip.waitFor();
  await T.locator('[data-tt="draw"]').click();
  const block = (await T.locator('.ty-block').boundingBox())!;
  const at = (u: number, v: number): [number, number] => [block.x + u * block.width, block.y + v * block.height];
  await page.mouse.click(...at(0.2, 0.1));
  await page.mouse.click(...at(0.5, 0.5));
  await page.mouse.click(...at(0.7, 0.9));
  await page.keyboard.press('Enter');
  await idle();
  let tread = (await kept()).tyre.tread;
  assert.equal(tread.cuts.length, 1);
  assert.deepEqual(tread.cuts[0].points, [[0.2, 0.8], [0.5, 0], [0.7, -0.8]]);
  await T.locator('[data-tt="ring"]').click();
  await idle();
  assert.equal((await kept()).tyre.tread.rings.length, 1);
  await T.locator('[data-ty-groove="cut-0"]').click();
  await page.mouse.move(...at(0.5, 0.5));
  await page.mouse.down();
  await page.mouse.move(...at(0.6, 0.6), { steps: 5 });
  await page.mouse.up();
  await idle();
  tread = (await kept()).tyre.tread;
  assert.deepEqual(tread.cuts[0].points[1], [0.6, -0.2], 'the middle point went along');
  await T.locator('[name="cut-0-width"]').fill('1.6');
  await idle();
  assert.equal((await kept()).tyre.tread.cuts[0].width, 1.6);
  await shot('2-tread');
  // Back to where the point was, and on again.
  await page.keyboard.press('Control+z');
  await idle();
  await page.keyboard.press('Control+z');
  await idle();
  assert.deepEqual((await kept()).tyre.tread.cuts[0].points[1], [0.5, 0]);
  await page.keyboard.press('Control+y');
  await idle();
  assert.deepEqual((await kept()).tyre.tread.cuts[0].points[1], [0.6, -0.2]);
  await T.locator('[data-ty-groove="ring-0"]').click();
  await strip.focus();
  await page.keyboard.press('Delete');
  await idle();
  assert.equal((await kept()).tyre.tread.rings.length, 0);

  // The moulds: in the print, on the rim, in silicone.
  await T.locator('[data-ty-preset="rally"]').click();
  await idle();
  await T.locator('[data-ty-tab="mould"]').click();
  await idle();
  assert.match(await text('[data-ty-split]'), /Two halves, 5 screws M3/);
  await shot('3-mould');
  await T.locator('[data-ty-set="mould.way"][data-value="silicone"]').click();
  await idle();
  assert.match(await text('[data-ty-mix]'), /mould silicone \d+ ml/);
  assert.match(await text('[data-ty-key]'), /Pouring box[\s\S]*Printed tyre × 4/);
  await shot('4-silicone');
  await T.locator('[data-ty-set="mould.way"][data-value="print"]').click();
  await idle();
  await T.locator('.ty-views [data-ty-view="plate"]').click();
  assert.equal(await T.locator('.bd-plate').count(), 8);

  // Kept in the Library, and opened from there.
  await T.locator('[name="tyreName"]').fill('Gravel test');
  await T.locator('[data-ty="save"]').click();
  await T.locator('[data-ty-mine] button').filter({ hasText: 'Gravel test' }).waitFor();
  await T.locator('[data-ty-preset="gt-rear"]').click();
  await idle();
  await page.locator('[data-action="mode-library"]').click();
  await page.locator('[data-lp-shelf="tyres"]').click();
  await shot('5-library');
  await page.locator('[data-lp="open-tyre"]').click();
  await T.waitFor();
  await idle();
  assert.equal(await T.locator('[name="tyreName"]').inputValue(), 'Gravel test');
  assert.equal((await kept()).tyre.tread.pattern, 'gravel');

  // The files.
  const [file] = await Promise.all([page.waitForEvent('download'), T.locator('[data-ty="export"]').click()]);
  assert.equal(file.suggestedFilename(), 'Gravel test mould.zip');
  const zip = unzipSync(new Uint8Array(await readFile((await file.path())!))), names = Object.keys(zip);
  assert.equal(names.filter((n) => n.endsWith('.stl')).length, 8, names.join(', '));
  assert.ok(names.includes('Gravel test.3mf') && names.some((n) => /Core, print 4/i.test(n)), names.join(', '));
  const readme = strFromU8(zip['README.txt']);
  assert.match(readme, /NOT YET CAST BY US[\s\S]*5 screws M3[\s\S]*SAFETY/);
  for (const n of names.filter((q) => q.endsWith('.stl'))) assert.ok(readme.includes(n), n + ' is in the README');
  // Other pages come back as they were.
  await page.locator('[data-action="mode-track"]').click();
  assert.equal(await T.isHidden(), true);
  assert.equal(await page.locator('.workspace').isVisible(), true);
  assert.deepEqual(errors, []);
  console.log('✓ Tyres: sizes, a tread drawn by hand, undo, three kinds of mould, the Library, and the mould as files');
} finally {
  await browser.close();
}
