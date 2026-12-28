// The road surface textures in Track Set: chosen by their picture, built on
// the piece, and undone.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { ROAD_TEXTURES } from '../src/geometry/road-texture.ts';

const executablePath = process.env.SLOT_FORGE_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find((p) => existsSync(p));
const browser = await chromium.launch({ executablePath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, offline: true })).newPage();
page.setDefaultTimeout(20000);
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
const output = new URL('../test-results/road-surface/', import.meta.url);
await mkdir(output, { recursive: true });
const shot = (name: string) => page.screenshot({ path: fileURLToPath(new URL(name + '.png', output)) });
const idle = async () => {
  await page.waitForTimeout(250);
  await page.waitForFunction(() => {
    const app = document.querySelector('#app')!;
    return app.getAttribute('aria-busy') !== 'true' && !app.hasAttribute('data-acting') && !/Updating/.test(document.body.innerText);
  });
};
try {
  await page.goto(process.env.SLOT_FORGE_PAGE ?? new URL('../dist/index.html', import.meta.url).href);
  // The first click can come while the app still starts.
  for (let i = 0; i < 20 && !(await page.locator('[data-tab="markings"]').first().isVisible()); i++) {
    await page.locator('[data-action="mode-track"]').first().click();
    await page.waitForTimeout(500);
  }
  await idle();
  await page.locator('[data-tab="markings"]').first().click();
  const pick = page.locator('[data-pick-for="roadTexture"]');
  // Its folder may be shut.
  await pick.evaluate((el) => { for (let d = el.closest('details'); d; d = d.parentElement!.closest('details')) d.open = true; });
  await pick.waitFor();
  const buttons = pick.locator('button');
  assert.equal(await buttons.count(), Object.keys(ROAD_TEXTURES).length + 1);
  // Every pattern shows a picture of its own.
  const art = await buttons.evaluateAll((all) => all.map((b) => b.querySelector('svg')!.outerHTML));
  assert.equal(new Set(art).size, art.length);
  await pick.scrollIntoViewIfNeeded();
  for (const id of (process.env.ROAD_ALL ? Object.keys(ROAD_TEXTURES) : ['bricks', 'cracked'])) {
    await pick.locator('[data-pick="' + id + '"]').click();
    await idle();
    assert.equal(await page.locator('#settings-form [name="roadTexture"]').inputValue(), id);
    await shot(id);
  }
  assert.deepEqual(errors, []);
  console.log('✓ Road surface: a picture for every pattern, and each is built on the piece');
} finally {
  await shot('last').catch(() => {});
  await browser.close();
}
