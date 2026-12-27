// The shape of a window or door and what goes round it, shared by every kind
// of building: square, a round arch, a pointed arch, or round (a window); a
// sill ledge under it and a lintel over it, standing out of the wall; louvred
// shutters either side; and a door's leaf set in the back of its doorway. All
// is drawn in the plane of the wall (u along it, z up) and placed by the
// caller between two depths, measured out from the wall's outside face.
// Walls print outside face up, so all that stands out prints without supports.
import type { CrossSection, Own, Ring, Wasm } from '../types.ts';
import { thicknessOf, thicknessTable } from './thickness.ts';
import { boxShapes, boxUnder, shutterShapes } from './window-dressing.ts';
import type { Dressing } from './window-dressing.ts';
import { handleOn, smallWindow } from './trim-doors.ts';
import { lightsOf, postsOf } from './trim-windows.ts';

/** A window or door as drawn: its kind, size and extras. */
export interface Opening extends Dressing {
  type: string;
  width: number;
  height: number;
  shape?: string;
  ledge?: boolean;
  lintel?: boolean;
  shutters?: boolean;
  leaf?: string;
  /** What its door is opened by (HANDLES in trim-doors.ts); not there without. */
  handle?: string;
  frame?: boolean;
  /** A window set back in the wall: how it is made (SASHES), none for an open hole. */
  sash?: string;
  /** What the lintel over it is (HEADS): a plain block when not set. */
  head?: string;
  /** A door's pilasters, one each side. */
  jambs?: boolean;
  /** The stones round a passage's mouth (passage.ts), how wide. */
  edge?: number;
  /** How many windows stand in its one frame (trim-windows.ts); not there for one. */
  group?: number;
  /** Panes across and up a window, its bars between them; of each window in a group. */
  across: number;
  up: number;
}
/** An opening's shape and extras, each set: what checkOpeningShape returns. */
export interface OpeningShape {
  shape: string;
  ledge: boolean;
  lintel: boolean;
  shutters: boolean;
  leaf: string;
  sash?: string;
  head?: string;
  jambs?: boolean;
  /** A round window's height, its width. */
  height?: number;
}
/** A cross-section in the wall's plane and the depths it spans, out from the face; `cut` is cut from what stands there. */
export interface Relief {
  section: CrossSection;
  from: number;
  to: number;
  cut?: boolean;
  /** What it is painted as: trim, a door's colour, a paint by its name (wall-paints.ts), or none, as the wall. */
  paint?: string;
}
/** A door's leaf: its outline, depths, grooves and panels cut into it, and its glazing. */
export interface DoorLeaf extends Relief {
  cuts: CrossSection[];
  glass?: CrossSection;
  /** What stands out of its front: a handle, a moulding round a small window. */
  adds?: { section: CrossSection; to: number; paint: string }[];
}
/** What openingShapes draws for one opening. */
export interface OpeningParts {
  hole: CrossSection;
  /** Its frame; of a group a second layer over it, narrower. */
  frame: (Relief & { over?: { section: CrossSection; to: number } }) | null;
  relief: Relief[];
  /** A keystone, added after the joints either side of it are cut. */
  key?: Relief;
  leaf: DoorLeaf | null;
}

