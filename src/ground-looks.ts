// Ready-made looks for the ground in the Track Planner: one click sets its
// surface, its edges, its kerb and its fence. Where the ground lies, its gap,
// its height and how it prints stay as they were.
import { GROUND_DEFAULTS, checkGround, insideOf, type Ground, type Ring } from './geometry/ground.ts';
import { EDGE_DEFAULTS } from './geometry/ground-edge.ts';
import { FENCE_DEFAULTS } from './geometry/ground-fence.ts';
import { HILL_DEFAULTS } from './geometry/ground-hills.ts';
import { dropShape, flatRelief, saveRelief, type SavedRelief } from './geometry/relief.ts';
import type { Vec2 } from './types.ts';

interface Look {
  id: string;
  name: string;
  about: string;
  set: Partial<Ground>;
  /** Hills are put on it, where it has none yet. */
  hills?: true;
}
/** A fence of a look stands back from the track; round the outside it runs along the outer edge. */
const fence = (set: Partial<Ground>): Partial<Ground> => ({ fenceInset: 12, ...set });
export const GROUND_LOOKS: readonly Look[] = Object.freeze<Look[]>([
  { id: 'garden', name: 'Grass, white fence', about: 'Short grass and white pickets', set: { texture: 'lawn', ...fence({ fence: 'picket', fenceColour: 'white', fenceHeight: 26 }) } },
  { id: 'trap', name: 'Gravel trap', about: 'Coarse gravel with a smooth rim', set: { texture: 'gravel', textureScale: 120, kerb: 3 } },
  { id: 'paddock', name: 'Paved paddock', about: 'Paving slabs, a kerb, crowd barriers', set: { texture: 'pavingbond', kerb: 4, kerbHeight: 0.6, ...fence({ fence: 'barrier' }) } },
  { id: 'hillside', name: 'Rocky hillside', about: 'Grass hills with rock on the steep sides', hills: true, set: { texture: 'lawn', rockKind: 'rough', rockFrom: 38, rockRough: 5 } },
  { id: 'square', name: 'Old town square', about: 'Setts in fans, a kerb, iron railings', set: { texture: 'fansetts', kerb: 4, kerbHeight: 0.6, ...fence({ fence: 'iron', fenceColour: 'black' }) } },
  { id: 'airfield', name: 'Old airfield', about: 'Cracked concrete and chain link', set: { texture: 'oldconcrete', wear: 30, ...fence({ fence: 'chain', fenceHeight: 40 }) } },
  { id: 'country', name: 'Country lane', about: 'Bare earth, post and rail', set: { texture: 'earth', ...fence({ fence: 'rails', fenceHeight: 24 }) } },
  { id: 'plain', name: 'Smooth and plain', about: 'No texture, no fence', set: { texture: 'plain' } },
]);

// What a look sets; everything else of a ground stays.
const SURFACE = ['texture', 'textureScale', 'textureJoint', 'textureDepth', 'textureAngle', 'wear', 'pavedTo', 'slopeTexture', 'kerb', 'kerbHeight'] as const;
const usual = { ...Object.fromEntries(SURFACE.map((k) => [k, GROUND_DEFAULTS[k]])), ...EDGE_DEFAULTS, ...FENCE_DEFAULTS, ...HILL_DEFAULTS } as Partial<Ground>;

const ROOM = 45; // no hill where there is less than this from its middle to an edge, mm
/** A few hills where the ground is widest, as large as there is room for; null where it is too narrow. */
export function readyHills(outline: readonly Ring[], g: Pick<Ground, 'hillFlat'>): SavedRelief | null {
  const all = outline.flat();
  if (!all.length) return null;
  const inside = insideOf(outline), lines = outline.flatMap((r) => r.map((p, i) => [p, r[(i + 1) % r.length]] as const));
  const least = (k: 0 | 1) => all.reduce((v, p) => Math.min(v, p[k]), Infinity), most = (k: 0 | 1) => all.reduce((v, p) => Math.max(v, p[k]), -Infinity);
  const [x0, y0, x1, y1] = [least(0), least(1), most(0), most(1)], step = Math.max(12, Math.max(x1 - x0, y1 - y0) / 70), spots: { at: Vec2; room: number }[] = [];
  for (let y = y0 + step / 2; y < y1; y += step)
    for (let x = x0 + step / 2; x < x1; x += step) {
      if (!inside([x, y])) continue;
      let room = Infinity;
      for (const [a, b] of lines) {
        const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / l)) : 0;
        room = Math.min(room, Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y));
        if (room < ROOM) break;
      }
      if (room >= ROOM) spots.push({ at: [x, y], room });
    }
  spots.sort((a, b) => b.room - a.room);
  const kept: { at: Vec2; size: number }[] = [];
  for (const s of spots) {
    const size = Math.min(420, 2 * (s.room - Math.min(g.hillFlat, 20)) * 1.05);
    // They run into each other a little; no small bumps beside a large hill.
    if (kept.length < 6 && size > (kept[0]?.size ?? 0) * 0.45 && kept.every((k) => Math.hypot(k.at[0] - s.at[0], k.at[1] - s.at[1]) > (k.size + size) * 0.36)) kept.push({ at: s.at, size });
  }
  if (!kept.length) return null;
  // Each with a steeper top to one side, and a shoulder at the other: no two alike, always the same for the same ground.
  return saveRelief(
    kept.reduce((r, { at, size }, i) => {
      const height = Math.min(42 - 5 * (i % 3), size * 0.24), turn = 0.7 + i * 2.4;
      const by = (angle: number, far: number): Vec2 => [at[0] + Math.cos(angle) * far * size, at[1] + Math.sin(angle) * far * size];
      const drops = [
        { shape: 'hill', at, size, height },
        { shape: 'hill', at: by(turn, 0.13), size: size * 0.5, height: height * 1.3 },
        { shape: 'plateau', at: by(turn + 2.6, 0.2), size: size * 0.46, height: height * 0.75 },
      ] as const;
      return drops.reduce((r, d) => dropShape(r, { ...d, turn: 0 }), r);
    }, flatRelief()),
  );
}

/** A ground with a ready-made look, `outline` its shape on the plan. */
export function withLook(g: Ground, id: string, outline: readonly Ring[] = []): Ground {
  const look = GROUND_LOOKS.find((l) => l.id === id);
  if (!look) throw Error('Choose a look from the list.');
  const next = checkGround({ ...g, ...usual, fenceOn: g.kind === 'inside' ? 'track' : 'outer', ...look.set });
  return look.hills && !g.hills ? { ...next, hills: readyHills(outline, next) } : next;
}
/** The look a ground has, as long as nothing of it was changed. */
export function lookOf(g: Ground): string | null {
  const same = (l: Look) => { const as = { ...usual, fenceOn: g.kind === 'inside' ? 'track' : 'outer', ...l.set } as Record<string, unknown>; return (!l.hills || !!g.hills) && Object.keys(as).every((k) => (k === 'fenceOn' && as.fence === 'none') || (g as unknown as Record<string, unknown>)[k] === as[k]); };
  return GROUND_LOOKS.find(same)?.id ?? null;
}
