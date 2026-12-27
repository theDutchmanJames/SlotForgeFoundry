// The row of houses on the Buildings page (geometry/terrace.ts): the street
// drawn at the top of its settings, where a house is chosen, opened, swapped
// for another or kept as it is; the row built one house at a time, so that
// the picture fills in while you choose; and its kit, a folder for each house.
import { strToU8, zipSync } from 'fflate';
import { ROOF_MATERIALS, WALL_MATERIALS, checkColours, hexText, paintList, partColours, type PaintedPart } from './building-colours.ts';
import { fileSafe, kitNotes, kitStlName } from './building-kit.ts';
import { storeyStack } from './geometry/building.ts';
import type { PlateSize } from './geometry/drive-through.ts';
import { frontTop } from './geometry/extras.ts';
import { OWN_STYLE, houseId, housePlaces, inRow, pavingOf, rowNote, swapHouse, type RowHouse, type Terrace } from './geometry/terrace.ts';
import { styleOf } from './geometry/terrace-styles.ts';
import { withBuilding } from './geometry/thickness.ts';
import { glazingSheets, glazingSvg } from './building-glazing.ts';
import { footprintSheets, kit3mf, stlMesh } from './kit-extras.ts';
import { savedPlateColours } from './plate-colours.ts';
import { esc, fmt, icon } from './ui.ts';

// any: the engine's answers, and the page's building.
type Loose = any;
export type RowCall = (method: string, args: Loose) => Promise<Loose>;
type Row = Terrace & { scale?: number };
const at = <T>(t: Row, fn: () => T) => withBuilding({ scale: t.scale ?? null }, fn);

/** A new row, for Start from. */
export const A_ROW = 'row';

// ---- Built one house at a time ----
interface Kept { key: string; parts: Loose[] }
/** Builds a row house by house and keeps each, so a house that stays the same is not built again. */
export function createRowBuilder(call: RowCall) {
  const kept = new Map<string, Loose[]>();
  let last: Kept[] = [];
  const keyOf = (t: Row, i: number, plate: PlateSize) => JSON.stringify([t.scale, plate, t.houses[i].building, at(t, () => pavingOf(t, i))]);
  /** A house's parts where they stand in the row, by their ids there and in its colours. */
  const place = (t: Row, i: number, x: number, parts: Loose[]) => {
    const to = inRow(i, t.houses.length, 'House ' + (i + 1));
    return parts.map((p) => {
      const positions = new Float32Array(p.positions);
      for (let j = 0; j < positions.length; j += 3) positions[j] += x;
      const move = ([a, b, c]: number[]) => [a + x, b, c];
      return { ...p, id: to.id + p.id, name: to.name + p.name[0].toLowerCase() + p.name.slice(1), positions, bounds: p.bounds && { min: move(p.bounds.min), max: move(p.bounds.max) }, apart: [p.apart[0] + to.apart[0], p.apart[1], p.apart[2]], of: t.houses[i].colours };
    });
  };
  return {
    /** All parts of the row; `soon` gets it after each house, the others as they were until theirs is ready. `going`: false once something newer is asked for. */
    async parts(t: Row, plate: PlateSize, going: () => boolean, soon: (parts: Loose[], ready: number) => void): Promise<Loose[] | null> {
      const places = housePlaces(t), keys = t.houses.map((_, i) => keyOf(t, i, plate)), n = keys.length, was = last;
      const shown = () => t.houses.flatMap((_, i) => {
        const parts = kept.get(keys[i]) ?? was[i]?.parts;
        return parts ? place(t, i, places[i], parts) : [];
      });
      // Those of this row are the newest: what goes when there are too many is of rows before it.
      for (const k of new Set(keys)) { const own = kept.get(k); if (own) kept.delete(k), kept.set(k, own); }
      const missing = keys.flatMap((k, i) => (kept.has(k) ? [] : [i]));
      for (const [j, i] of missing.entries()) {
        soon(shown(), n - missing.length + j);
        const made = await call('buildingParts', { building: t, plate, house: i });
        kept.set(keys[i], made);
        // Two rows of twelve and what was tried before them.
        while (kept.size > 48) kept.delete(kept.keys().next().value!);
        if (!going()) return null;
      }
      last = keys.map((key) => ({ key, parts: kept.get(key)! }));
      return t.houses.flatMap((_, i) => place(t, i, places[i], last[i].parts));
    },
  };
}

