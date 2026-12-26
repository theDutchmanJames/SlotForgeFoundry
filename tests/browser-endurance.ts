// The buildings of the paddock and the endurance race on the Buildings page, in a fresh
// offline browser profile: each opens without an error. Pictures in test-results/endurance/.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { ENDURANCE_PRESETS } from '../src/building-presets-endurance.ts';
import { buildingsPage } from './buildings-ui.ts';

const only = process.argv.slice(2);
const executablePath = process.env.SLOT_FORGE_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/chromium'].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, offline: true })).newPage();
page.setDefaultTimeout(30000);
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
const output = new URL('../test-results/endurance/', import.meta.url);
await mkdir(output, { recursive: true });
const host = buildingsPage(page);
const idle = () => page.waitForFunction(() => { const h = document.querySelector('#buildings-page'); return h && h.querySelector<HTMLElement>('.bd-message')!.hidden && !h.querySelector<HTMLButtonElement>('[data-bd="save"]')!.disabled; });
const snap = async (name: string) => { await page.waitForTimeout(400); await host.locator('.bd-centre').screenshot({ path: fileURLToPath(new URL(name + '.png', output)) }); };
/** Turn the view: right and up, in pixels dragged. */
const turn = async (dx: number, dy: number, zoom = 0) => {
  const b = (await page.locator('#buildings-page .bd-model').boundingBox())!, x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + dy, { steps: 6 }); await page.mouse.up();
  for (let i = 0; i < Math.abs(zoom); i++) { await page.mouse.wheel(0, zoom > 0 ? -200 : 200); await page.waitForTimeout(60); }
};
const noError = async (what: string) => assert.equal(await host.locator('.bd-error').isVisible(), false, what + ': ' + (await host.locator('.bd-error').textContent()));
try {
  await page.goto(new URL('../dist/index.html', import.meta.url).href + '?ui-test#track');
  await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('aria-busy') === 'false');
  await page.locator('[data-action="mode-buildings"]').first().click();
  await idle();
  for (const p of ENDURANCE_PRESETS) {
    if (only.length && !only.includes(p.id)) continue;
    await host.locator(`[data-bd-preset="${p.id}"]`).first().click();
    await idle();
    await noError(p.id);
    await snap(p.id);
    await turn(-260, -20, 4);
    await snap(p.id + '-side');
    await turn(420, 60, 3);
    await snap(p.id + '-close');
    await host.locator('[data-bd-look="front"]').click();
    await snap(p.id + '-front');
    await host.locator('[data-bd-look="iso"]').click();
  }
  // Each add-on, added with its button to a building of another group, and the words of a row typed.
  if (!only.length || only.includes('add-on'))
    for (const [type, on] of [['gallery', 'pit-building-extended'], ['positions', 'classic'], ['fabricawning', 'classic'], ['tyrerack', 'classic']]) {
      await host.locator(`[data-bd-preset="${on}"]`).first().click();
      await idle();
      await host.locator(`[data-bd-add-extra="${type}"]`).click();
      await idle();
      await noError(type + ' added');
      const n = (await host.locator('[data-bd-remove-extra]').count()) - 1;
      assert.equal(await host.locator(`[name="ex-${n}-type"]`).inputValue(), type);
      if (type === 'positions') {
        const row = host.locator(`[name="ex-${n}-row1"]`);
        await row.fill('1 777');
        await row.press('Tab');
        await idle();
        await noError('a row typed');
        assert.equal(await row.inputValue(), '1 777');
      }
      await host.locator(`[name="ex-${n}-width"]`).scrollIntoViewIfNeeded();
      await page.screenshot({ path: fileURLToPath(new URL('add-' + type + '.png', output)) });
    }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
