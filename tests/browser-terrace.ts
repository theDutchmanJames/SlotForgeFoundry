// A row of houses on the Buildings page, in a fresh offline browser profile:
// made from Browse, its settings changed, another row, one house opened,
// changed and put back, saved, its kit, and the row on a track plan. Pictures
// in test-results/terrace/. node tests/browser-terrace.ts [styles] makes only those of each style.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';
import { chromium } from 'playwright-core';
import { ROW_STYLES } from '../src/geometry/terrace-styles.ts';
import { buildingsPage } from './buildings-ui.ts';

const only = process.argv.slice(2), want = (what: string) => !only.length || only.includes(what);
const executablePath = process.env.SLOT_FORGE_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/chromium'].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, offline: true, acceptDownloads: true })).newPage();
page.setDefaultTimeout(180000);
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
const output = new URL('../test-results/terrace/', import.meta.url), file = (name: string) => fileURLToPath(new URL(name + '.png', output));
await mkdir(output, { recursive: true });
const host = buildingsPage(page);
const idle = () => page.waitForFunction(() => { const h = document.querySelector('#buildings-page'); return h && h.querySelector<HTMLElement>('.bd-message')!.hidden && !h.querySelector<HTMLButtonElement>('[data-bd="save"]')!.disabled; });
const snap = async (name: string, whole = false) => { await page.waitForTimeout(500); await (whole ? page : host.locator('.bd-centre')).screenshot({ path: file(name) }); };
const noError = async (what: string) => assert.equal(await host.locator('.bd-error').isVisible(), false, what + ': ' + (await host.locator('.bd-error').textContent()));
/** Turn the view: right and up, in pixels dragged, and nearer. */
const turn = async (dx: number, dy: number, zoom = 0) => {
  const b = (await page.locator('#buildings-page .bd-model').boundingBox())!, x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + dy, { steps: 6 }); await page.mouse.up();
  for (let i = 0; i < Math.abs(zoom); i++) { await page.mouse.wheel(0, zoom > 0 ? -200 : 200); await page.waitForTimeout(60); }
};
const set = async (key: string, value: string | boolean) => {
  await host.locator(`[name="rk-terrace-${key}"]`).evaluate((e: HTMLInputElement, v) => { if (typeof v === 'boolean') e.checked = v; else e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }, value);
  await page.waitForTimeout(300);
  await idle();
  await noError(key + ' ' + value);
};
const houses = () => host.locator('[data-row-house]').count();
const newRow = async () => {
  await host.locator('.bd-foot [data-bd-browse]').click();
  await page.locator('[data-bw-row]').click();
  await page.waitForTimeout(300);
  await idle();
};
try {
  await page.goto(new URL('../dist/index.html', import.meta.url).href + '?ui-test#track');
  await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('aria-busy') === 'false');
  await page.locator('[data-action="mode-buildings"]').first().click();
  await idle();
  const began = Date.now();
  await newRow();
  console.log('A new row built in', Date.now() - began, 'ms');
  await noError('new row');
  for (const s of ROW_STYLES) if (want(s.id)) {
    await set('number', '7');
    await set('style', s.id);
    await host.locator('[data-bd-look="iso"]').click();
    await host.locator('[data-bd-zoom]').click();
    await snap('style-' + s.id);
    await turn(150, -60, 5);
    await snap('style-' + s.id + '-street');
    await host.locator('[data-bd-look="front"]').click();
    await snap('style-' + s.id + '-front');
  }
  if (want('maker')) {
    // The page with the maker, dark and light.
    await set('style', 'canal');
    await set('number', '7');
    await host.locator('[data-bd-look="iso"]').click();
    assert.equal(await houses(), 5);
    await snap('maker-dark', true);
    await page.getByText('Light', { exact: true }).first().click();
    await snap('maker-light', true);
    await host.locator('.bd-card, [data-bd-rally="terrace"]').locator('[name="rk-terrace-cornerLeft"]').scrollIntoViewIfNeeded();
    await snap('maker-light-more', true);
    await page.getByText('Dark', { exact: true }).first().click();
    // What does nothing is hidden.
    const hidden = (key: string) => host.locator('[name="rk-terrace-' + key + '"]').evaluate((e) => !!e.closest('[hidden]'));
    assert.equal(await hidden('length'), true);
    assert.equal(await hidden('drop'), true);
    assert.equal(await host.locator('[data-bd-colours]').isHidden(), true, 'each house has its own colours');
    // Another row, and another house in it alone.
    const street = () => host.locator('[data-row-street]').innerHTML();
    const first = await street();
    await host.locator('[data-row-new]').click();
    await page.waitForTimeout(400);
    await idle();
    assert.notEqual(await street(), first);
    await set('number', '7');
    assert.equal(await street(), first, 'the same number gives the same row again');
    await host.locator('[data-row-house="2"]').click();
    // Its width may be another one, so the houses after it can move: their colours tell them.
    const looks = () => host.locator('[data-row-house]').evaluateAll((l): string[] => l.map((g) => g.innerHTML.match(/fill="[^"]+/g)!.join()));
    const before = await looks();
    await host.locator('[data-row-swap]').click();
    await page.waitForTimeout(400);
    await idle();
    const after = await looks();
    assert.deepEqual(before.map((h: string, i: number) => h !== after[i]), [false, false, true, false, false]);
  }
  if (want('edit')) {
    // One house opened, changed with the settings of a building, and put back.
    await host.locator('[data-row-house="1"]').click();
    await host.locator('[data-row-open]').click();
    await page.waitForTimeout(300);
    await idle();
    await noError('a house open');
    assert.match((await host.locator('[data-row-of]').textContent())!, /^House 2 of 5 in Row of houses$/);
    assert.equal(await host.locator('[data-bd-joined]').isHidden(), true);
    await host.locator('[name="width"]').evaluate((e: HTMLInputElement) => { e.value = String(Number(e.value) + 6); e.dispatchEvent(new Event('change', { bubbles: true })); });
    await page.waitForTimeout(300);
    await idle();
    await noError('a house changed');
    await snap('house-open', true);
    await host.locator('[data-row-back]').click();
    await page.waitForTimeout(300);
    await idle();
    await noError('back in the row');
    assert.match((await host.locator('[data-row-line]').textContent())!, /kept as you made it/);
    assert.equal(await houses(), 5);
    // A setting of the row makes the others again, and keeps that one.
    await set('number', '12');
    await host.locator('[data-row-house="1"]').click();
    assert.match((await host.locator('[data-row-line]').textContent())!, /kept as you made it/);
    // Saved, another building opened, and the row opened again from the buildings saved.
    const street = await host.locator('[data-row-street]').innerHTML();
    await host.locator('[data-bd="save"]').click();
    await page.waitForTimeout(500);
    await host.locator('.bd-foot [data-bd-browse]').click();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    assert.equal(await host.locator('.bd-browse').isVisible(), false, 'Escape closes the list of buildings, also while it is still coming up');
    // The kit: a folder for each house.
    const [file] = await Promise.all([page.waitForEvent('download'), host.locator('[data-bd="export"]').click()]);
    const zip = unzipSync(new Uint8Array(readFileSync((await file.path())!))), names = Object.keys(zip);
    for (let i = 1; i <= 5; i++) assert.ok(names.some((n) => n.startsWith(i + ' ') && n.endsWith('.3mf')) && names.some((n) => n.startsWith(i + ' ') && n.endsWith('README.txt')), 'house ' + i + ' in the kit');
    console.log('Kit:', names.length, 'files;', [...new Set(names.map((n) => n.split('/')[0]))].join(' | '));
    assert.equal(await host.locator('[data-row-street]').innerHTML(), street);
  }
  if (want('kinds')) {
    await newRow();
    for (const [name, values] of Object.entries({
      slope: { style: 'brick', number: '3', fall: 'right', drop: '6', cornerRight: true },
      archway: { style: 'oldtown', number: '4', archway: true, shops: 'none', cornerLeft: true },
      relief: { style: 'canal', number: '9', form: 'relief', count: '8', shops: 'all' },
      alike: { style: 'brick', number: '5', differ: '0', shops: 'none' },
    } as Record<string, Record<string, string | boolean>>)) {
      await newRow();
      for (const [k, v] of Object.entries(values)) await set(k, v);
      await host.locator('[data-bd-look="iso"]').click();
      await host.locator('[data-bd-zoom]').click();
      await snap('row-' + name);
    }
  }
  if (want('planner')) {
    // The row placed as one on a track plan, each house in its own colours.
    await host.locator('[data-bd-preset="row-canal"]').first().click();
    await idle();
    await host.locator('[data-bd="save"]').click();
    await page.waitForTimeout(500);
    const panel = page.locator('#track-planner'), quiet = () => page.waitForFunction(() => !document.querySelector('#app')!.hasAttribute('data-acting') && !document.querySelector('#track-planner')!.hasAttribute('aria-busy'));
    await page.locator('[data-action="mode-planner"]').first().click();
    await panel.waitFor();
    await quiet();
    // A loop of track to stand it along.
    for (let half = 0; half < 2; half++) for (const [name, n] of [['Full straight', 2], ['R1 corner', 6]] as const) for (let i = 0; i < n; i++) {
      await panel.locator('.pl-card').filter({ hasText: name }).first().click();
      await quiet();
    }
    await panel.locator('[data-pl="shelf-homes"]').click();
    await panel.locator('.pl-homes [data-home]').filter({ hasText: 'Canal street' }).first().click();
    await panel.locator('svg.planner-map [data-building]').filter({ hasText: 'Canal street' }).waitFor();
    await quiet();
    await panel.locator('[data-pl="fit"]').click();
    await snap('planner-plan', true);
    await panel.locator('[data-pl="solid"]').click();
    await quiet();
    await panel.locator('[data-pl="fit"]').click();
    await snap('planner', true);
  }
  assert.deepEqual(errors, []);
  console.log('Row of houses: no errors');
} finally {
  await browser.close();
}
