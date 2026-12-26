// Painted adverts: a large sign painted on a wall long ago, in the words of
// whoever makes the building: a coloured ground, a line round it and one to
// three lines of letters, worn so the wall shows through where the paint has
// gone. Two layers of filament for the ground and two more for the letters,
// or the letters sunk into the ground, so each prints in a colour of its own.
import type { CrossSection, Own, Ring, Wasm } from '../types.ts';
import { LETTERING, checkText, fitHeight, textShape, textWidth } from './lettering.ts';
import { rect, seeded } from './textures/pattern.ts';
import { detailScale } from './thickness.ts';
import { FADED_PAINTS, PAINTS, isPaint, paintKey, type Paint } from './wall-paints.ts';

/** Paint that has stood in the sun, besides the rest. */
export const SIGN_PAINTS: readonly Paint[] = Object.freeze([...PAINTS, ...FADED_PAINTS]);
export const SIGN_BORDERS = Object.freeze([
  ['none', 'None'],
  ['line', 'A line'],
  ['double', 'Two lines'],
] as const);

/** A painted advert on a wall: from `start` to `end` along it, seen from outside, and `from` to `to` above the floor of its storey. */
export interface Advert {
  wall: string;
  start: number;
  end: number;
  from: number;
  to: number;
  /** One to three lines of letters. */
  lines: string[];
  /** The colours of its ground and of its letters and border: SIGN_PAINTS. */
  ground: string;
  ink: string;
  border: string;
  /** How worn, 0 to 100 %, and the pattern of it. */
  wear: number;
  number: number;
  /** The letters sunk into the ground instead of standing on it. */
  cut: boolean;
}
export const ADVERT_KEYS = Object.freeze(['wall', 'start', 'end', 'from', 'to', 'lines', 'ground', 'ink', 'border', 'wear', 'number', 'cut'] as const);
export const ADVERTS = Object.freeze({ most: 4, lines: 3, least: 4, number: [1, 99] as const });
/** A new one, in the page. */
export const NEW_ADVERT = Object.freeze({ lines: Object.freeze(['FRESH BREAD', 'EVERY DAY']), ground: 'cream', ink: 'fadedBlue', border: 'line', wear: 25, number: 1, cut: false });
/** Each of its two coats stands this much out: two layers of 0.2 mm, whatever the scale. */
const COAT = 0.4;

const mm = (v: number) => String(Math.round(v * 10) / 10);
/** Where the letters go: inside the border. */
function layout(a: Pick<Advert, 'start' | 'end' | 'from' | 'to' | 'border' | 'lines'>) {
  const w = a.end - a.start, h = a.to - a.from, line = Math.max(0.8, Math.min(w, h) * 0.028), gap = Math.max(0.8, line * 1.1);
  const edge = Math.max(0.8, Math.min(w, h) * 0.045), rims = a.border === 'none' ? 0 : a.border === 'line' ? edge + line : edge + 2 * line + gap;
  const pad = rims + Math.max(0.8, Math.min(w, h) * 0.06), wide = w - 2 * pad, high = h - 2 * pad;
  // Rows as high as their words let them be: a short word larger than a long one, all of them in the height there is.
  const space = high * 0.09, room = high - space * (a.lines.length - 1), want = a.lines.map((t) => fitHeight(t, wide, high * 0.6));
  const sum = want.reduce((p, v) => p + v, 0), k = sum > room ? room / sum : 1, rows = want.map((v) => v * k), all = rows.reduce((p, v) => p + v, 0) + space * (rows.length - 1);
  let z = a.to - pad - (high - all) / 2;
  return { line, gap, edge, rows: rows.map((height, i) => { const top = z; z -= height + space; return { text: a.lines[i], height, foot: top - height }; }) };
}

