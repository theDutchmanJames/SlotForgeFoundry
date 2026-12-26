// Browse buildings by theme: the list with its counts, together with the
// groups, the search and the space, what an empty page says, Clear, the
// keyboard, and how it looks dark, light and in a narrow window.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { BUILDING_PRESETS, PRESET_GROUPS } from '../src/building-presets.ts';
import { BUILDING_THEMES, themesOf } from '../src/building-themes.ts';
import { browse, buildingsPage } from './buildings-ui.ts';

const executablePath = process.env.SLOT_FORGE_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/chromium'].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--disable-webgl'] });
const context = await browser.newContext({ viewport: { width: 1500, height: 950 }, offline: true });
const page = await context.newPage();
page.setDefaultTimeout(30000);
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
const output = new URL('../test-results/building-themes/', import.meta.url);
await mkdir(output, { recursive: true });
const host = buildingsPage(page);
const idle = () => page.waitForFunction(() => { const h = document.querySelector('#buildings-page'); return h && h.querySelector<HTMLElement>('.bd-message')!.hidden && !h.querySelector<HTMLButtonElement>('[data-bd="save"]')!.disabled; });
const shot = async (name: string) => {
  // The colours of a button pressed, or of the other look, fade in.
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a instanceof CSSTransition).map((a) => a.finished.catch(() => null))));
  await page.screenshot({ path: fileURLToPath(new URL(name + '.png', output)) });
};
const groupOf = new Map((PRESET_GROUPS as readonly (readonly [string, readonly string[]])[]).flatMap(([g, ids]) => ids.map((id) => [id, g] as const)));
const within = (theme: string) => BUILDING_PRESETS.filter((p) => themesOf(p.id, groupOf.get(p.id)!).includes(theme)).map((p) => p.id as string);
try {
  await page.goto(new URL('../dist/index.html?ui-test#track', import.meta.url).href);
  await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('aria-busy') === 'false');
  await page.locator('[data-action="mode-buildings"]').first().click();
  await idle();
  const aside = page.locator('.bd-browse'),
    theme = aside.locator('[data-bw="theme"]'),
    cards = aside.locator('.bw-card'),
    none = aside.locator('.bw-none');
  await browse(page);
  // Each theme with its number, and exactly those buildings.
  assert.equal(await cards.count(), BUILDING_PRESETS.length);
  assert.deepEqual(await theme.locator('option').allTextContents(), ['Any theme', ...BUILDING_THEMES.map((t) => `${t.name} (${within(t.id).length})`)]);
  for (const t of BUILDING_THEMES) {
    await theme.selectOption(t.id);
    const ids = await cards.evaluateAll((l: HTMLElement[]) => l.map((c) => c.dataset.bdPreset!));
    assert.deepEqual(ids.sort(), within(t.id).sort(), t.name);
  }
  // With a group, a word and a space.
  await theme.selectOption('works');
  await aside.locator('[data-bw-group="Car buildings"]').click();
  assert.equal(await cards.count(), within('works').filter((id) => groupOf.get(id) === 'Car buildings').length);
  assert.equal(await theme.inputValue(), 'works', 'a group leaves the theme');
  await aside.locator('[data-bw="text"]').fill('salvage');
  assert.equal(await cards.count(), 1);
  await aside.locator('[data-bw="text"]').fill('');
  await aside.locator('[data-bw="length"]').fill('20');
  assert.match((await none.textContent())!, /another theme, a larger space/);
  await aside.locator('[data-bw="length"]').fill('');
  // Nothing of it in the group: says so, and what to do.
  await theme.selectOption('rally');
  await aside.locator('[data-bw-group="Pit buildings"]').click();
  assert.match((await none.textContent())!, /Nothing in Pit buildings for the theme Rally.*Choose All buildings, or another theme/);
  await shot('empty');
  // Clear takes the theme off, and keeps the group.
  await aside.locator('[data-bw-clear]').click();
  assert.equal(await theme.inputValue(), 'all');
  assert.ok((await cards.count()) > 5);
  assert.equal(await aside.locator('[data-bw-clear]').isVisible(), false);
  // By the keyboard, and still set when the page opens again, as the other filters are.
  await browse(page);
  await theme.focus();
  await page.keyboard.type('Harb');
  await page.keyboard.press('Tab');
  assert.equal(await theme.inputValue(), 'harbour');
  await page.keyboard.press('Escape');
  assert.equal(await aside.isVisible(), false);
  await browse(page);
  assert.equal(await theme.inputValue(), 'harbour');
  assert.equal(await cards.count(), within('harbour').length);
  // A saved building has no theme, and says how to see it.
  await page.locator('[data-bw-close]').click();
  await host.locator('[data-bd="save"]').click();
  await idle();
  await browse(page, true);
  await page.waitForFunction(() => Number(document.querySelector('[data-bw-group="mine"] span')!.textContent) > 0);
  assert.match((await none.textContent())!, /no theme.*Choose Any theme/);
  // As it looks.
  await browse(page);
  await theme.selectOption('airfield');
  await aside.locator('[data-bd-preset="curved-hangar"]').click();
  for (const [i, look] of ['dark', 'light'].entries()) {
    await page.setViewportSize({ width: 1500, height: 950 });
    await page.locator(`[data-action="theme-${look}"]`).first().click();
    const bar = (await aside.locator('.bw-filter').boundingBox())!;
    assert.ok(await aside.locator('[data-bw="length"]').evaluate((e: HTMLInputElement) => e.scrollWidth <= e.clientWidth));
    assert.ok(bar.height < 70, 'the filters are on one line');
    await shot(`${i + 1}-${look}`);
    for (const width of [1100, 700]) {
      await page.setViewportSize({ width, height: 900 });
      assert.ok(await theme.isVisible());
      const over = await aside.evaluate((e: HTMLElement) => e.scrollWidth - e.clientWidth);
      assert.ok(over <= 1, `${width} wide: ${over} px too wide`);
      await shot(`${i + 1}-${look}-${width}`);
    }
  }
  assert.deepEqual(errors, []);
  console.log('Building themes: OK');
} finally {
  await browser.close();
}
