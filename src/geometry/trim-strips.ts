// Trim strips on the walls of any building: under its windows, all along
// under a row of them, along the top of a wall, round its floor, at a height;
// and raised panels with a rim, round a row of small windows, a clock or
// nothing at all. They are part of the wall, which prints outside face up:
// each layer lies within the one under it, so nothing hangs. No strip runs
// over a window, a door or anything else that is on the wall already.
import type { CrossSection, Manifold, Own, Vec2, Wasm } from '../types.ts';
import { painted } from './building-texture.ts';
import { detailScale } from './thickness.ts';
import { PAINTS, isPaint, paintKey, type Paint } from './wall-paints.ts';

export const TRIM_PLACES = Object.freeze([
  ['under', 'Under each window'],
  ['row', 'Under the windows, all along the wall'],
  ['top', 'Along the top of the wall'],
  ['floor', 'Round the floor'],
  ['height', 'At a height of its own'],
  ['panel', 'A raised panel with a rim'],
] as const);
/** A strip is the colour of the trim, or a paint of its own. */
export const TRIM_PAINTS: readonly Paint[] = PAINTS;

export interface TrimStrip {
  /** 'all', or one wall. */
  wall: string;
  place: string;
  /** 'trim', the colour the whole building has for its trim, or TRIM_PAINTS. */
  colour: string;
  /** What fills a panel: 'wall', as the wall, 'trim' or a paint. */
  field: string;
  /** How high a strip is; how wide the rim of a panel. */
  high: number;
  /** Its foot above the floor, of a strip at a height and of a panel. */
  from: number;
  /** The top of a panel, and its two ends from the left end of the wall. */
  to: number;
  start: number;
  end: number;
  /** A clock in the middle of a panel, how wide; 0 without. */
  clock: number;
}
export const TRIM_KEYS = Object.freeze(['wall', 'place', 'colour', 'field', 'high', 'from', 'to', 'start', 'end', 'clock'] as const);
const FRESH: TrimStrip = Object.freeze({ wall: 'all', place: 'under', colour: 'trim', field: 'wall', high: 4, from: 0, to: 0, start: 0, end: 0, clock: 0 });
/** At 1:32: at most so many on a storey, how high, a panel at least so large, a clock at least so wide. */
export const TRIMS = Object.freeze({ most: 8, high: [1, 25], rim: [1, 8], panel: 8, clock: 10 } as const);
/** How far the layers stand out at 1:32: the body of a strip, its middle; a panel's field, its rim; a clock's plate, its marks. */
const OUT = { body: 0.8, middle: 1.4, field: 0.7, rim: 1.4, dial: 1.4, marks: 2 };
const out = (key: keyof typeof OUT) => Math.max(key === 'field' || key === 'body' ? 0.4 : 0.8, OUT[key] * detailScale());
/** How far the strips of a storey stand out at most. */
export const trimsOut = (list: readonly TrimStrip[] | undefined) => Math.max(0, ...(list ?? []).map((q) => (q.place === 'panel' ? out(q.clock ? 'marks' : 'rim') : out('middle'))));

const mm = (v: number) => String(Math.round(v * 10) / 10);
const onWall = (q: TrimStrip, wall: string) => q.wall === 'all' || q.wall === wall;

/** A rectangle [u0, z0, u1, z1] on a wall, z from the floor of its storey. */
type Box = readonly number[];
/** A wall a strip can be on, as it is checked: its length, its height, its windows and what is on it. */
export interface TrimmedWall {
  wall: string;
  name: string;
  length: number;
  height: number;
  /** Each window with all that is round it. */
  windows: readonly Box[];
  /** All that a strip keeps clear of, the windows among them. */
  taken: readonly { name: string; box: Box }[];
}

