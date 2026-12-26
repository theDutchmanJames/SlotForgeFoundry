// Scaffolding, timber props and a building under construction on the Buildings
// page, in a fresh offline browser profile: the standard buildings that show
// them, and each switched on and changed with the page's own controls.
// Pictures in test-results/scaffolding/.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { SITE_PRESETS } from '../src/building-presets-site.ts';
import { buildingsPage } from './buildings-ui.ts';

const only = process.argv.slice(2);
const executablePath = process.env.SLOT_FORGE_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/chromium'].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, offline: true })).newPage();
page.setDefaultTimeout(30000);
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
const output = new URL('../test-results/scaffolding/', import.meta.url);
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
const set = async (name: string, value: string) => {
  await host.locator(`[name="${name}"]`).evaluate((e: HTMLInputElement, v) => { e.value = v; for (const t of ['input', 'change']) e.dispatchEvent(new Event(t, { bubbles: true })); }, value);
  await page.waitForTimeout(600);
  await noError(name + ' ' + value);
  await idle();
  await noError(name + ' ' + value);
};
try {
  await page.goto(new URL('../dist/index.html', import.meta.url).href + '?ui-test#track');
  await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('aria-busy') === 'false');
  await page.locator('[data-action="mode-buildings"]').first().click();
  await idle();
  for (const p of SITE_PRESETS) {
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
  if (!only.length || only.includes('add-on')) {
    const hidden = (name: string) => host.locator(`[name="${name}"]`).evaluate((e) => !!e.closest('[hidden]'));
    const card = (name: string) => host.locator('.bd-form').screenshot({ path: fileURLToPath(new URL(name + '.png', output)) });
    // Added to a plain house with the page's own button, then changed there.
    const add = async (type: string) => {
      await host.locator('[data-bd-preset="classic"]').first().click();
      await idle();
      await host.locator(`[data-bd-add-extra="${type}"]`).click();
      await idle();
      await noError(type + ' added');
      const n = (await host.locator('[data-bd-remove-extra]').count()) - 1;
      assert.equal(await host.locator(`[name="ex-${n}-type"]`).inputValue(), type);
      await snap('add-' + type);
      return (key: string) => `ex-${n}-${key}`;
    };
    let at = await add('scaffold');
    assert.equal(await hidden(at('next')), true, 'straight, it has nothing along the next wall');
    assert.equal(await hidden(at('sheetPaint')), true, 'without netting it has no colour of it');
    await host.locator(`[name="${at('wall')}"]`).scrollIntoViewIfNeeded();
    await card('fields-scaffold');
    await set(at('gap'), '13'); // Clear of the gutter round the corner.
    await set(at('corner'), 'right');
    assert.equal(await hidden(at('next')), false);
    await snap('scaffold-corner');
    await set(at('sheet'), 'net');
    assert.equal(await hidden(at('sheetPaint')), false);
    await snap('scaffold-net');
    await set(at('sheet'), 'sheet');
    await set(at('foot'), 'striped');
    await set(at('made'), 'timber');
    await snap('scaffold-timber');
    await card('fields-scaffold-corner');
    at = await add('shores');
    await set(at('struts'), '1');
    await snap('shores-single');

    // Still being built: switched on, its walls stop short where they can.
    await host.locator('[data-bd-preset="classic"]').first().click();
    await idle();
    assert.equal(await hidden('siteRoof'), true, 'a finished building shows only the switch');
    await host.locator('[name="siteOn"]').check();
    await idle();
    await noError('still being built');
    const down = async () => Promise.all(['front', 'back', 'left', 'right'].map(async (w) => Number(await host.locator(`[name="site-${w}"]`).inputValue())));
    const began = await down();
    assert.ok(began.some((v) => v > 0), 'some of its walls stop short');
    await snap('site-on');
    await host.locator('[name="siteRoof"]').scrollIntoViewIfNeeded();
    await card('fields-site');
    for (const edge of ['uneven', 'left', 'level']) { await set('siteEdge', edge); await snap('site-' + edge); }
    assert.equal(await hidden('siteUneven'), true, 'a level edge does not go up and down');
    await set('siteRoof', 'bare');
    assert.equal(await hidden('siteEdge'), true, 'under a roof the walls are finished');
    await snap('site-bare');
    await set('siteBare', '40');
    assert.equal(await hidden('siteBareFrom'), false);
    await snap('site-bare-part');
    // Off again: the building as it was, and the windows with it.
    await host.locator('[name="siteOn"]').uncheck();
    await idle();
    await noError('finished');
    await snap('site-off');
  }
  assert.deepEqual(errors, []);
  console.log('Scaffolding: no errors');
} catch (e) {
  await page.screenshot({ path: fileURLToPath(new URL('failed.png', output)) });
  throw e;
} finally {
  await browser.close();
}
