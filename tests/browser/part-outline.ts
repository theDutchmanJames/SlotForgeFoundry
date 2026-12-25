import type { Locator } from 'playwright-core';

export async function selectTrackPart(part: Locator) {
  await part.waitFor({ state: 'attached' });
  // A pack piece keeps its parts folded away under the pieces of the pack.
  const box = part.page().locator('#parts-box');
  if (!(await box.evaluate((el: HTMLDetailsElement) => el.open))) await box.locator(':scope > summary').click();
  const group = part.locator('xpath=ancestor::*[@data-part-group]');
  const toggle = group.locator('[data-toggle-part-group]');
  if ((await toggle.getAttribute('aria-expanded')) === 'false')
    await toggle.click();
  await part.click();
}