/** Checks the strips of a storey; undefined when there are none, so a building without is saved as it was. */
// any: the strips as saved, checked here.
export function checkTrims(list: any, walls: () => readonly TrimmedWall[], where = ''): TrimStrip[] | undefined {
  if (list == null) return undefined;
  if (!Array.isArray(list) || list.length > TRIMS.most) throw Error('A storey has at most ' + TRIMS.most + ' trim strips' + where + '.');
  if (!list.length) return undefined;
  const all = walls(), k = detailScale(), slack = 0.011;
  // any: a strip as saved.
  return list.map((raw: any, i) => {
    const name = 'Trim strip ' + (i + 1) + where;
    if (!raw || typeof raw !== 'object' || Object.keys(raw).some((key) => !(TRIM_KEYS as readonly string[]).includes(key))) throw Error(name + ' has a setting this version does not know.');
    const q: TrimStrip = { ...FRESH, ...raw };
    if (!TRIM_PLACES.some(([id]) => id === q.place)) throw Error(name + ': choose from the list where it goes.');
    if (q.wall !== 'all' && !all.some((w) => w.wall === q.wall)) throw Error(name + ' is on a wall that is not there: choose another wall.');
    if (q.colour !== 'trim' && !isPaint(TRIM_PAINTS, q.colour)) throw Error(name + ': choose a colour from the list.');
    if (!['wall', 'trim'].includes(q.field) && !isPaint(TRIM_PAINTS, q.field)) throw Error(name + ': choose a colour for the panel from the list.');
    const mine = all.filter((w) => onWall(q, w.wall)), panel = q.place === 'panel', [lo, hi] = panel ? TRIMS.rim : TRIMS.high;
    if (!Number.isFinite(q.high) || q.high < Math.min(lo, lo * k) - slack || q.high > hi * k + slack) throw Error(name + (panel ? ': its rim is ' : ' is ') + mm(Math.min(lo, lo * k)) + ' to ' + mm(hi * k) + ' mm ' + (panel ? 'wide.' : 'high.'));
    if ((q.place === 'under' || q.place === 'row') && !mine.some((w) => w.windows.length)) throw Error(name + ' goes under windows, and ' + (q.wall === 'all' ? 'there are none' + where : 'there are none on that wall') + ': add a window, or choose another place for it.');
    if (q.place === 'height' && (!Number.isFinite(q.from) || q.from < 0 || mine.every((w) => q.from + q.high > w.height + slack))) throw Error(name + ' starts 0 to ' + mm(Math.max(0, Math.max(...mine.map((w) => w.height)) - q.high)) + ' mm above the floor.');
    if (!panel) {
      if (!mine.some((w) => stripAreas(q, w).length)) throw Error(name + ' has no room there: make it lower, or choose another place for it.');
      return { ...FRESH, wall: q.wall, place: q.place, colour: q.colour, high: q.high, ...(q.place === 'height' && { from: q.from }) };
    }
    const L = Math.min(...mine.map((w) => w.length)), H = Math.min(...mine.map((w) => w.height)), least = Math.max(TRIMS.panel * k, 2 * q.high + 2);
    for (const key of ['from', 'to', 'start', 'end', 'clock'] as const) if (!Number.isFinite(q[key])) throw Error(name + ': fill in where the panel starts and ends.');
    if (q.start < -slack || q.end > L + slack || q.from < -slack || q.to > H + slack) throw Error(name + ' lies past the wall: keep it from 0 to ' + mm(L) + ' mm along the wall and from 0 to ' + mm(H) + ' mm up.');
    if (q.end - q.start < least - slack || q.to - q.from < least - slack) throw Error(name + ' is too small: at least ' + mm(least) + ' mm wide and high with a rim this wide.');
    const [c0, c1] = [(q.start + q.end) / 2, (q.from + q.to) / 2];
    if (q.clock) {
      const small = Math.min(TRIMS.clock, TRIMS.clock * k), most = Math.min(q.end - q.start, q.to - q.from) - 2 * q.high - 1;
      if (q.clock < small - slack || q.clock > most + slack) throw Error(name + ': its clock is ' + mm(small) + ' to ' + mm(Math.max(small, most)) + ' mm wide, or 0 for none.');
    }
    for (const w of mine) for (const { name: what, box: [a, b, c, d] } of w.taken) {
      if (c <= q.start || a >= q.end || d <= q.from || b >= q.to) continue;
      const inside = a >= q.start + q.high - slack && c <= q.end - q.high + slack && b >= q.from + q.high - slack && d <= q.to - q.high + slack;
      if (!inside) throw Error(name + ' cuts through ' + what + ' on the ' + w.name + ': make the panel larger or smaller, or move it.');
      if (q.clock && a < c0 + q.clock / 2 && c > c0 - q.clock / 2 && b < c1 + q.clock / 2 && d > c1 - q.clock / 2) throw Error(name + ': the clock is in the middle of the panel, where ' + what + ' is on the ' + w.name + '. Make the clock smaller, or move one of them.');
    }
    return { wall: q.wall, place: q.place, colour: q.colour, field: q.field, high: q.high, from: q.from, to: q.to, start: q.start, end: q.end, clock: q.clock };
  });
}

