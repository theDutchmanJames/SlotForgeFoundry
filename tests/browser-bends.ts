// Fit to this bend in the Track Planner: a curved grandstand and a straight
// wall from the Library bent round a corner of three pieces, and what the
// wall's card shows along a curve. In a fresh offline browser profile.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const executablePath = process.env.SLOT_FORGE_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/chromium'].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, offline: true })).newPage();
page.setDefaultTimeout(60000);
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
const host = page.locator('#buildings-page');
const idleB = async () => {
  try {
    await page.waitForFunction(() => { const h = document.querySelector('#buildings-page'); return h && h.querySelector<HTMLElement>('.bd-message')?.hidden && !h.querySelector<HTMLButtonElement>('[data-bd="save"]')!.disabled; }, null, { timeout: 60000 });
  } catch {
    throw Error('Not idle: ' + (await host.locator('.bd-error').textContent()));
  }
};
const panel = page.locator('#track-planner'),
  cmd = (k: string) => panel.locator('[data-pl="' + k + '"]'),
  field = (k: string) => panel.locator('[data-pl-field="' + k + '"]');
const idle = () => page.waitForFunction(() => !document.querySelector('#track-planner')!.hasAttribute('aria-busy'));
const output = new URL('../test-results/bends/', import.meta.url);
await mkdir(output, { recursive: true });
const shot = (name: string) => panel.screenshot({ path: fileURLToPath(new URL(name + '.png', output)) });
const message = () => panel.locator('.pl-message').textContent() as Promise<string>;
const save = async (preset: string, name: string) => {
  await host.locator('[data-bd-preset="' + preset + '"]').click();
  await idleB();
  await host.locator('[name="buildingName"]').fill(name);
  await host.locator('[data-bd="save"]').click();
  await idleB();
};
const place = async (name: string, x: number, y: number, facing: number) => {
  await panel.locator('.pl-homes [data-home]').filter({ hasText: name }).click();
  await idle();
  for (const [k, v] of [['homeX', x], ['homeY', y], ['homeA', facing]] as const) await field(k).fill(String(v));
  await cmd('b-place').click();
  await idle();
};
try {
  await page.goto(new URL('../dist/index.html?ui-test#track', import.meta.url).href);
  await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('aria-busy') === 'false');
  await page.locator('[data-action="mode-buildings"]').first().click();
  await idleB();
  // The wall's card shows what its run needs: a radius and an angle along a curve, a length on a straight.
  await save('wall-bend', 'Bend wall');
  const row = (k: string) => host.locator('[name="rk-freewall-' + k + '"]');
  assert.deepEqual([await row('radius').isVisible(), await row('angle').isVisible(), await row('length').isVisible(), await row('side').isVisible()], [true, true, false, false]);
  await host.screenshot({ path: fileURLToPath(new URL('card.png', output)) });
  await row('plan').selectOption('straight');
  await idleB();
  assert.deepEqual([await row('radius').isVisible(), await row('length').isVisible(), await row('side').isVisible()], [false, true, false]);
  await save('wall-concrete', 'Straight wall');
  await save('stand-curved', 'Bend stand');
  await save('stand-raised', 'Raised stand');
  assert.doesNotMatch(await host.locator('.bd-col').textContent() as string, /NaN/);
  // A straight and a bend of three corners to the left.
  await page.locator('[data-action="mode-planner"]').first().click();
  await panel.waitFor();
  await cmd('new').click();
  await idle();
  await field('pack').selectOption({ label: 'SlotForge Basic' });
  for (const name of [/^Full straight/, /^R3 corner/, /^R3 corner/, /^R3 corner/]) {
    await panel.getByRole('button', { name }).first().click();
    await idle();
  }
  const home = panel.locator('.pl-home-bend');
  // The corners turn about (200, ±700) with their middle line at 700: which way is read from the plan.
  const up = await page.evaluate(() => { const b = (document.querySelector('#track-planner svg.planner-map') as SVGSVGElement).viewBox.baseVal; return b.y + b.height / 2; });
  const way = up < 0 ? 1 : -1; // the plan draws y upwards
  const at = (r: number, deg: number) => [200 + r * Math.sin((deg * Math.PI) / 180), way * (700 - r * Math.cos((deg * Math.PI) / 180))] as const;
  // Outside the bend its front faces the centre, inside it away from it.
  const facing = (deg: number, outside: boolean) => (way > 0 ? deg : -deg) + ((way > 0) === outside ? 180 : 0);
  await place('Bend stand', ...at(960, 45), facing(45, true));
  await cmd('b-bend').click();
  await idle();
  assert.match(await message(), /Fitted to the bend: .* 90°, all of it/);
  assert.match(await panel.locator('.pl-home-place summary').textContent() as string, /Clear of the track/);
  assert.match(await home.locator('summary').textContent() as string, /Curved, 90°/);
  // Left lying on the track, a wall is put beside its nearest edge.
  await place('Bend wall', ...at(630, 20), facing(20, false));
  assert.match(await panel.locator('.pl-home-place summary').textContent() as string, /On the track/);
  await field('bendAngle').fill('25');
  await cmd('b-bend').click();
  await idle();
  assert.match(await message(), /25° of it/);
  assert.match(await panel.locator('.pl-home-place summary').textContent() as string, /Clear of the track/);
  await cmd('remove').click();
  await idle();
  // A straight wall inside the bend, over 40 degrees of it.
  await place('Straight wall', ...at(550, 45), facing(45, false));
  assert.match(await home.locator('summary').textContent() as string, /Straight/);
  await field('bendAngle').fill('40');
  await cmd('b-bend').click();
  await idle();
  assert.match(await message(), /40° of it/);
  assert.match(await panel.locator('.pl-home-place summary').textContent() as string, /Clear of the track/);
  await shot('plan');
  await cmd('solid').click();
  await idle();
  await page.waitForTimeout(500);
  await shot('solid');
  await cmd('plan').click();
  await idle();
  // One Undo takes it back to straight.
  await cmd('undo').click();
  await idle();
  await panel.locator('svg.planner-map [data-building]').last().click();
  assert.match(await home.locator('summary').textContent() as string, /Straight/);
  // A stand with a staircase stays as it is, and says why.
  await place('Raised stand', ...at(960, 45), facing(45, true));
  await cmd('b-bend').click();
  await page.waitForFunction(() => /straight grandstand/.test(document.querySelector('#track-planner')!.textContent!));
  assert.doesNotMatch(await panel.textContent() as string, /NaN/);
  assert.deepEqual(errors, []);
  console.log('PASS: a wall and a grandstand fitted to the bend beside them, outside and inside, all of it or a part, and taken back with one Undo.');
} catch (e) {
  await page.screenshot({ path: fileURLToPath(new URL('failed.png', output)) });
  throw e;
} finally {
  await browser.close();
}
