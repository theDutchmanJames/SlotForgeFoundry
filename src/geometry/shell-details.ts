// Textures and framed windows for the walls of connected sections and shaped
// footprints, as ordinary buildings have them: the same joints, the same
// frames. Each wall is a straight run with its own frame { id, a, dir, inward, length }.
import { TRIM, checkOpeningShape, openingShapes, outlineOf, sashLayers } from './opening-shapes.ts';
import { LEAST, thicknessTable } from './thickness.ts';
import { dusted } from './wall-finish.ts';
import { FINISH_DEFAULTS, TEXTURE_DEFAULTS, TEXTURE_LIMITS, checkFinish, checkRelief, checkWear, finishJoints, isCut, sinkOf } from './building-texture.ts';
import { painted, tagged } from './building-texture.ts';
import { underOf } from './opening-shapes.ts';
import { checkHandle } from './trim-doors.ts';
import { checkGroup } from './trim-windows.ts';
import { DRESSING_KEYS, checkDressing } from './window-dressing.ts';
import type { Dressing } from './window-dressing.ts';
import type { Relief } from './opening-shapes.ts';
import type { Finish, KeepOut, Span, TextureSettings, WallFrame } from './building-texture.ts';
import type { kitShapes } from './kit-shapes.ts';
import type { CrossSection, Manifold, Own, Vec2, Wasm } from '../types.ts';

/** A straight wall of a section or a footprint: its frame, its id and length. */
export interface ShellWall extends WallFrame {
  id: string;
  length: number;
}
/** A door or window in a shell wall, checked: u along the wall at its middle, its sill above the floor. */
export interface ShellOpening extends Dressing {
  wall?: string;
  type: string;
  at: number;
  width: number;
  height: number;
  sill: number;
  frame: boolean;
  across: number;
  up: number;
  shape?: string;
  ledge?: boolean;
  lintel?: boolean;
  shutters?: boolean;
  leaf?: string;
  /** A window set back in the wall, what its lintel is, and a door's pilasters: as in any building. */
  sash?: string;
  head?: string;
  jambs?: boolean;
  /** What its door is opened by (trim-doors.ts). */
  handle?: string;
  /** How many windows are in its one frame (trim-windows.ts). */
  group?: number;
}
/** The kit's sweep: an outline or a cross-section in the plane of a and b, swept along dir. */
export type Sweep = ReturnType<typeof kitShapes>['sweep'];

/** A frame round an opening: its width, how far it stands out, the bars between its panes. */
export const SHELL_FRAME = thicknessTable({ trim: 3, depth: 2, bar: 2, paneLeast: LEAST, panesMost: 6 }, { depth: 'frame' }, {}, ['trim', 'bar']);
/** The kit's texture size, joint width and depth. */
export const SHELL_TEXTURE_DEFAULTS = Object.freeze({ textureScale: TEXTURE_DEFAULTS.textureScale, textureJoint: TEXTURE_DEFAULTS.textureJoint, textureDepth: TEXTURE_DEFAULTS.textureDepth, textureRelief: TEXTURE_DEFAULTS.textureRelief, edgeRound: TEXTURE_DEFAULTS.edgeRound, wear: TEXTURE_DEFAULTS.wear });
/** The finish of a section or a footprint's walls. */
export const SHELL_FINISH_DEFAULTS = FINISH_DEFAULTS;
export const SHELL_OPENING_KEYS = Object.freeze(['wall', 'type', 'at', 'width', 'height', 'sill', 'frame', 'across', 'up', 'shape', 'ledge', 'lintel', 'shutters', 'leaf', 'sash', 'head', 'jambs', 'handle', 'group', ...DRESSING_KEYS]);