/** Windows this close together, mm at 1:32, share one strip. */
const JOIN = 7;
/** Where a strip lies on a wall before what is in its way is taken out of it: [u0, z0, u1, z1]. Its ends past the wall's run on round the corner. */
function stripAreas(q: TrimStrip, w: Pick<TrimmedWall, 'length' | 'height' | 'windows'> & { foot?: number; head?: number }): number[][] {
  const { length: L, height: H } = w, foot = w.foot ?? 0, head = w.head ?? H, k = detailScale(), far = 5 * k + 5;
  const level = (z0: number) => (z0 >= foot - 1e-6 && z0 + q.high <= head + 1e-6 ? [[-far, z0, L + far, z0 + q.high]] : []);
  if (q.place === 'top') return level(head - q.high);
  if (q.place === 'floor') return level(foot);
  if (q.place === 'height') return level(Math.max(foot, q.from));
  if (q.place === 'row') return w.windows.length ? level(Math.min(...w.windows.map((b) => b[1])) - q.high) : [];
  const out: number[][] = [];
  for (const [a, b, c] of [...w.windows].sort((p, r) => p[0] - r[0])) {
    const last = out.findLast((r) => Math.abs(r[3] - b) < 0.3 && a - r[2] <= JOIN * k && a >= r[0]);
    if (last) last[2] = Math.max(last[2], c);
    else if (b - q.high >= foot - 1e-6) out.push([a, b - q.high, c, b]);
  }
  return out;
}

export interface TrimSpot extends Pick<TrimmedWall, 'wall' | 'length' | 'height' | 'windows'> {
  /** Kept free of, [u0, z0, u1, z1] from the floor. */
  clear: readonly Box[];
  /** From and up to where there is room: over a band along the foot of the wall, under a cornice. */
  foot: number;
  head: number;
  /** Kept free at its start and its end: corner stones, pilasters. */
  ends: readonly [number, number];
  /** The height of the storey's floor. */
  floor: number;
  /** How deep what stands out reaches into the face. */
  sink: number;
  /** A cross-section in the plane of the wall, from n0 to n1 out from its face. */
  place: (section: CrossSection, n0: number, n1: number) => Manifold;
  /** Cut to the wall's own ends, and under its roof. */
  mitre: (solid: Manifold) => Manifold;
}
/** A wall with its strips and panels, after the joints of its texture are cut. */
export function trimStrips(wasm: Wasm, own: Own, solid: Manifold, list: readonly TrimStrip[] | undefined, w: TrimSpot): Manifold {
  if (!list?.length) return solid;
  const { CrossSection, Manifold } = wasm, k = detailScale();
  const rect = ([a, b, c, d]: Box) => own(new CrossSection([[[a, w.floor + b], [c, w.floor + b], [c, w.floor + d], [a, w.floor + d]]], 'Positive'));
  const all = (list: CrossSection[]) => own(CrossSection.union(list));
  const cut = (s: CrossSection, by: CrossSection | null) => (by && !s.isEmpty() ? own(s.subtract(by)) : s);
  const clear = w.clear.length ? all(w.clear.map(rect)) : null, bits: Manifold[] = [];
  // Never a sliver: what is left of a strip between two windows is wide enough to print, or not there.
  const worth = (s: CrossSection) => { const kept = s.decompose().map(own).filter((q) => { const { min, max } = q.bounds(); return Math.min(max[0] - min[0], max[1] - min[1]) >= 0.8 && q.area() >= 1.2; }); return kept.length ? all(kept) : null; };
  const named = (id: string) => (id === 'wall' ? undefined : id === 'trim' ? id : paintKey(id));
  const lay = (s: CrossSection, to: number, paint: string | undefined) => { if (!s.isEmpty()) { const q = w.mitre(w.place(s, -w.sink, to)); if (!q.isEmpty()) bits.push(painted(own, q, paint)); } };
  // One over another: the panels first, then the strips in turn, each in what is left.
  let used: CrossSection | null = clear;
  const take = (s: CrossSection) => (used = used ? own(used.add(s)) : s);
  for (const q of [...list].sort((a, b) => Number(b.place === 'panel') - Number(a.place === 'panel'))) {
    if (!onWall(q, w.wall)) continue;
    const paint = named(q.colour);
    if (q.place === 'panel') {
      if (q.end > w.length + 0.02) continue;
      const box: Box = [q.start, q.from, q.end, q.to], whole = worth(cut(rect(box), used));
      if (!whole) continue;
      const r = q.high, field = rect([q.start + r, q.from + r, q.end - r, q.to - r]);
      lay(whole, out('field'), named(q.field));
      lay(cut(whole, field), out('rim'), paint);
      if (q.clock) for (const { section, to, tone } of dial(q.clock / 2, [(q.start + q.end) / 2, w.floor + (q.from + q.to) / 2])) lay(section, to, tone ?? paint);
      take(rect(box));
      continue;
    }
    const parts = stripAreas(q, w).map(rect);
    if (!parts.length) continue;
    let area = all(parts);
    if (w.ends[0] || w.ends[1]) area = own(area.intersect(rect([w.ends[0] || -99, -99, w.length + (w.ends[1] ? -w.ends[1] : 99), w.height + 99])));
    const left = worth(cut(area, used));
    if (!left) continue;
    lay(left, out('body'), paint);
    // Its middle stands out a little more, where it is high enough for a step at each side.
    const step = Math.max(0.5, Math.min(q.high * 0.22, 1.2 * k)), mid = own(left.intersect(all(stripAreas(q, w).map(([a, b, c, d]) => rect([a, b + step, c, d - step])))));
    if (q.high - 2 * step >= 0.8) lay(mid, out('middle'), paint);
    take(left);
  }
  return bits.length ? own(solid.add(own(Manifold.union(bits)))) : solid;

  /** A clock flat on the panel: a dial, twelve marks, a rim and two hands at ten past ten. */
  function dial(a: number, [x, z]: Vec2): { section: CrossSection; to: number; tone?: string }[] {
    const disc = (r: number) => own(own(CrossSection.circle(r, 64)).translate([x, z])), rim = Math.max(0.8, a * 0.1), face = disc(a);
    const hand = (turn: number, from: number, to: number, wide: number) => { const t = (turn * Math.PI) / 180, [s, c] = [Math.sin(t), Math.cos(t)], q = wide / 2, at = (u: number, v: number): Vec2 => [x + v * s + u * c, z + v * c - u * s]; return own(new CrossSection([[at(-q, from), at(q, from), at(q, to), at(-q, to)]], 'Positive')); };
    const inner = a - rim, wide = Math.max(0.8, a * 0.09);
    const marks = Array.from({ length: 12 }, (_, j) => j).filter((j) => a >= 8 || j % 3 === 0).map((j) => hand(j * 30, inner - a * (j % 3 ? 0.12 : 0.22), inner - a * 0.03, j % 3 ? Math.max(0.8, wide * 0.7) : wide));
    return [{ section: face, to: out('dial'), tone: 'paint-white' }, { section: own(face.subtract(disc(inner))), to: out('marks') }, { section: all([...marks, hand(305, -a * 0.1, a * 0.46, wide * 1.3), hand(60, -a * 0.12, a * 0.7, wide), disc(wide)]), to: out('marks'), tone: 'paint-black' }];
  }
}

