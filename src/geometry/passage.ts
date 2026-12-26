// A passage right through the ground floor of a box building, an extra
// (extras.ts): an archway from one wall straight through to the opposite one.
// Its two mouths are openings like a door's to the rest of the building
// (storeyStack lists them), so textures, bands and seams keep clear of them; the
// walls and the ceiling inside are parts of their own, standing on the floor
// between the two walls. With the track running through, the walls and the base
// are open right down to the table.
// Drawn with u across the passage from its middle and z up from its floor.
import { num, pick, type Field } from './extra-fields.ts';
import { painted, tagged } from './building-texture.ts';
import { outlineOf, segmentRise, sideOf, overOf, underOf } from './opening-shapes.ts';
import { textWidth } from './lettering.ts';
import { half, halves, rect } from './plain-shapes.ts';
import { LIFT_FIELDS, type LiftSettings } from './drop-back.ts';
import type { PlainPart, Tools } from './plain-kind.ts';
import { detailScale } from './thickness.ts';
import type { CrossSection, Manifold, Ring, Vec2, Vec3 } from '../types.ts';

type Wall = 'front' | 'back' | 'left' | 'right';
export const PASSAGE_TOPS = [['arch', 'Round arch'], ['segment', 'Flat arch'], ['pointed', 'Pointed arch'], ['square', 'Straight across']] as const;
export const PASSAGE_FIELDS: readonly Field[] = [
  pick('way', 'Runs', 'front', ['front', 'From the front to the back'], ['side', 'From the left to the right']),
  num('at', 'Its middle, from the left end or from the front', 60, 0, 1500),
  num('width', 'Width inside', 40, 14, 420), num('height', 'Height inside', 52, 16, 400),
  pick('top', 'Top', 'arch', ...PASSAGE_TOPS.map(([id, label]): [string, string] => [id, label])),
  pick('track', 'Track runs through', 'no', ['no', 'No: it has a floor'], ['yes', 'Yes: open down to the table']),
  pick('edge', 'Round both ends', 'stones', ['none', 'Nothing'], ['band', 'A smooth band'], ['stones', 'Cut stones'], ['key', 'Cut stones and a keystone']),
  num('edgeWide', 'Stones, how wide', 6, 3, 20),
  pick('inside', 'Inside', 'plain', ['plain', 'Smooth'], ['boards', 'Boards along it']),
  ...LIFT_FIELDS,
];
export interface PassageSettings { way: 'front' | 'side'; at: number; width: number; height: number; top: string; track: string; edge: string; edgeWide: number; inside: string; seat?: LiftSettings['seat']; seatPlay?: string; grip?: string }

/** What a passage needs to know of its building: the building itself, and what stands round it on the plan. */
export interface PassageHouse {
  width: number; depth: number; height: number; roof: string;
  openings: readonly { wall: string; type: string; at: number; width: number; height: number; sill?: number; frame?: boolean; step?: boolean; ledge?: boolean; shutters?: boolean; lintel?: boolean; jambs?: boolean }[];
  [key: string]: any;
}
/** Sizes inside a building: how thick its walls are, how far from its corners a passage keeps, what hangs under a ceiling, and the wall kept between two openings. */
export interface InsideRoom { wall: number; play: number; corner: number; hangs: number; between: number }
/** Something in the way: on a wall ([u0, z0, u1, z1] from its left end and above the floor), or on the plan. */
export interface InTheWay { name: string; wall?: Wall; on?: readonly number[]; box?: readonly number[] }

const mm = (v: number) => String(Math.round(v * 10) / 10);
/** How thick the walls and the ceiling inside are. */
const lining = () => Math.max(1.6, 2 * detailScale());
/** Wider than this the lining comes in a left and a right half. */
const WIDEST = 180;
const isPassage = (e: { type: string }) => e.type === 'passage';
export const passagesOf = (b: { extras?: readonly any[] }): PassageSettings[] => (Array.isArray(b.extras) ? b.extras.filter((e) => e && isPassage(e)) : []);
/** Whether the table is open under it for the track. */
export const isOpen = (e: PassageSettings) => e.track === 'yes';
const stones = (e: PassageSettings) => (e.edge === 'none' ? 0 : e.edgeWide);
const keyHigh = (e: PassageSettings) => (e.edge === 'key' ? e.edgeWide * 0.35 : 0);
/** Where a passage comes out: the two walls, and its middle along each from its left end as you look at it. */
export const mouthsOf = (e: Pick<PassageSettings, 'way' | 'at'>, b: { width: number; depth: number }): { wall: Wall; at: number }[] =>
  (e.way === 'side' ? [{ wall: 'right', at: e.at }, { wall: 'left', at: b.depth - e.at }] : [{ wall: 'front', at: e.at }, { wall: 'back', at: b.width - e.at }]);