/** Checks the adverts of a storey; `taken` gives what is on a wall already, [u0, z0, u1, z1] from its floor, with its name. */
// any: the adverts as saved, checked here.
export function checkAdverts(list: any, walls: readonly string[], size: (wall: string) => number, height: number, taken: (wall: string) => readonly { name: string; box: readonly number[] }[], where = ''): Advert[] {
  if (list == null) return [];
  if (!Array.isArray(list) || list.length > ADVERTS.most) throw Error('A storey has at most ' + ADVERTS.most + ' painted adverts' + where + '.');
  const out: Advert[] = [], slack = 0.03;
  list.forEach((raw, i) => {
    const name = 'Painted advert ' + (i + 1) + where;
    if (!raw || typeof raw !== 'object' || Object.keys(raw).some((k) => !(ADVERT_KEYS as readonly string[]).includes(k))) throw Error(name + ' has a setting this version does not know.');
    const a: Advert = { ground: NEW_ADVERT.ground, ink: NEW_ADVERT.ink, border: 'line', wear: 0, number: 1, cut: false, ...raw };
    if (!walls.includes(a.wall)) throw Error(name + ': choose the front, back, left or right wall.');
    if (!Array.isArray(a.lines) || a.lines.length > ADVERTS.lines) throw Error(name + ' has one to three lines of letters.');
    a.lines = a.lines.map((t) => checkText(t, name)).filter(Boolean);
    if (!a.lines.length) throw Error(name + ' has no words: type what it says.');
    for (const [key, what] of [['ground', 'the background'], ['ink', 'the letters']] as const) if (!isPaint(SIGN_PAINTS, a[key])) throw Error(name + ': choose a colour for ' + what + ' from the list.');
    if (a.ground === a.ink) throw Error(name + ': its letters and its background have one colour, so they would not show. Choose another for one of them.');
    if (!SIGN_BORDERS.some(([id]) => id === a.border)) throw Error(name + ': choose its border from the list.');
    if (!Number.isFinite(a.wear) || a.wear < 0 || a.wear > 100) throw Error(name + ': its wear is 0 to 100 %.');
    if (!Number.isInteger(a.number) || a.number < ADVERTS.number[0] || a.number > ADVERTS.number[1]) throw Error(name + ': its pattern is a whole number from ' + ADVERTS.number.join(' to ') + '.');
    if (typeof a.cut !== 'boolean') throw Error(name + ': choose raised or sunk letters.');
    const L = size(a.wall), end = Math.min(1, detailScale());
    if (![a.start, a.end, a.from, a.to].every(Number.isFinite)) throw Error(name + ' has a start and an end along the wall, and a foot and a top.');
    if (a.end - a.start < ADVERTS.least || a.to - a.from < ADVERTS.least) throw Error(name + ' is at least ' + ADVERTS.least + ' mm wide and high.');
    if (a.start < end - slack || a.end > L - end + slack) throw Error(name + ' reaches past the end of the ' + a.wall + ' wall: keep it from ' + mm(end) + ' to ' + mm(L - end) + ' mm.');
    if (a.from < end - slack || a.to > height - end + slack) throw Error(name + ' is higher than its wall: keep it from ' + mm(end) + ' to ' + mm(height - end) + ' mm above the floor.');
    const low = layout(a).rows.reduce((p, r) => (r.height < p.height ? r : p));
    if (!(low.height >= LETTERING.height[0])) throw Error(name + ' is too small for “' + low.text + '”: make it larger, or say it in fewer letters.');
    const hit = [...taken(a.wall), ...out.map((q, j) => ({ q, name: 'painted advert ' + (j + 1), box: [q.start, q.from, q.end, q.to] })).filter(({ q }) => q.wall === a.wall)]
      .find(({ box: [u0, z0, u1, z1] }) => a.start < u1 + 0.5 && a.end > u0 - 0.5 && a.from < z1 + 0.5 && a.to > z0 - 0.5);
    if (hit) throw Error(name + ' runs over ' + hit.name + ': move it, make it smaller, or paint it on a wall without windows.');
    out.push({ wall: a.wall, start: a.start, end: a.end, from: a.from, to: a.to, lines: a.lines, ground: a.ground, ink: a.ink, border: a.border, wear: a.wear, number: a.number, cut: a.cut });
  });
  return out;
}