export function checkShellTexture(b: TextureSettings & { wall: number }) {
  for (const [key, label] of [['textureScale', 'Texture size'], ['textureJoint', 'Joint width'], ['textureDepth', 'Joint depth'], ['textureRelief', 'Uneven faces'], ['edgeRound', 'Rounded edges'], ['wear', 'Wear']] as const) {
    const [lo, hi] = TEXTURE_LIMITS[key], v = b[key];
    if (!Number.isFinite(v) || v! < lo || v! > hi) throw Error(label + ' must be between ' + lo + ' and ' + hi + (key === 'textureScale' || key === 'wear' ? ' %.' : ' mm.'));
  }
  checkRelief(b, b.wall);
  checkWear(b, b.wall);
}
// any: a finish from saved settings, checked by checkFinish()
export const checkShellFinish = (s: any, walls: readonly string[], height: number, where: string) => checkFinish({ ...SHELL_FINISH_DEFAULTS, ...s }, walls, height, where);

/** An opening's frame and panes, checked; a door has a frame but no panes. */
// any: an opening from saved settings, checked here
export function checkShellOpening(o: any, where: string): ShellOpening {
  const p = { frame: false, across: 1, up: 1, ...o };
  if (typeof p.frame !== 'boolean') throw Error(where + ': choose whether the opening has a frame.');
  for (const key of ['across', 'up'])
    if (!Number.isInteger(p[key]) || p[key] < 1 || p[key] > SHELL_FRAME.panesMost) throw Error(where + ': 1 to ' + SHELL_FRAME.panesMost + ' panes ' + key + '.');
  if (p.type === 'door' && (p.across > 1 || p.up > 1)) throw Error(where + ': a door has no panes; those are for a window.');
  if (p.across * p.up > 1 && !p.frame && (p.sash ?? 'none') === 'none') throw Error(where + ': panes need a frame to hold their bars.');
  if (p.frame && (p.sash ?? 'none') === 'none' && p.type === 'window' && (p.width / p.across < SHELL_FRAME.paneLeast + SHELL_FRAME.bar || p.height / p.up < SHELL_FRAME.paneLeast + SHELL_FRAME.bar))
    throw Error(where + ': the panes are too small, each at least ' + SHELL_FRAME.paneLeast + ' mm.');
  const shape = checkOpeningShape(p, where);
  // Kept only when set, so an opening without them stays as it was saved.
  for (const key of ['sash', 'head', 'jambs'] as const) if (shape[key] === undefined) delete p[key];
  Object.assign(p, shape);
  checkHandle(p, where);
  checkGroup(p, where);
  checkDressing(p, where);
  if (p.boxed && p.sill < trimOf(p) + underOf(p) + 1) throw Error(where + ': a window box needs the window at least ' + Math.ceil((trimOf(p) + underOf(p) + 1) * 10) / 10 + ' mm up from the floor.');
  if (p.ledge && p.sill < trimOf(p) + TRIM.ledge + 1) throw Error(where + ': the sill under the window needs it at least ' + (trimOf(p) + TRIM.ledge + 1) + ' mm up from the floor.');
  return p;
}
/** How far a frame reaches past the sides and top of its opening. */
export const trimOf = (o: { frame?: boolean }) => (o.frame ? SHELL_FRAME.trim : 0);

/**
 * A wall with the joints of its finish cut into its outside: clear of the
 * openings and their frames, and of `avoid`, ranges along the wall where it
 * opens into another section, or `avoidOutlines`, the outlines of those
 * openings (the wall above a lower section's roof keeps its texture).
 */
