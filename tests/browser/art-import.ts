// STL Edit → Layered drawing to 3D, in the shipped page: an SVG sign with a plate, a raised logo and a text
// in a font this computer does not have, extruded into a 1 mm plate with 1 mm raised on top.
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
<text x="34" y="28" font-family="No Such Font Here" font-size="18" font-weight="bold">LAP</text></g></svg>`;

export async function checkArtImport({ page, action, upload, snap }: CheckArtImportContext) {
  await action('mode-editor').click();
  await upload('import-art', { name: 'Lap sign.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(SIGN) });
  const dialog = page.locator('#art-import');
  await dialog.waitFor();
  assert.match((await dialog.locator('.ai-summary').textContent()) as string, /Lap sign\.svg · 3 items on 2 layers · 100\.0 × 40\.0 mm/);
  assert.match((await dialog.textContent()) as string, /No Such Font Here is not installed/, 'says the text is drawn in Foundry’s own font');
  // The plate holds the rest: the base; the logo and the text stand raised.
  const role = (label: RegExp) => dialog.locator('.ai-item', { hasText: label }).locator('select');
  assert.equal(await role(/^Rectangle/).inputValue(), 'base');
  assert.equal(await role(/logo/).inputValue(), 'raised');
  assert.equal(await role(/"LAP"/).inputValue(), 'raised');
  assert.equal(await dialog.locator('[data-ai-shape]').count(), 3, 'every item on the plan');
  await snap('art-import');
  await dialog.locator('[data-ai-create]').click();
  await page.waitForFunction(() => !document.querySelector<HTMLDialogElement>('#dialog')!.open);
  await page.waitForFunction(() => /×/.test(document.querySelector('#selected-size')?.textContent ?? ''));
  assert.equal(await page.locator('#project-name').textContent(), 'Lap sign');
  assert.equal(((await page.locator('#selected-size').textContent()) as string).replace(/\s+/g, ' '), '100 × 40 × 2 mm', 'a 1 mm plate with 1 mm raised on it');
  console.log('Layered drawing to 3D: an SVG sign with a logo and a substituted font, 1 mm plate and 1 mm raised');
}
