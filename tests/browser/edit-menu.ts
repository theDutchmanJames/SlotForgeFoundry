// Finds the tools of STL Edit the way a person does: section, face or sketch first, then the tool.
import type { Locator, Page } from 'playwright-core';
import { EDIT_SECTIONS, editTool, isShapeCard, sectionOf, toolKeyOf } from '../../src/edit-menus.ts';

const inEditor = (page: Page) => page.locator('#app .workspace[data-mode="editor"]').isVisible();
const settled = (page: Page) => page.locator('#app:not([data-acting])').waitFor();

/** Opens a tool of STL Edit. `card` is the shape to start from when the tool makes a new solid. */
export async function openTool(page: Page, key: string, card = 'box') {
  await settled(page);
  const button = page.locator('#inspector [data-tab="' + key + '"]').first();
  const back = page.locator('#inspector [data-return-tab="select"]').first();
  if (key === 'select') {
    if (await back.isVisible()) await back.click();
    else await page.locator('[data-section="faces"]').click();
    return settled(page);
  }
  if (await button.isVisible()) return button.click();
  if (key === 'primitive') {
    if (!isShapeCard(card)) throw Error('no such shape: ' + card);
    await page.locator('#edit-foot [data-action="add-part"]').click();
    await page.locator('[data-ap-card="' + card + '"]').click();
    await page.locator('[data-ap-put]').click();
    return settled(page);
  }
  const section = sectionOf(key);
  if (section && section !== 'faces') {
    const first = EDIT_SECTIONS.find((s) => s.id === section)!.first;
    await page.locator('[data-section="' + section + '"]').click();
    if (first && editTool(first).tab === key && toolKeyOf(key) === first) return settled(page);
  } else if (await back.isVisible()) await back.click();
  await settled(page);
  await button.click();
  return settled(page);
}
/** The button of a tab or tool. A click on it goes there first when it is not on screen. */
export function tabButton(page: Page, key: string): Locator {
  const found = page.locator('[data-tab="' + key + '"]');
  const click = found.click.bind(found);
  found.click = async (options) => (await settled(page), (await inEditor(page)) ? openTool(page, key) : click(options));
  found.first = () => found;
  return found;
}
/** Opens the fold an element is in. */
export const openFold = async (inside: Locator) => {
  await inside.waitFor({ state: 'attached' }); // a click on the model takes a moment
  const shut = inside.locator('xpath=ancestor::details[not(@open)]/summary');
  if (await shut.count()) await shut.first().click();
};
/** A setting of the right menu; filling it in opens its fold first. */
export function settingInput(page: Page, name: string): Locator {
  const found = page.locator('#settings-form [name="' + name + '"]');
  for (const how of ['fill', 'check', 'uncheck', 'press', 'selectOption'] as const) {
    const plain = (found[how] as (...args: unknown[]) => Promise<unknown>).bind(found);
    Object.assign(found, {
      [how]: async (...args: unknown[]) => {
        await openFold(found);
        return plain(...args);
      },
    });
  }
  return found;
}
/** The tick beside a part, which is there while parts are joined. */
export async function tickPart(page: Page, id: string) {
  await settled(page);
  const tick = page.locator('[data-include-part="' + id + '"]');
  if (!(await tick.isVisible())) await page.locator('[data-section="join"]').click();
  // The section may have ticked it already.
  if ((await tick.getAttribute('aria-pressed')) !== 'true') await tick.click();
}
// Where an action is when it is not on screen.
const ON_ADD_PAGE: Record<string, string> = { 'new-sketch': 'sketch', 'import-outline': 'outline', 'import-art': 'layered', 'add-model': 'stl' };
const IN_DESIGN_MENU = ['new-design', 'import-context', 'rename', 'save-stl-part'];
const IN_FOLD = ['whole-face', 'multi-pick'];
const IN_REPAIR = ['inspect-stl', 'surface-brush', 'separate-shells'];

/** The button of an action. A click on it goes there first when it is not on screen. */
export function menuAction(page: Page, key: string): Locator {
  const found = page.locator('[data-action="' + key + '"]').first();
  const card = ON_ADD_PAGE[key];
  const click = found.click.bind(found);
  if (IN_FOLD.includes(key))
    found.click = async (options) => {
      await openFold(found);
      return click(options);
    };
  if (!card && !IN_DESIGN_MENU.includes(key) && !IN_REPAIR.includes(key)) return found;
  found.click = async (options) => {
    await settled(page); // STL Edit may still be opening
    if (!(await inEditor(page))) return click(options);
    const seen = page.locator('[data-action="' + key + '"]:visible').first();
    if (await seen.isVisible()) return seen.click(options);
    if (card) {
      await page.locator('#edit-foot [data-action="add-part"]').click();
      await page.locator('[data-ap-card="' + card + '"]').click();
      return page.locator('[data-ap-put]').click();
    }
    await page.locator(IN_REPAIR.includes(key) ? '[data-section="repair"]' : '#edit-head [data-action="design-menu"]').click();
    return seen.click(options);
  };
  return found;
}
