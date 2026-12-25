// The Buildings page for a browser test, used as a person uses it: a setting is
// reached through its section button, a standard building through Browse
// buildings, a choice drawn as buttons by its button. Everything else is the
// page's own locator.
import type { Locator, Page } from 'playwright-core';

type Reads = 'evaluate' | 'evaluateAll';
/** Playwright's locator; what a test reads from an element is loosely typed, as it is in the tests. */
export type Host = Omit<Locator, Reads | 'locator' | 'filter' | 'first' | 'last' | 'nth'> & {
  evaluate(fn: (el: any, arg?: any) => any, arg?: any): Promise<any>;
  evaluateAll(fn: (els: any[], arg?: any) => any, arg?: any): Promise<any>;
  locator(selector: string): Host;
  filter(options: Parameters<Locator['filter']>[0]): Host;
  first(): Host;
  last(): Host;
  nth(n: number): Host;
};

const ACTS = new Set(['click', 'dblclick', 'fill', 'check', 'uncheck', 'setChecked', 'selectOption', 'press', 'focus', 'hover', 'screenshot', 'isVisible', 'isHidden', 'innerText', 'waitFor', 'scrollIntoViewIfNeeded']);

/** The page's parts as text, one a line: those that share a line in the list by each their own name. */
export const partsText = (page: Page) =>
  page.locator('#buildings-page .bd-parts [data-bd-part]').evaluateAll((l: HTMLElement[]) => l.map((b) => (b.title || b.querySelector('b')!.textContent) + '\n' + b.querySelector('small:last-child')!.textContent).join('\n'));

/** Open Browse buildings, on All buildings or My buildings, with nothing filtered. */
export async function browse(page: Page, mine = false) {
  if (!(await page.locator('.bd-browse').isVisible())) await page.locator('#buildings-page .pack-add[data-bd-browse]').click();
  await page.locator('.bd-browse [data-bw-group="' + (mine ? 'mine' : 'all') + '"]').click();
}

export function buildingsPage(page: Page): Host {
  // The section of an element, and the folds round it, opened; nothing where it already shows.
  const reach = async (at: Locator) => {
    if (!(await at.count())) return;
    await at.first().evaluate((el: Element) => {
      const box = el.closest<HTMLElement>('.bd-elsewhere');
      if (box && !box.closest('.bd-empty')) document.querySelector<HTMLElement>(`[data-bd-go="${box.dataset.bdTab}"]`)!.click();
      for (let d = el.parentElement?.closest('details'); d; d = d.parentElement?.closest('details')) if (!d.open && !(el.tagName === 'SUMMARY' && el.parentElement === d)) d.open = true;
    });
  };
  const wrap = (at: Locator, path: string): Host =>
    new Proxy(at, {
      get(target, key: string) {
        if (key === 'locator')
          return (selector: string) => {
            // A part shares its line with those like it.
            const own = selector.replace(/^\.bd-saved /, '').replace(/\[data-bd-part="([^"]+)"\]/g, '[data-bd-ids~="$1"]');
            return wrap(target.locator(own), selector);
          };
        if (['filter', 'first', 'last', 'nth'].includes(key)) return (...a: unknown[]) => wrap((target as any)[key](...a), path);
        const value = (target as any)[key];
        if (typeof value !== 'function') return value;
        if ((key === 'innerText' || key === 'textContent') && /^\.bd-(col|parts)$/.test(path)) return () => partsText(page);
        // The buildings saved, by name.
        if (key === 'textContent' && path === '.bd-saved')
          return async () => {
            await browse(page, true);
            const text = await page.locator('.bw-cards').textContent();
            await page.locator('[data-bw-close]').click();
            return text;
          };
        // Every part, those that share a line each counted.
        if (key === 'count' && /^(\.bd-parts )?\[data-bd-part\]$/.test(path)) return () => target.evaluateAll((l: HTMLElement[]) => l.reduce((n, b) => n + b.dataset.bdIds!.split(' ').length, 0));
        if (!ACTS.has(key)) return value.bind(target);
        return async (...a: any[]) => {
          const preset = /\[data-bd-preset="[^"]+"\]/.test(path),
            saved = /\[data-bd-open(=|\])/.test(path);
          if ((preset || saved) && ['click', 'waitFor', 'isVisible'].includes(key)) {
            await browse(page, saved);
            if (key !== 'click') {
              const seen = await (target as any)[key](...a);
              await page.locator('[data-bw-close]').click();
              return seen;
            }
            await target.click(...a);
            return page.locator('[data-bd-open-chosen]').click();
          }
          // A wall or a storey is chosen over the settings of the walls, and of the doors and windows.
          if (/^\[data-bd-(wall=|storey=|fp-storey=|add-storey|fp-add-storey)/.test(path) && key === 'click' && !(await target.isVisible())) await page.locator('[data-bd-go="' + (/wall/.test(path) ? 'open' : 'size') + '"]').click();
          if (!['hidden', 'detached'].includes(a[0]?.state)) await reach(target);
          if ((key === 'isVisible' || key === 'isHidden') && (await target.count()) && (await target.first().evaluate((el: Element) => !!el.closest('.picked')))) {
            const seen = await target.first().evaluate((el: Element) => !!el.closest('.picked')!.nextElementSibling?.getClientRects().length);
            return key === 'isVisible' ? seen : !seen;
          }
          // A list drawn as buttons: its own select stays in the page, unseen.
          if (key === 'selectOption' && typeof a[0] === 'string' && (await target.evaluate((el: Element) => !!el.closest('.picked, .bd-twin, [data-bd-card="surface"] .bd-own')))) {
            const twin = await target.evaluate((el: HTMLSelectElement, v: string) => {
              // One wall's own material: the wall chosen on top, then its picture.
              const own = el.closest('[data-bd-card="surface"] .bd-own') && /-wall-(\w+)$/.exec(el.name);
              if (own) document.querySelector<HTMLElement>('[data-bd-wall="' + own[1] + '"]')!.click();
              if (own || el.closest('.bd-twin')) {
                document.querySelector<HTMLElement>('[data-bd-wall-texture="' + v + '"]')!.click();
                return true;
              }
              const button = [...(el.closest('.picked')?.nextElementSibling?.querySelectorAll('button') ?? [])].find((b) => b.dataset.pick === v || b.dataset.value === v);
              if (!button || button.closest('[hidden]')) return false;
              button.click();
              return true;
            }, a[0]);
            if (twin) return [a[0]];
          }
          return (target as any)[key](...a);
        };
      },
    }) as unknown as Host;
  return wrap(page.locator('#buildings-page'), '');
}
