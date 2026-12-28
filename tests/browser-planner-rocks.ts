// Drawing rocks in the Track Planner: an outline, its levels, a level top,
// moving it, undo, the 3D view, the print kit and a saved layout.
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
const output = new URL('../test-results/planner-rocks/', import.meta.url);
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
const field = (name: string) => page.locator('.pl-selection [data-pl-field="r-' + name + '"]');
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
  const map = page.locator('#track-planner .planner-map');
  /** A click on the plan at a place in millimetres. */
  const at = (x: number, y: number) => map.evaluate((svg, [x, y]) => { const p = new DOMPoint(x, -y).matrixTransform((svg as unknown as SVGSVGElement).getScreenCTM()!); return [p.x, p.y]; }, [x, y]);
  const draw = async (points: number[][]) => {
    for (const p of [...points, points[0]]) { const [x, y] = await at(p[0], p[1]); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.up(); }
    await page.waitForTimeout(100);
    await planIdle();
  };
  const set = async (name: string, value: string) => { await field(name).fill(value); await field(name).press('Enter'); await page.waitForFunction(() => !document.querySelector('#track-planner [data-keeping], #track-planner[data-keeping]')); await planIdle(); };
  const box = await map.evaluate((svg) => { const b = (svg.querySelector('[data-node]')!.parentNode as SVGGElement).ownerSVGElement ?? svg; const all = [...b.querySelectorAll<SVGGElement>('[data-node]')].map((n) => n.getBBox()); return [Math.min(...all.map((a) => a.x)), Math.max(...all.map((a) => a.x + a.width)), -Math.max(...all.map((a) => a.y + a.height)), -Math.min(...all.map((a) => a.y))]; });
  const mx = (box[0] + box[1]) / 2, my = (box[2] + box[3]) / 2;
  await page.locator('[data-rock-add]').click();
  await draw([[mx - 170, my - 80], [mx - 40, my - 95], [mx + 60, my - 60], [mx + 70, my + 55], [mx - 60, my + 90], [mx - 180, my + 50]]);
  assert.equal(await page.locator('.pm-rock').count(), 1);
  assert.match(await text('.pl-message'), /Rock was added/);
  assert.match(await text('.pl-selection .scope-state'), /\d+ mm high · about \d+ g/);
  console.log('✓ A rock is drawn on the plan');
  const view = () => map.getAttribute('viewBox');
  await page.waitForTimeout(100);
  const mine = await view();
  // Two more levels: a smaller one, and one drawn by hand.
  await press('rock-smaller');
  assert.equal(await page.locator('.pl-levels button').count(), 2);
  await press('rock-tab-shape');
  await set('height', '30');
  await press('rock-next');
  await draw([[mx - 110, my - 25], [mx - 40, my - 30], [mx - 45, my + 25], [mx - 105, my + 20]]);
  assert.equal(await page.locator('.pl-levels button').count(), 3);
  await press('rock-tab-face');
  await press('rock-look-crag');
  await press('rock-tab-shape');
  await set('height', '45');
  assert.equal(await view(), mine, 'the view stays where it was');
  await shot('plan');
  await press('rock-tab-face');
  for (const look of ['ledges', 'layers', 'boulders', 'hill', 'terrace', 'crag']) { await press('rock-look-' + look); assert.equal(await page.locator('.pl-selection [role="alert"]').count(), 0, look); }
  await press('rock-tab-shape');
  await set('height', '45');
  assert.doesNotMatch(await page.locator('.pl-selection').innerText(), /NaN|undefined/);
  console.log('✓ Levels stand on each other, each with its own rock face, and the view stays put');
  const wide = () => page.locator('.pm-rock-level').first().evaluate((p) => (p as SVGPathElement).getBBox().width), was = await wide();
  await set('scale', '120');
  assert.ok(Math.abs((await wide()) / was - 1.2) < 0.05, 'larger');
  await press('undo');
  assert.ok(Math.abs((await wide()) / was - 1) < 0.01, 'and back');
  // Drag a corner, then the whole rock, and take both back.
  const outline = () => page.locator('.pm-rock-level').last().getAttribute('d');
  const before = await outline();
  const dot = (await page.locator('.pm-corner:not(.extra)').first().boundingBox())!;
  await page.mouse.move(dot.x + dot.width / 2, dot.y + dot.height / 2); await page.mouse.down(); await page.mouse.move(dot.x + 20, dot.y + 14, { steps: 4 }); await page.mouse.up(); await planIdle();
  assert.notEqual(await outline(), before, 'a corner moves');
  await press('undo');
  assert.equal(await outline(), before);
  const [gx, gy] = await at(mx + 35, my + 5);
  await page.mouse.move(gx, gy); await page.mouse.down(); await page.mouse.move(gx + 30, gy, { steps: 4 }); await page.mouse.up(); await planIdle();
  assert.notEqual(await outline(), before, 'the rock moves');
  await press('undo');
  assert.equal(await outline(), before);
  console.log('✓ Corners and the whole rock are dragged, and undone');
  await press('solid');
  await page.waitForTimeout(500);
  await shot('solid');
  await press('plan');
  // The print kit, and the layout saved and opened.
  const waiting = page.waitForEvent('download', { timeout: 100000 }), ask = async () => { await page.locator('[data-action="export-menu"]').first().click(); await page.locator('[data-pl="export-kit"]').click(); };
  await ask();
  const confirm = page.locator('[data-pl="segment-confirm"]');
  await confirm.waitFor({ timeout: 6000 }).then(async () => { await confirm.click(); await planIdle(); await ask(); }, () => {});
  const files = unzipSync(new Uint8Array(await readFile((await (await waiting).path())!))), names = Object.keys(files).filter((f) => f.includes('rocks/'));
  assert.ok(names.some((f) => f.endsWith('01.stl')) && names.some((f) => f.endsWith('map.svg')), names.join());
  assert.match(strFromU8(files[names.find((f) => f.endsWith('README.txt'))!]), /No supports/);
  console.log('✓ It is in the print kit with its map and notes');
  await planIdle();
  await page.reload();
  await planner();
  assert.equal(await page.locator('.pm-rock').count(), 1, 'kept with the layout');
  await press('shelf-ground');
  await page.locator('[data-rock]').click();
  await press('remove');
  assert.equal(await page.locator('.pm-rock').count(), 0);
  assert.deepEqual(errors, []);
  console.log('✓ It is kept with the layout, and removed');
} finally {
  await browser.close();
}