const riseOf = (e: PassageSettings) => (e.top === 'arch' ? e.width / 2 : e.top === 'pointed' ? e.width * Math.SQRT1_2 : e.top === 'segment' ? segmentRise(e.width, e.height) : 0);
/** An opening of the ground floor, as storeyStack lists it: nothing in it, its stones round it. */
export interface Mouth { wall: Wall; type: 'passage'; at: number; width: number; height: number; sill: 0; frame: false; shape: string; edge: number; mouth: PassageSettings }
export const passageMouths = (b: { width: number; depth: number; extras?: readonly any[] }): Mouth[] =>
  passagesOf(b).filter((e) => [e.at, e.width, e.height].every(Number.isFinite)).flatMap((e) =>
    mouthsOf(e, b).map((m): Mouth => ({ ...m, type: 'passage', width: e.width, height: e.height, sill: 0, frame: false, shape: e.top, edge: stones(e) + keyHigh(e), mouth: e })));

/** The strip a passage takes of the ground floor's plan, its walls included; `past`: how far it goes on outside the building. */
export function passageStrip(e: PassageSettings, b: { width: number; depth: number }, past = 0, by = lining()): [number, number, number, number] {
  const h = e.width / 2 + by;
  return e.way === 'side' ? [-past, e.at - h, b.width + past, e.at + h] : [e.at - h, -past, e.at + h, b.depth + past];
}
const cross = (a: readonly number[], c: readonly number[], by = 0) => a[0] < c[2] + by && c[0] < a[2] + by && a[1] < c[3] + by && c[1] < a[3] + by;

/** What is in the walls and against them where a passage could come out. */
function inTheWay(b: PassageHouse, garage: readonly { x: number; width: number; height?: number }[]): InTheWay[] {
  const k = detailScale(), out: InTheWay[] = [], H = b.height;
  for (const o of b.openings) {
    const side = sideOf(o as never) + (o.step ? 4 * k : 0), f = o.frame ? 3 * k : 0;
    out.push({ name: 'the ' + o.type + ' at ' + mm(o.at) + ' mm in the ' + o.wall + ' wall', wall: o.wall as Wall, on: [o.at - o.width / 2 - side - f, (o.sill ?? 0) - underOf(o as never) - f, o.at + o.width / 2 + side + f, (o.sill ?? 0) + o.height + f + overOf(o as never)] });
  }
  for (const d of garage) out.push({ name: 'the garage door', wall: 'front', on: [d.x, 0, d.x + d.width, b.numbers ? H : (d.height ?? H)] });
  for (const p of b.patches ?? []) out.push({ name: 'the patch at ' + mm((p.start + p.end) / 2) + ' mm on the ' + p.wall + ' wall', wall: p.wall, on: [p.start, p.from ?? 0, p.end, p.to ?? H] });
  for (const l of b.lettering ?? []) { const w = textWidth(l.text, l.height) / 2; out.push({ name: 'the lettering on the ' + l.wall + ' wall', wall: l.wall, on: [l.at - w, l.up - l.height / 2, l.at + w, l.up + l.height / 2] }); }
  const n = b.upper?.length ?? 0;
  (b.damage ?? []).forEach((d: any, i: number) => {
    const kind = d?.kind ?? 'top', at = kind === 'top' ? n : d.storey ?? 0;
    if (at !== 0) return;
    out.push({ name: 'broken piece ' + (i + 1), wall: d.wall, on: [d.at - d.width / 2, kind === 'top' ? H - d.depth : d.above ?? 0, d.at + d.width / 2, kind === 'top' ? H + 1e3 : (d.above ?? 0) + d.depth] });
  });
  if (b.sign === 'fascia') out.push({ name: 'the sign', wall: 'front', on: [(b.width - b.signWidth) / 2, H - b.signHeight - 1, (b.width + b.signWidth) / 2, H + 1] });
  let sum = 0;
  if (b.rooms) for (const v of b.rooms.sizes.slice(0, -1)) { sum += v; const t = 1.7; out.push({ name: 'the wall between two rooms', box: b.rooms.along === 'width' ? [sum - t, 0, sum + t, b.depth] : [0, sum - t, b.width, sum + t] }); }
  return out;
}