// ---- The street as a drawing ----
const wallColour = (h: RowHouse, texture: string) => hexText(checkColours(h.colours).walls ?? (WALL_MATERIALS[texture] ?? WALL_MATERIALS.plain).face);
/** The fronts of a row, house by house, to press. */
export function streetSvg(t: Row, chosen: number): string {
  return at(t, () => {
    const places = housePlaces(t), r = (v: number) => Math.round(v * 10) / 10;
    let high = 0;
    const fronts = t.houses.map((h, i) => {
      const b = h.building, x0 = places[i], levels = storeyStack(b), eave = levels.at(-1)!.eave, W = b.width, c = checkColours(h.colours), wall = wallColour(h, b.wallTexture);
      const board = b.extras.find((e) => e.type === 'front') as Loose, up = Math.tan((b.pitch * Math.PI) / 180), out: string[] = [];
      const shape = (pts: number[][], fill: string) => { high = Math.max(high, ...pts.map(([, z]) => z)); out.push(`<polygon points="${pts.map(([x, z]) => r(x0 + x) + ',' + r(-z)).join(' ')}" fill="${fill}"/>`); };
      const box = (a: number, z0: number, w: number, hh: number, fill: string) => out.push(`<rect x="${r(x0 + a)}" y="${r(-z0 - hh)}" width="${r(w)}" height="${r(hh)}" fill="${fill}"/>`);
      const roof = hexText(c.roof ?? (ROOF_MATERIALS[b.roofTexture] ?? ROOF_MATERIALS.plain).face);
      if (b.chimney) box(b.chimney.x - b.chimney.width / 2, eave, b.chimney.width, (b.roof === 'slope' ? b.depth * up : ((b.ridge === 'width' ? b.depth : W) / 2) * up) + b.chimney.height, '#8a4b38');
      if (b.roof === 'slope') shape([[0, eave], [W, eave], [W, eave + b.depth * up], [0, eave + b.depth * up]], roof);
      else if (b.roof === 'gambrel') { const h1 = b.breakAt * Math.tan((b.lowerPitch * Math.PI) / 180), h2 = (b.depth / 2 - b.breakAt) * up; shape([[0, eave], [W, eave], [W, eave + h1 + h2], [0, eave + h1 + h2]], roof); }
      else if (b.roof === 'gable' && b.ridge === 'width') shape([[0, eave], [W, eave], [W, eave + (b.depth / 2) * up], [0, eave + (b.depth / 2) * up]], roof);
      else if (b.roof === 'gable') shape([[0, eave], [W, eave], [W / 2, eave + (W / 2) * up + 3]], board || b.gableFront === 'stepped' ? wall : roof);
      box(0, 0, W, b.baseHeight, hexText(c.base));
      levels.forEach((s) => box(0, s.floor - (s.n > 1 ? 4 : 0), W, s.eave - s.floor + (s.n > 1 ? 4 : 0), wallColour(h, s.wallTexture)));
      if (b.roof === 'gable' && b.ridge !== 'width') shape([[2, eave], [W - 2, eave], [W / 2, eave + (W / 2 - 2) * up]], wall);
      if (board) shape([[0, eave], ...Array.from({ length: 41 }, (_, j) => [(j * W) / 40, eave + board.rise * frontTop(board.shape, j / 40)]), [W, eave]], wall);
      if (b.gableFront === 'stepped') { const n = b.gableSteps ?? 3, top = (W / 2) * up + 6; for (let j = 0; j <= n; j++) { const half = (W / 2) * (1 - j / (n + 0.6)); box(W / 2 - half, eave, 2 * half, ((j + 1) * top) / (n + 1), wall); high = Math.max(high, eave + top); } }
      levels.forEach((s, k) => {
        for (const o of (k ? b.upper[k - 1] : b).openings) if (o.wall === 'front') box(o.at - o.width / 2, s.floor + o.sill, o.width, o.height, o.type === 'door' ? hexText(c.doors) : '#3d4a56');
      });
      for (const e of b.extras as Loose[]) if (e.type === 'passage') box(e.at - e.width / 2, 0, e.width, b.baseHeight + e.height, '#1d2023');
      for (const e of b.extras as Loose[]) if (e.type === 'cornertower') { const cx = e.corner === 'frontleft' || /left/.test(e.corner) ? 0 : W; box(cx - e.width / 2, 0, e.width, e.height, wall); shape([[cx - e.width / 2, e.height], [cx + e.width / 2, e.height], [cx, e.height + e.roofHeight]], roof); }
      return `<g data-row-house="${i}" role="button" tabindex="0" aria-pressed="${i === chosen}" aria-label="${esc(h.name)}"><title>${esc(h.name)}</title>${out.join('')}<rect class="on" x="${r(x0)}" y="${r(-eave)}" width="${r(W)}" height="${r(eave)}"/></g>`;
    });
    const long = places.at(-1)! + t.houses.at(-1)!.building.width, m = long * 0.03;
    return `<svg viewBox="${r(-m)} ${r(-high - 6)} ${r(long + 2 * m)} ${r(high + 8)}" role="group" aria-label="The houses of the row">${fronts.join('')}</svg>`;
  });
}

