// Ribs on a free-standing wall, as they stand behind the wall at the top of an
// old concrete banking: straight or wider at the foot, on a block of their own,
// with a beam along the top that rests on them. They are part of the wall and
// print standing with it: the beam's underside slopes back to the wall. Also
// where the posts of a catch fence stand on a wall, so that each has a rib.
import { painted } from './building-texture.ts';
import { CATCH_FENCE, CATCH_FENCES, CATCH_FENCE_LIMITS, fenceSizes, pegRoom, type CatchFence } from './speedway-catch-fence.ts';
import { detailScale } from './thickness.ts';
import type { Tools } from './plain-kind.ts';
import type { Manifold, Ring, Vec2, Vec3 } from '../types.ts';

export const WALL_RIBS = Object.freeze([['none', 'None'], ['straight', 'Straight'], ['tapered', 'Wider at the foot']] as const);
export const RIB_SIDES = Object.freeze([['back', 'The back'], ['front', 'The front'], ['both', 'Both sides']] as const);
/** The settings a wall has for its ribs and its catch fence. */
export interface WallRibs extends CatchFence {
  ribs: (typeof WALL_RIBS)[number][0];
  ribSide: (typeof RIB_SIDES)[number][0];
  /** At most this far apart, this wide, and standing out this far. */
  ribSpacing: number;
  ribWidth: number;
  ribOut: number;
  /** A beam along the top, on the ribs. */
  ribBeam: boolean;
}
export const WALL_RIB_DEFAULTS = Object.freeze({ ribs: 'none', ribSide: 'back', ribSpacing: 26, ribWidth: 5, ribOut: 6, ribBeam: true, ...CATCH_FENCE } as const);
export const WALL_RIB_LIMITS = Object.freeze({ ribSpacing: [10, 200], ribWidth: [2, 20], ribOut: [2, 24], ...CATCH_FENCE_LIMITS } as const);
export const WALL_RIB_LABELS: Record<string, string> = { ribSpacing: 'Ribs at most apart', ribWidth: 'Width of a rib', ribOut: 'How far a rib stands out', fenceHeight: 'Height of the catch fence', lean: 'How far the catch fence leans over', fenceSpacing: 'Fence posts at most apart' };
/** Its fields on the card of a wall. */
export const wallRibFields = (limits: Record<string, readonly number[]>) => [
  ['ribs', 'Ribs', WALL_RIBS],
  ['ribSide', 'Ribs on', RIB_SIDES, undefined, ['ribs', 'straight', 'tapered']],
  ['ribSpacing', 'Ribs at most apart', 'number', limits.ribSpacing, ['ribs', 'straight', 'tapered']],
  ['ribWidth', 'Width of a rib', 'number', limits.ribWidth, ['ribs', 'straight', 'tapered']],
  ['ribOut', 'A rib stands out', 'number', limits.ribOut, ['ribs', 'straight', 'tapered']],
  ['ribBeam', 'A beam along the top', 'check', undefined, ['ribs', 'straight', 'tapered']],
  ['fence', 'Catch fence on top', CATCH_FENCES],
  ['fenceHeight', 'Height of the catch fence', 'number', limits.fenceHeight, ['fence', 'straight', 'leaning']],
  ['fenceSpacing', 'Fence posts at most apart', 'number', limits.fenceSpacing, ['fence', 'straight', 'leaning']],
  ['lean', 'It leans over by', 'number', limits.lean, ['fence', 'leaning']],
] as const;

