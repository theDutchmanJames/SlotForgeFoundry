// STL Edit, Fusion-like: a sketch on a face is drawn over the 3D view, which looks straight at the face; its
// profile is pushed into the part with the arrow (pulled up it joins, pushed through the face it cuts), and a
// face is tilted by dragging the arrow on the edge that lifts.
import assert from 'node:assert/strict';
import { encodeSTL, parseSTL } from '../../src/editor.ts';
import type { FileChooser, Locator, Page } from 'playwright-core';
import type { Wasm } from '../../src/types.ts';

interface CheckSketchInPlaceContext {
  wasm: Wasm;
  page: Page;
  action: (k: string) => Locator;
  tab: (k: string) => Locator;
  input: (name: string) => Locator;
  opCount: (count: number) => Promise<unknown>;
  live: (state?: string) => Promise<void>;
  upload: (actionName: string, files: Parameters<FileChooser['setFiles']>[0]) => Promise<void>;
  downloadSelected: () => Promise<{ name: string; bytes: Buffer }>;
  waitText: (selector: string, text: string) => Promise<void>;
  snap: (name: string) => Promise<unknown>;
}

/** Drag a handle by (dx, dy) pixels in small steps, as a hand does. */
async function drag(page: Page, handle: Locator, dx: number, dy: number) {
  const b = (await handle.boundingBox())!;
  const x = b.x + b.width / 2,
    y = b.y + b.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 12 });
  await page.mouse.up();
}

export async function checkSketchInPlace({ wasm, page, action, tab, input, opCount, live, upload, downloadSelected, waitText, snap }: CheckSketchInPlaceContext) {
  const block = wasm.Manifold.cube([40, 30, 12]);
  try {
    await upload('import-context', { name: 'Block.stl', mimeType: 'application/octet-stream', buffer: Buffer.from(encodeSTL(block)) });
  } finally {
    block.delete();
  }
  await waitText('#model-title', 'Block.stl');
  await action('top').click();
  const view = page.locator('#viewport canvas').first(),
    v = (await view.boundingBox())!;
  await view.click({ position: { x: v.width / 2, y: v.height / 2 } });
  await page.locator('#selection-count[data-count="1"]').waitFor();
  await action('new-sketch').click();
  // Over the view, not a window: the 3D view stays, the tools take the tool column.
  const sketch = page.locator('dialog.create-sketch.in-place');
  await sketch.waitFor();
  assert.equal(await sketch.evaluate((d) => d.matches(':modal')), false, 'no window over the app');
  assert.equal(await sketch.locator('[data-sk-plane]').inputValue(), 'face');
  const wrap = (await page.locator('#canvas-wrap').boundingBox())!,
    drawn = (await sketch.locator('.sk-view').boundingBox())!;
  assert.deepEqual([drawn.x, drawn.y, drawn.width, drawn.height].map(Math.round), [wrap.x, wrap.y, wrap.width, wrap.height].map(Math.round), 'the drawing lies over the 3D view');
  assert.ok(await page.evaluate(() => document.body.classList.contains('sketch-in-place')));
  // The view shows through the drawing: the face, grey, under a see-through canvas.
  assert.equal(await sketch.locator('.sk-view').evaluate((el) => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)');
  // A circle, 10 mm across, in the middle of the face: the face outline is 40 × 30 mm, fitted to the canvas.
  await sketch.locator('[data-sk-tool="circle"]').click();
  const canvas = sketch.locator('canvas'),
    c = (await canvas.boundingBox())!;
  const scale = Math.min(c.width / 40, c.height / 30) * 0.78;
  await canvas.click({ position: { x: c.width / 2, y: c.height / 2 } });
  await canvas.click({ position: { x: c.width / 2 + 5 * scale, y: c.height / 2 } });
  // Clicks snap to the grid: the size typed in.
  await sketch.locator('[data-key="diameter"]').fill('10');
  assert.equal(Number(await sketch.locator('[data-key="diameter"]').inputValue()), 10);
  await snap('sketch-in-place');
  await sketch.locator('[data-sk-finish]').click();
  await sketch.waitFor({ state: 'detached' });
  assert.ok(await page.evaluate(() => !document.body.classList.contains('sketch-in-place')));
  // Extruded from the face it was drawn on: it joins the block; the arrow pushed into the face cuts it.
  await tab('extrude').first().click();
  assert.equal(await input('creationResult').inputValue(), 'join');
  await input('extrudeDistance').fill('2');
  await live();
  const arrow = page.locator('[data-face-handle]');
  await arrow.waitFor();
  await drag(page, arrow, 0, 140);
  await page.waitForFunction(() => document.querySelector<HTMLSelectElement>('#settings-form [name="creationResult"]')?.value === 'cut');
  await input('extrudeDistance').fill('4');
  await live();
  const steps = await page.locator('[data-op]').count();
  await action('apply').click();
  await opCount(steps + 1);
  const part = parseSTL(wasm, (await downloadSelected()).bytes);
  try {
    const top = (x: number, y: number) => part.rayCast([x, y, 20], [x, y, -1])[0]?.position[2];
    // The block lies centred on the origin. Over the top, every millimetre: a 4 mm deep pocket of a 10 mm circle (about 79 mm²), the rest stays.
    const heights: number[] = [];
    for (let x = -19.5; x < 20; x++) for (let y = -14.5; y < 15; y++) heights.push(top(x, y)!);
    const pocket = heights.filter((z) => Math.abs(z - 8) < 1e-4).length;
    assert.ok(pocket > 65 && pocket < 95, 'pocket area ' + pocket);
    assert.ok(Math.abs(top(0, 0)! - 8) < 1e-4, 'in the middle of the face, where it was drawn');
    assert.equal(heights.filter((z) => Math.abs(z - 12) < 1e-4).length, heights.length - pocket);
  } finally {
    part.delete();
  }
  // Tilt: the arrow on the far edge lifts it.
  // The top, beside the pocket in its middle.
  await view.click({ position: { x: v.width * 0.44, y: v.height * 0.44 } });
  await page.locator('#selection-count[data-count="1"]').waitFor();
  await tab('tilt').first().click();
  await input('faceAngle').fill('5');
  await live();
  await arrow.waitFor();
  assert.match((await arrow.getAttribute('aria-label')) ?? '', /^Tilt the face/);
  await drag(page, arrow, 0, -60);
  await page.waitForFunction(() => Number(document.querySelector<HTMLInputElement>('#settings-form [name="faceAngle"]')?.value) > 10);
  await drag(page, arrow, 0, 600);
  await page.waitForFunction(() => Number(document.querySelector<HTMLInputElement>('#settings-form [name="faceAngle"]')?.value) < 0);
  await live();
  console.log('✓ A sketch on a face is drawn over the 3D view, its profile pushed into the part with the arrow, and a face tilted by its far edge');
}