export function finishShellWall(wasm: Wasm, own: Own, solid: Manifold, w: ShellWall, { floor, top, wall, openings, avoid = [], avoidOutlines = [] }: { floor: number; top: number; wall: number; openings: readonly ShellOpening[]; avoid?: readonly Span[]; avoidOutlines?: readonly KeepOut[] }, settings: TextureSettings, finish: Finish) {
  if (!isCut(finish, settings)) return solid;
  const keepOut = openings.map((o): KeepOut => {
    const t = trimOf(o);
    // An arch keeps its own shape clear, and its frame round it.
    if ((o.shape ?? 'square') !== 'square') return { poly: outlineOf(o).map(([a, c]): Vec2 => [o.at + a, floor + o.sill + c]), grow: t };
    return [o.at - o.width / 2 - t, floor + o.sill - (o.type === 'window' ? t : 0), o.at + o.width / 2 + t, floor + o.sill + o.height + t];
  });
  for (const [lo, hi] of avoid) keepOut.push([lo - 1, floor - 5, hi + 1, top + 5]);
  keepOut.push(...avoidOutlines);
  const joints = finishJoints(wasm, own, w.id, { length: w.length, bottom: floor, top, frame: w, thick: wall }, keepOut, settings, finish);
  if (!joints) return solid;
  const cut = own(solid.subtract(joints));
  // What wear leaves loose at an edge is not part of the wall.
  return settings.wear ? dusted(own, wasm, cut) : cut;
}

/** Whether an opening has a flat frame glued on: round a set-back window or closed shutters it is part of the wall. */
export const hasFlatFrame = (o: Pick<ShellOpening, 'frame' | 'sash' | 'shut'>) => o.frame && !o.sash && !o.shut;
/** Whether it has a set-back window: none is made behind closed shutters. */
export const hasSash = (o: Pick<ShellOpening, 'sash' | 'shut'>) => !!o.sash && !o.shut;
/** A window set back in a shell wall: an insert of its own, its back flush with the inside of the wall. */
export function shellSash(wasm: Wasm, own: Own, o: ShellOpening, w: ShellWall, floor: number, wall: number, sweep: Sweep): Manifold {
  const layers = sashLayers(wasm, own, o, { u: o.at, z0: floor + o.sill, wall }).map((q) => onShellWall(w, sweep, q.section, -wall, -wall + q.high));
  return own(wasm.Manifold.union(layers));
}
/** The frame of an opening: a band round it on the outside, bars between its panes; open at the foot for a door. */
export function shellFrame(o: ShellOpening, w: ShellWall, floor: number, { sweep, own, Manifold, wasm }: { sweep: Sweep; own: Own; Manifold: Wasm['Manifold']; wasm: Wasm }): Manifold {
  const { trim: k, depth: fd, bar } = SHELL_FRAME;
  // openingShapes() gives a frame for every o.frame, and both callers build frames only for those.
  if ((o.shape ?? 'square') !== 'square' || o.group) {
    const { section, over } = shellShapes(wasm, own, o, w, floor).frame!, flat = onShellWall(w, sweep, section, 0, fd);
    return over ? own(flat.add(onShellWall(w, sweep, over.section, 0, over.to))) : flat;
  }
  const u0 = o.at - o.width / 2,
    u1 = o.at + o.width / 2,
    za = floor + o.sill,
    zb = za + o.height;
  const on = (a0: number, c0: number, a1: number, c1: number, from = -fd, to = 0) => sweep([[a0, c0], [a1, c0], [a1, c1], [a0, c1]], [...w.dir, 0], [0, 0, 1], [...w.a, 0], [...w.inward, 0], from, to);
  let frame = own(on(u0 - k, o.type === 'window' ? za - k : za, u1 + k, zb + k).subtract(on(u0, za, u1, zb, -fd - 1, 1)));
  const bars: Manifold[] = [];
  for (let j = 1; j < o.across; j++) {
    const u = u0 + (j * (u1 - u0)) / o.across;
    bars.push(on(u - bar / 2, za, u + bar / 2, zb));
  }
  for (let j = 1; j < o.up; j++) {
    const z = za + (j * (zb - za)) / o.up;
    bars.push(on(u0, z - bar / 2, u1, z + bar / 2));
  }
  if (bars.length) frame = own(frame.add(own(Manifold.union(bars))));
  return frame;
}

