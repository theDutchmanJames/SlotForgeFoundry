// STL Edit → Layered drawing to 3D, live in the shipped page: an SVG sign lies flat in the view as a sketch,
// its plate is pulled up with the arrow, the rest raised on it, and Finish leaves the part; on a sheet of two
// boards one is taken on its own.
import assert from 'node:assert/strict';
import type { FileChooser, Locator, Page } from 'playwright-core';

interface CheckArtImportContext {
  page: Page;
  action: (k: string) => Locator;
  upload: (actionName: string, files: Parameters<FileChooser['setFiles']>[0]) => Promise<void>;
  snap: (name: string) => Promise<unknown>;
}

const SIGN = `<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="40mm" viewBox="0 0 100 40">
<g id="Plate"><rect x="0" y="0" width="100" height="40" rx="4"/></g>
<g id="Art"><path id="logo" d="M8 8h16v24h-16zM12 12h8v16h-8z" fill-rule="evenodd"/>
<text x="34" y="28" font-family="No Such Font Here" font-size="18" font-weight="bold">LAP</text>
<text x="70" y="28" font-family="No Such Font Here" font-size="8">2:41</text>
<text x="34" y="36" font-family="No Such Font Here" font-size="0.25">${'W'.repeat(300)}</text></g></svg>`;
// A sheet of two boards, the lower one longer: one is taken on its own.
const SHEET = `<svg xmlns="http://www.w3.org/2000/svg" width="200mm" height="100mm" viewBox="0 0 200 100">
<g id="Plates"><rect x="0" y="0" width="100" height="30"/><rect x="0" y="50" width="150" height="30"/></g>
<g id="Art"><rect x="10" y="10" width="20" height="10"/><rect x="10" y="60" width="20" height="10"/><rect x="40" y="60" width="20" height="10"/></g></svg>`;

const size = (page: Page) => page.locator('#selected-size').textContent().then((t) => (t ?? '').replace(/\s+/g, ' ').trim());
async function waitForDesign(page: Page, name: string, dims: string) {
  await page.waitForFunction(() => !document.querySelector('#art-studio'));
  await page.waitForFunction((n) => document.querySelector('#project-name')?.textContent === n, name, { timeout: 120000 });
  await page.waitForFunction((d) => (document.querySelector('#selected-size')?.textContent ?? '').replace(/\s+/g, ' ').trim() === d, dims, { timeout: 60000 }).catch(() => {});
  assert.equal(await size(page), dims);
}

