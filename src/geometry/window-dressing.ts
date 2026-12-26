// What dresses a window: shutters, louvred, boarded or panelled, open flat
// against the wall or closed over the window, and a box of plants under it.
// Both are one with the wall, in colours of their own. A wall prints outside
// face up: an open shutter and a box stand on it, and a closed pair of
// shutters is a column up from the inside face through the opening, so
// nothing hangs. All is drawn in the plane of the wall, as openingShapes does.
import type { CrossSection, Own, Ring, Vec2, Wasm } from '../types.ts';
import type { Relief, TRIM } from './opening-shapes.ts';
import { ngon, seeded } from './textures/pattern.ts';
import { detailScale, thicknessTable } from './thickness.ts';
import { PAINTS, isPaint, paintKey } from './wall-paints.ts';

export const SHUTTER_STYLES = Object.freeze([
  ['louvred', 'Louvred'],
  ['boards', 'Boarded'],
  ['panels', 'Panelled'],
] as const);
/** What grows in a window box. */
export const BOX_FLOWERS = Object.freeze([
  ['red', 'Red flowers'],
  ['pink', 'Pink flowers'],
  ['white', 'White flowers'],
  ['yellow', 'Yellow flowers'],
  ['mixed', 'Mixed flowers'],
  ['none', 'Green plants'],
] as const);
const PETALS: Record<string, readonly string[]> = { red: ['petalRed'], pink: ['petalPink'], white: ['petalWhite'], yellow: ['petalYellow'], mixed: ['petalRed', 'petalWhite', 'petalPurple', 'petalYellow'], none: [] };

/** The settings of a window's dressing; none of them there when it has none. */
export interface Dressing {
  /** The shutters closed over the window instead of open beside it. */
  shut?: boolean;
  /** SHUTTER_STYLES; louvred when not set. */
  shutterStyle?: string;
  /** PAINTS; the colour of the doors when not set. */
  shutterColour?: string;
  /** A box of plants under the window. */
  boxed?: boolean;
  /** PAINTS; brown when not set. */
  boxColour?: string;
  /** BOX_FLOWERS; red when not set. */
  flowers?: string;
}
export const DRESSING_KEYS = Object.freeze(['shut', 'shutterStyle', 'shutterColour', 'boxed', 'boxColour', 'flowers'] as const);
export const DRESSING_DEFAULTS = Object.freeze({ shutterStyle: 'louvred', shutterColour: 'doors', boxColour: 'brown', flowers: 'red' });

/**
 * A window box at 1:32: how high it is and how far out it stands, how high
 * its plants stand over it, the rim along its top, a leaf and a flower
 * across; the ledgers over a boarded shutter, the face of a closed one.
 */
export const BOX = thicknessTable({ high: 5, out: 3.6, plant: 4, rim: 1.2, leaf: 3.2, flower: 1.7, ledger: 2.4, closed: 0.7 }, {}, {}, { except: ['closed'] });
/** How far a box reaches under its window's frame: its plants, in front of a sill if there is one, and itself. */
export const boxUnder = (ledge: number) => Math.max(ledge + 1, BOX.plant) + BOX.high;

/** Checks a window's dressing and takes away what it does not use, so a window without any is saved as it always was. */
// any: an opening from saved building data, its shape checked already.
export function checkDressing(o: any, name: string) {
  const d = { shut: o.shut ?? false, shutterStyle: o.shutterStyle ?? DRESSING_DEFAULTS.shutterStyle, shutterColour: o.shutterColour ?? DRESSING_DEFAULTS.shutterColour, boxed: o.boxed ?? false, boxColour: o.boxColour ?? DRESSING_DEFAULTS.boxColour, flowers: o.flowers ?? DRESSING_DEFAULTS.flowers };
  if (typeof d.shut !== 'boolean') throw Error(name + ': choose whether its shutters are open or closed.');
  if (typeof d.boxed !== 'boolean') throw Error(name + ': choose whether it has a window box.');
  if (!SHUTTER_STYLES.some(([id]) => id === d.shutterStyle)) throw Error(name + ': choose louvred, boarded or panelled shutters.');
  if (d.shutterColour !== 'doors' && !isPaint(PAINTS, d.shutterColour)) throw Error(name + ': choose a colour for its shutters from the list.');
  if (!isPaint(PAINTS, d.boxColour)) throw Error(name + ': choose a colour for its window box from the list.');
  if (!BOX_FLOWERS.some(([id]) => id === d.flowers)) throw Error(name + ': choose what grows in its window box from the list.');
  if (o.type === 'door' && (d.shut || d.boxed)) throw Error(name + ': a door has no shutters or window box; those are for a window.');
  for (const key of DRESSING_KEYS) delete o[key];
  if (d.shut && !o.shutters) throw Error(name + ': give it shutters first, then close them.');
  if (d.shut && (o.state ?? 'none') !== 'none') throw Error(name + ' is boarded up, bricked up or broken behind closed shutters: open the shutters, or make the window as new again.');
  if (o.shutters) {
    if (d.shut) o.shut = true;
    if (d.shutterStyle !== DRESSING_DEFAULTS.shutterStyle) o.shutterStyle = d.shutterStyle;
    if (d.shutterColour !== DRESSING_DEFAULTS.shutterColour) o.shutterColour = d.shutterColour;
  }
  if (d.boxed) {
    if (o.counter) throw Error(name + ' has a counter under it: take the counter off before you hang a window box there.');
    o.boxed = true;
    if (d.boxColour !== DRESSING_DEFAULTS.boxColour) o.boxColour = d.boxColour;
    if (d.flowers !== DRESSING_DEFAULTS.flowers) o.flowers = d.flowers;
  }
}

