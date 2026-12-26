// The Under construction card of the Buildings page: its fields, what they say,
// and which of them count. The setting itself is in geometry/half-built.ts.
import { validateBuilding } from './geometry/building.ts';
import { UNFINISHED_DEFAULTS, UNFINISHED_EDGES, UNFINISHED_ROOFS, type Unfinished } from './geometry/half-built.ts';

const SIDES = ['front', 'back', 'left', 'right'] as const;
type Field = (name: string, label: string, value: unknown, range: readonly unknown[], unit?: string, extra?: string) => string;
// any: a building as the page has it, and the elements of its form by name.
type Any = any;
const list = (name: string, label: string, choices: readonly (readonly string[])[], extra = '') => `<label class="bd-row field"${extra}><span>${label}</span><select name="${name}">${choices.map(([id, text]) => `<option value="${id}">${text}</option>`).join('')}</select></label>`;

export const siteCard = (field: Field) => `<section class="bd-box" data-bd-tab="walls" data-bd-card="site" data-bd-kinds="garage"><h3>Under construction</h3>
      <label class="bd-check check"><input type="checkbox" name="siteOn"><span>Still being built</span></label>
      <div data-bd-site="on">
      ${list('siteRoof', 'The roof', UNFINISHED_ROOFS)}
      <div data-bd-site="bare">${field('siteBare', 'Bare timbers', 100, [5, 100], '%')}
      ${list('siteBareFrom', 'Starting from', SIDES.map((w) => [w, 'The ' + w]), ' data-bd-site="part"')}</div>
      <label class="bd-check check"><input type="checkbox" name="siteEmpty"><span>Windows and doors still empty</span></label>
      <div data-bd-site="walls">
      ${SIDES.map((w) => field('site-' + w, w[0].toUpperCase() + w.slice(1) + ' wall stops under the eaves', 0, [0, 260])).join('')}
      <div data-bd-site="short">${list('siteEdge', 'Its edge', UNFINISHED_EDGES)}
      <div data-bd-site="uneven">${field('siteUneven', 'Goes up and down', UNFINISHED_DEFAULTS.uneven, [0, 134])}
      ${field('siteNumber', 'Another pattern', 1, [1, 99], '')}</div></div></div>
      </div>
      <p class="bd-hint hint">The walls of the top storey stop short in steps of whole bricks, 0 mm for a finished wall. The windows, doors, chimney and gutters you have set wait until it is finished. Scaffolding and timber props are under Add-ons.</p>
    </section>`;

/** The setting from its fields; null for a finished building. */
export function readSite(e: Any): Unfinished | null {
  if (!e.siteOn?.checked) return null;
  const num = (el: HTMLInputElement) => (el.value === '' ? NaN : Number(el.value)), open = e.siteRoof.value === 'none';
  // The walls carry a roof: under one they all go up to it, and what was set waits in the fields.
  const [front, back, left, right] = SIDES.map((w) => (open ? num(e['site-' + w]) : 0));
  return { front, back, left, right, edge: e.siteEdge.value, uneven: num(e.siteUneven), number: num(e.siteNumber), empty: e.siteEmpty.checked, roof: e.siteRoof.value, bare: num(e.siteBare), bareFrom: e.siteBareFrom.value };
}
export function fillSite(e: Any, b: Any) {
  const u: Unfinished = b.unfinished ?? { ...UNFINISHED_DEFAULTS, uneven: Math.round((UNFINISHED_DEFAULTS.uneven * 320) / (b.scale ?? 32)) / 10 };
  e.siteOn.checked = !!b.unfinished;
  for (const w of SIDES) e['site-' + w].value = u[w];
  e.siteRoof.value = u.roof;
  e.siteBare.value = u.bare;
  e.siteBareFrom.value = u.bareFrom;
  e.siteEmpty.checked = u.empty;
  e.siteEdge.value = u.edge;
  e.siteUneven.value = u.uneven;
  e.siteNumber.value = u.number;
}
/** Only the fields that do something; the windows' own as well, while they are empty holes. */
export function showSite(form: ParentNode, b: Any) {
  const u: Unfinished | null = b.unfinished ?? null, short = !!u && SIDES.some((w) => u[w] > 0);
  const on: Record<string, boolean> = { on: !!u, bare: u?.roof === 'bare', part: !!u && u.bare < 100, walls: u?.roof === 'none', short, uneven: short && u!.edge !== 'level' };
  for (const el of form.querySelectorAll<HTMLElement>('[data-bd-site]')) el.hidden = !on[el.dataset.bdSite!];
  for (const w of SIDES) { const row = form.querySelector<HTMLElement>(`[name="site-${w}"]`)?.closest<HTMLElement>('.field'); if (row) row.hidden = (b.leaveOut ?? []).includes(w); }
  // What waits on the roof as well.
  const root = form.querySelector('.bd-openings')?.closest('form');
  root?.classList.toggle('bd-roof-new', !!u && u.roof !== 'whole');
  root?.classList.toggle('bd-roof-none', u?.roof === 'none');
  form.querySelector('.bd-openings')?.classList.toggle('bd-bare-holes', !!u?.empty);
  const roof = form.querySelector<HTMLElement>('[data-bd-roof-note]');
  if (roof) {
    roof.hidden = !u || u.roof === 'whole';
    roof.textContent = u?.roof === 'none' ? 'There is no roof yet: this is the one it will have. Change that in Walls, Under construction.' : 'Bare timbers for now: this is the roof it will have. Change that in Walls, Under construction.';
  }
  const note = form.querySelector<HTMLElement>('[data-bd-holes-note]');
  if (note) note.hidden = !u?.empty;
}
/** A building just begun on: its walls as far down as its doors and what is on them let them stop. */
export function startSite(b: Any): Any {
  const top = b.upper?.at(-1) ?? b, least = { ...UNFINISHED_DEFAULTS, uneven: Math.round((UNFINISHED_DEFAULTS.uneven * 320) / (b.scale ?? 32)) / 10 };
  const passes = (q: Any) => { try { validateBuilding(q); return true; } catch { return false; } };
  let u: Any = least;
  // Each wall by itself, as low as it can.
  for (const w of SIDES) if (!(b.leaveOut ?? []).includes(w)) for (const f of [0.45, 0.3, 0.18, 0.08]) {
    const next = { ...u, [w]: Math.round(top.height * f) };
    if (passes({ ...b, unfinished: next })) { u = next; break; }
  }
  return { ...b, unfinished: u };
}
