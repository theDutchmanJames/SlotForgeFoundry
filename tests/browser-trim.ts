// Trim strips, doors, windows in one frame, roof edges, step roofs, the
// details of a grandstand and the link bridge on the Buildings page, in a
// fresh offline browser profile. Pictures in test-results/trim/.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { TRIM_PRESETS } from '../src/trim-presets.ts';
import { buildingsPage } from './buildings-ui.ts';

const executablePath = process.env.SLOT_FORGE_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/chromium'].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, offline: true })).newPage();
page.setDefaultTimeout(30000);
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
const output = new URL('../test-results/trim/', import.meta.url);
await mkdir(output, { recursive: true });
const host = buildingsPage(page);
const idle = async () => { await page.waitForTimeout(150); await page.waitForFunction(() => { const h = document.querySelector('#buildings-page'); return h && h.querySelector<HTMLElement>('.bd-message')!.hidden && !h.querySelector<HTMLButtonElement>('[data-bd="save"]')!.disabled; }); };
const snap = async (name: string) => { await page.waitForTimeout(400); await host.locator('.bd-centre').screenshot({ path: fileURLToPath(new URL(name + '.png', output)) }); };
const full = async (name: string) => { await page.waitForTimeout(400); await page.screenshot({ path: fileURLToPath(new URL(name + '.png', output)) }); };
const turn = async (dx: number, dy: number, zoom = 0) => {
  const b = (await page.locator('#buildings-page .bd-model').boundingBox())!, x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + dy, { steps: 6 }); await page.mouse.up();
  for (let i = 0; i < Math.abs(zoom); i++) { await page.mouse.wheel(0, zoom > 0 ? -200 : 200); await page.waitForTimeout(60); }
};
const noError = async (what: string) => assert.equal(await host.locator('.bd-error').isVisible(), false, what + ': ' + (await host.locator('.bd-error').textContent()));
const open = async (id: string) => { await host.locator(`[data-bd-preset="${id}"]`).first().click(); await idle(); await noError(id); };
/** Set a field as a user does, whichever tab it is on. */
const set = async (name: string, value: string) => {
  await page.evaluate(([n, v]) => {
    const e = document.querySelector<HTMLInputElement>('#buildings-page .bd-form')!.querySelector<HTMLInputElement>(`[name="${n}"]`)!;
    if (e.type === 'checkbox') e.checked = v === 'true'; else e.value = v;
    e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true }));
  }, [name, value]);
  await idle();
  await noError(name + ' ' + value);
};
const value = (name: string) => host.locator(`[name="${name}"]`).first().inputValue();
try {
  await page.goto(new URL('../dist/index.html', import.meta.url).href + '?ui-test#track');
  await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('aria-busy') === 'false');
  await page.locator('[data-action="mode-buildings"]').first().click();
  await idle();
  for (const p of TRIM_PRESETS) {
    await open(p.id);
    await snap(p.id);
    await turn(-240, -20, 3);
    await snap(p.id + '-side');
    await turn(420, 40, 3);
    await snap(p.id + '-close');
    await host.locator('[data-bd-look="iso"]').click();
  }
  // Strips on a plain building: added, set, and taken off again.
  await open('classic');
  await page.evaluate(() => document.querySelector<HTMLElement>('#buildings-page [data-bd-add-trim]')!.click());
  await idle(); await noError('a strip');
  assert.equal(await value('ts-place-0'), 'under');
  await set('ts-place-0', 'top');
  await set('ts-high-0', '5');
  assert.equal(await value('ts-high-0'), '5');
  await full('strips');
  await page.evaluate(() => document.querySelector<HTMLElement>('#buildings-page [data-bd-remove-trim="0"]')!.click());
  await idle();
  assert.equal(await host.locator('[name="ts-place-0"]').count(), 0);
  // The edge of the roof, and the roofs on the steps with the fields each needs.
  await open('trim-stepped-tower');
  assert.equal(await value('roofEdge'), 'trim');
  const hidden = (what: string) => page.evaluate((w) => document.querySelector<HTMLElement>(`#buildings-page [data-bd-${w}]`)!.hidden, what);
  assert.deepEqual([await hidden('steproofs'), await hidden('stepover'), await hidden('steppitch')], [false, false, true]);
  await set('stepRoof', 'slope');
  assert.equal(await hidden('steppitch'), false);
  await set('stepPitch', '22');
  await snap('step-roofs-sloping');
  await set('stepRoof', 'none');
  assert.deepEqual([await value('stepRoof'), await hidden('stepover')], ['none', true]);
  await set('roofEdge', 'none');
  await open('footprint-l');
  assert.equal(await hidden('steproofs'), true);
  await set('roofEdge', 'trim');
  assert.equal(await value('roofEdge'), 'trim');
  await snap('shaped-roof-edge');
  // A grandstand's details.
  await open('stand-covered');
  for (const [name, v] of [['gTrusses', 'open'], ['gCanopyEdge', 'trim'], ['gBackWall', 'boards']]) { await set(name, v); assert.equal(await value(name), v); }
  await snap('stand-covered-dressed');
  // A link bridge, added with its button, with a name of the user's own.
  for (const id of ['paddock-hospitality', 'vip']) {
    await open(id);
    await host.locator('[data-bd-add-extra="linkbridge"]').click();
    await idle(); await noError('a link bridge on ' + id);
    const n = (await host.locator('[data-bd-remove-extra]').count()) - 1;
    assert.equal(await value(`ex-${n}-type`), 'linkbridge');
    await set(`ex-${n}-text`, 'NORTH');
    await page.locator(`[name^="ex-${n}-"]:visible`).first().scrollIntoViewIfNeeded();
    await full('add-linkbridge-' + id);
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
