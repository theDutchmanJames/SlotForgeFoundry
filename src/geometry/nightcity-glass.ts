// The glass fronts of a modern city, drawn flat: a grid of bars over printed or
// open panes, a band at each floor, lit windows, and fins that stand out from
// it. Towers, the hotel over the track and the glass front of any box building
// (nightcity-front.ts) are made with it; every one prints on its back.
import { barRing } from './lattice.ts';
import { rect, thick } from './plain-shapes.ts';
import { accent, coat, type Paint } from './steelwork.ts';
import { detailScale } from './thickness.ts';
import type { KitShapes } from './kit-shapes.ts';
import type { CrossSection, Manifold, Own, Ring, Vec2, Vec3, Wasm } from '../types.ts';

export type GlassTools = Pick<KitShapes, 'poly' | 'sweep'> & { wasm: Wasm; own: Own };
export const GRIDS = [['grid', 'A plain grid'], ['tall', 'Tall panes, floor to floor'], ['bricks', 'Panes that jump'], ['diamonds', 'Diamonds'], ['strips', 'Long strips of glass']] as const;
export const FRAMES = [['white', 'White'], ['iron', 'Dark grey'], ['steel', 'Bare metal'], ['bronze', 'Bronze']] as const;
export const BANDS = [['none', 'None'], ['frame', 'As the frames'], ['white', 'White'], ['iron', 'Dark grey'], ['bronze', 'Bronze'], ['turquoise', 'Turquoise'], ['red', 'Red'], ['blue', 'Blue']] as const;
export const LIT = [['none', 'None'], ['some', 'A few'], ['many', 'Many']] as const;
export const FINS = [['none', 'None'], ['upright', 'Upright'], ['level', 'A ledge at each floor']] as const;
export const FIN_SHAPES = [['straight', 'Straight'], ['taper', 'Narrower to the top'], ['wave', 'In a wave']] as const;

export interface GlassLook {
  grid: string; panes: string; frames: string; band: string; lit: string; fins: string; finShape: string; finReach: number;
}
/** How thick a front is, and its bars. Its edge is cut at a slant where two meet: with open panes that leaves it wide enough at the back. */
export const glassSizes = (open = false) => { const t = thick(2.2, 1.6); return { thick: t, bar: thick(1.3, 1), edge: open ? t + 0.95 : Math.max(thick(2, 1.3), t / 2 + 0.95), fin: thick(1.5, 1.2) }; };

export interface Front {
  /** From u0 to u1 along it, z0 to z1 up; its columns of panes, and where each floor lies from z0 to z1. */
  u0: number; u1: number; z0: number; z1: number; columns: number; floors: readonly number[];
  /** Its outline where that is no plain rectangle: under a sloping top. */
  outline?: Ring;
  /** Its own number: which panes are lit follows from it. */
  seed: number;
  /** Fins begin at this height at least: over a name board. */
  finsFrom?: number;
  /** The panes before and after this piece, for a pattern that runs on. */
  from?: number;
  /** A pair of doors in its middle, so wide and high. */
  doors?: Vec2;
}
const dice = (n: number) => { let t = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d); t = Math.imul(t ^ (t >>> 12), 0x297a2d39); return ((t ^ (t >>> 15)) >>> 0) / 4294967296; };

