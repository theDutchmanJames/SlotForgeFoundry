// Focused, offline integration test. Uses an isolated browser context and never the user's profile.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile, mkdir } from 'node:fs/promises';
import { chromium, type Locator } from 'playwright-core';
import { unzipSync, strFromU8 } from 'fflate';
import { checkBuildings } from './browser/buildings.ts';
import { checkPlannerBuildings } from './browser/planner-buildings.ts';
import { buildingsPage } from './buildings-ui.ts';

const executablePath = process.env.SLOT_FORGE_BROWSER || [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/chromium', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--disable-webgl'] });
const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, offline: true, acceptDownloads: true });
const page = await context.newPage(); page.setDefaultTimeout(30000);
const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
await mkdir(new URL('../test-results/building-editor/', import.meta.url), { recursive: true });
const snap = (name: string) => page.screenshot({ path: new URL('../test-results/building-editor/' + name + '.png', import.meta.url).pathname.replace(/^\/(?:([A-Z]):)/,'$1:') });
const action = (k: string) => page.locator('[data-action="' + k + '"]').first();
const host = buildingsPage(page);
const idle = () => page.waitForFunction(() => {
  const h = document.querySelector('#buildings-page');
  return h && h.querySelector<HTMLElement>('.bd-message')!.hidden && !h.querySelector<HTMLButtonElement>('[data-bd="save"]')!.disabled;
});
const download = async (trigger: Locator) => {
  const waiting = page.waitForEvent('download'); await trigger.click(); const file = await waiting;
  return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) };
};
const setting = (key: string) => host.locator('[name="' + key + '"]');
const edit = async (key: string, value: string | number) => { await setting(key).fill(String(value)); await setting(key).press('Tab'); await idle(); };
const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('foundry.building')!));
try {
  await page.goto(new URL('../dist/index.html?ui-test#track', import.meta.url).href);
  await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('aria-busy') === 'false');
  if (process.env.FOUNDRY_EXISTING_BUILDINGS === '1') {
    await checkBuildings({ page, action, download, snap });
    await checkPlannerBuildings({ page, action, download, snap });
  }
  await action('mode-buildings').click(); await idle();
  await host.locator('[data-bd-preset="garage"]').click(); await idle();
  await setting('door').selectOption('none'); await idle();
  await edit('width', 300);
  // The garage comes with windows and a door of its own: the ones added here come after them.
  const own = (await saved()).openings.length;
  await host.locator('[data-bd-view="draw"]').click();
  await host.locator('[data-canvas-wall]').selectOption('front');
  await host.locator('[data-canvas-add="window"]').click(); await idle();
  await host.locator('[data-opening="' + own + '"]').click();
  await host.locator('[data-opening-field="at"]').fill('45');
  await host.locator('[data-opening-field="at"]').press('Tab'); await idle();
  await host.locator('[data-canvas-repeat]').click(); await idle();
  assert.equal((await saved()).openings.length, own + 3);
  await host.locator('[data-bd="undo"]').click(); await idle();
  assert.equal((await saved()).openings.length, own + 1);
  await host.locator('svg.bd-drawing').focus(); await page.keyboard.press('Control+Shift+Z'); await idle();
  assert.equal((await saved()).openings.length, own + 3);
  // A pointer gesture produces one history step, rather than one step per pointermove.
  const rect = host.locator('[data-opening="' + (own + 2) + '"] > rect').first();
  const box = (await rect.boundingBox())!; const before = (await saved()).openings[own + 2].at;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 35, box.y + box.height / 2, { steps: 8 }); await page.mouse.up(); await idle();
  assert.ok((await saved()).openings[own + 2].at > before);
  await host.locator('[data-bd="undo"]').click(); await idle(); assert.equal((await saved()).openings[own + 2].at, before);
  // Invalid fields never reach the saved building and cannot be exported.
  await setting('width').fill('100'); await setting('width').press('Tab');
  await host.locator('.bd-error').waitFor(); assert.equal((await saved()).width, 300);
  assert.equal(await host.locator('[data-bd="export"]').isDisabled(), true);
  await edit('width', 300); await snap('wall-editor');
  await host.locator('[data-bd-preset="footprint-l"]').click(); await idle();
  assert.equal((await saved()).kind, 'footprint');
  // The preset comes with its own windows and door: two walls are cleared, then a door and a window added to them.
  await host.locator('[data-bd-view="draw"]').click();
  for (const wall of ['edge-3', 'edge-1']) {
    await host.locator('[data-canvas-wall]').selectOption(wall);
    if (!(await host.locator('[data-opening]').count())) continue;
    await host.locator('[data-opening] > rect:not(.bd-drawing-frame, .bd-drawing-trim)').first().click();
    await host.locator('[data-canvas-group="all"]').click();
    await host.locator('[data-canvas-delete]').click(); await idle();
  }
  const had = (await saved()).openings.length;
  await host.locator('[data-canvas-add="door"]').click(); await idle();
  await host.locator('[data-canvas-wall]').selectOption('edge-3');
  await host.locator('[data-canvas-add="window"]').click(); await idle();
  assert.equal((await saved()).openings.length,had + 2);
  await host.locator('[data-canvas-mode="plan"]').click();
  const wide = (await saved()).width;
  const handle = (await host.locator('[data-shape="size"]').boundingBox())!;
  await page.mouse.move(handle.x+handle.width/2,handle.y+handle.height/2); await page.mouse.down();
  await page.mouse.move(handle.x+handle.width/2+25,handle.y+handle.height/2+15,{steps:5}); await page.mouse.up(); await idle();
  assert.ok((await saved()).width>wide);
  await snap('shaped-footprint');
  await setting('buildingName').fill('L-shaped test building');
  await host.locator('[data-bd="save"]').click(); await idle();
  await host.locator('.bd-saved [data-bd-open]').filter({hasText:'L-shaped test building'}).waitFor();
  const kit=unzipSync((await download(host.locator('[data-bd="export"]'))).bytes);
  assert.match(strFromU8(kit['README.txt']),/straight glue seams/);
  assert.ok(Object.keys(kit).filter(n=>n.endsWith('.stl')).length>=8);
  const expected=await saved();
  await host.locator('[data-bd-preset="garage"]').click();await idle();
  await host.locator('.bd-saved [data-bd-open]').filter({hasText:'L-shaped test building'}).click();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('foundry.building')!)?.kind === 'footprint');
  await idle();
  assert.deepEqual((await saved()).openings,expected.openings);
  assert.equal((await saved()).width,expected.width);
  await host.locator('[data-bd-view="model"]').click();await snap('shaped-model');
  await action('mode-planner').click();
  const panel=page.locator('#track-planner');await panel.waitFor();
  await page.waitForFunction(()=>!document.querySelector('#app')!.hasAttribute('data-acting') && !document.querySelector('#track-planner')!.hasAttribute('aria-busy'));
  await panel.locator('[data-pl="new"]').click();
  await page.waitForFunction(()=>!document.querySelector('#track-planner')!.hasAttribute('aria-busy'));
  await panel.locator('[data-pl="shelf-homes"]').click();
  await panel.locator('.pl-homes [data-home]').filter({hasText:'L-shaped test building'}).click();
  await panel.locator('svg.planner-map [data-building]').filter({hasText:'L-shaped test building'}).waitFor();
  assert.match(await panel.locator('.pl-selection').textContent() as string,/L-shaped test building/);
  await panel.locator('[data-pl="solid"]').click();
  await page.waitForFunction(()=>!document.querySelector('#track-planner')!.hasAttribute('aria-busy'));
  await snap('shaped-planner');
  await action('mode-buildings').click(); await idle();
  await host.locator('[data-bd-preset="connected"]').click(); await idle();
  assert.equal((await saved()).kind,'sections');
  await host.locator('[data-bd-section="0"]').click(); await idle();
  await setting('cs-roofType').selectOption('hip'); await idle();
  await edit('cs-pitch',35);
  await host.locator('[data-bd-section-add="right"]').click(); await idle();
  assert.equal((await saved()).sections.length,3);
  await edit('cs-height',180);
  await setting('cs-name').fill('Timing tower'); await setting('cs-name').press('Tab'); await idle();
  await setting('cs-roofType').selectOption('hip'); await idle();
  await host.locator('[data-bd="undo"]').click(); await idle(); assert.equal((await saved()).sections[2].roofType,'flat');
  await host.locator('[data-bd="redo"]').click(); await idle(); assert.equal((await saved()).sections[2].roofType,'hip');
  await host.locator('[data-bd-view="draw"]').click();
  await host.locator('[data-canvas-mode="wall"]').click();
  await host.locator('[data-canvas-wall]').selectOption('right');
  await host.locator('[data-canvas-add="window"]').click(); await idle();
  assert.equal((await saved()).sections[2].openings.length,1);
  await snap('connected-elevation');
  await host.locator('[data-canvas-mode="plan"]').click();
  await host.locator('[data-select-section="0"]').click();
  await idle();
  assert.equal(await setting('cs-name').inputValue(),'Main hall');
  const corner=(await host.locator('[data-shape="size"]').boundingBox())!;
  const initial=(await saved()).sections[0].width;
  await page.mouse.move(corner.x+corner.width/2,corner.y+corner.height/2);await page.mouse.down();
  await page.mouse.move(corner.x+corner.width/2+25,corner.y+corner.height/2+15,{steps:4});await page.mouse.up();await idle();
  assert.ok((await saved()).sections[0].width>initial);
  await host.locator('[data-bd="undo"]').click();await idle();assert.equal((await saved()).sections[0].width,initial);
  await host.locator('[data-bd-section="1"]').click();await idle();
  await edit('cs-offset',40);
  await setting('cs-offset').fill('500');await setting('cs-offset').press('Tab');
  await host.locator('.bd-error').waitFor();assert.equal((await saved()).sections[1].offset,40);
  assert.equal(await host.locator('[data-bd="export"]').isDisabled(),true);
  await edit('cs-offset',40);
  await host.locator('[data-bd-section-remove]').click();await idle();assert.equal((await saved()).sections.length,2);
  await host.locator('[data-bd="undo"]').click();await idle();assert.equal((await saved()).sections.length,3);
  await snap('connected-plan');
  await setting('buildingName').fill('Connected race control');
  await host.locator('[data-bd="save"]').click();await idle();
  await host.locator('.bd-saved [data-bd-open]').filter({hasText:'Connected race control'}).waitFor();
  const connected=await saved(), connectedKit=unzipSync((await download(host.locator('[data-bd="export"]'))).bytes);
  assert.match(strFromU8(connectedKit['README.txt']),/Timing tower/);
  assert.match(strFromU8(connectedKit['README.txt']),/stepped joins/);
  assert.ok(Object.keys(connectedKit).filter(n=>n.endsWith('.stl')).length>10);
  await host.locator('[data-bd-preset="garage"]').click();await idle();
  await host.locator('.bd-saved [data-bd-open]').filter({hasText:'Connected race control'}).click();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('foundry.building')!)?.kind==='sections');await idle();
  assert.deepEqual((await saved()).sections,connected.sections);
  await host.locator('[data-bd-view="model"]').click();await snap('connected-model');
  await action('mode-planner').click();await panel.waitFor();
  await page.waitForFunction(()=>!document.querySelector('#app')!.hasAttribute('data-acting') && !document.querySelector('#track-planner')!.hasAttribute('aria-busy'));
  await panel.locator('[data-pl="plan"]').click();
  await panel.locator('[data-pl="shelf-homes"]').click();
  await panel.locator('.pl-homes [data-home]').filter({hasText:'Connected race control'}).click();
  await panel.locator('svg.planner-map [data-building]').filter({hasText:'Connected race control'}).waitFor();
  assert.match(await panel.locator('.pl-selection').textContent() as string,/3 connected sections/);
  if(await panel.locator('[data-pl="solid"]').getAttribute('aria-pressed')!=='true') await panel.locator('[data-pl="solid"]').click();
  await page.waitForFunction(()=>!document.querySelector('#track-planner')!.hasAttribute('aria-busy'));await snap('connected-planner');
  assert.deepEqual(errors,[]);
  console.log('PASS: connected section attachments, independent roofs and heights, opening edits, plan resizing, undo/redo, invalid overlap protection, branch removal, library reopen, kit export and planner.');
  console.log('PASS: wall editing, repeated rows, gesture undo, redo shortcut, invalid-edit protection, footprint dragging, STL export, library reopen and planner 3D.');
} catch (err) { await snap('failure'); console.error('Page errors:', errors); console.error(await host.locator('.bd-error').textContent().catch(()=>'')); throw err; }
finally { await browser.close(); }
