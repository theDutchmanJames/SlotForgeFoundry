// Signs and what goes on a roof on the Buildings page, in a fresh offline browser
// profile: the standard buildings, each add-on added with its button, a picture of
// the user's own from a file, and signs on a stand. Pictures in test-results/signs/.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { SIGNS_PRESETS } from '../src/signs-presets.ts';
import { buildingsPage } from './buildings-ui.ts';

const PRESETS = SIGNS_PRESETS;
const only = process.argv.slice(2);
const executablePath = process.env.SLOT_FORGE_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/chromium'].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, offline: true })).newPage();
page.setDefaultTimeout(30000);
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
const output = new URL('../test-results/signs/', import.meta.url);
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
  for (const p of PRESETS) {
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
  // Each add-on, added with its button to a building of another group.
  const last = async () => (await host.locator('[data-bd-remove-extra]').count()) - 1;
  const open = async (id: string) => { await host.locator(`[data-bd-preset="${id}"]`).first().click(); await idle(); };
  const add = async (type: string) => {
    await host.locator(`[data-bd-add-extra="${type}"]`).click();
    await idle();
    await noError(type + ' added');
    const n = await last();
    assert.equal(await host.locator(`[name="ex-${n}-type"]`).inputValue(), type);
    return n;
  };
  const set = async (name: string, value: string, pick = false) => { const f = host.locator(`[name="${name}"]`); if (pick) await f.selectOption(value); else { await f.fill(value); await f.press('Tab'); } await idle(); };
  if (!only.length || only.includes('add-on')) {
    for (const [type, on] of [['noticeboard', 'works-office'], ['signs', 'seaside-boat-club'], ['speakers', 'garage'], ['framesign', 'display-garage'], ['roofspeakers', 'display-garage']]) {
      await open(on);
      const n = await add(type);
      if (type === 'signs') await set(`ex-${n}-text1`, 'MY OWN SIGN');
      if (type === 'noticeboard') await set(`ex-${n}-heading`, 'MY TIMES');
      await noError(type + ' with my words');
      await page.locator(`[name^="ex-${n}-"]:visible`).first().scrollIntoViewIfNeeded();
      await page.screenshot({ path: fileURLToPath(new URL('add-' + type + '.png', output)) });
      await host.locator('[data-bd-look="front"]').click();
      await snap('add-' + type + '-front');
      await host.locator('[data-bd-look="iso"]').click();
    }
  }
  if (!only.length || only.includes('giant')) {
    await open('signs-spares-shop');
    const n = await last();
    for (const shape of ['sparkplug', 'tyre', 'piston', 'helmet', 'oilcan', 'trophy']) { await set(`ex-${n}-shape`, shape, true); await noError(shape); await snap('giant-' + shape); }
  }
  // A picture of the user's own: refused with why, then read, a paint changed, saved in the building and taken off.
  if (!only.length || only.includes('picture')) {
    await open('works-office');
    const n = await add('picturesign'), at = `[name="ex-${n}-picture"]`;
    const choose = async (text: string) => {
      const [chooser] = await Promise.all([page.waitForEvent('filechooser'), host.locator('[data-bd-picture]').first().click()]);
      await chooser.setFiles({ name: 'mine.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(text) });
    };
    const said: string[] = [];
    await choose('<svg xmlns="http://www.w3.org/2000/svg"><script>window.bad = 1</script><rect width="9" height="9"/></svg>');
    await page.waitForFunction(() => /has a script in it/.test(document.body.innerText));
    said.push(await page.locator(at).inputValue());
    assert.deepEqual(said, ['']);
    await choose('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path fill="#c01818" d="M10 10 H90 V60 L50 95 L10 60 Z"/><path style="fill:white" d="M20 20 H80 V55 L50 82 L20 55 Z"/><circle cx="50" cy="45" r="16" fill="rgb(20,60,140)"/></svg>');
    await page.waitForFunction((q) => document.querySelector<HTMLInputElement>(q)!.value !== '', at);
    await idle();
    await noError('a picture');
    assert.equal(await page.locator('[data-bd-picture-paint]').count(), 3);
    await page.locator('.bd-picture-view').scrollIntoViewIfNeeded();
    await page.screenshot({ path: fileURLToPath(new URL('picture.png', output)) });
    await page.locator('[data-bd-picture-paint]').first().selectOption('brightBlue');
    await idle();
    assert.match(await page.locator(at).inputValue(), /brightBlue/);
    // The form is made again after another add-on: the picture is still in it.
    await add('signs');
    assert.match(await page.locator(at).inputValue(), /brightBlue/);
    await host.locator('[data-bd-look="back"]').click();
    await snap('picture-close');
    await host.locator('[data-bd-picture-off]').first().click();
    await idle();
    assert.equal(await page.locator(at).inputValue(), '');
    assert.equal(await page.evaluate(() => (window as unknown as { bad?: number }).bad), undefined);
  }
  if (!only.length || only.includes('stand')) {
    await open('stand-covered');
    await set('gFrontSigns', 'GATE A / GATE B');
    await noError('signs on a stand');
    await host.locator('[name="gFrontSigns"]').scrollIntoViewIfNeeded();
    await page.screenshot({ path: fileURLToPath(new URL('stand-fields.png', output)) });
    // Refused, it is not saved: only the reason is waited for.
    const back = host.locator('[name="gBackSigns"]');
    await back.fill('COMMENTATORSANDTIMEKEEPERS');
    await back.press('Tab');
    await page.waitForFunction(() => /no room for/.test(document.querySelector('#buildings-page .bd-error')!.textContent!));
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