export const OPENING_SHAPES = Object.freeze([
  ['square', 'Square'],
  ['arch', 'Round arch'],
  ['pointed', 'Pointed arch'],
  ['round', 'Round'],
]);
export const DOOR_LEAVES = Object.freeze([
  ['open', 'Open doorway'],
  ['plain', 'Plain door'],
  ['panels', 'Panelled door'],
  ['planks', 'Planked door'],
  ['glazed', 'Half-glazed door'],
  ['six', 'Six-panel door'],
  ['fanlight', 'Panelled door, a light over it'],
  ['small', 'Panelled door, a small window in it'],
]);
/** How a window set back in its wall is made: a flat insert of its own, its back flush with the inside of the wall. */
export const SASHES = Object.freeze([
  ['none', 'None, or a flat frame'],
  ['sash', 'Sliding sashes'],
  ['casement', 'Casements'],
  ['industrial', 'Steel, small panes'],
  ['shop', 'Shopfront'],
]);
/** What stands over an opening with a lintel. */
export const HEADS = Object.freeze([
  ['block', 'Plain lintel'],
  ['bricks', 'Upright bricks'],
  ['keystone', 'Wedge stones and a keystone'],
  ['hood', 'Moulded hood'],
  ['pediment', 'Pediment'],
]);
// Sizes: the ledge under a window (out beyond it each side, high); the lintel
// over it (high), both standing out `out`; shutters' gap to the opening, their
// slats; a door leaf's thickness, its panels' and planks' grooves.
export const TRIM = thicknessTable(
  { beyond: 2, ledge: 3, lintel: 4, out: 1.5, gap: 1, slat: 2, slatGroove: 0.7, slatDeep: 0.5, shutter: 1.2, leaf: 1.2, groove: 0.6, deep: 0.4, plank: 4, border: 3 },
  { ledge: 'sill', lintel: 'lintel', shutter: 'shutter', leaf: 'door' },
  {
    // Grooves cut into a thin leaf or shutter go a third of the way in at most.
    deep: (t) => (thicknessOf('door') == null ? 0.4 : Math.min(0.4, Math.round((t.leaf / 3) * 1000) / 1000)),
    slatDeep: (t) => (thicknessOf('shutter') == null ? 0.5 : Math.min(0.5, (t.shutter * 5) / 12)),
  },
  // Every other size a 1:32 detail, at the building's scale.
  { except: [] },
);
/**
 * A window insert at 1:32: the clearance round it in its hole; its outer
 * frame, the rails of a sash or a casement, a glazing bar and a post, wide;
 * how thick it is at most. A bar never gets narrower than a nozzle prints.
 */
export const SASH = thicknessTable({ play: 0.15, border: 1.2, rail: 1.2, bar: 1, post: 1.8, deep: 1.8 }, {}, {}, { except: ['play', 'deep'] });
const barOf = () => Math.max(0.8, SASH.bar);
/** How thick an insert is in a wall: it leaves the window set back in the wall's face. */
export const sashDepth = (wall: number) => Math.max(0.5, Math.min(SASH.deep, wall * 0.6));
/** The heads over an opening at 1:32: how high each stands (a pediment also rises with its width), how far out. */
export const HEAD = thicknessTable({ bricks: 7, brick: 2.4, joint: 0.5, keystone: 7, hood: 6, pediment: 3, rise: 0.4, out: 2.2, jamb: 4 }, {}, {}, { except: ['rise', 'joint'] });
const SEGMENTS = 48;
/**
 * The border round a door leaf's panels or glass: 3 mm; a half-glazed leaf's
 * less on a small door, so its glass and panel stay inside it (and the
 * glazing sheet behind it, building-glazing.ts, matches).
 */
export const leafBorder = (leaf: string | undefined, w: number, h: number) => (leaf === 'glazed' ? Math.min(TRIM.border, w / 4, h / 8) : TRIM.border);
/** How far an opening's top rises above where its sides end: its arch. */
export function riseOf(shape: string | undefined, width: number) {
  if (shape === 'arch') return width / 2;
  if (shape === 'pointed') return width * Math.SQRT1_2;
  return 0;
}
/** How far a flat arch rises: a fifth of its width, less in a low opening. */
export const segmentRise = (w: number, h: number) => Math.min(w * 0.2, h * 0.35);
/** What an opening's extras add each side of it along the wall: its open shutters, its ledge or lintel, its window box. */
export const sideOf = (o: Pick<Opening, 'shutters' | 'width' | 'ledge' | 'lintel' | 'jambs' | 'shut' | 'boxed' | 'edge'>) => (o.edge ?? 0) + (o.shutters && !o.shut ? TRIM.gap + o.width / 2 : 0) + (o.jambs ? HEAD.jamb : 0) + (o.ledge || o.lintel || o.boxed ? TRIM.beyond : 0);
// Half the width of what stands over an opening, at its foot.
const headHalf = (o: Pick<Opening, 'width' | 'frame' | 'jambs'>, k: number) => o.width / 2 + (o.frame ? k : 0) + (o.jambs ? HEAD.jamb : 0) + TRIM.beyond;
/** What an opening's lintel adds over its top. */
export const overOf = (o: Pick<Opening, 'lintel'> & Partial<Pick<Opening, 'head' | 'width' | 'frame' | 'jambs' | 'edge'>>) => {
  if (!o.lintel) return o.edge ?? 0;
  if (o.head === 'bricks' || o.head === 'keystone' || o.head === 'hood') return HEAD[o.head];
  // Over the widest frame it can have (3 mm at 1:32), so a frame ticked later still fits.
  if (o.head === 'pediment') return HEAD.pediment + HEAD.rise * headHalf({ width: 0, ...o }, TRIM.border);
  return TRIM.lintel;
};
/** What an opening's ledge and its window box add under it. */
export const underOf = (o: Pick<Opening, 'ledge' | 'boxed'>) => { const ledge = o.ledge ? TRIM.ledge : 0; return o.boxed ? boxUnder(ledge) : ledge; };