/** A cross-section in a shell wall's plane (u along it, z up), from n0 to n1 out from its face. */
export const onShellWall = (w: ShellWall, sweep: Sweep, section: CrossSection, n0: number, n1: number): Manifold => sweep(section, [...w.dir, 0], [0, 0, 1], [...w.a, 0], [...w.inward, 0], -n1, -n0);
/** An opening's shapes on a shell wall: hole, frame, trims, leaf. */
export const shellShapes = (wasm: Wasm, own: Own, o: ShellOpening, _w: ShellWall, floor: number, wall = 3, sink = 0.1) =>
  openingShapes(wasm, own, { shape: 'square', ledge: false, lintel: false, shutters: false, leaf: 'open', ...o }, { u: o.at, z0: floor + o.sill, wall, k: SHELL_FRAME.trim, depth: SHELL_FRAME.depth, bar: SHELL_FRAME.bar, sink });
/** The hole of an opening through a shell wall `wall` thick. */
export const shellHole = (wasm: Wasm, own: Own, o: ShellOpening, w: ShellWall, floor: number, wall: number, sweep: Sweep) => onShellWall(w, sweep, shellShapes(wasm, own, o, w, floor, wall).hole, -wall - 1, 1);
/**
 * A shell wall with its openings' sills, lintels and shutters standing out of
 * its face, and its doors' leaves in the backs of their doorways.
 */
export function shellExtras(wasm: Wasm, own: Own, solid: Manifold, w: ShellWall, { floor, wall, openings }: { floor: number; wall: number; openings: readonly ShellOpening[] }, settings: TextureSettings, finish: Finish, sweep: Sweep) {
  const sink = sinkOf(settings, finish, wall);
  const add: Manifold[] = [],
    cut: Manifold[] = [];
  const keys: Manifold[] = [];
  // Trim and doors in colours of their own; the joints between bricks over an opening are mortar.
  const placed = (r: Relief) => {
    const q = onShellWall(w, sweep, r.section, r.from, r.to);
    return r.cut && !r.paint ? tagged(own, q, 'brick', 1) : painted(own, q, r.paint);
  };
  for (const o of openings) {
    const surround = (o.sash || o.shut) && o.frame;
    if (!o.ledge && !o.lintel && !o.shutters && !o.boxed && !o.jambs && !surround && (o.type !== 'door' || (o.leaf ?? 'open') === 'open')) continue;
    const shapes = shellShapes(wasm, own, o, w, floor, wall, sink);
    for (const r of shapes.relief) (r.cut ? cut : add).push(placed(r));
    if (shapes.key) keys.push(placed(shapes.key));
    if (surround) {
      // Round the opening only: its bars are the insert's. A moulding in two steps.
      const section = own(shapes.frame!.section.subtract(shapes.hole));
      const inner = own(shapes.hole.offset(SHELL_FRAME.trim * 0.55, (o.shape ?? 'square') === 'square' ? 'Miter' : 'Round', 2, 64));
      add.push(painted(own, onShellWall(w, sweep, section, -sink, TRIM.out * 0.6), 'trim'), painted(own, onShellWall(w, sweep, own(section.subtract(inner)), -sink, TRIM.out), 'trim'));
    }
    if (shapes.leaf) {
      const L = shapes.leaf;
      const door = (q: Manifold) => painted(own, q, 'door');
      add.push(door(onShellWall(w, sweep, L.section, L.from, L.to)));
      for (const c of L.cuts) cut.push(door(onShellWall(w, sweep, c, L.to - TRIM.deep, L.to + 0.5)));
      if (L.glass) cut.push(door(onShellWall(w, sweep, L.glass, L.from - 0.5, L.to + 0.5)));
      for (const q of L.adds ?? []) add.push(painted(own, onShellWall(w, sweep, q.section, L.to - 0.1, q.to), q.paint));
    }
  }
  if (add.length) solid = own(solid.add(own(wasm.Manifold.union(add))));
  if (cut.length) solid = own(solid.subtract(own(wasm.Manifold.union(cut))));
  // A keystone stands over the cuts either side of it.
  if (keys.length) solid = own(solid.add(own(wasm.Manifold.union(keys))));
  return solid;
}
