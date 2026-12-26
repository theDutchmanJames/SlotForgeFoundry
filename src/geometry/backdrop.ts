// A box building that stands with one side flat against a wall or a backdrop
// board at the edge of the table: on that side its base has no edge, its roof no
// overhang, and nothing reaches past the wall. The side is open (its wall left
// out), closed, or closed with two holes that hang on screws in the board.
import { onNoWall } from './extra-fields.ts';
import type { Manifold, Own, Vec2, Wasm } from '../types.ts';

export const BACKDROP_SIDES = Object.freeze([['back', 'The back'], ['left', 'The left side'], ['right', 'The right side']] as const);
export type BackdropSide = (typeof BACKDROP_SIDES)[number][0];
/** The side against the board, and whether it hangs on two screws. */
export interface Backdrop { side: BackdropSide; holes: boolean }
/** A hole that hangs on a screw, mm: its head goes through the round part and its neck up the slot. A screw is as large at every scale. */
export const KEYHOLE = Object.freeze({ head: 8.5, neck: 4.2, up: 7, rim: 3, from: 0.22 });
const mm = (v: number) => String(Math.round(v * 10) / 10);

type Kept = { backdrop?: Backdrop | null; leaveOut?: readonly string[] | null };
export const backdropOf = (b: Kept): Backdrop | null => b.backdrop ?? null;
/** The base's edge on a side: none against the board. */
export const ledgeAt = (b: Kept, side: BackdropSide, ledge: number) => (backdropOf(b)?.side === side ? 0 : ledge);

/** The setting as kept; the roof has no overhang there. Before the rest is checked. */
// any: a building as saved, checked here.
export function checkBackdrop(b: any): Backdrop | null {
  const d = b.backdrop ?? null;
  if (d === null) return null;
  if (typeof d !== 'object' || !BACKDROP_SIDES.some(([id]) => id === d.side) || typeof (d.holes ?? false) !== 'boolean' || Object.keys(d).some((k) => !['side', 'holes'].includes(k))) throw Error('A building stands against a backdrop with its back, its left or its right side.');
  b['overhang' + d.side[0].toUpperCase() + d.side.slice(1)] = 0;
  return { side: d.side, holes: !!d.holes };
}
/** Refuses what cannot be on the side against the board, with what to do instead. */
// any: a building as saved, its settings checked.
export function checkAgainstBackdrop(b: any) {
  const d = backdropOf(b);
  if (!d) return;
  const side = d.side, name = side === 'back' ? 'back' : side + ' side', why = 'The ' + name + ' stands flat against the backdrop: ', on = (list: any) => Array.isArray(list) && list.some((q: any) => q?.wall === side);
  if (b.joined?.includes(side)) throw Error(why + 'it cannot stand against a neighbour there as well. Take one of the two off.');
  if (b.standType !== 'none') throw Error(why + 'let the building stand on the table, not on a stand.');
  if (b.container !== 'none') throw Error(why + 'a container stands by itself.');
  if (b.lane) throw Error(why + 'a garage with the track through it needs its four sides free.');
  for (const s of [b, ...b.upper]) {
    const which = s === b ? '' : ' of every storey';
    if (on(s.openings)) throw Error(why + 'take the windows and doors out of the ' + side + ' wall' + which + '.');
    if (on(s.lettering) || on(s.adverts)) throw Error(why + 'take the lettering and the adverts off the ' + side + ' wall.');
    if (s.lean) throw Error(why + 'walls that lean out would stand in it. Set them upright.');
    if (s.balconyAll && s.balcony) throw Error(why + 'let the balcony run along the front only.');
  }
  if (on(b.climbers)) throw Error(why + 'take the climbing plants off the ' + side + ' wall.');
  if (b.access !== 'none' && b.accessWall === side) throw Error(why + 'move the way up to another wall.');
  if (b.steel?.outside?.includes(side)) throw Error(why + 'take the steel columns off the ' + side + ' wall.');
  for (const e of b.extras ?? []) {
    if (e.type === 'passage' && (e.way === 'side') !== (side === 'back')) throw Error(why + 'let the passage run ' + (side === 'back' ? 'from the left to the right.' : 'from the front to the back.'));
    if (e.type === 'slope') throw Error(why + 'a plinth for sloping ground needs all four sides free. Give the building a higher base instead.');
    if (e.type !== 'giant' && e.type !== 'roofsign' && ((e.wall === side && !onNoWall(e)) || (typeof e.corner === 'string' && (e.corner.startsWith(side) || e.corner.endsWith(side) || (e.type === 'scaffold' && e.corner !== 'none' && turned(e) === side))))) throw Error(why + 'move what stands at the ' + side + ' to another wall or corner, or take it off.');
  }
  if ((b.props ?? []).some((p: any) => p.storey < 0 && (side === 'left' ? p.x < 0 : side === 'right' ? p.x > b.width - 1 : p.y > b.depth - 1))) throw Error(why + 'props on the table cannot stand there.');
  if (hangs(b)) {
    if (on(b.damage)) throw Error(why + 'the holes for the screws go in a whole wall. Take the broken piece off it, or leave the holes out.');
    if (b.unfinished?.[side] > 0) throw Error(why + 'the holes for the screws go in a wall that goes up to the eaves. Finish that wall, or leave the holes out.');
    for (const p of holesOf(b)) if (p.why) throw Error(why + p.why);
  }
}
/** The wall scaffolding goes on along, round its corner. */
const turned = (e: { wall: string; corner: string }) => ({ front: ['left', 'right'], right: ['front', 'back'], back: ['right', 'left'], left: ['back', 'front'] } as Record<string, string[]>)[e.wall][e.corner === 'left' ? 0 : 1];
/** Whether it hangs on screws: its wall there is closed. */
export const hangs = (b: Kept) => !!b.backdrop?.holes && !(b.leaveOut ?? []).includes(b.backdrop.side);