/**
 * A passage that cannot be is refused, with a value that works. `near`: what
 * stands beside the building or hangs on its walls.
 */
export function checkPassage(b: PassageHouse, e: PassageSettings, name: string, room: InsideRoom, garage: readonly { x: number; width: number; height?: number }[], near: readonly InTheWay[], others: readonly { e: PassageSettings; name: string }[]) {
  const k = detailScale(), T = lining(), [front, back] = mouthsOf(e, b).map((m) => m.wall), long = e.way === 'side' ? b.depth : b.width;
  if (b.lane) throw Error(name + ': this garage has the track running into it already. Take that off first, or leave the passage out.');
  if (b.open || b.lean || (b.wallStyle ?? 'solid') !== 'solid') throw Error(name + ' needs solid, upright walls on the ground floor: choose those first.');
  for (const w of [front, back]) if (b.leaveOut?.includes(w)) throw Error(name + ' comes out in the ' + w + ' wall, which is left out: put that wall back, or let the passage run the other way.');
  if (b.steel) throw Error(name + ' has no room beside steel frames: take the steelwork off, or leave the passage out.');
  if (isOpen(e) && b.standType !== 'none') throw Error(name + ': the track runs through on the table, and this building is on a stand. Let the building stand on the table, or choose No for Track runs through.');
  if (b.access !== 'none' && [front, back].includes(b.accessWall)) throw Error(name + ' comes out where the way up outside is: put that against the ' + (e.way === 'side' ? 'front or the back' : 'left or the right') + ' wall.');
  const E = stones(e);
  // How high: under the frame that hangs below the ceiling, with its stones on the wall.
  const most = Math.floor((b.height - Math.max(room.hangs + 0.3 + T, E + keyHigh(e) + 0.8, room.between)) * 10) / 10, least = riseOf(e) + 4 * k;
  if (e.height > most + 0.011) throw Error(name + ' is too high for the ground floor: at most ' + mm(most) + ' mm, or make the ground floor higher.');
  if (e.height < least - 0.011) {
    const say = least <= most ? 'make it at least ' + mm(Math.ceil(least * 10) / 10) + ' mm high' : 'at this width choose Straight across or Flat arch';
    throw Error(name + ': a ' + (e.top === 'pointed' ? 'pointed' : 'round') + ' arch ' + mm(e.width) + ' mm wide rises ' + mm(riseOf(e)) + ' mm; ' + say + '.');
  }
  // How near the corners: clear of their braces inside, and with its stones on the wall.
  const side = Math.max(room.corner + T, room.wall + room.between, E + 1), widest = long - 2 * side;
  if (e.width > widest + 0.011) throw Error(name + ' is too wide for these walls: at most ' + mm(Math.floor(widest * 10) / 10) + ' mm.');
  const things = [...inTheWay(b, garage), ...near], strip = (q: PassageSettings) => passageStrip(q, b, 0, T + 0.3);
  const clash = (q: PassageSettings): string | null => {
    const gap = Math.max(E + 1.2 * k, room.between), mouths = mouthsOf(q, b), h = q.width / 2 + gap, high = q.height + E + keyHigh(e) + 1.2 * k;
    for (const t of things) {
      if (t.on) for (const m of mouths) if (t.wall === m.wall && t.on[0] < m.at + h && t.on[2] > m.at - h && t.on[1] < high) return t.name;
      // On the plan: what stands inside in its way, or outside where it comes out.
      if (t.box && cross(t.box, passageStrip(q, b, isOpen(q) ? 400 * k : 30 * k, T + 0.3))) return t.name;
    }
    for (const o of others) if (cross(strip(q), strip(o.e), room.between + 2 * E)) return o.name.toLowerCase();
    return null;
  };
  const lo = side + e.width / 2, hi = long - lo, inside = e.at > lo - 0.011 && e.at < hi + 0.011, hit = clash(e);
  if (inside && !hit) return;
  const from = e.way === 'side' ? ' mm from the front' : ' mm from the left end';
  const places = [lo, ...Array.from({ length: Math.max(0, Math.floor(hi) - Math.ceil(lo) + 1) }, (_, i) => Math.ceil(lo) + i), hi].filter((at) => !clash({ ...e, at })).sort((p, q) => Math.abs(p - e.at) - Math.abs(q - e.at));
  const why = hit ? name + ' runs into ' + hit : name + ' reaches into a corner';
  // Rounded into the wall, not out of it.
  if (places.length) { const at = places[0]; throw Error(why + ': put its middle at ' + mm(at === lo ? Math.min(hi, Math.ceil(lo * 10) / 10) : at === hi ? Math.max(lo, Math.floor(hi * 10) / 10) : at) + from + ', or move what is there.'); }
  // Nowhere as wide as it is: how narrow it would have to be, and where.
  for (let w = Math.floor(e.width) - 1; w >= 14 * k; w--) {
    const q = { ...e, width: w }, a = side + w / 2;
    for (let at = Math.ceil(a); at <= long - a; at++) if (!clash({ ...q, at })) throw Error(why + ': there is room for one ' + mm(w) + ' mm wide with its middle at ' + mm(at) + from + '. Or move what is there.');
  }
  const crossed = things.find((t) => t.box && t.name === hit) || others.some((o) => o.name.toLowerCase() === hit && o.e.way !== e.way);
  throw Error(why + (crossed ? ': let it run ' + (e.way === 'side' ? 'from the front to the back' : 'from the left to the right') + ', or take one of them off.' : ': take one of them off.'));
}