/**
 * Checks an opening's shape and extras, `name` for the messages. A round
 * window is as high as it is wide; an arch needs straight sides under it.
 * Returns them with their defaults.
 */
// any: an opening from saved building data; checked here.
export function checkOpeningShape(o: any, name: string) {
  const s: OpeningShape = { shape: o.shape ?? 'square', ledge: o.ledge ?? false, lintel: o.lintel ?? false, shutters: o.shutters ?? false, leaf: o.leaf ?? 'open' };
  if (!OPENING_SHAPES.some(([id]) => id === s.shape)) throw Error(name + ': choose a square, arched, pointed or round opening.');
  for (const key of ['ledge', 'lintel', 'shutters'] as const) if (typeof s[key] !== 'boolean') throw Error(name + ': choose whether it has a ' + (key === 'ledge' ? 'sill' : key === 'lintel' ? 'lintel' : 'pair of shutters') + '.');
  if (!DOOR_LEAVES.some(([id]) => id === s.leaf)) throw Error(name + ': choose an open doorway or a kind of door.');
  if (o.type === 'door') {
    if (s.shape === 'round') throw Error(name + ': a door is square or arched, not round.');
    if (s.ledge || s.shutters) throw Error(name + ': a door has no sill ledge or shutters; those are for a window.');
  } else if (s.leaf !== 'open') throw Error(name + ': a window has no door in it.');
  // Set only when chosen, so a building without them stays as it was saved.
  const sash = o.sash ?? 'none', head = o.head ?? 'block', jambs = o.jambs ?? false;
  if (!SASHES.some(([id]) => id === sash)) throw Error(name + ': choose a kind of window from the list.');
  if (!HEADS.some(([id]) => id === head)) throw Error(name + ': choose what stands over it from the list.');
  if (typeof jambs !== 'boolean') throw Error(name + ': choose whether it has pilasters.');
  if (sash !== 'none') {
    if (o.type === 'door') throw Error(name + ': a set-back window is for a window, not a door.');
    s.sash = sash;
    const [across, up] = sashPanes({ ...o, sash });
    const least = 1;
    if (across < least || up < least) throw Error(name + ': the panes are too small, each at least ' + least + ' mm. Choose fewer panes, or make the window larger.');
  }
  if (head !== 'block' && s.lintel) {
    if (s.shape !== 'square' && (head === 'hood' || head === 'pediment')) throw Error(name + ': a hood or a pediment goes over a square opening.');
    s.head = head;
  }
  if (jambs) {
    if (o.type !== 'door' || s.shape !== 'square') throw Error(name + ': pilasters stand beside a square door.');
    s.jambs = true;
  }
  if (s.shutters && s.shape !== 'square') throw Error(name + ': shutters go beside a square window.');
  const rise = riseOf(s.shape, o.width);
  if (s.shape === 'round') s.height = o.width;
  else if ((s.shape === 'arch' || s.shape === 'pointed') && o.height < rise + 4)
    throw Error(name + ': an arch ' + Math.round(o.width) + ' mm wide rises ' + Math.round(rise * 10) / 10 + ' mm; make the opening at least ' + Math.ceil(rise + 4) + ' mm high, or narrower.');
  return s;
}

// The rows of panes in each sash of a pair, one over the other.
const halfRows = (up: number) => Math.max(1, Math.round(up / 2));
/** The clear width and height of a set-back window's smallest panes. */
function sashPanes(o: Opening): [number, number] {
  const { play, border, rail, post } = SASH,
    bar = barOf();
  const edge = lightsOf(o, play + border)[0],
    w = o.group ? edge[1] - edge[0] : o.width - 2 * (play + border),
    h = (o.shape === 'round' ? o.width : o.height) - 2 * (play + border);
  const across = Math.max(1, o.across ?? 1),
    up = Math.max(1, o.up ?? 1);
  const each = (room: number, n: number) => (room - (n - 1) * bar) / n;
  if (o.sash === 'sash') return [each(w - 2 * rail, across), each(h / 2 - 1.5 * rail, halfRows(up))];
  if (o.sash === 'casement') return [each((w - post) / 2 - 2 * rail, Math.max(1, Math.round(across / 2))), each(h - 2 * rail, up)];
  if (o.sash === 'shop') return [(w - (across - 1) * post) / across, h * 0.2 - post];
  return [each(w, across), each(h, up)];
}
/**
 * A set-back window as layers of its insert, each a cross-section with how
 * far it stands up from the insert's back, all from the back up: it prints
 * flat with nothing over air. Drawn with its middle at u, its foot at z0.
 */