/** The first strips a storey is given by the button, in turn. */
export const NEXT_TRIMS: readonly Partial<TrimStrip>[] = Object.freeze([{ place: 'under' }, { place: 'floor', high: 5 }, { place: 'top', high: 5 }, { place: 'panel', high: 1.8 }, { place: 'height', high: 3 }]);
/** A strip with every setting, for the fields and for a first place. */
export const freshTrim = (q: Partial<TrimStrip>): TrimStrip => ({ ...FRESH, ...q });

/**
 * The strips of a storey some walls of which are gone, or have lost their
 * windows: without those that were on them, or have no window left to go under.
 */
// any: a storey as it is being changed, not yet checked.
export function trimsLeft(s: any, gone: (wall: string) => boolean): any[] {
  const windows = (wall: string) => s.openings.some((o: any) => o.type === 'window' && (wall === 'all' || o.wall === wall));
  return (s.trims ?? []).filter((t: any) => !gone(t.wall) && (!['under', 'row'].includes(t.place) || windows(t.wall)));
}
/** The strips of a storey whose walls were drawn anew: a strip on every piece its wall became, a panel where its middle is now. */
export function trimsMoved(trims: readonly TrimStrip[], openings: readonly { wall?: string; type: string }[], to: (wall: string, middle: number) => { wall: string; at: number; pieces: readonly string[] } | null): TrimStrip[] {
  return trims.flatMap((t): TrimStrip[] => {
    const half = (t.end - t.start) / 2, moved = t.wall === 'all' ? null : to(t.wall, t.place === 'panel' ? t.start + half : 0);
    if (!moved) return [t];
    if (t.place === 'panel') return [{ ...t, wall: moved.wall, start: Math.round((moved.at - half) * 100) / 100, end: Math.round((moved.at + half) * 100) / 100 }];
    return moved.pieces.filter((wall) => !['under', 'row'].includes(t.place) || openings.some((o) => o.type === 'window' && o.wall === wall)).map((wall) => ({ ...t, wall }));
  });
}
