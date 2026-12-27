// Colours on a plate, in the Printing section: the number of plates follows, and the kit is sorted by it.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { strFromU8, unzipSync } from 'fflate';
import { chromium } from 'playwright-core';
import { buildingsPage } from './buildings-ui.ts';

const executablePath = process.env.SLOT_FORGE_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/chromium'].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1500, height: 950 }, offline: true, acceptDownloads: true })).newPage();
page.setDefaultTimeout(60000);
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
const output = new URL('../test-results/plate-colours/', import.meta.url);
await mkdir(output, { recursive: true });
const host = buildingsPage(page);
const idle = () => page.waitForFunction(() => { const h = document.querySelector('#buildings-page'); return h && h.querySelector<HTMLElement>('.bd-message')!.hidden && !h.querySelector<HTMLButtonElement>('[data-bd="export"]')?.disabled; });
const note = page.locator('[data-bd-plate-count]');
const number = async () => parseInt((await note.textContent())!);
const kit = async () => {
  const [d] = await Promise.all([page.waitForEvent('download'), host.locator('[data-bd="export"]').click()]);
  return strFromU8(unzipSync(await readFile(await d.path()))['README.txt']);
};
const linesOf = (readme: string) => readme.match(/- Plate \d+: .*/g)!;
try {
  await page.goto(new URL('../dist/index.html?ui-test#track', import.meta.url).href);
  await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('aria-busy') === 'false');
  await page.locator('[data-action="mode-buildings"]').first().click();
  await idle();
  await host.locator('[data-bd-preset="trim-race-office"]').click();
  await idle();
  await host.locator('[data-bd-go="print"]').click();
  const mixed = await number();
  assert.ok(mixed >= 1);
  await host.locator('[name="plateColours"]').selectOption('1');
  const apart = await number();
  assert.ok(apart > mixed);
  assert.match((await note.textContent())!, /more than with the colours mixed/);
  await note.scrollIntoViewIfNeeded();
  await page.screenshot({ path: fileURLToPath(new URL('card.png', output)) });
  const lines = linesOf(await kit());
  assert.equal(lines.length, apart, 'as many plates as it said');
  for (const l of lines) assert.equal(l.split(';').length, 1, l);
  // Kept for the next building, and after it is painted.
  await host.locator('[data-bd-preset="shed"]').click();
  await idle();
  assert.equal(await page.locator('[name="plateColours"]').inputValue(), '1');
  await host.locator('[name="plateColours"]').selectOption('0');
  assert.doesNotMatch((await note.textContent())!, /more than/);
  assert.deepEqual(errors, []);
  console.log('Colours on a plate: ok');
} finally {
  await browser.close();
}