export function sashLayers(wasm: Wasm, own: Own, o: Opening, { u, z0, wall }: { u: number; z0: number; wall: number }) {
  const { CrossSection } = wasm;
  const { play, border, rail, post } = SASH,
    bar = barOf(),
    deep = sashDepth(wall);
  // Never thinner than two layers of 0.3 mm, nor thicker than the insert.
  const at = (share: number) => Math.min(deep, Math.max(0.6, deep * share));
  const rect = (a0: number, b0: number, a1: number, b1: number) => own(new CrossSection([[[u + a0, z0 + b0], [u + a1, z0 + b0], [u + a1, z0 + b1], [u + a0, z0 + b1]]], 'Positive'));
  const inset = (c: CrossSection, by: number) => own(c.offset(-by, 'Miter', 2, 64));
  const
    h = o.shape === 'round' ? o.width : o.height;
  const hole = own(new CrossSection([outlineOf({ ...o, height: h }).map(([a, b]): [number, number] => [u + a, z0 + b])], 'Positive'));
  const outer = inset(hole, play),
    inner = inset(outer, border);
  const layers: { section: CrossSection; high: number }[] = [];
  const add = (section: CrossSection, high: number) => {
    // Within the insert, an arch's bars too.
    const c = own(section.intersect(outer));
    if (!c.isEmpty()) layers.push({ section: c, high });
  };
  add(own(outer.subtract(inner)), deep);
  const e = play + border;
  // A light: its rails round it and bars between its panes.
  const light = (a0: number, b0: number, a1: number, b1: number, across: number, up: number, rails: number, bars: number, wide: number = rail) => {
    const area = own(rect(a0, b0, a1, b1).intersect(inner)),
      clear = inset(area, wide);
    if (wide > 0) add(own(area.subtract(clear)), at(rails));
    // A hair into the rails, so a bar and a rail are one body.
    const lines: CrossSection[] = [];
    const x0 = a0 + wide, x1 = a1 - wide, y0 = b0 + wide, y1 = b1 - wide;
    for (let k = 1; k < across; k++) {
      const a = x0 + (k * (x1 - x0)) / across;
      lines.push(rect(a - bar / 2, b0, a + bar / 2, b1));
    }
    for (let k = 1; k < up; k++) {
      const b = y0 + (k * (y1 - y0)) / up;
      lines.push(rect(a0, b - bar / 2, a1, b + bar / 2));
    }
    if (lines.length) add(own(own(CrossSection.union(lines)).intersect(own(area.offset(0.1, 'Miter', 2, 64)))), at(bars));
  };
  const B = e, T = h - e;
  const across = Math.max(1, o.across ?? 1),
    up = Math.max(1, o.up ?? 1);
  // The posts between the windows of a group: up from the back, as far as the moulding round them; behind boards no higher than the rest.
  for (const [a, b] of postsOf(o, e)) add(rect(a - 0.05, B - 0.1, b + 0.05, T + 0.1), (o as { state?: string }).state ? deep : wall + (o.frame ? TRIM.out : 0));
  for (const [L, R] of lightsOf(o, e)) {
    const C = (L + R) / 2;
    if (o.sash === 'sash') {
      // The upper sash in front of the lower one, their rails meeting half-way up.
      const mid = (B + T) / 2;
      light(L, B, R, mid + rail / 2, across, halfRows(up), 0.6, 0.45);
      light(L, mid - rail / 2, R, T, across, halfRows(up), 0.85, 0.6);
    } else if (o.sash === 'casement') {
      add(rect(C - post / 2, B - 0.1, C + post / 2, T + 0.1), deep);
      const n = Math.max(1, Math.round(across / 2));
      light(L, B, C - post / 2, T, n, up, 0.75, 0.5);
      light(C + post / 2, B, R, T, n, up, 0.75, 0.5);
    } else if (o.sash === 'industrial') {
      light(L, B, R, T, across, up, 0.7, 0.55, 0);
      // An opening light over the middle panes, its frame standing up.
      if (across >= 3 && up >= 3) {
        const cw = (R - L) / across, ch = (T - B) / up;
        const i = Math.floor((across - 1) / 2), j = Math.floor((up - 1) / 2);
        const box = own(rect(L + i * cw - bar / 2, B + j * ch - bar / 2, L + (i + 1) * cw + bar / 2, B + (j + 1) * ch + bar / 2).subtract(rect(L + i * cw + bar / 2, B + j * ch + bar / 2, L + (i + 1) * cw - bar / 2, B + (j + 1) * ch - bar / 2)));
        add(box, at(0.85));
      }
    } else if (o.sash === 'shop') {
      // Tall panes, a row of small lights over a transom.
      const line = B + (T - B) * 0.8;
      for (let k = 1; k < across; k++) {
        const a = L + (k * (R - L)) / across;
        add(rect(a - post / 2, B - 0.1, a + post / 2, T + 0.1), deep);
      }
      add(rect(L - 0.1, line - post / 2, R + 0.1, line + post / 2), at(0.85));
      const n = across * 2;
      for (let k = 1; k < n; k += 2) {
        const a = L + (k * (R - L)) / n;
        add(rect(a - bar / 2, line, a + bar / 2, T + 0.1), at(0.5));
      }
    }
  }
  return layers;
}