/* ---------- Its shape ---------- */

/** Its outline, its foot so far under its floor; the same points as the holes in the walls. */
const outline = (e: PassageSettings, down = 0): Ring => outlineOf({ shape: e.top, width: e.width, height: e.height }).map(([u, z]) => [u, z < 1e-6 ? -down : z]);
/** Places along the passage's outline from the left foot over the top to the right one, and which way is out of it there. */
function around(e: PassageSettings, pitch: number): { p: Vec2; out: Vec2 }[] {
  const ring = outline(e), line = [...ring.slice(2)].reverse().map((p): Vec2 => [p[0], p[1]]);
  line.unshift([-e.width / 2, 0]);
  line.push([e.width / 2, 0]);
  const pts = line.filter((p, i) => !i || Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) > 1e-6), lens = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1])), all = lens.reduce((a, v) => a + v, 0);
  const n = Math.max(3, Math.round(all / pitch)), out: { p: Vec2; out: Vec2 }[] = [];
  for (let j = 1; j < n; j++) {
    let s = (j * all) / n, i = 0;
    while (i < lens.length - 1 && s > lens[i]) s -= lens[i++];
    const [a, c] = [pts[i], pts[i + 1]], d: Vec2 = [(c[0] - a[0]) / lens[i], (c[1] - a[1]) / lens[i]];
    out.push({ p: [a[0] + d[0] * s, a[1] + d[1] * s], out: [-d[1], d[0]] });
  }
  return out;
}
/** A thin strip across the outline at a place, from `from` to `to` out of it. */
const strip = ({ p, out }: { p: Vec2; out: Vec2 }, wide: number, from: number, to: number): Ring => {
  const a: Vec2 = [p[0] + out[0] * from, p[1] + out[1] * from], c: Vec2 = [p[0] + out[0] * to, p[1] + out[1] * to], n: Vec2 = [(-out[1] * wide) / 2, (out[0] * wide) / 2], ring: Ring = [[a[0] - n[0], a[1] - n[1]], [c[0] - n[0], c[1] - n[1]], [c[0] + n[0], c[1] + n[1]], [a[0] + n[0], a[1] + n[1]]];
  return ring.reduce((s, [x, y], i) => { const [u, v] = ring[(i + 1) % 4]; return s + x * v - u * y; }, 0) > 0 ? ring : [...ring].reverse();
};
/** The band round it, `wide` across, down to its floor. */
function band(T: Tools, e: PassageSettings, wide: number): CrossSection {
  const bore = T.poly(outline(e, 20)), out = T.own(bore.offset(wide, e.top === 'square' ? 'Miter' : 'Round', 2, 96));
  return T.own(T.own(out.subtract(bore)).intersect(T.poly(rect(-1e4, 0, 1e4, 1e4))));
}
/** How far the stones stand out of the wall. */
const PROUD = () => Math.max(0.8, 1.2 * detailScale());
/** The stones round a mouth added to its wall. `on`: a section across the wall at the mouth, from and to so far out of its face; `sink`: how deep they are rooted. */
export function withStones(T: Tools, wall: Manifold, e: PassageSettings, sink: number, on: (section: CrossSection, from: number, to: number) => Manifold): Manifold {
  if (e.edge === 'none') return wall;
  const k = T.k, E = e.edgeWide, p = PROUD(), ring = band(T, e, E);
  let solid = T.own(wall.add(painted(T.own, on(ring, -sink, p), 'trim')));
  if (e.edge === 'band') return solid;
  const joint = Math.max(0.4, 0.6 * k), deep = Math.min(0.5, p * 0.6), key = e.edge === 'key';
  const cuts = around(e, Math.max(2.2, E * 1.15)).filter(({ p: q }) => !key || Math.abs(q[0]) > E * 0.95 || q[1] < e.height * 0.6).map((q) => T.poly(strip(q, joint, -0.2, E * 1.6)));
  if (cuts.length) solid = T.minus(solid, tagged(T.own, on(T.own(T.own(T.wasm.CrossSection.union(cuts)).intersect(ring)), p - deep, p + 1), 'ashlar', 1));
  if (key) {
    const h = e.height, stone = T.poly([[-E * 0.5, h + 0.02], [E * 0.5, h + 0.02], [E * 0.72, h + E * 1.35], [-E * 0.72, h + E * 1.35]]);
    solid = T.own(solid.add(painted(T.own, on(stone, -sink, p + 0.8 * k), 'trim')));
  }
  return solid;
}
/** The walls and the ceiling inside, in the lengths they print in, standing on end: nothing of them hangs over air. */
export function liningParts(e: PassageSettings, b: { width: number; depth: number; baseHeight: number }, room: InsideRoom): PlainPart[] {
  const wide = lining(), gap = 0.2, from = room.wall + gap, L = (e.way === 'side' ? b.width : b.depth) - 2 * from, cuts = halves(0, L), sides = e.width + 2 * wide > WIDEST ? [-1, 1] : [0], axis: Vec3 = e.way === 'side' ? [1, 0, 0] : [0, 1, 0];
  return cuts.flatMap(([a, c], i) => sides.map((s): PlainPart => {
    const cut = half(cuts, i), sideName = s ? (s < 0 ? (e.way === 'side' ? ', front half' : ', left half') : e.way === 'side' ? ', back half' : ', right half') : '';
    return {
      id: 'lining' + (s ? (s < 0 ? '-l' : '-r') : '') + cut.id, name: 'walls and ceiling' + sideName + cut.name, role: 'wall', pose: axis,
      apart: e.way === 'side' ? [i * 10, s * 10, 26] : [s * 10, i * 10, 26],
      make: (T) => {
        let section = band(T, e, wide);
        if (e.inside === 'boards') {
          // Grooves along it: the same all the way, so it still prints standing.
          const lines = around(e, Math.max(2.4, 5 * T.k)).map((q) => T.poly(strip(q, 0.6, -0.3, Math.min(0.5, wide * 0.3))));
          section = T.own(section.subtract(T.own(T.wasm.CrossSection.union(lines))));
        }
        if (s) section = T.own(section.intersect(T.poly(s < 0 ? rect(-1e4, -1, -0.04, 1e4) : rect(0.04, -1, 1e4, 1e4))));
        const z0 = from + a + (i ? 0.04 : 0), z1 = from + c - (i < cuts.length - 1 ? 0.04 : 0);
        return e.way === 'side' ? T.sweep(section, [0, 1, 0], [0, 0, 1], [0, e.at, b.baseHeight], [1, 0, 0], z0, z1) : T.sweep(section, [1, 0, 0], [0, 0, 1], [e.at, 0, b.baseHeight], [0, 1, 0], z0, z1);
      },
    };
  }));
}

/* ---------- The base under it ---------- */

/** The strips the base is open along for the track, on the plan: each leaves one plate more. */
export const openStrips = (b: { width: number; depth: number; extras?: readonly any[] }) => passagesOf(b).filter(isOpen).map((e) => ({ side: e.way === 'side', box: passageStrip(e, b, 50, 0) }));