// ---- Its settings ----
interface PanelOptions {
  /** Its card: the fields a kind lists, drawn by the page. */
  card: HTMLElement;
  /** Set a field as if typed. */
  form: Loose;
  row: () => Row;
  open: (i: number) => Promise<void>;
  set: (next: Row) => Promise<void>;
}
/** A heading over the first of the settings under it. */
const HEADS = { style: 'The houses', sizing: 'Size', roof: 'Roofs', cornerLeft: 'Corners, shops and an archway', fall: 'Street' } as const;
/** What a row of one building has no use for: its houses have their sizes, roofs and shops from that building. */
const NOT_OWN = ['sizing', 'length', 'widthFrom', 'widthTo', 'form', 'depth', 'reliefDepth', 'storeysFrom', 'storeysTo', 'roof', 'ridge', 'cornerLeft', 'cornerRight', 'shops', 'archway'];
export function createRowPanel({ card, form, row, open, set }: PanelOptions) {
  card.dataset.bdTab = 'size';
  let chosen = 0;
  const field = (key: string) => form.elements['rk-terrace-' + key], line = (key: string) => field(key).closest('label') as HTMLElement;
  for (const [key, words] of Object.entries(HEADS)) line(key).insertAdjacentHTML('beforebegin', `<div class="bd-sub" data-row-head="${key}">${words}</div>`);
  // Those shown for one setting of another keep to that (the page's drawRally); the rest show unless it is a row of one building.
  const always = NOT_OWN.filter((key) => !['length', 'widthFrom', 'widthTo', 'depth', 'reliefDepth', 'ridge', 'archway'].includes(key));
  function fitFields() {
    const t = row(), own = field('style').value === OWN_STYLE;
    for (const key of own ? NOT_OWN : always) line(key).hidden = own;
    for (const key of ['sizing', 'roof', 'cornerLeft']) card.querySelector<HTMLElement>(`[data-row-head="${key}"]`)!.hidden = own;
    // Only a row that was made from a building can go back to it.
    const option = field('style').querySelector(`option[value="${OWN_STYLE}"]`) as HTMLOptionElement;
    option.hidden = option.disabled = !t.source;
    option.textContent = t.source ? 'Variations of ' + t.source.name : 'One building, varied';
  }
  line('number').insertAdjacentHTML('afterend', `<button type="button" class="sf-btn bd-wide-btn" data-row-new title="The same settings, other houses">${icon('redo')}Another row</button><p class="bd-hint hint">The same number gives the same row again.</p>`);
  card.querySelector('h3')!.insertAdjacentHTML('afterend', '<div class="row-street" data-row-street></div><div class="row-house" data-row-line></div><p class="bd-hint hint row-note" data-row-note hidden></p>');
  const $ = (s: string) => card.querySelector<HTMLElement>(s)!;
  let drawn = '';
  function draw() {
    fitFields();
    const t = row();
    chosen = Math.min(chosen, t.houses.length - 1);
    const key = JSON.stringify([t, chosen]);
    if (key === drawn) return;
    drawn = key;
    const h = t.houses[chosen], b = h.building, note = at(t, () => rowNote(t)), held = card.contains(document.activeElement) && (document.activeElement as HTMLElement).dataset.rowHouse;
    $('[data-row-street]').innerHTML = streetSvg(t, chosen);
    if (held) card.querySelector<SVGElement>(`[data-row-house="${held}"]`)?.focus();
    $('[data-row-line]').innerHTML = `<div><b>${esc(h.name)}</b><small>${fmt(b.width)} mm wide, ${b.upper.length + 1} ${b.upper.length ? 'storeys' : 'storey'}${h.own ? ', kept as you made it' : ''}</small></div>
      <div class="bd-adds"><button type="button" class="bd-add" data-row-open title="Change this house with all the settings of a building">${icon('pencil')}Open this house</button><button type="button" class="bd-add" data-row-swap title="${h.own ? 'Drops your changes to it' : 'Only this house changes'}">${icon('redo')}Another house here</button></div>`;
    $('[data-row-note]').hidden = !note;
    $('[data-row-note]').textContent = note ?? '';
  }
  const choose = (i: number) => { chosen = i; draw(); };
  card.addEventListener('keydown', (e) => {
    const g = (e.target as Element).closest<SVGElement>('[data-row-house]');
    if (!g || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    choose(Number(g.dataset.rowHouse));
  });
  card.addEventListener('dblclick', (e) => { if ((e.target as Element).closest('[data-row-house]')) void open(chosen); });
  card.addEventListener('click', (e) => {
    const g = (e.target as Element).closest<SVGElement>('[data-row-house]'), b = (e.target as Element).closest<HTMLElement>('button');
    if (g) choose(Number(g.dataset.rowHouse));
    else if (b?.dataset.rowOpen !== undefined) void open(chosen);
    else if (b?.dataset.rowSwap !== undefined) void set(at(row(), () => ({ ...row(), ...swapHouse(row(), chosen) })));
    else if (b?.dataset.rowNew !== undefined) {
      const now = Number(field('number').value);
      let next = now;
      while (next === now) next = 1 + Math.floor(Math.random() * 999);
      field('number').value = String(next);
      field('number').dispatchEvent(new Event('change', { bubbles: true }));
    }
  });
  // Another style brings its own widths and heights, where they were still those of the last one.
  let style = '';
  card.addEventListener('change', (e) => {
    if (e.target !== field('style')) return;
    const k = 32 / (row().scale ?? 32), was = styleOf(style || row().style), now = styleOf(field('style').value), round = (v: number) => String(Math.round(v * k * 10) / 10);
    style = now.id;
    const swap = (key: string, a: string, b: string) => { if (Number(field(key).value) === Number(a)) field(key).value = b; };
    swap('widthFrom', round(was.widths[0]), round(now.widths[0]));
    swap('widthTo', round(was.widths[1]), round(now.widths[1]));
    swap('storeysFrom', String(was.storeys[0]), String(now.storeys[0]));
    swap('storeysTo', String(was.storeys[1]), String(now.storeys[1]));
  }, true);
  return {
    draw() { style = row().style; draw(); },
    /** The house a part is of, chosen in the drawing. */
    focus(id: string) { const n = /^h(\d+)-/.exec(id); if (n) choose(Number(n[1]) - 1); },
  };
}

// ---- Its kit ----
/** How each house of a row goes together, a page each; none for another building. */
export const rowNotes = (name: string, b: Loose, kit: { id: string; name: string }[]): { file: string; text: string }[] => b.kind !== 'terrace' ? [] : b.houses.map((h: Loose, i: number) => ({
  file: 'House ' + (i + 1) + '.txt',
  text: kitNotes(name + ', ' + h.name, h.building, kit.filter((f) => f.id.startsWith(houseId(i))).map((f) => ({ ...f, id: f.id.slice(houseId(i).length) })) as Loose, {} as Loose),
}));
/** The kit of a row: a folder for each house, with its own notes, and one page about the row. */
export async function rowKit(call: RowCall, name: string, t: Row, plate: PlateSize, parts: Loose[], sizes: Loose, outline: number[][], tell: (words: string) => void) {
  const zip: Record<string, Uint8Array> = {};
  let count = 0, plates = 0;
  for (const [i, h] of t.houses.entries()) {
    tell('Making the files of house ' + (i + 1) + ' of ' + t.houses.length + '…');
    const files: { id: string; name: string; bytes: Uint8Array }[] = await call('buildingKit', { building: t, plate, house: i });
    const title = i + 1 + ' ' + h.name.replace(new RegExp('^House ' + (i + 1) + '(, )?'), 'House$1'), folder = fileSafe(title) + '/', pre = houseId(i);
    const own: (PaintedPart & { id: string })[] = parts.filter((p) => p.id.startsWith(pre)).map(({ of: _, ...p }) => ({ ...p, id: p.id.slice(pre.length) }));
    const tints = partColours(h.colours, own), paints = paintList(h.colours, own), sheets = glazingSheets(h.building), sized = Object.fromEntries(own.map((p) => [p.id, sizes[pre + p.id]]));
    for (const [j, f] of files.entries()) zip[folder + kitStlName(j, f.name)] = f.bytes;
    if (sheets.length) zip[folder + 'glazing.svg'] = strToU8(glazingSvg(name + ', ' + h.name, sheets));
    const mf = kit3mf(name + ', ' + h.name, files.map((f) => ({ name: f.name, mesh: stlMesh(f.bytes), colour: tints.get(f.id) as Loose })), plate, savedPlateColours());
    zip[folder + 'House ' + (i + 1) + '.3mf'] = mf.bytes;
    zip[folder + 'README.txt'] = strToU8(kitNotes(name + ', ' + h.name, h.building as Loose, files, sized as Loose) + (paints.length ? '\n\n' + paints.join('\n') : '') + '\n\nThe plates of the 3MF\n' + mf.lines.join('\n'));
    count += files.length;
    plates += mf.plates;
  }
  const sheets = footprintSheets(name, outline);
  for (const s of sheets) zip[s.name] = strToU8(s.svg);
  zip['README.txt'] = strToU8(kitNotes(name, t as Loose, parts, sizes) + '\n\nIn the kit\n- A folder for each house, from left to right: its parts as STL files, the same as one 3MF laid out on plates, and how to put it together.\n- footprint 1.svg' + (sheets.length > 1 ? ' to footprint ' + sheets.length + '.svg' : '') + ': where the row stands on the table, full size, on A4. Print at 100 % and tape the sheets together where their crosses meet.');
  return { bytes: zipSync(zip, { level: 6 }), count, plates };
}