/** A front in its own plane: `along` and up, from its back at `origin` outwards. Without its fins, and the fins. */
export function glassFront(T: GlassTools, look: GlassLook, f: Front, along: Vec3, origin: Vec3, out: Vec3): { panel: Manifold; fins: Manifold | null } {
  const { own } = T, k = detailScale(), open = look.panes === 'open', S = glassSizes(open), Z: Vec3 = [0, 0, 1], paint = look.frames as Paint, high = 0.3 * k;
  const lay = (cs: CrossSection | Ring, from: number, to: number) => T.sweep(cs, along, Z, origin, out, from, to);
  const whole = T.poly(f.outline ?? rect(f.u0, f.z0, f.u1, f.z1)), step = (f.u1 - f.u0) / f.columns, at = (i: number) => f.u0 + i * step, n = f.floors.length - 1, b = S.bar / 2;
  const bars: Ring[] = [], from = f.from ?? 0, mid = (z: number) => (z > f.z0 + 0.5 && z < f.z1 - 0.5 ? [z] : []);
  if (look.grid === 'diamonds')
    for (let j = 0; j < n; j++) for (let i = 0; i < f.columns; i++) bars.push(barRing([at(i), f.floors[j]], [at(i + 1), f.floors[j + 1]], S.bar), barRing([at(i), f.floors[j + 1]], [at(i + 1), f.floors[j]], S.bar));
  else {
    for (const z of f.floors.flatMap(mid)) bars.push(rect(f.u0, z - b, f.u1, z + b));
    if (look.grid === 'grid') for (let j = 0; j < n; j++) { const z = f.floors[j] + 0.62 * (f.floors[j + 1] - f.floors[j]); bars.push(rect(f.u0, z - b * 0.9, f.u1, z + b * 0.9)); }
    for (let j = 0; j < n; j++) for (let i = 0; i <= f.columns; i++) {
      if (look.grid === 'strips' && (i + from) % 4) continue;
      const u = at(i) + (look.grid === 'bricks' && j % 2 ? step / 2 : 0);
      if (u > f.u0 + 0.5 && u < f.u1 - 0.5) bars.push(rect(u - b, f.floors[j] - 0.05, u + b, f.floors[j + 1] + 0.05));
    }
  }
  const D = f.doors, um = (f.u0 + f.u1) / 2, doorway = D ? rect(um - D[0] / 2 - S.bar, f.z0, um + D[0] / 2 + S.bar, f.z0 + D[1] + S.bar) : null;
  const rim = own(whole.subtract(own(whole.offset(-S.edge, 'Miter', 3)))), grid = own(T.wasm.CrossSection.union(bars.length ? bars.map((r) => T.poly(r)) : [rim])), clear = doorway ? own(grid.subtract(T.poly(doorway))) : grid;
  const leaves = D ? own(T.poly(doorway!).subtract(own(T.wasm.CrossSection.union([-1, 1].map((q) => T.poly(rect(um + (q < 0 ? -D[0] / 2 : S.bar / 2), f.z0 + S.edge, um + (q < 0 ? -S.bar / 2 : D[0] / 2), f.z0 + D[1]))))))) : null;
  const frame = own(own(T.wasm.CrossSection.union([rim, clear, ...(leaves ? [leaves] : [])])).intersect(whole));
  let body = coat(own, lay(frame, 0, S.thick), paint);
  // The band that hides each floor: under its line, a little back from the bars.
  const band = look.band === 'none' ? 0 : Math.min(...f.floors.slice(1).map((z, i) => z - f.floors[i])) * 0.24, second = (look.band === 'frame' ? paint : look.band) as Paint;
  if (band > 1.2) {
    const strips = own(own(T.wasm.CrossSection.union(f.floors.slice(1).map((z) => T.poly(rect(f.u0, z - band, f.u1, z))))).intersect(whole));
    if (!strips.isEmpty()) body = own(body.add(accent(own, lay(own(strips.offset(-0.02, 'Miter', 3)), 0, S.thick - high), second)));
  }
  if (!open) {
    const glass = S.thick * 0.5, sheet = accent(own, lay(own(whole.offset(-0.03, 'Miter', 3)), 0, glass), 'glass');
    const share = look.lit === 'many' ? 0.42 : look.lit === 'some' ? 0.16 : 0, lit: CrossSection[] = [];
    if (share && look.grid !== 'diamonds') for (let j = 0; j < n; j++) for (let i = 0; i < f.columns; i++) if (dice(f.seed * 7919 + (i + from) * 131 + j * 17) < share) {
      const shift = look.grid === 'bricks' && j % 2 ? step / 2 : 0;
      lit.push(T.poly(rect(at(i) + shift, f.floors[j], Math.min(f.u1, at(i + 1) + shift), f.floors[j + 1])));
    }
    if (share && look.grid === 'diamonds') for (let j = 0; j < n; j++) for (let i = 0; i < f.columns - 1; i++) if (dice(f.seed * 7919 + (i + from) * 131 + j * 17) < share) {
      const z = (f.floors[j] + f.floors[j + 1]) / 2;
      lit.push(T.poly([[at(i + 0.5), z], [at(i + 1), f.floors[j]], [at(i + 1.5), z], [at(i + 1), f.floors[j + 1]]]));
    }
    const lamps = lit.length ? own(own(T.wasm.CrossSection.union(lit)).intersect(own(whole.offset(-S.edge / 2, 'Miter', 3)))) : null;
    body = own(body.add(lamps && !lamps.isEmpty() ? own(sheet.add(accent(own, lay(lamps, 0.1, glass + 0.15), 'lamp'))) : sheet));
  }
  // Fins go down to the plate: nothing under them hangs.
  const r = look.finReach, t = S.thick, w = S.fin / 2, zf = Math.max(f.z0 + S.edge * 0.2, f.finsFrom ?? -Infinity), top = f.z1 - S.edge * 0.2, fins: Manifold[] = [];
  if (look.fins === 'upright' && top - zf > 4 * k && !f.outline) {
    const every = Math.max(1, Math.ceil((4.5 * k + S.fin) / step)), ring = (phase: number): Ring => {
      if (look.finShape === 'taper') return [[0, zf], [t + r, zf], [t + r * 0.35, top], [0, top]];
      if (look.finShape === 'wave' && top - zf > 2 * r) return [[0, zf], ...Array.from({ length: 25 }, (_, i): Vec2 => [t + r * (0.66 + 0.34 * Math.sin(phase + (i / 24) * Math.PI * 2 * Math.max(1, Math.round((top - zf) / (60 * k))))), zf + (i / 24) * (top - zf)]), [0, top]];
      return [[0, zf], [t + r, zf], [t + r, top], [0, top]];
    };
    for (let i = 0; i <= f.columns; i++) if ((i + from) % every === 0 || f.columns < every) {
      const u = Math.min(f.u1 - S.edge / 2, Math.max(f.u0 + S.edge / 2, at(i)));
      fins.push(T.sweep(ring((i + from) * 0.55), out, Z, origin, along, u - w, u + w));
    }
  } else if (look.fins === 'level' && !f.outline) {
    for (const z of f.floors.slice(1)) {
      const zz = Math.min(z - w, f.z1 - w - 0.1);
      if (zz < zf + w) continue;
      const long = f.u1 - f.u0, m = Math.max(12, Math.round(long / (4 * k)));
      const edge = look.finShape === 'wave' ? Array.from({ length: m + 1 }, (_, i): Vec2 => [f.u1 - (i / m) * long, t + r * (0.66 + 0.34 * Math.sin((from + f.columns * (1 - i / m)) * 0.8 + z * 0.05))]) : [[f.u1, t + r], [f.u0, t + r]] as Vec2[];
      fins.push(T.sweep([[f.u0, 0], [f.u1, 0], ...edge], along, out, origin, Z, zz - w, zz + w));
    }
  }
  return { panel: body, fins: fins.length ? coat(own, own(T.wasm.Manifold.union(fins)), paint) : null };
}
/** What cannot be: panes or floors too small to print. */
export function checkGlass(name: string, look: GlassLook, pane: number, storey: number, reach = 200) {
  const S = glassSizes(), k = detailScale(), rows = look.grid === 'grid' ? 0.38 : 1, up = (v: number) => Math.ceil(v * 10) / 10;
  if (pane - S.bar < 2) throw Error(name + ' has its panes too narrow to print: at least ' + up(S.bar + 2.1) + ' mm wide.');
  if (storey * rows - S.bar < 1.6) throw Error(name + ' has its floors too close for this pattern: at least ' + up((S.bar + 1.7) / rows) + ' mm from floor to floor' + (look.grid === 'grid' ? ', or choose Tall panes.' : '.'));
  if (look.fins !== 'none' && look.finReach > Math.min(reach, 30 * k)) throw Error(name + ' has its fins reaching out too far: at most ' + up(Math.min(reach, 30 * k)) + ' mm here.');
}
