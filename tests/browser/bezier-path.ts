import assert from 'node:assert/strict';
import { newProject } from '../../src/project.ts';
import { openPackCreator } from './track-pack-creator.ts';
import type { Locator, Page } from 'playwright-core';

/** A downloaded file: its suggested name and its bytes. */
interface Download {
  name: string;
  bytes: Buffer;
}
interface CheckBezierPathContext {
  page: Page;
  action: (k: string) => Locator;
  openProject: (buffer: Buffer, name: string) => Promise<void>;
  download: (trigger: Locator) => Promise<Download>;
  snap: (name: string) => Promise<unknown>;
  tab: (k: string) => Locator;
}

// A whole track drawn as a Bezier path: an oval to start from, points
// dragged, added, removed, typed and inserted; saved to a pack, reopened,
// and placed in the Track Planner as a closed layout.
export async function checkBezierPath({ page, action, openProject, download, snap, tab }: CheckBezierPathContext) {
  const project = newProject();
  Object.assign(project.track.params, { kind: 'straight', width: 60, lanes: 2, laneSpacing: 25, borderSide: 'none' });
  await openProject(Buffer.from(JSON.stringify(project)), 'bezier-road.slotfab');
  const pack = 'Bezier path test';
  const creator = await openPackCreator(page, action, pack, {
    packWidth: 60,
    packLanes: 2,
    packLaneSpacing: 25,
    packR1: 150,
    packAngle: 30,
  });
  await creator.getByRole('button', { name: 'Bezier path' }).click();
  await creator.locator('[data-pc-apply]').click();
  const dialog = page.locator('dialog.custom-track-editor');
  const field = (name: string) => dialog.locator('[name="' + name + '"]');
  const values = (...names: string[]) => Promise.all(names.map((name) => field(name).inputValue()));
  const nodes = dialog.locator('[data-ct-handles] rect[data-ct-node]');
  const readout = dialog.locator('[data-ct-readout]');
  assert.equal(await dialog.locator('[data-ct-shape]').inputValue(), 'bezier');
  // Its own controls, with the loop and crossing ones it shares with a path through points.
  assert.equal(await field('ctRadius').isVisible(), false);
  assert.equal(await dialog.locator('[data-ct-preset]').isVisible(), false);
  for (const shown of [dialog.locator('[data-ct-closed]'), dialog.locator('[data-ct-crossing-mode]'), field('ctBAngle'), field('ctPreferred')])
    assert.equal(await shown.isVisible(), true);
  assert.equal(await nodes.count(), 2);
  assert.equal(await field('ctPreferred').inputValue(), '167.5');
  // An oval whose inside lane keeps to the pack's tightest slot: 167.5 mm.
  await dialog.getByRole('button', { name: 'Start from an oval' }).click();
  assert.equal(await nodes.count(), 4);
  assert.equal(await dialog.locator('[data-ct-closed]').isChecked(), true);
  const inside = Number(/ \/ ([\d.,]+) mm\./.exec(await readout.innerText())![1].replace(',', ''));
  assert.ok(inside >= 167.5 && inside < 185, String(inside));
  assert.equal(await dialog.locator('.ct-tight').count(), 0);
  assert.equal(await dialog.locator('.ct-road').count(), 2, 'a loop is two decks');
  async function at(x: number, y: number) {
    return dialog.locator('[data-ct-world]').evaluate(
      (node: SVGGraphicsElement, [x, y]) => {
        const point = new DOMPoint(x, y).matrixTransform(node.getScreenCTM()!);
        return { x: point.x, y: point.y };
      },
      [x, y],
    );
  }
  async function drag(from: [number, number], to: [number, number]) {
    const [a, b] = [await at(...from), await at(...to)];
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 5 });
    await page.mouse.up();
  }
  // Drag the right-hand point out: it moves, and keeps its direction.
  await drag([720, 0], [780, 0]);
  assert.deepEqual(await values('ctBX', 'ctBY', 'ctBAngle'), ['780', '0', '90']);
  // Drag its handle after it: the point turns, the handle before keeps its length.
  const [, before] = await values('ctBAngle', 'ctBBefore');
  await drag([780, 198.828], [760, 260]);
  const [angle, still, length] = await values('ctBAngle', 'ctBBefore', 'ctBAfter');
  assert.equal(still, before);
  assert.ok(Number(angle) > 90 && Number(angle) < 110, angle);
  assert.ok(Math.abs(Number(length) - Math.hypot(20, 260)) < 1);
  // A click on the grid adds a point after the selected one, which Delete takes away again.
  const clicked = await at(500, 250);
  await page.mouse.click(clicked.x, clicked.y);
  assert.equal(await nodes.count(), 5);
  assert.equal(await dialog.locator('[data-ct-bpoint]').inputValue(), '2');
  assert.equal(await page.evaluate(() => (document.activeElement as HTMLElement).dataset.ctNode), '2');
  await page.keyboard.press('Delete');
  assert.equal(await nodes.count(), 4);
  // Typed: the point back where it was, and its handle.
  await dialog.locator('[data-ct-bpoint]').selectOption('1');
  await field('ctBX').fill('720');
  await field('ctBAngle').fill('90');
  await field('ctBAfter').fill('198.828');
  // Insert a point halfway along the curve after the first.
  await dialog.locator('[data-ct-bpoint]').selectOption('0');
  await dialog.getByRole('button', { name: 'Insert after' }).click();
  assert.equal(await nodes.count(), 5);
  assert.equal(await dialog.locator('[data-ct-bpoint]').inputValue(), '1');
  assert.equal(await dialog.locator('.ct-error').count(), 0);
  await dialog.locator('[data-custom="fit"]').click();
  await dialog.locator('[data-ct-name]').fill('Briefcase loop');
  await snap('bezier-path-drawing');
  await dialog.getByRole('button', { name: 'Add to pack' }).click();
  await dialog.waitFor({ state: 'detached' });
  const saved = JSON.parse((await download(action('save'))).bytes as unknown as string).track;
  assert.equal(saved.custom.shape, 'bezier');
  assert.equal(saved.custom.closed, true);
  assert.equal(saved.custom.nodes.length, 5);
  // Inserting before it split the curve to it in half, and its handle before with it.
  assert.deepEqual(saved.custom.nodes[2], { at: [720, 0], angle: 90, before: Number(before) / 2, after: 198.828 });
  // Edit drawn path reopens it as a Bezier path, with its points.
  await tab('geometry').click();
  await action('edit-custom').click();
  assert.equal(await dialog.locator('[data-ct-shape]').inputValue(), 'bezier');
  assert.equal(await nodes.count(), 5);
  assert.equal(await dialog.locator('[data-ct-closed]').isChecked(), true);
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await dialog.waitFor({ state: 'detached' });
  // In the Track Planner it is a closed layout on its own.
  const panel = page.locator('#track-planner');
  const idle = () => page.waitForFunction(() => !document.querySelector('#track-planner')!.hasAttribute('aria-busy'));
  const command = (key: string) => panel.locator('[data-pl="' + key + '"]');
  // A pack from the menu at the top of the list.
  const cmdPack = async (name: string) => {
    await panel.locator('[data-pl="pack-menu"]').click();
    await panel.locator('[data-pl-pack]').filter({ has: page.getByText(name, { exact: true }) }).click();
  };
  await action('mode-planner').click();
  await panel.waitFor();
  await command('new').click();
  await idle();
  await cmdPack(pack);
  await page.waitForFunction(() => document.querySelectorAll('.pl-card').length === 1);
  await panel.getByRole('button', { name: /^Briefcase loop/ }).click();
  await idle();
  assert.match(await panel.locator('.pl-stats').textContent() as string, /Closed layout/);
  await command('new').click();
  await idle();
  await action('mode-track').click();
  console.log('✓ Bezier path: an oval to start from, points dragged, added, removed, typed and inserted; saved to a pack, reopened, and a closed layout in the Track Planner');
}
