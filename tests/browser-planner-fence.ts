// A fence along the ground in the Track Planner: choose one, its gates, its
// holes and its settings, 3D, and its files in the print kit.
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
const output = new URL('../test-results/planner-fence/', import.meta.url);
await mkdir(output, { recursive: true });
const shot = (name: string) => page.screenshot({ path: fileURLToPath(new URL(name + '.png', output)) });
// Not between two strokes of the brush that are still being kept, either.
const planIdle = () => page.waitForFunction(() => !document.querySelector('#track-planner')!.matches('[aria-busy], [data-keeping]'));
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
const plugs = page.locator('.pm-ground-fence');
try {
  await page.goto(process.env.SLOT_FORGE_PAGE ?? new URL('../dist/index.html', import.meta.url).href);
  await planner();
  for (let half = 0; half < 2; half++)
    for (const [name, n] of [['Full straight', 2], ['R1 corner', 6]] as const)
      for (let i = 0; i < n; i++) {
        await page.locator('#track-planner .pl-card').filter({ hasText: name }).first().click();
        await planIdle();
      }
  await press('shelf-ground');
  await page.locator('[data-ground-add="0"]').click();
  await planIdle();
  await to('fence');
  const choose = async (name: string, value: string) => {
    const button = page.locator('[data-pick-for="g-' + name + '"] [data-pick="' + value + '"]');
    if (await button.count()) await button.click();
    else await field(name).selectOption(value);
    await page.waitForTimeout(150);
    await planIdle();
  };
  await choose('fence', 'picket');
  const sections = await plugs.count();
  assert.ok(sections > 8);
  assert.match(await text('.pl-ground-fence .pl-note'), new RegExp('^' + sections + ' sections, with a hole for every peg'));
  await type('fenceGates', '2');
  assert.equal(await page.locator('.pm-ground-fence.gate').count(), 2);
  await choose('fenceGateState', 'ajar');
  await choose('fenceLine', 'scallop');
  await choose('fenceCap', 'ball');
  await page.locator('.pl-ground-fence').scrollIntoViewIfNeeded();
  await shot('01-plan');
  // Only what does something for this fence is shown.
  assert.equal(await field('fenceTrellis').count(), 0);
  await choose('fence', 'boards');
  assert.equal(await field('fenceTrellis').count(), 1);
  await press('undo');
  assert.equal(await field('fence').inputValue(), 'picket');
  // Ground too thin for a peg says so.
  await to('shape');
  await field('levelWithRoad').uncheck();
  await planIdle();
  await type('height', '2');
  await to('fence');
  assert.match(await text('.pl-ground-fence .pl-note'), /too thin for pegs/);
  await press('undo');
  await press('undo');
  console.log('\u2713 A fence with gates goes along the ground, with its own settings and Undo');

  await press('solid');
  await page.waitForFunction(() => !document.querySelector('.planner-solid')!.hasAttribute('data-dressing'), null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  await shot('02-solid');
  const view = (await page.locator('.planner-solid').boundingBox())!;
  await page.mouse.move(view.x + view.width * 0.45, view.y + view.height * 0.62);
  for (let i = 0; i < 8; i++) await page.mouse.wheel(0, -240);
  await page.waitForTimeout(1200);
  await shot('03-close');
  for (const [i, style] of (process.env.SLOT_FORGE_LOOKS ?? 'iron').split(',').entries()) {
    await choose('fence', style);
    await page.waitForFunction(() => !document.querySelector('.planner-solid')!.hasAttribute('data-dressing'), null, { timeout: 120000 });
    await page.waitForTimeout(1200);
    await shot('04-' + i + '-' + style);
  }
  await press('plan');
  // Hills: a ready shape, strokes with the brush, rock, one undo for each.
  await to('shape');
  await field('height').count().then(async (n) => { if (!n) { await field('levelWithRoad').uncheck(); await planIdle(); } });
  await type('height', '16');
  await page.locator('#track-planner details.more summary', { hasText: 'Paint heights by hand' }).click();
  // A brush chosen straight after typing a value: the value is taken and the brush is on.
  await field('height').fill('18');
  await page.locator('#track-planner [data-pl="hill-raise"]').click();
  await page.locator('.planner-map.painting').waitFor();
  await planIdle();
  assert.equal(await field('height').inputValue(), '18');
  // The same with Undo: it takes back the value just typed, not the change before it.
  await field('height').fill('21');
  await page.locator('#track-planner [data-pl="undo"]').click();
  await page.waitForFunction(() => !document.querySelector<HTMLButtonElement>('#track-planner [data-pl="redo"]')!.disabled);
  await planIdle();
  assert.equal(await field('height').inputValue(), '18');
  const map = (await page.locator('.planner-map').boundingBox())!;
  const heatPic = () => page.locator('.pm-heat image').getAttribute('href');
  const range = () => text('.pl-ground-hills .pl-heat');
  await press('hill-shape');
  await page.mouse.click(map.x + map.width * 0.4, map.y + map.height * 0.5);
  await page.waitForTimeout(300);
  await planIdle();
  assert.match(await range(), /4\d mm/);
  await press('hill-raise');
  const first = await heatPic();
  for (let k = 0; k < 3; k++) {
    await page.mouse.move(map.x + map.width * 0.54, map.y + map.height * (0.44 + 0.02 * k));
    await page.mouse.down();
    await page.mouse.move(map.x + map.width * 0.62, map.y + map.height * (0.5 + 0.02 * k), { steps: 12 });
    await page.mouse.up();
  }
  await page.waitForTimeout(600);
  await planIdle();
  assert.ok((await heatPic()) !== first);
  await press('hill-rock');
  await page.mouse.move(map.x + map.width * 0.43, map.y + map.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(map.x + map.width * 0.46, map.y + map.height * 0.52, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(400);
  await planIdle();
  await page.locator('.pl-ground-hills').scrollIntoViewIfNeeded();
  await shot('05-hills-plan');
  const painted = await heatPic();
  await press('undo');
  assert.ok((await heatPic()) !== painted);
  await press('redo');
  assert.ok((await heatPic()) === painted, "redo brings the same hills back");
  // Undo at the very end of a stroke, before it is kept: the stroke goes, and Redo brings it back.
  await press('hill-raise');
  await page.mouse.move(map.x + map.width * 0.5, map.y + map.height * 0.44);
  await page.mouse.down();
  await page.mouse.move(map.x + map.width * 0.56, map.y + map.height * 0.44, { steps: 6 });
  await page.evaluate(() => addEventListener('pointerup', () => setTimeout(() => document.querySelector<HTMLButtonElement>('#track-planner [data-pl="undo"]')!.click()), { once: true }));
  await page.mouse.up();
  await page.waitForFunction(() => !document.querySelector<HTMLButtonElement>('#track-planner [data-pl="redo"]')!.disabled);
  await planIdle();
  // The quick undo takes the stroke away.
  await page.waitForFunction((was) => document.querySelector('.pm-heat image')?.getAttribute('href') === was, painted);
  await press('hill-stop');
  assert.equal(await page.locator('.planner-map.painting').count(), 0);
  await press('solid');
  await page.waitForFunction(() => !document.querySelector('.planner-solid')!.hasAttribute('data-dressing'), null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  await shot('06-hills-solid');
  await page.mouse.move(view.x + view.width * 0.47, view.y + view.height * 0.55);
  for (let i = 0; i < 5; i++) await page.mouse.wheel(0, -240);
  await page.waitForTimeout(1200);
  await shot('07-hills-close');
  await page.mouse.down();
  await page.mouse.move(view.x + view.width * 0.5, view.y + view.height * 0.47, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(1200);
  await shot('08-hills-low');
  console.log('✓ Hills are painted on the plan with a brush and ready shapes, with rock, Undo and 3D');
  await press('plan');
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
  const names = Object.keys(files).filter((n) => n.includes('/fence/'));
  const counted = (part: string) => names.filter((n) => n.includes('/' + part) && !n.includes('leaf')).reduce((s, n) => s + Number(/-x(\d+)\.stl$/.exec(n)![1]), 0);
  assert.equal(counted('gate-'), 2);
  assert.equal(names.filter((n) => n.includes('leaf')).length, 1);
  assert.equal(counted('section-') + 2, await plugs.count());
  const parts = strFromU8(files['parts.csv']);
  for (const n of names) assert.ok(parts.includes(n), n);
  assert.match(strFromU8(files[Object.keys(files).find((n) => n.startsWith('ground/') && n.endsWith('README.txt'))!]), /Push the pegs/);
  console.log('\u2713 The fence stands on the ground in 3D and is in the print kit, a file for every kind of section');
  assert.deepEqual(errors, []);
} catch (err) {
  await shot('failed');
  throw err;
} finally {
  await browser.close();
}
