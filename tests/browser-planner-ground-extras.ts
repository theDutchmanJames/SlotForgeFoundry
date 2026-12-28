// More for the ground in the Track Planner: ready-made looks, its filament,
// and props on plug holes. The shapes of a table: browser-planner-table.ts.
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { strFromU8, unzipSync } from 'fflate';

const executablePath = process.env.SLOT_FORGE_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, offline: true, acceptDownloads: true })).newPage();
page.setDefaultTimeout(60000);
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
const output = new URL('../test-results/planner-ground-extras/', import.meta.url);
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
const pick = async (name: string, value: string) => {
  const button = page.locator('[data-pick-for="g-' + name + '"] [data-pick="' + value + '"]');
  if (await button.count()) await button.click();
  else await field(name).selectOption(value);
  await page.waitForTimeout(200);
  await planIdle();
};
const to = async (tab: string) => { await press('ground-tab-' + tab); await page.waitForTimeout(60); await planIdle(); };
const text = (at: string) => page.locator('#track-planner ' + at).first().innerText();
try {
  await page.goto(process.env.SLOT_FORGE_PAGE ?? new URL('../dist/index.html', import.meta.url).href);
  await planner();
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
  const panel = () => page.locator('.pl-selection').innerText();
  const props = () => page.locator('#track-planner .pm-building');

  // Ready-made looks.
  for (const id of ['garden', 'trap', 'paddock', 'square', 'airfield', 'country', 'plain', 'hillside']) {
    await press('look-' + id);
    assert.equal(await page.locator('[data-pl="look-' + id + '"]').getAttribute('aria-pressed'), 'true', id);
    assert.doesNotMatch(await panel(), /NaN|undefined/);
  }
  await shot('look-hillside');
  await to('shape');
  await page.locator('#track-planner details.more summary', { hasText: 'Paint heights by hand' }).click();
  await press('hill-flat');
  assert.equal(await page.locator('[data-pl="hill-flat"]').count(), 0, 'flat again');
  await to('look');
  await press('look-garden');
  await to('print');
  assert.match((await page.locator('[data-pl-filament]').textContent())!, /About [\d.]+ k?g of filament at \d+ % infill, or [\d.]+ k?g printed solid, without the fence/);
  await shot('look-garden');
  console.log('✓ Every look is set with one click, and the filament it takes is shown');

  // Props on the plug holes.
  await to('look');
  await press('look-paddock');
  await to('fence');
  await pick('fence', 'none');
  await to('props');
  await pick('plugs', 'track');
  const plug = async (n: number) => {
    const box = (await page.locator('.pm-ground-plug').nth(n).boundingBox())!;
    return [box.x + box.width / 2, box.y + box.height / 2] as const;
  };
  const holes = await page.locator('.pm-ground-plug').count();
  assert.ok(holes > 6);
  await press('prop-tool');
  const at = await plug(3);
  await page.mouse.click(...at);
  await page.waitForFunction(() => /put on the hole/.test(document.querySelector('#track-planner .pl-message')?.textContent ?? ''));
  await planIdle();
  assert.equal(await props().count(), 1);
  assert.equal(await page.locator('.pm-ground-plug').count(), holes - 1, 'its own hole takes the place of the plug hole');
  await shot('prop-on-hole');
  // A click on it takes it off again.
  await page.mouse.click(...at);
  await page.waitForFunction(() => /was taken off/.test(document.querySelector('#track-planner .pl-message')?.textContent ?? ''));
  await planIdle();
  assert.equal(await props().count(), 0);
  assert.equal(await page.locator('.pm-ground-plug').count(), holes);
  // Two quick clicks both count.
  await page.mouse.click(...(await plug(2)));
  await page.mouse.click(...(await plug(6)));
  await page.waitForFunction(() => document.querySelectorAll('#track-planner .pm-building').length === 2);
  await planIdle();
  await press('prop-tool');
  await page.locator('[data-pl-field="p-type"]').selectOption('barrier');
  await press('prop-row');
  assert.match(await text('.pl-message'), /props put on/);
  const many = await props().count();
  assert.ok(many > 6, String(many));
  await shot('prop-row');
  // They are in the print kit once, with how many there are.
  const waiting = page.waitForEvent('download', { timeout: 100000 });
  await page.locator('[data-action="export-menu"]').first().click();
  await page.locator('[data-pl="export-kit"]').click();
  const confirm = page.locator('[data-pl="segment-confirm"]');
  await confirm.waitFor({ timeout: 6000 }).then(async () => {
    await confirm.click();
    await planIdle();
    await page.locator('[data-action="export-menu"]').first().click();
    await page.locator('[data-pl="export-kit"]').click();
  }, () => {});
  const files = unzipSync(new Uint8Array(await readFile((await (await waiting).path())!))), names = Object.keys(files);
  const barrier = names.filter((n) => /barrier/i.test(n) && n.endsWith('.stl'));
  assert.ok(barrier.length >= 1 && barrier.every((n) => / x\d+\.stl$/.test(n)), barrier.join());
  assert.match(strFromU8(files[names.find((n) => /README/.test(n) && /Infield/i.test(n))!]), /Props on pegs, in the folder buildings: .*× /);
  console.log('✓ Props are clicked onto plug holes and off again, or put along the whole row, and printed with a count');
  await press('solid');
  await page.waitForTimeout(2500);
  await shot('props-3d');
  await press('plan');
  await page.locator('[data-ground]').first().click();
  await planIdle();
  await press('prop-clear');
  assert.equal(await props().count(), 0);
  await press('undo');
  assert.equal(await props().count(), many);

  // The view stays where you have it while a ground is changed, on the plan and in 3D.
  await press('plan');
  const plan = page.locator('.pl-stage svg[viewBox]').first(), look = () => plan.getAttribute('viewBox'), area = (await plan.boundingBox())!;
  await page.mouse.move(area.x + area.width / 3, area.y + area.height / 3);
  await page.mouse.wheel(0, -400);
  const mine = await look();
  await to('look');
  await press('look-paddock');
  assert.equal(await look(), mine, 'a change of the ground leaves the view alone');
  await press('undo');
  assert.equal(await look(), mine, 'and so does undo');
  await press('fit');
  assert.notEqual(await look(), mine);
  console.log('✓ The view stays where it is while the ground changes');
  assert.deepEqual(errors, []);
} catch (err) {
  await shot('failed');
  console.log(await text('.pl-message').catch(() => ''));
  throw err;
} finally {
  await browser.close();
}