interface Storeyed { width: number; depth: number; height: number; upper: readonly { width: number | null; depth: number | null; height: number; x?: number; y?: number }[]; backdrop?: Backdrop | null }
/** The two holes: how far along the wall from its left end, and the storey they are in, as high up it as they go; or why there is no room. */
function holesOf(b: Storeyed): { at: number; k: number; top: number; why?: string }[] {
  const side = b.backdrop!.side, along = (s: { width: number | null; depth: number | null }, d: { width: number; depth: number }) => (side === 'back' ? s.width ?? d.width : s.depth ?? d.depth);
  // The highest storey whose wall stands on the flat side, not set back from it.
  let k = 0, below = { width: b.width, depth: b.depth };
  b.upper.forEach((s, i) => {
    const w = s.width ?? below.width - (s.x ?? 0), d = s.depth ?? below.depth - (s.y ?? 0);
    const flush = i === k && (side === 'left' ? !(s.x ?? 0) : side === 'back' ? Math.abs((s.y ?? 0) + d - below.depth) < 0.01 : Math.abs((s.x ?? 0) + w - below.width) < 0.01);
    if (flush) k = i + 1;
    below = { width: w, depth: d };
  });
  const s = k ? b.upper[k - 1] : b, L = along(s, b), K = KEYHOLE, low = K.head + K.up + 2 * K.rim, least = 2 * (K.head / 2 + K.rim) / (1 - 2 * K.from);
  const why = s.height < low ? 'the holes for the screws need a wall at least ' + mm(Math.ceil(low)) + ' mm high. Make that storey higher, or leave the holes out.' : L < Math.max(least, 24) ? 'the two holes for the screws need a wall at least ' + mm(Math.ceil(Math.max(least, 24))) + ' mm long. Make the building larger, or leave the holes out.' : undefined;
  return [K.from, 1 - K.from].map((f) => ({ at: L * f, k, top: s.height - Math.max(K.rim, s.height * 0.12), ...(why && { why }) }));
}

/** Takes off whatever reaches past the flat side and cuts the holes for the screws. The old bodies are deleted. */
export function setAgainst(wasm: Wasm, parts: { id: string; solid: Manifold }[], b: Storeyed & Kept, storeys: readonly { floor: number; ox: number; oy: number; width: number; depth: number }[], thick: number) {
  const d = backdropOf(b);
  if (!d) return;
  const [normal, at] = ({ left: [[1, 0, 0], 0], right: [[-1, 0, 0], -b.width], back: [[0, -1, 0], -b.depth] } as const)[d.side];
  for (const p of parts) {
    const { min, max } = p.solid.boundingBox();
    if (d.side === 'left' ? min[0] > -1e-6 : d.side === 'right' ? max[0] < b.width + 1e-6 : max[1] < b.depth + 1e-6) continue;
    const old = p.solid;
    p.solid = old.trimByPlane([...normal], at);
    old.delete();
  }
  if (!hangs(b)) return;
  const made = new Set<{ delete(): void }>(), own: Own = (x) => (made.add(x), x);
  try {
    for (const { at: u, k, top } of holesOf(b)) {
      const s = storeys[k], K = KEYHOLE, z = s.floor + top, circle = (r: number, v: number): Vec2[] => Array.from({ length: 48 }, (_, i) => [u + r * Math.cos((i * Math.PI) / 24), v + r * Math.sin((i * Math.PI) / 24)]);
      const neck = z - K.neck / 2, head = neck - K.up, r = K.neck / 2;
      const shape = own(new wasm.CrossSection([circle(r, neck), circle(K.head / 2, head), [[u - r, head], [u + r, head], [u + r, neck], [u - r, neck]]], 'NonZero')), rod = own(shape.extrude(thick + 4));
      // Drawn along the wall and up it, pushed through it from outside in.
      const frame = { back: [[-1, 0, 0], [0, -1, 0], [s.ox + s.width, s.oy + s.depth + 2, 0]], left: [[0, -1, 0], [1, 0, 0], [s.ox - 2, s.oy + s.depth, 0]], right: [[0, 1, 0], [-1, 0, 0], [s.ox + s.width + 2, s.oy, 0]] }[d.side];
      const hole = own(rod.transform([...frame[0], 0, 0, 0, 1, 0, ...frame[1], 0, ...frame[2], 1] as never)), wall = new RegExp('^' + d.side + (k ? k + 1 : '') + '(-\\d+)?$');
      for (const p of parts) if (wall.test(p.id)) { const old = p.solid; p.solid = old.subtract(hole); old.delete(); }
    }
  } finally {
    for (const x of made) x.delete();
  }
}