type Rect2 = (a0: number, b0: number, a1: number, b1: number) => CrossSection;
interface Drawing {
  wasm: Wasm;
  own: Own;
  /** A rectangle in the window's own frame: from its middle, from its foot. */
  rect: Rect2;
  poly: (r: Ring) => CrossSection;
  sink: number;
  trim: typeof TRIM;
}
type Dressed = Dressing & { width: number; height: number };

/** One leaf of a pair of shutters, from a0 to a1 along the wall, its face at `to`. */
function shutterLeaf({ wasm, own, rect, trim: T }: Drawing, o: Dressed, a0: number, a1: number, from: number, to: number, paint: string): Relief[] {
  const h = o.height, style = o.shutterStyle ?? DRESSING_DEFAULTS.shutterStyle, deep = T.slatDeep;
  const out: Relief[] = [{ section: rect(a0, 0, a1, h), from, to, paint }];
  const cut = (list: CrossSection[]) => { if (list.length) out.push({ section: own(wasm.CrossSection.union(list)), from: to - deep, to: to + 0.01, cut: true, paint }); };
  if (style === 'louvred') {
    const slats: CrossSection[] = [], edge = Math.min(1, (a1 - a0) / 4);
    for (let b = T.border; b + T.slatGroove <= h - T.border; b += T.slat) slats.push(rect(a0 + edge, b, a1 - edge, b + T.slatGroove));
    cut(slats);
  } else if (style === 'boards') {
    // Upright boards on two ledgers; the lines between them stop at the ledgers, so nothing bridges them.
    const L = Math.max(0.8, BOX.ledger), rows = h > 6 * L ? [h * 0.18, h * 0.82 - L] : [], n = Math.max(1, Math.round((a1 - a0) / T.plank)), w = (a1 - a0) / n;
    const lines: CrossSection[] = [], spans: Vec2[] = rows.length ? [[-0.01, rows[0]], [rows[0] + L, rows[1]], [rows[1] + L, h + 0.01]] : [[-0.01, h + 0.01]];
    for (let i = 1; i < n; i++) for (const [b0, b1] of spans) lines.push(rect(a0 + i * w - T.groove / 2, b0, a0 + i * w + T.groove / 2, b1));
    cut(lines);
    for (const b of rows) out.push({ section: rect(a0 + 0.4, b, a1 - 0.4, b + L), from: to - 0.01, to: to + 0.5, paint });
  } else {
    // Two sunk panels with a raised field in each where the line round it leaves one worth printing.
    const m = Math.min(Math.max(0.8, T.border * 0.6), (a1 - a0) / 4), split = h * 0.42, list: CrossSection[] = [];
    for (const [b0, b1] of [[m, split - m / 2], [split + m / 2, h - m]]) {
      if (a1 - a0 - 2 * m < 1.2 || b1 - b0 < 1.2) continue;
      const full = rect(a0 + m, b0, a1 - m, b1);
      list.push(a1 - a0 - 2 * m > 3.6 && b1 - b0 > 3.6 ? own(full.subtract(rect(a0 + m + 0.8, b0 + 0.8, a1 - m - 0.8, b1 - 0.8))) : full);
    }
    cut(list);
  }
  return out;
}

