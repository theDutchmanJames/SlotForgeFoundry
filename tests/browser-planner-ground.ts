// Ground round the track in the Track Planner: fill the infield, change it,
// draw an area and drag its corners, 3D, undo, a reload and the print kit.
// In a fresh offline browser profile.
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { strFromU8, unzipSync } from 'fflate';

const executablePath = process.env.SLOT_FORGE_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, offline: true, acceptDownloads: true })).newPage();
page.setDefaultTimeout(Number(process.env.SLOT_FORGE_TIMEOUT) || 30000);
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
const output = new URL('../test-results/planner-ground/', import.meta.url);
await mkdir(output, { recursive: true });
const shot = (name: string) => page.screenshot({ path: fileURLToPath(new URL(name + '.png', output)) });
const planIdle = () => page.waitForFunction(() => !document.querySelector('#track-planner')!.hasAttribute('aria-busy'));
const press = async (key: string) => {
  await page.locator('#track-planner [data-pl="' + key + '"]').click();
  await planIdle();
};
const planner = async () => {
  for (let i = 0; i < 20 && !(await page.locator('#track-planner').isVisible()); i++) {
    await page.locator('[data-action="mode-planner"]').first().click();
    await page.waitForTimeout(500);
  }
  await page.locator('#track-planner .pl-card').first().waitFor();
  await planIdle();
};
const field = (name: string) => page.locator('.pl-selection [data-pl-field="g-' + name + '"]');
const type = async (name: string, value: string) => {
  await field(name).fill(value);
  await field(name).press('Enter');
  await page.waitForTimeout(150);
  await planIdle();
};
const to = async (tab: string) => { await press('ground-tab-' + tab); await page.waitForTimeout(60); await planIdle(); };
const text = (at: string) => page.locator('#track-planner ' + at).first().innerText();
const pieces = page.locator('.pm-ground-piece');
try {
  await page.goto(process.env.SLOT_FORGE_PAGE ?? new URL('../dist/index.html', import.meta.url).href);
  await planner();
  // Before there is track: only an area can be drawn.
  await press('shelf-ground');
  assert.equal(await page.locator('[data-ground-add]').count(), 1);
  await press('shelf-track');
  for (let half = 0; half < 2; half++)
    for (const [name, n] of [['Full straight', 2], ['R1 corner', 6]] as const)
      for (let i = 0; i < n; i++) {
        await page.locator('#track-planner .pl-card').filter({ hasText: name }).first().click();
        await planIdle();
      }
  assert.equal(await text('[data-pl-pill]'), 'Closed loop');
  await press('shelf-ground');
  await page.locator('[data-ground-add="0"]').click();
  await planIdle();
  assert.match(await text('.pl-message'), /Infield was added/);
  const first = await pieces.count();
  assert.ok(first >= 1);
  assert.equal(await page.locator('.pl-selection h2').innerText(), 'Infield');
  await shot('01-infield');
  console.log('✓ The infield of a closed loop is filled in one click, cut for the plate');

  // Settings change it at once; a wrong one is refused and put back.
  const outline = () => pieces.first().getAttribute('d');
  const before = await outline();
  await to('print');
  await type('gap', '3');
  assert.notEqual(await outline(), before);
  await type('gap', '77');
  assert.match(await text('.pl-message'), /Gap to the track must be between 0 and 5/);
  assert.equal(await field('gap').inputValue(), '3');
  await press('undo');
  assert.equal(await outline(), before);
  assert.equal(await page.locator('.pl-selection h2').innerText(), 'Infield', 'still open after Undo');
  await to('look');
  await page.locator('.pl-ground-surface [data-tx-open]').click();
  await shot('02-textures');
  await page.locator('.pl-ground-surface [data-tx="cobbles"]').click();
  await planIdle();
  await page.waitForFunction(() => document.querySelector<HTMLSelectElement>('[data-pl-field="g-texture"]')?.value === 'cobbles');
  await to('props');
  await field('plugs').selectOption('track');
  await page.locator('.pm-ground-plug').first().waitFor({ state: 'attached' });
  assert.match(await page.locator('.pl-ground-plugs').innerText(), /From hole to hole it is [\d.]+( to [\d.]+)? mm/);
  await planIdle();
  await to('print');
  // A group clicked while a change is worked out opens as soon as that is done.
  await field('maxPiece').fill('120');
  await page.locator('[data-pl="ground-tab-shape"]').click();
  await field('levelWithRoad').waitFor({ state: 'attached' });
  await planIdle();
  await to('print');
  assert.equal(await field('maxPiece').inputValue(), '120');
  assert.ok((await pieces.count()) > first);
  // Leaving a field for a button does both.
  await field('gap').fill('1');
  await page.locator('.pl-selection [data-pl="done"]').click();
  await page.waitForTimeout(400);
  await planIdle();
  assert.equal(await page.locator('.pl-selection').isHidden(), true);
  await page.locator('[data-ground]').first().click();
  assert.equal(await field('gap').inputValue(), '1');
  await shot('03-cobbles');
  console.log('✓ Gap, texture, plug holes and piece size change the ground at once, with Undo');

  // A test piece for the gap, and these settings for the next ground.
  const test = page.waitForEvent('download');
  await page.locator('[data-pl="ground-test"]').click();
  assert.equal((await test).suggestedFilename(), 'Infield-gap-test-1mm.stl');
  await planIdle();
  await press('ground-keep');

  // The strip outside goes round the infield, not over it.
  const inner = await pieces.count();
  await page.locator('[data-ground-add="outside"]').click();
  await planIdle();
  assert.equal(await page.locator('.pl-selection h2').innerText(), 'Outside');
  assert.equal(await field('texture').inputValue(), 'cobbles', 'a new ground opens on its look');
  await page.locator('[data-pl="ground-tab-shape"]').focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => (document.activeElement as HTMLElement).dataset.pl), 'ground-tab-shape', 'the keyboard stays on the group');
  await to('print');
  assert.equal(await field('gap').inputValue(), '1');
  assert.ok((await pieces.count()) > inner + 4);
  await press('remove');
  assert.equal(await pieces.count(), inner);

  // An area by hand: three clicks and Enter, then a corner dragged and one added.
  await page.locator('[data-ground-add="area"]').click();
  const map = (await page.locator('.planner-map').boundingBox())!;
  const at = (x: number, y: number) => [map.x + map.width * x, map.y + map.height * y] as const;
  for (const [x, y] of [[0.03, 0.2], [0.2, 0.2], [0.2, 0.7]]) await page.mouse.click(...at(x, y), { delay: 20 });
  await shot('04-drawing');
  await page.keyboard.press('Enter');
  await planIdle();
  assert.equal(await page.locator('.pl-selection h2').innerText(), 'Ground');
  assert.equal(await page.locator('[data-corner]').count(), 3);
  const drag = async (dot: string, dx: number, dy: number) => {
    const b = (await page.locator(dot).boundingBox())!;
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + dx, b.y + dy, { steps: 5 });
    await page.mouse.up();
    await planIdle();
  };
  await drag('[data-between="2"]', -20, 60);
  assert.equal(await page.locator('[data-corner]').count(), 4);
  await page.locator('[data-corner="3"]').dblclick();
  await planIdle();
  assert.equal(await page.locator('[data-corner]').count(), 3);
  await shot('05-area');
  console.log('✓ An area is drawn by its corners; they are dragged, added and taken away');

  // 3D: plain at first, then with its texture.
  await press('solid');
  await page.waitForFunction(() => !document.querySelector('.planner-solid')!.hasAttribute('data-dressing'), null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  await shot('06-solid');
  await press('plan');
  // Saved with the layout.
  const kept = await pieces.count();
  await page.waitForTimeout(500);
  await page.reload();
  await planner();
  assert.equal(await pieces.count(), kept);
  // The print kit.
  const wait = page.waitForEvent('download', { timeout: 120000 });
  await page.locator('[data-action="export-menu"]').first().click();
  await page.locator('[data-pl="export-kit"]').click();
  const confirm = page.locator('[data-pl="segment-confirm"]');
  await confirm.waitFor({ timeout: 8000 }).then(async () => {
    await confirm.click();
    await planIdle();
    await page.locator('[data-action="export-menu"]').first().click();
  await page.locator('[data-pl="export-kit"]').click();
  }, () => {});
  const files = unzipSync(new Uint8Array(await readFile((await (await wait).path())!)));
  const names = Object.keys(files).filter((n) => n.startsWith('ground/'));
  assert.equal(names.filter((n) => n.endsWith('.stl')).length, kept);
  assert.equal(names.filter((n) => n.endsWith('map.svg')).length, 2);
  assert.match(strFromU8(files[names.find((n) => n.endsWith('README.txt'))!]), /No supports/);
  assert.match(strFromU8(files['parts.csv']), /Infield 1/);
  console.log('✓ The ground is kept with the layout and is in the print kit: pieces, map and notes');
  assert.deepEqual(errors, []);
} catch (err) {
  await shot('failed');
  throw err;
} finally {
  await browser.close();
}