type Wall = WallRibs & { thick: number; height: number; texture: string; top: string };
const sizes = () => { const k = detailScale(); return { k, block: { high: 3.4 * k, more: 0.9 * k }, beam: 5 * k, step: 0.7 * k, bevel: Math.max(0.4, 0.5 * k) }; };
/** How far the beam stands out: past ribs that draw in towards the top, or level with straight ones. */
const beamOut = (w: Wall) => (w.ribs === 'tapered' ? 0.62 : 1) * w.ribOut;
/** How far into the wall they go, past its pattern. */
const into = (w: Wall) => w.thick / 3;
/** Checks what cannot be; `bare`: what the top takes of the height. Limits are checked with the wall's own. */
export function checkWallRibs(w: Wall, bare: number) {
  const pick = (v: string, list: readonly (readonly [string, string])[], what: string) => { if (!list.some(([id]) => id === v)) throw Error('Choose ' + what + ' from the list.'); };
  pick(w.ribs, WALL_RIBS, 'the ribs of the wall');
  pick(w.ribSide, RIB_SIDES, 'the side of the wall its ribs are on');
  pick(w.fence, CATCH_FENCES, 'the catch fence');
  if (typeof w.ribBeam !== 'boolean') throw Error('Choose whether the ribs carry a beam.');
  const level = w.texture !== 'rock' && w.top !== 'ruined', S = sizes();
  if (w.ribs !== 'none') {
    if (!level) throw Error('Ribs need a wall with a level top: choose another top than Broken off, and no rock.');
    if (w.ribSpacing < 1.8 * w.ribWidth) throw Error('The ribs would run into each other: put them at least ' + Math.ceil(1.8 * w.ribWidth) + ' mm apart, or make them narrower.');
    if (w.ribBeam) {
      const least = Math.ceil(bare + S.beam + 1.15 * (beamOut(w) + into(w)) + S.block.high + 2 * S.k);
      if (w.height < least) throw Error('The wall is too low for a beam on its ribs: make it at least ' + least + ' mm high, let the ribs stand out less, or leave the beam out.');
    }
  }
  if (w.fence !== 'none') {
    if (!level || w.top === 'upright') throw Error('A catch fence stands on a level top: choose Flat or Coping stones for the top, and no rock.');
    const least = Math.ceil(pegRoom(w) * 10) / 10;
    if (w.thick < least) throw Error('A catch fence needs a wall at least ' + least + ' mm thick for its posts.');
    if (w.height < bare + fenceSizes(w).peg.long + 3) throw Error('The wall is too low for the posts of a catch fence: make it at least ' + Math.ceil(bare + fenceSizes(w).peg.long + 3) + ' mm high.');
  }
}
/** How far they reach out past the front and the back of a wall. */
export function ribReach(w: Wall): { front: number; back: number } {
  const out = w.ribs === 'none' ? 0 : w.ribOut + sizes().block.more;
  const lean = w.fence === 'none' ? 0 : fenceSizes(w).reach - w.thick / 2;
  return { front: Math.max(lean, w.ribSide !== 'back' ? out : 0), back: w.ribSide !== 'front' ? out : 0 };
}

/** A length of wall between two things in the way: [from, to], and how far a rib or post keeps from each. */
interface Span { from: number; to: number; keep: Vec2 }
/** A stretch of a wall, as free-wall.ts has it. */
interface Along { len: number; posts: number[]; joined: [boolean, boolean]; slots: number[]; levels: number[] }
/** Where a stretch has its ribs and the posts of its fence, and the spans its beam runs over. `pillar`: its width, `cap`: how far its cap reaches out. */
export function ribPlaces(w: Wall, s: Along, pillar: number, cap: number, corner: number): { ribs: number[]; posts: number[][]; spans: Span[] } {
  if (w.ribs === 'none' && w.fence === 'none') return { ribs: [], posts: [], spans: [] };
  const S = sizes(), rib = w.ribs !== 'none', fence = w.fence !== 'none', f = fence ? fenceSizes(w) : null;
  const own = Math.max(rib ? w.ribWidth / 2 + S.block.more : 0, f ? f.wide / 2 + 0.6 : 0) + 0.2;
  // Out of the way of the ribs and the wall round a corner.
  const round = (rib ? w.ribOut + S.block.more : 0) + 0.6;
  const inTheWay: { at: Vec2; keep: number }[] = [
    ...s.posts.map((u) => ({ at: [u - pillar / 2, u + pillar / 2] as Vec2, keep: cap + 0.4 })),
    ...s.slots.map((u) => ({ at: [u - corner / 2 - round, u + corner / 2 + round] as Vec2, keep: 0 })),
    ...s.levels.map((u) => ({ at: [u, u] as Vec2, keep: 0.4 })),
    ...(s.joined[0] ? [{ at: [-9, round] as Vec2, keep: 0 }] : []), ...(s.joined[1] ? [{ at: [s.len - round, s.len + 9] as Vec2, keep: 0 }] : []),
  ].sort((a, b) => a.at[0] - b.at[0]);
  const spans: Span[] = [];
  let from = 0, keep = 0;
  for (const q of [...inTheWay, { at: [s.len, s.len] as Vec2, keep: 0 }]) {
    if (q.at[0] - from > 0.5) spans.push({ from, to: q.at[0], keep: [keep, q.keep] });
    if (q.at[1] > from) (from = q.at[1]), (keep = q.keep);
  }
  const ribs: number[] = [], posts: number[][] = [];
  for (const p of spans) {
    const a = p.from + p.keep[0] + own, b = p.to - p.keep[1] - own, long = b - a;
    // Between two pillars close together there is only room for one rib, or none.
    if (long < 2 * own) { if (rib && long > 0) ribs.push((a + b) / 2); continue; }
    const n = Math.max(1, Math.ceil(long / (fence ? w.fenceSpacing : w.ribSpacing) - 1e-9)), bay = long / n, m = fence ? Math.max(1, Math.ceil(bay / w.ribSpacing - 1e-9)) : 1;
    if (fence) posts.push(Array.from({ length: n + 1 }, (_, i) => a + i * bay));
    if (rib) for (let i = 0; i <= n * m; i++) ribs.push(a + (i * bay) / m);
  }
  return { ribs, posts, spans };
}
/** Where a wall is better not cut: through a rib, or beside the peg of a post. */
export const ribBusy = (w: Wall, { ribs, posts }: { ribs: number[]; posts: number[][] }): Vec2[] => {
  const h = w.ribWidth / 2 + sizes().block.more + 0.3, p = w.fence === 'none' ? 0 : fenceSizes(w).wide / 2 + 1.4;
  return [...ribs.map((u): Vec2 => [u - h, u + h]), ...posts.flat().map((u): Vec2 => [u - p, u + p + 2.9])];
};