/** A pair of shutters: open beside the window, kf its frame's width, or closed in it, up from the inside face of a wall `wall` thick. */
export function shutterShapes(d: Drawing, o: Dressed, kf: number, wall: number): Relief[] {
  const T = d.trim, w = o.width, paint = o.shutterColour ? paintKey(o.shutterColour) : 'door';
  if (o.shut) {
    const gap = Math.max(0.5, 0.6 * detailScale());
    return [
      { section: d.rect(-w / 2, 0, w / 2, o.height), from: -wall, to: 0, paint },
      ...shutterLeaf(d, o, -w / 2, -gap / 2, -0.5, BOX.closed, paint),
      ...shutterLeaf(d, o, gap / 2, w / 2, -0.5, BOX.closed, paint),
      // The line where the two meet.
      { section: d.rect(-gap / 2, -0.01, gap / 2, o.height + 0.01), from: -0.4, to: 0.01, cut: true, paint },
    ];
  }
  return [-1, 1].flatMap((side) => {
    const a0 = side < 0 ? -w / 2 - kf - T.gap - w / 2 : w / 2 + kf + T.gap;
    return shutterLeaf(d, o, a0, a0 + w / 2, -d.sink, T.shutter, paint);
  });
}

/**
 * A window box with its plants: the box, a rim along its top, leaves that
 * stand over it and hang down its front, and flowers on them. Every layer is
 * a column up from the wall, the ones that reach further out within wider
 * ones. `seed` makes one box differ from the next, the same every time.
 */
export function boxShapes(d: Drawing, o: Dressed, kf: number, ledge: number, seed: number): Relief[] {
  const { wasm, own, rect, poly, sink } = d, B = BOX, half = o.width / 2 + kf + d.trim.beyond;
  const top = -kf - Math.max(ledge + 1, B.plant), foot = top - B.high, paint = paintKey(o.boxColour ?? DRESSING_DEFAULTS.boxColour);
  const rim = Math.max(0.8, B.rim), lip = Math.max(0.3, 0.4 * detailScale());
  const out: Relief[] = [
    { section: rect(-half + 0.4, foot, half - 0.4, top), from: -sink, to: B.out, paint },
    { section: rect(-half, top - rim, half, top), from: -sink, to: B.out + lip, paint },
  ];
  // Clumps along it, each a few leaves: some up, some hanging over the front.
  const random = seeded(seed), R = Math.max(0.9, B.leaf / 2), n = Math.max(2, Math.round((2 * half) / (B.leaf * 0.85)));
  const low: Ring[] = [], high: Ring[] = [], light: Ring[] = [], blooms: Ring[][] = [];
  const petals = PETALS[o.flowers ?? DRESSING_DEFAULTS.flowers], f = Math.max(0.6, B.flower / 2);
  for (let i = 0; i < n; i++) {
    const u = -half + R + ((i + 0.5) / n) * (2 * half - 2 * R) + (random() - 0.5) * 0.3 * B.leaf;
    const up = top + (0.25 + 0.5 * random()) * B.plant, r = R * (0.85 + 0.3 * random());
    low.push(ngon([u, top], r, 9, random() * 3), ngon([u, Math.min(up, -kf - r - 0.05)], r, 9, random() * 3));
    // Every third clump trails down over the box.
    const trails = random() < 0.38;
    if (trails) high.push(ngon([u, top - rim * 0.4], r * 0.95, 7, random() * 3), ngon([u + (random() - 0.5) * R, top - rim - r * (0.7 + random() * 0.5)], Math.max(0.8, r * 0.75), 7, random() * 3));
    if (random() < 0.6) light.push(ngon([u + (random() - 0.5) * R, top + (random() - 0.2) * 0.4 * B.plant], Math.max(0.8, r * 0.7), 7, random() * 3));
    if (petals.length) blooms.push([ngon([u + (random() - 0.5) * R * 1.2, Math.min(top + (random() * 0.95 - 0.25) * B.plant, -kf - f - 0.05)], f, 8)]);
  }
  // Within the wall under the window, and nothing thinner than a line of the nozzle.
  const area = rect(-half - 0.3, foot + 0.6, half + 0.3, -kf);
  const mass = (rings: Ring[]) => own(own(own(own(wasm.CrossSection.union(rings.map(poly))).intersect(area)).offset(-0.4, 'Round', 2, 16)).offset(0.4, 'Round', 2, 16));
  const lay = (rings: Ring[], to: number, colour: string) => { if (!rings.length) return; const section = mass(rings); if (!section.isEmpty()) out.push({ section, from: -sink, to, paint: paintKey(colour) }); };
  lay(low, B.out * 0.85, 'leaf');
  lay([...high], B.out + lip + 0.5, 'leaf');
  lay(light, B.out + lip + 0.3, 'leafLight');
  blooms.forEach((rings, i) => lay(rings, B.out + lip + 0.9, petals[i % petals.length]));
  return out;
}
