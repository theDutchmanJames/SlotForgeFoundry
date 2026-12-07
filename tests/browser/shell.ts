// STL Edit → Hollow out, as a CAD shell: two faces left open (the top and an end, Shift-clicked), the walls
// outside the part ending flush with the open faces, and a closed hollow, sealed inside.
import assert from 'node:assert/strict';
import { encodeSTL, parseSTL } from '../../src/editor.ts';
import type { FileChooser, Locator, Page } from 'playwright-core';
import type { Manifold, Wasm } from '../../src/types.ts';

interface CheckShellContext {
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

export async function checkShell({ wasm, page, action, tab, input, opCount, live, upload, downloadSelected, waitText, snap }: CheckShellContext) {
  const block = wasm.Manifold.cube([40, 30, 12]);
  try {
    await upload('import-context', { name: 'Shell block.stl', mimeType: 'application/octet-stream', buffer: Buffer.from(encodeSTL(block)) });
  } finally {
    block.delete();
  }
  await waitText('#model-title', 'Shell block.stl');
  const view = page.locator('#viewport canvas').first(),
    v = (await view.boundingBox())!;
  const middle = { position: { x: v.width / 2, y: v.height / 2 } };
  await action('top').click();
  await view.click(middle);
  await page.locator('#selection-count[data-count="1"]').waitFor();
  await tab('hollow').first().click();
  await input('wallThickness').fill('2');
  await live();
  assert.equal(await input('shellDirection').inputValue(), 'inside');
  assert.equal(await input('shellOpen').inputValue(), 'faces');
  assert.ok(await page.locator('.shell-hint-faces').isVisible());
  assert.ok(await page.locator('.shell-hint-closed').isHidden());
  const arrow = page.locator('[data-face-handle]');
  assert.match((await arrow.getAttribute('aria-label')) ?? '', /^Set the wall thickness/);
  // The +x end too, Shift-clicked from the right.
  await action('right').click();
  await view.click({ ...middle, modifiers: ['Shift'] });
  await page.locator('#selection-count[data-count="2"]').waitFor();
  await live();
  // The walls outside: the part keeps its size inside them.
  await input('shellDirection').selectOption('outside');
  await live();
  await snap('shell');
  const steps = await page.locator('[data-op]').count();
  await action('apply').click();
  await opCount(steps + 1);
  const hits = (m: Manifold, a: [number, number, number], b: [number, number, number], k: number) => m.rayCast(a, b).map((h) => Math.round(h.position[k] * 1000) / 1000);
  const open = parseSTL(wasm, (await downloadSelected()).bytes);
  try {
    const b = open.boundingBox();
    // Exported centred and on the plate: 40 × 30 × 12 inside, 2 mm walls outside on the far end, the sides
    // and the floor, none over the open top and end.
    assert.deepEqual([b.min, b.max].map((p) => p.map((x) => Math.round(x * 1000) / 1000)), [[-21, -17, 0], [21, 17, 14]], 'flush with the open top and end');
    assert.deepEqual(hits(open, [0, 0, 20], [0, 0, -10], 2), [2, 0], 'open at the top: the floor');
    assert.deepEqual(hits(open, [30, 0, 8], [-30, 0, 8], 0), [-19, -21], 'open at the +x end: the far wall');
  } finally {
    open.delete();
  }
  // A closed hollow of the same block, walls inside: no way in, 2 mm all round.
  await page.locator('[data-op]').last().click();
  await input('shellDirection').selectOption('inside');
  await input('shellOpen').selectOption('closed');
  assert.ok(await page.locator('.shell-hint-closed').isVisible());
  assert.ok(await page.locator('.shell-hint-faces').isHidden());
  await live();
  await action('apply').click();
  await page.waitForFunction(() => /Hollow inside/.test([...document.querySelectorAll('[data-op]')].at(-1)?.textContent ?? ''));
  const closed = parseSTL(wasm, (await downloadSelected()).bytes);
  try {
    assert.deepEqual(hits(closed, [0, 0, 20], [0, 0, -10], 2), [12, 10, 2, 0], 'lid, cavity, floor');
    assert.deepEqual(hits(closed, [30, 0, 6], [-30, 0, 6], 0), [20, 18, -18, -20]);
  } finally {
    closed.delete();
  }
  console.log('✓ Hollow out as a shell: two faces Shift-clicked open, the walls outside flush with them, and a closed hollow sealed inside');
}