/** The ribs and the beam of a piece of wall from a to b, in its own frame: u along it, y across from its middle, standing on z 0. `high`: up to where its top begins, at u. */
export function ribSolids(T: Tools, w: Wall, { ribs, spans }: { ribs: number[]; spans: Span[] }, a: number, b: number, high: (u: number) => number, outside: 1 | -1): Manifold[] {
  if (w.ribs === 'none') return [];
  const S = sizes(), inner = w.thick / 2 - into(w), face = w.thick / 2, sides = w.ribSide === 'both' ? [-1, 1] : [w.ribSide === 'front' ? outside : -outside], out: Manifold[] = [], top = w.ribs === 'tapered' ? 0.4 * w.ribOut : w.ribOut;
  for (const q of sides) {
    // Its corners taken off, seen from above.
    const plan = (u: number, half: number, far: number): Vec2[] => { const c = Math.min(S.bevel, half / 3); return ([[-half, inner], [half, inner], [half, face + far - c], [half - c, face + far], [c - half, face + far], [-half, face + far - c]] as Vec2[]).map(([x, y]) => [u + x, q * y]); };
    const at = (ring: Vec2[], z: number) => ring.map(([x, y]): Vec3 => [x, y, z]), hull = (...p: Vec3[][]) => T.own(T.wasm.Manifold.hull(p.flat()));
    for (const u of ribs.filter((x) => x > a && x < b)) {
      const z = high(u), half = w.ribWidth / 2, { high: bh, more } = S.block;
      let one = hull(at(plan(u, half, w.ribOut), 0), at(plan(u, half, top), z));
      // Without a beam its top slopes off, so that rain runs down it.
      if (!w.ribBeam) { const l = Math.SQRT1_2; one = T.own(one.trimByPlane([0, -q * l, -l], -l * (face + z))); }
      out.push(one, hull(at(plan(u, half + more, w.ribOut + more), 0), at(plan(u, half + more, w.ribOut + more), bh - more), at(plan(u, half, w.ribOut), bh)));
    }
    if (!w.ribBeam) continue;
    const far = beamOut(w);
    for (const p of spans) {
      const u0 = Math.max(a, p.from), u1 = Math.min(b, p.to);
      if (u1 - u0 < 0.05) continue;
      const z = high((u0 + u1) / 2), foot = z - S.beam, ring: Ring = [[inner, foot - 1.15 * (far - S.step + into(w))], [face + far - S.step, foot], [face + far - S.step, z - S.beam * 0.5], [face + far, z - S.beam * 0.5 + 2 * S.step], [face + far, z], [inner, z]];
      out.push(T.sweep(ring.map(([y, v]): Vec2 => [q * y, v]), [0, 1, 0], [0, 0, 1], [0, 0, 0], [1, 0, 0], u0, u1));
    }
  }
  return out;
}
/** Ribs of a brick or wooden wall are concrete, in the colour of its trim. */
export const ribPaint = (T: Tools, m: Manifold, texture: string) => (['brick', 'planks', 'boards'].includes(texture) ? painted(T.own, m, 'trim') : m);
export const ribWords = (w: Wall) => (w.ribs === 'none' ? '' : ' On ' + (w.ribSide === 'both' ? 'both sides' : 'its ' + w.ribSide) + ' it has ribs' + (w.ribBeam ? ' that carry a beam along the top.' : '.')) + (w.fence === 'none' ? '' : ' A catch fence stands on it.');