/** One coat of an advert: what of the wall it covers, from where to where out of the face, and its paint. */
export interface Coat {
  section: CrossSection;
  from: number;
  to: number;
  paint: string;
}
/** Where the paint has come off: ragged spots, more of them low down and along the edges, and whole bricks now and then. */
function flakes(a: Advert, share: number, brick: { course: number; origin: number } | null): Ring[] {
  const w = a.end - a.start, h = a.to - a.from, ds = detailScale(), random = seeded(a.number * 9176 + Math.round(share * 100));
  const out: Ring[] = [], k = Math.max(0.6, ds), many = Math.min(700, Math.round((share * w * h) / (9 * k * k)));
  const spot = (u: number, z: number, r: number) => {
    const turn = random() * 6.3, sides = 6 + Math.floor(random() * 4);
    out.push(Array.from({ length: sides }, (_, i): [number, number] => { const t = turn + (i * 2 * Math.PI) / sides, q = r * (0.55 + 0.6 * random()); return [u + 1.25 * q * Math.cos(t), z + 0.8 * q * Math.sin(t)]; }));
  };
  for (let i = 0; i < many; i++) {
    const low = random() < 0.45, edge = random() < 0.3;
    const u = edge ? (random() < 0.5 ? a.start + random() ** 2 * w * 0.2 : a.end - random() ** 2 * w * 0.2) : a.start + random() * w, z = low ? a.from + random() ** 1.6 * h * 0.6 : a.from + random() * h;
    spot(u, z, (0.5 + 1.5 * random() ** 2) * k);
  }
  if (brick) {
    const long = brick.course * 2.35, first = Math.ceil((a.from - brick.origin) / brick.course);
    for (let row = first; brick.origin + (row + 1) * brick.course <= a.to; row++)
      for (let u = a.start - ((row & 1) * long) / 2; u < a.end; u += long) if (random() < share * 0.16) out.push(rect(u, brick.origin + row * brick.course, u + long, brick.origin + (row + 1) * brick.course));
  }
  return out;
}

/**
 * The coats of an advert, `bottom` the floor of its storey, `sink` how far
 * they reach into the joints of the wall. `brick`: the rows of the wall, so
 * the paint comes off by the brick here and there.
 */
export function advertCoats(wasm: Wasm, own: Own, a: Advert, { bottom, sink, brick }: { bottom: number; sink: number; brick: { course: number; origin: number } | null }): Coat[] {
  const { CrossSection } = wasm, { line, gap, edge, rows } = layout(a), box = (by: number) => rect(a.start + by, bottom + a.from + by, a.end - by, bottom + a.to - by);
  const cs = (rings: Ring[]) => own(new CrossSection(rings, 'NonZero'));
  // Nothing thinner than the nozzle lays, and no loose dots.
  const clean = (c: CrossSection, by: number, least: number) => {
    const open = own(own(own(own(c.simplify(0.04)).offset(-by, 'Miter', 2)).offset(by, 'Miter', 2)).simplify(0.04)), bits = open.decompose().map(own).filter((q) => q.area() >= least);
    return bits.length ? own(CrossSection.compose(bits)) : null;
  };
  const at = { ...a, from: a.from + bottom, to: a.to + bottom }, share = (a.wear / 100) * 0.5;
  const bare = share > 0 ? cs(flakes(at, share, brick)) : null, gone = share > 0 ? cs(flakes({ ...at, number: at.number + 200 }, share * 0.5, null)) : null;
  let ground: CrossSection | null = cs([box(0)]);
  const ink: CrossSection[] = [];
  const ring = (by: number) => own(cs([box(by)]).subtract(cs([box(by + line)])));
  if (a.border !== 'none') ink.push(ring(edge));
  if (a.border === 'double') ink.push(ring(edge + line + gap));
  for (const r of rows) ink.push(own(textShape(wasm, own, r.text, r.height).translate([(a.start + a.end) / 2 - textWidth(r.text, r.height) / 2, bottom + r.foot])));
  let letters: CrossSection | null = own(CrossSection.union(ink));
  if (bare) ground = clean(own(ground.subtract(bare)), 0.4, 2);
  if (bare && gone) letters = clean(own(letters.subtract(own(CrossSection.union([bare, gone])))), 0.3, 0.6);
  if (!ground) return [];
  if (letters) letters = own(letters.intersect(ground));
  const G = paintKey(a.ground), I = paintKey(a.ink);
  if (!letters || letters.isEmpty()) return [{ section: ground, from: -sink, to: COAT, paint: G }];
  // Sunk letters lie on the wall's face, the ground round them two layers over it.
  if (a.cut) return [{ section: own(ground.subtract(letters)), from: -sink, to: COAT, paint: G }, { section: letters, from: -sink, to: 0.02, paint: I }];
  return [{ section: ground, from: -sink, to: COAT, paint: G }, { section: letters, from: COAT - 0.02, to: 2 * COAT, paint: I }];
}
/** How far an advert stands out of its wall. */
export const advertOut = (a: Pick<Advert, 'cut'>) => (a.cut ? COAT : 2 * COAT);