export async function checkArtImport({ page, action, upload, snap }: CheckArtImportContext) {
  await action('mode-editor').click();
  await upload('import-art', { name: 'Lap sign.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(SIGN) });
  const studio = page.locator('#art-studio');
  await studio.waitFor();
  assert.match((await studio.locator('.as-head p').textContent()) as string, /Lap sign\.svg · 100\.0 × 40\.0 mm/);
  // One note for the font, not one per text; a line too long for one canvas still gets its letters.
  const warns = await studio.locator('.hint.warn').allTextContents();
  assert.equal(warns.filter((w) => /No Such Font Here is not installed/.test(w)).length, 1, warns.join(' | '));
  assert.match(warns.join(' '), /its 3 texts are drawn in Foundry’s own font/);
  assert.ok(!warns.some((w) => /No letters could be drawn/.test(w)), warns.join(' | '));
  // Everything starts flat, the sketch: nothing to finish yet.
  const chips = studio.locator('.as-item');
  assert.equal(await chips.count(), 5, 'every shape listed');
  assert.deepEqual(await chips.evaluateAll((list) => list.map((b) => (b as HTMLElement).dataset.role)), ['flat', 'flat', 'flat', 'flat', 'flat']);
  assert.equal(await studio.locator('[data-as-finish]').isDisabled(), true);
  // The plate, chosen and pulled up with the arrow in the view: it becomes the plate.
  await chips.filter({ hasText: /^Rectangle/ }).click();
  const arrow = page.locator('.art-arrow');
  await arrow.waitFor();
  // The arrow is put on the chosen shape over the next frames: its place once it has stopped moving.
  let box = (await arrow.boundingBox())!;
  for (let settled = 0; settled < 3; ) {
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    const next = (await arrow.boundingBox())!;
    settled = next.x === box.x && next.y === box.y ? settled + 1 : 0;
    box = next;
  }
  await page.mouse.move(box.x + box.width / 2, box.y + box.height - 6);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height - 26, { steps: 4 });
  await page.mouse.up();
  await page.waitForFunction(() => document.querySelector<HTMLElement>('#art-studio .as-item')?.dataset.role === 'base');
  assert.ok(Number(await studio.locator('[data-as-height]').inputValue()) > 0.5, 'pulled up into a plate');
  // A millimetre, typed; then what lies on it raised.
  await studio.locator('[data-as-height]').fill('1');
  await studio.locator('[data-as-height]').dispatchEvent('change');
  await studio.locator('[data-as-suggest]').click();
  await page.waitForFunction(() => [...document.querySelectorAll<HTMLElement>('#art-studio .as-item')].slice(1).every((b) => b.dataset.role === 'raised'));
  assert.match((await studio.locator('[data-as-size]').textContent()) as string, /^100\.0 × 40\.0 × 2\.0 mm$/);
  // A cut's depth typed with a minus, as the arrow shows it, is taken: 5 mm down, through the 1 mm plate.
  await chips.nth(1).click();
  await studio.locator('[data-as-role="cut"]').click();
  await studio.locator('[data-as-height]').fill('-5');
  await studio.locator('[data-as-height]').dispatchEvent('change');
  await page.waitForFunction(() => document.querySelector<HTMLInputElement>('#art-studio [data-as-height]')?.value === '5');
  assert.match((await studio.locator('.as-chosen > .as-hint').textContent()) as string, /goes through the 1 mm plate: a hole/);
  // Its shaping: cut from below, sides leaning in, a chamfered rim; one too big for its depth is said and undone.
  await studio.locator('[data-as-from="below"]').click();
  assert.equal(await studio.locator('[data-as-from="below"]').getAttribute('aria-pressed'), 'true');
  await studio.locator('[data-as-slope]').fill('30');
  await studio.locator('[data-as-slope]').dispatchEvent('change');
  await studio.locator('[data-as-edge="chamfer"]').click();
  assert.equal(await studio.locator('[data-as-edge="chamfer"]').getAttribute('aria-pressed'), 'true');
  await studio.locator('[data-as-edge-size]').fill('9');
  await studio.locator('[data-as-edge-size]').dispatchEvent('change');
  assert.match((await studio.locator('[data-as-error]').textContent()) as string, /does not fit a shape 5 mm high/);
  assert.equal(await studio.locator('[data-as-edge-size]').inputValue(), '0.5', 'the edge kept as it was');
  await studio.locator('[data-as-edge="none"]').click();
  await studio.locator('[data-as-from="top"]').click();
  // A height out of range is said, not passed over.
  await studio.locator('[data-as-height]').fill('-80');
  await studio.locator('[data-as-height]').dispatchEvent('change');
  assert.match((await studio.locator('[data-as-error]').textContent()) as string, /depth must be between 0\.2 and 50 mm/);
  // Back to raised, a millimetre above the plate.
  await studio.locator('[data-as-role="raised"]').click();
  await studio.locator('[data-as-height]').fill('1');
  await studio.locator('[data-as-height]').dispatchEvent('change');
  await page.waitForFunction(() => document.querySelectorAll<HTMLElement>('#art-studio .as-item')[1]?.dataset.role === 'raised');
  await snap('art-import');
  await studio.locator('[data-as-finish]').click();
  await waitForDesign(page, 'Lap sign', '100 × 40 × 2 mm');
  // A sheet of two boards: the lower one alone, a plate with what lies on it raised; the other stays sketch and goes.
  await upload('import-art', { name: 'Sheet.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(SHEET) });
  await studio.waitFor();
  await studio.locator('.as-layer').first().locator('.as-item').nth(1).click();
  await studio.locator('[data-as-suggest]').click();
  await page.waitForFunction(() => /^150\.0 × 30\.0 × 2\.0 mm$/.test(document.querySelector('#art-studio [data-as-size]')?.textContent ?? ''));
  assert.equal(await studio.locator('.as-item[data-role="flat"]').count(), 2, 'the other plate and its shape stay flat');
  await studio.locator('[data-as-finish]').click();
  await waitForDesign(page, 'Sheet', '150 × 30 × 2 mm');
  // Cancel leaves the design as it was.
  await upload('import-art', { name: 'Sheet.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(SHEET) });
  await studio.waitFor();
  await studio.locator('[data-as-cancel]').click();
  await page.waitForFunction(() => !document.querySelector('#art-studio') && !document.querySelector('.art-arrow') && !document.body.classList.contains('art-studio-on'));
  assert.equal(await page.locator('#project-name').textContent(), 'Sheet');
  assert.equal(await size(page), '150 × 30 × 2 mm');
  console.log('Layered drawing to 3D: an SVG sign shaped live, its plate pulled up and the rest raised; one board of a sheet taken; Cancel leaves the design');
}