/** The outline of an opening: points [u, z] round it, u from its middle, z from its foot, counter-clockwise. */
export function outlineOf({ shape = 'square', width: w, height: h }: { shape?: string; width: number; height: number }): Ring {
  if (shape === 'round') {
    const r = w / 2;
    return Array.from({ length: SEGMENTS }, (_, k): [number, number] => [r * Math.cos((2 * Math.PI * k) / SEGMENTS), r + r * Math.sin((2 * Math.PI * k) / SEGMENTS)]);
  }
  if (shape === 'arch') {
    const r = w / 2,
      spring = h - r;
    const top = Array.from({ length: SEGMENTS / 2 + 1 }, (_, k): [number, number] => [r * Math.cos((Math.PI * k) / (SEGMENTS / 2)), spring + r * Math.sin((Math.PI * k) / (SEGMENTS / 2))]);
    return [[-r, 0], [r, 0], ...top];
  }
  if (shape === 'segment') {
    // A passage under a flat arch (passage.ts): a part of a circle.
    const s = segmentRise(w, h), r = (w * w) / (8 * s) + s / 2, a = Math.asin(w / 2 / r);
    return [[-w / 2, 0], [w / 2, 0], ...Array.from({ length: SEGMENTS / 2 + 1 }, (_, k): [number, number] => { const t = a - (4 * a * k) / SEGMENTS; return [r * Math.sin(t), h - r + r * Math.cos(t)]; })];
  }
  if (shape === 'pointed') {
    // Two arcs of radius 3/4 of the width, each centred a quarter of the width over on the far side.
    const r = 0.75 * w,
      c = r - w / 2,
      spring = h - riseOf('pointed', w),
      end = Math.acos(c / r);
    const n = SEGMENTS / 2;
    // Up the right arc from its side to the apex, then down the left arc to its side.
    const right = Array.from({ length: n + 1 }, (_, k): [number, number] => [-c + r * Math.cos((end * k) / n), spring + r * Math.sin((end * k) / n)]);
    const left = Array.from({ length: n }, (_, k): [number, number] => {
      const a = Math.PI - end + (end * (k + 1)) / n;
      return [c + r * Math.cos(a), spring + r * Math.sin(a)];
    });
    return [[-w / 2, 0], [w / 2, 0], ...right, ...left];
  }
  return [[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]];
}

/**
 * An opening drawn in the wall's plane, its middle at u and its foot at z0:
 * the hole; its frame (k wide, bars between its panes); its ledge, lintel and
 * shutters standing out of the face; a door's leaf. Each is a cross-section
 * with the depths it spans, out from the face (negative: into the wall).
 * `sink` is how far what stands out reaches into the face, to fill the joints
 * of a texture under it.
 */
