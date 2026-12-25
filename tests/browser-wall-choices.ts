// What a building is made of, chosen in the editor: the Detail card of the pit
// buildings and the cards of the kits, in a fresh offline browser profile.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { buildingsPage } from './buildings-ui.ts';

const executablePath = process.env.SLOT_FORGE_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/chromium'].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--disable-webgl'] });
const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, offline: true, acceptDownloads: true });
const page = await context.newPage();
page.setDefaultTimeout(30000);
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
const output = new URL('../test-results/wall-choices/', import.meta.url);
await mkdir(output, { recursive: true });
const host = buildingsPage(page);
const idle = async () => {
  try {
    await page.waitForFunction(() => { const h = document.querySelector('#buildings-page'); return h && h.querySelector<HTMLElement>('.bd-message')!.hidden && !h.querySelector<HTMLButtonElement>('[data-bd="save"]')!.disabled; }, null, { timeout: 15000 });
  } catch {
    throw Error('Not idle: ' + (await host.locator('.bd-error').textContent()));
  }
};
const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('foundry.building')!));
const setting = (name: string) => host.locator(`[name="${name}"]`);
const snap = (name: string) => host.locator('.bd-centre').screenshot({ path: fileURLToPath(new URL(name + '.png', output)) });
const noError = async (what: string) => assert.equal(await host.locator('.bd-error').isVisible(), false, what + ': ' + (await host.locator('.bd-error').textContent()));

try {
  await page.goto(new URL('../dist/index.html', import.meta.url).href + '?ui-test#track');
  await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('aria-busy') === 'false');
  await page.locator('[data-action="mode-buildings"]').first().click();
  await idle();
  const start = async (id: string) => { await host.locator(`[data-bd-preset="${id}"]`).first().click(); await idle(); };
  const unfold = (name: string) => setting(name).evaluate((e) => { for (let x: Element | null = e; x; x = x.parentElement) if (x instanceof HTMLDetailsElement) x.open = true; });
  // Whether a setting is on a card that shows, folded or not.
  const offered = (name: string) => setting(name).evaluate((e) => { for (let x: Element | null = e; x; x = x.parentElement) if ((x as HTMLElement).hidden) return false; return true; });
  // The control itself, on a card that may be folded.
  const set = async (name: string, value: string | boolean) => {
    assert.ok(await offered(name), name + ' is offered');
    await unfold(name);
    await setting(name).evaluate((e: HTMLInputElement, v) => { if (typeof v === 'boolean') e.checked = v; else e.value = v; for (const t of ['input', 'change']) e.dispatchEvent(new Event(t, { bubbles: true })); }, value);
    await page.waitForTimeout(250);
    await idle();
    await noError(name);
  };
  for (const id of ['pit-building', 'pit-row-modern', 'pit-boxes']) {
    await start(id);
    const before = JSON.stringify(await saved());
    for (const wall of ['brick', 'metal', 'boards', 'glazed']) {
      await set('dWalls', wall);
      assert.equal(JSON.stringify(await saved()).includes('"wallTexture":"' + wall + '"'), true, id + ' keeps ' + wall);
    }
    for (const box of ['dTransom', 'dLines', 'dFelt', 'dEnds', 'dRear', 'dUnits']) {
      const was = await setting(box).isChecked();
      await set(box, !was);
      assert.equal(await setting(box).isChecked(), !was, box);
      await set(box, was);
    }
    for (const level of ['simple', 'detailed']) { await host.locator(`[data-bd-detail="${level}"]`).evaluate((b: HTMLElement) => b.click()); await idle(); await noError(id + ' ' + level); }
    assert.notEqual(JSON.stringify(await saved()), before);
    await snap(id);
  }
  // The kits' own cards, and the setting kept over a reload.
  for (const [id, name, value] of [['round-tower', 'rk-roundtower-walls', 'brick'], ['car-shelters', 'rk-carshelter-roof', 'tile'], ['curved-hangar', 'rk-hangar-walls', 'stone'], ['rally-arch-house', 'rk-archhouse-walls', 'timber'], ['rally-stone-wall', 'rk-stonewall-walls', 'ashlar'], ['pit-wall', 'rk-pitwall-fenceStyle', 'lattice'], ['bridge-covered', 'rk-trackbridge-sides', 'planks']]) {
    await start(id);
    await set(name, value);
    assert.equal((await saved())[name.split('-')[2]], value, name);
    await snap(id);
  }
  await start('bridge-suspension');
  assert.equal(await offered('rk-trackbridge-sides'), false, 'an open bridge has no sides to choose');
  // The card is for the pit buildings and the walled buildings only.
  await start('benches');
  assert.equal(await offered('dWalls'), false);
  assert.deepEqual(errors, []);
  console.log('Wall choices pass');
} finally {
  await browser.close();
}