export function openingShapes(
  wasm: Wasm,
  own: Own,
  o: Opening,
  { u, z0, wall: t, k, depth: fd, bar, sink = 0.1 }: { u: number; z0: number; wall: number; k: number; depth: number; bar: number; sink?: number },
) {
  const { CrossSection } = wasm;
  const at = (pts: Ring) => pts.map(([a, b]): [number, number] => [u + a, z0 + b]);
  const poly = (pts: Ring) => own(new CrossSection([at(pts)], 'Positive'));
  const rect = (a0: number, b0: number, a1: number, b1: number) => poly([[a0, b0], [a1, b0], [a1, b1], [a0, b1]]);
  const w = o.width,
    h = o.height;
  const shape = poly(outlineOf(o));
  const out: OpeningParts = { hole: shape, frame: null, relief: [], leaf: null };
  const kf = o.frame ? k : 0;
  if (o.frame) {
    // A band round it, open at the foot of a door; bars between a window's panes, within it.
    let band = own(own(shape.offset(k, o.shape === 'square' ? 'Miter' : 'Round', 2, 64)).subtract(shape));
    if (o.type === 'door') band = own(band.intersect(rect(-w, 0, w, h + 2 * k + 1)));
    const bars: CrossSection[] = [];
    if (o.type === 'window') {
      for (const [a0, a1] of lightsOf(o)) for (let j = 1; j < o.across; j++) {
        const a = a0 + (j * (a1 - a0)) / o.across;
        bars.push(rect(a - bar / 2, -0.01, a + bar / 2, h + 0.01));
      }
      for (const [a0, a1] of postsOf(o)) bars.push(rect(a0, -0.01, a1, h + 0.01));
      for (let j = 1; j < o.up; j++) {
        const b = (j * h) / o.up;
        bars.push(rect(-w / 2 - 0.01, b - bar / 2, w / 2 + 0.01, b + bar / 2));
      }
    }
    if (bars.length) band = own(band.add(own(own(CrossSection.union(bars)).intersect(own(shape.offset(0.01, 'Miter', 2, 64))))));
    out.frame = { section: band, from: 0, to: fd };
    // Not where a counter, a flap or an awning is glued on the frame.
    const held = o as { counter?: boolean; flap?: boolean; awning?: number };
    if (o.group && !held.counter && !held.flap && !held.awning) {
      // A second layer round them all and up their posts, a step in from the sides of the first.
      const step = Math.min(k * 0.3, 0.9), posts = postsOf(o).map(([a0, a1]) => rect(a0 + step * 0.7, -step - 0.01, a1 - step * 0.7, h + step + 0.01));
      const ring = own(own(shape.offset(k - step, 'Miter', 2, 64)).subtract(own(shape.offset(step, 'Miter', 2, 64))));
      out.frame.over = { section: own(CrossSection.union([ring, ...posts])), to: fd + Math.max(0.5, fd * 0.35) };
    }
  }
  const B = TRIM.beyond;
  // A sill ledge under a window, out beyond it each side.
  if (o.ledge) out.relief.push({ section: rect(-w / 2 - kf - B, -kf - TRIM.ledge, w / 2 + kf + B, -kf), from: -sink, to: TRIM.out, paint: 'trim' });
  // Pilasters beside a door, each on a block, up to what stands over it.
  if (o.jambs) {
    const J = HEAD.jamb, foot = Math.min(6 * (J / 4), h / 5);
    for (const side of [-1, 1]) {
      const a0 = side < 0 ? -w / 2 - kf - J : w / 2 + kf;
      out.relief.push({ section: rect(a0, 0, a0 + J, h + kf + 0.01), from: -sink, to: TRIM.out * 0.8, paint: 'trim' });
      out.relief.push({ section: rect(a0, 0, a0 + J, foot), from: -sink, to: HEAD.out * 0.8, paint: 'trim' });
      // A flute down its middle, where a nozzle can leave one.
      if (J >= 3) out.relief.push({ section: rect(a0 + J / 2 - 0.4, foot + 1.5, a0 + J / 2 + 0.4, h + kf - 1.5), from: TRIM.out * 0.8 - 0.4, to: TRIM.out * 0.8 + 0.5, cut: true, paint: 'trim' });
    }
  }
  // A lintel: a block over a square opening; over an arch, a ring of stones round it.
  if (o.lintel && (o.head ?? 'block') !== 'block') headShapes();
  else if (o.lintel) {
    if (o.shape === 'square') out.relief.push({ section: rect(-w / 2 - kf - B, h + kf, w / 2 + kf + B, h + kf + TRIM.lintel), from: -sink, to: TRIM.out, paint: 'trim' });
    else {
      const spring = o.shape === 'round' ? h / 2 : h - riseOf(o.shape, w);
      const ring = own(own(own(shape.offset(kf + TRIM.lintel, 'Round', 2, 64)).subtract(own(shape.offset(kf, 'Round', 2, 64)))).intersect(rect(-w, spring, w, h + w)));
      out.relief.push({ section: ring, from: -sink, to: TRIM.out, paint: 'trim' });
    }
  }
  // Shutters: a panel each side, half as wide as the window, as high, standing out; or closed in the window. A box of plants under it.
  const drawing = { wasm, own, rect, poly, sink, trim: TRIM };
  if (o.shutters) out.relief.push(...shutterShapes(drawing, o, kf, t));
  if (o.boxed) out.relief.push(...boxShapes(drawing, o, kf, o.ledge ? TRIM.ledge : 0, Math.imul(Math.round(u * 4), 613) + Math.imul(Math.round(z0 * 4), 89) + 7));
  // A door's leaf: in the back of the doorway, as thick as TRIM.leaf, its back on the inside face of the wall.
  if (o.type === 'door' && o.leaf !== 'open') {
    const leaf: DoorLeaf = { section: shape, from: -t, to: -t + TRIM.leaf, cuts: [] };
    const inset = leafBorder(o.leaf, w, h);
    if (o.leaf === 'panels') {
      // Four panels, two by two, each a shallow recess.
      const spring = h - riseOf(o.shape, w);
      const pw = (w - 3 * inset) / 2,
        ph = (Math.min(spring, h) - 3 * inset) / 2;
      if (pw > 2 && ph > 2) for (const i of [0, 1]) for (const j of [0, 1]) leaf.cuts.push(rect(-w / 2 + inset + i * (pw + inset), inset + j * (ph + inset), -w / 2 + inset + i * (pw + inset) + pw, inset + j * (ph + inset) + ph));
    }
    if (o.leaf === 'six' || o.leaf === 'fanlight') {
      // Two columns of panels: small ones between tall ones; each a raised field in a sunk border.
      const spring = h - riseOf(o.shape, w),
        top = o.leaf === 'fanlight' ? h * 0.78 : spring;
      const rows = o.leaf === 'six' ? [0.36, 0.42, 0.22] : [0.42, 0.58];
      const pw = (w - 3 * inset) / 2,
        room = top - (rows.length + 1) * inset;
      let b = inset;
      for (const share of rows) {
        const ph = room * share;
        if (pw > 2 && ph > 2)
          for (const i of [0, 1]) {
            const a = -w / 2 + inset + i * (pw + inset),
              full = rect(a, b, a + pw, b + ph);
            // A field in the middle only where the groove round it, 0.8 mm, leaves one worth printing.
            leaf.cuts.push(pw > 4 && ph > 4 ? own(full.subtract(rect(a + 0.8, b + 0.8, a + pw - 0.8, b + ph - 0.8))) : full);
          }
        b += ph + inset;
      }
      if (o.leaf === 'fanlight') {
        const glass = own(rect(-w / 2, top + inset / 2, w / 2, h + 1).intersect(own(shape.offset(-inset / 2, 'Round', 2, 64))));
        const clear = own(glass.subtract(own(CrossSection.union([-1, 1].map((q) => rect((q * w) / 6 - barOf() / 2, top, (q * w) / 6 + barOf() / 2, h + 1))))));
        if (clear.area() > 0.01) leaf.glass = clear;
      }
    }
    if (o.leaf === 'planks') for (let a = -w / 2 + TRIM.plank; a < w / 2 - 1; a += TRIM.plank) leaf.cuts.push(rect(a - TRIM.groove / 2, -0.01, a + TRIM.groove / 2, h + 0.01));
    if (o.leaf === 'glazed') {
      // Glazed above the middle rail, a panel below it: each only where it has room.
      const glass = own(rect(-w / 2 + inset, h / 2, w / 2 - inset, h + 1).intersect(own(shape.offset(-inset, 'Round', 2, 64))));
      if (glass.area() > 0.01) leaf.glass = glass;
      if (h / 2 - 2 * inset > 0.1) leaf.cuts.push(rect(-w / 2 + inset, inset, w / 2 - inset, h / 2 - inset));
    }
    if (o.leaf === 'small') smallWindow({ own, wasm, rect }, leaf, w, h - riseOf(o.shape, w), inset, TRIM.deep);
    if (o.handle) handleOn({ own, rect, wasm }, leaf, o.handle, w, h - riseOf(o.shape, w), inset);
    leaf.cuts = leaf.cuts.map((c) => own(c.intersect(shape)));
    out.leaf = leaf;
  }
  return out;
  // What stands over an opening other than a plain block. Each layer lies within the one under it, so it prints face up as part of the wall.
  function headShapes() {
    const trim = (section: CrossSection, to: number) => out.relief.push({ section, from: -sink, to, paint: 'trim' });
    const joint = Math.max(0.4, HEAD.joint),
      foot = h + kf,
      half = headHalf(o, k);
    if (o.head === 'hood') {
      const H = HEAD.hood;
      trim(rect(-half + B, foot, half - B, foot + H), HEAD.out * 0.35);
      trim(rect(-half + B / 2, foot + H * 0.5, half - B / 2, foot + H), HEAD.out * 0.7);
      trim(rect(-half, foot + H * 0.72, half, foot + H), HEAD.out);
      return;
    }
    if (o.head === 'pediment') {
      const H = HEAD.pediment, rise = HEAD.rise * half, band = H * 0.6;
      const gable = poly([[-half, foot + H], [half, foot + H], [0, foot + H + rise]]);
      trim(rect(-half + B, foot, half - B, foot + H), HEAD.out * 0.35);
      trim(rect(-half, foot + H * 0.45, half, foot + H + 0.01), HEAD.out);
      trim(gable, HEAD.out * 0.4);
      const field = own(gable.offset(-band, 'Miter', 4));
      trim(field.isEmpty() ? gable : own(gable.subtract(field)), HEAD.out);
      return;
    }
    // Bricks on end, or wedges: over a square opening a flat arch, over an arch a ring of them.
    const H = overOf(o),
      stones = o.head === 'keystone',
      ringH = stones ? H * 0.8 : H;
    const cuts: CrossSection[] = [];
    let body: CrossSection;
    const ray = (cx: number, cz: number, a: number, r0: number, r1: number) => {
      const [c, s] = [Math.cos(a), Math.sin(a)], q = joint / 2;
      return poly([[cx + c * r0 + s * q, cz + s * r0 - c * q], [cx + c * r1 + s * q, cz + s * r1 - c * q], [cx + c * r1 - s * q, cz + s * r1 + c * q], [cx + c * r0 - s * q, cz + s * r0 + c * q]]);
    };
    if (o.shape === 'square') {
      const a = w / 2 + kf + (o.jambs ? HEAD.jamb : 0);
      body = poly([[-a, foot], [a, foot], [a + B, foot + ringH], [-a - B, foot + ringH]]);
      // An odd number, so one stands in the middle; each joint leans as the ends do.
      let n = Math.max(3, Math.round((2 * a) / (stones ? 7 * (HEAD.keystone / 7) : HEAD.brick + joint)));
      if (n % 2 === 0) n++;
      for (let i = 1; i < n; i++) {
        const f = (2 * i) / n - 1, p = f * a, q = f * (a + B);
        cuts.push(poly([[p - joint / 2, foot - 0.1], [p + joint / 2, foot - 0.1], [q + joint / 2, foot + ringH + 0.1], [q - joint / 2, foot + ringH + 0.1]]));
      }
    } else {
      const spring = o.shape === 'round' ? h / 2 : h - riseOf(o.shape, w);
      const r = w / 2 + kf;
      body = own(own(own(shape.offset(kf + ringH, 'Round', 2, 64)).subtract(own(shape.offset(kf, 'Round', 2, 64)))).intersect(rect(-w - H, spring, w + H, h + w + H)));
      let n = Math.max(5, Math.round((Math.PI * r) / (stones ? 6 * (HEAD.keystone / 7) : HEAD.brick + joint)));
      if (n % 2 === 0) n++;
      for (let i = 1; i < n; i++) cuts.push(ray(0, spring, (Math.PI * i) / n, 0, 2 * (h + w)));
    }
    const face = stones ? TRIM.out * 0.8 : 0.6;
    // Bricks are the wall's own colour; stones are trim.
    out.relief.push({ section: body, from: -sink, to: face, ...(stones && { paint: 'trim' as const }) });
    if (cuts.length) out.relief.push({ section: own(own(CrossSection.union(cuts)).intersect(body)), from: face - 0.4, to: face + 0.5, cut: true, ...(stones && { paint: 'trim' as const }) });
    if (stones) {
      // Standing out over the cuts, so it goes on after them: drawn as a layer of its own above the face.
      const kw = 3.2 * (HEAD.keystone / 7);
      const top = o.shape === 'square' ? foot : h + kf;
      out.key = { section: poly([[-kw * 0.7, top], [kw * 0.7, top], [kw, top + H], [-kw, top + H]]), from: -sink, to: HEAD.out, paint: 'trim' };
    }
  }
}
