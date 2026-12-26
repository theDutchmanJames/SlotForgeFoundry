// A pattern: how a wall, a floor, a roof or a loose wall is textured, as one
// entry in a list (masonry.ts, cladding.ts, floors.ts, roofs.ts). It is drawn
// flat, in the frame of a face: x along it, y up it, mm. What it draws are
// layers, each cut to a depth of its own, so what should stand proud (a rivet,
// a rib) is what no layer cuts. Nothing here knows about solids: building the
// layers is layers.ts, and where they go is building-texture.ts.
import type { Ring, Vec2 } from '../../types.ts';

/** A range [from, to] along one axis. */
export type Span = readonly [number, number];
/** Where a pattern is offered: walls of a building, floors, sloped roofs, free-standing (loose) walls. */
export type Place = 'wall' | 'floor' | 'roof' | 'loose';
/** The heading it stands under in a menu. */
export type PatternGroup = 'Brick' | 'Stone' | 'Concrete and render' | 'Metal' | 'Wood' | 'Tiles' | 'Workshop' | 'Indoors' | 'Outdoors';
/** What a cut shows as: a joint (its own colour), a fine line a shade darker, or the face itself at another height. */
export type LayerMark = 'joint' | 'grain' | 'face';
/** An outline across the face: [place, depth] from one side to the other, the depth in joint depths (0 the face, 1 as deep as a joint). */
export type Wave = readonly Vec2[];
interface LayerBase {
  /** 'joint' unless given. */
  mark?: LayerMark;
  /** Outlines left standing in this layer, whatever it cuts: rivets, ribs, letters. */
  stand?: readonly Ring[];
  /** Runs on to the corners of a building, to meet the next wall. Only for what lies level: rows, laps. */
  corner?: boolean;
}
/** Outlines cut to one depth, in joint depths (1 unless given). They may overlap, and may reach past the area. */
export interface FlatLayer extends LayerBase {
  rings: readonly Ring[];
  depth?: number;
}
/** Slopes and curves: outlines across the face, each running the whole length of it. `along` is the way they run; their places lie on the other axis. */
export interface WaveLayer extends LayerBase {
  waves: readonly Wave[];
  along: 'x' | 'y';
}
export type Layer = FlatLayer | WaveLayer;
/** What a pattern is asked to draw over. */
export interface PatternArea {
  x: Span;
  y: Span;
  /** Where the rows start: the floor of a wall, the eave of a roof. Often y[0], not always. */
  yOrigin: number;
  /** Multiply every drawn size by this. It is never so small that `smallest` prints badly. */
  k: number;
  /** The width of a joint, mm, as set: not multiplied by k. At least 0.4. */
  joint: number;
  /** The depth of a joint, mm: what a depth of 1 is. */
  depth: number;
  /** The same for the same wall every time. */
  seed: number;
  place: Place;
  /** The face prints standing: a ledge deeper than a joint would hang in the air. False: it prints face up. */
  standing: boolean;
}
export interface Pattern {
  /** Its name in saved buildings: never changed again, and used by no other texture of any place. */
  id: string;
  label: string;
  /** In the paint list, after 'Walls, '; its label in small letters unless given. */
  words?: string;
  on: readonly Place[];
  /** Its heading in the menus; the registry makes a guess when it has none. On a floor: 'Workshop', 'Indoors' or 'Outdoors'. */
  group?: PatternGroup;
  colours: { face: number; joint?: number };
  /** Its picture in the menu: an SVG path in a box of 60 by 28, drawn as lines. */
  picture: string;
  /** The narrowest thing it leaves standing or cuts (joints aside), mm at 100 %: a pattern is drawn no smaller than makes this printable. */
  smallest: number;
  /** Its deepest layer, in joint depths; 1 unless given. Nothing is cut deeper than this. */
  deep?: number;
  /** Laid in mortar: its joints stay light whatever colour the walls get. */
  mortar?: boolean;
  /** What its second colour is, where that is no joint: what the paint list says to do with it ('paint the lines'). */
  second?: string;
  /** Boards or sheet: such a wing goes without the corner stones of a stone building. */
  bare?: boolean;
  /** Its units can be set back by differing amounts (Uneven faces). Needs `units`. */
  uneven?: boolean;
  /** Whether age cracks it: false for sheet and wood. */
  cracks?: boolean;
  draw: (area: PatternArea) => Layer[];
  /** Its bricks, stones, tiles or boards, each a convex outline out to the middle of its joints: wear chips them and knocks them out. */
  units?: (area: PatternArea) => Ring[];
}

/** A drawn detail is printable from this size, mm: two lines of a 0.4 nozzle. */
export const PRINTS = 0.8;
/** The factor a pattern is drawn at: the texture's size, or larger where its finest detail would not print. */
export const drawnAt = (p: Pick<Pattern, 'smallest'>, textureScale: number) => Math.max(textureScale / 100, PRINTS / p.smallest);

// Rectangles as polygons, in the 2D frame of a face.
export const rect = (x0: number, y0: number, x1: number, y1: number): Ring => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];
/** A thin band along a segment, as a polygon. */
export function band([x0, y0]: readonly number[], [x1, y1]: readonly number[], w: number): Ring {
  const len = Math.hypot(x1 - x0, y1 - y0) || 1;
  const nx = (-(y1 - y0) / len) * (w / 2),
    ny = ((x1 - x0) / len) * (w / 2);
  return [
    [x0 + nx, y0 + ny],
    [x0 - nx, y0 - ny],
    [x1 - nx, y1 - ny],
    [x1 + nx, y1 + ny],
  ];
}
/** A small, repeatable random number source: the same building cracks the same way. */
export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** One random number for a thing by its place: row 3, stone 5. It does not move when more is drawn. */
export const chance = (seed: number, a: number, b = 0) => seeded(Math.imul(seed, 3571) + Math.imul(a, 50021) + Math.imul(b, 977) + 41)();
/** A regular polygon round a point, a corner to the right unless turned (radians). 24 sides make a circle at these sizes. */
export const ngon = ([cx, cy]: Readonly<Vec2>, r: number, sides: number, turn = 0): Ring =>
  Array.from({ length: sides }, (_, i): Vec2 => [cx + r * Math.cos(turn + (2 * Math.PI * i) / sides), cy + r * Math.sin(turn + (2 * Math.PI * i) / sides)]);
/** A hexagon with a corner up, `wide` between its flat sides. */
export const hexagon = (at: Readonly<Vec2>, wide: number): Ring => ngon(at, wide / Math.sqrt(3), 6, Math.PI / 6);
/** Twice the area, positive counter-clockwise. */
export const turning = (r: Ring) => r.reduce((t, [x, y], i) => t + x * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * y, 0);
/** [x0, y0, x1, y1] round an outline. */
export const boundsOf = (r: Ring): [number, number, number, number] => [Math.min(...r.map((p) => p[0])), Math.min(...r.map((p) => p[1])), Math.max(...r.map((p) => p[0])), Math.max(...r.map((p) => p[1]))];
/** What of an outline lies in a rectangle; [] when nothing does. The outline is convex, or crosses the rectangle once. */
export function clipRing(ring: Ring, [x0, y0, x1, y1]: readonly number[]): Ring {
  let out = ring;
  for (const [axis, at, side] of [[0, x0, 1], [0, x1, -1], [1, y0, 1], [1, y1, -1]] as const) {
    const from = out;
    const inside = (p: Vec2) => side * (p[axis] - at) >= 0;
    out = from.flatMap((p, i): Vec2[] => {
      const q = from[(i + 1) % from.length];
      if (inside(p) === inside(q)) return inside(p) ? [p] : [];
      const t = (at - p[axis]) / (q[axis] - p[axis]);
      const cut: Vec2 = [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])];
      return inside(p) ? [p, cut] : [cut];
    });
  }
  return out.length > 2 ? out : [];
}
/** The rows of a face, from yOrigin on: the number and the foot of every row of this height that shows. */
export function* rows({ y: [y0, y1], yOrigin }: Pick<PatternArea, 'y' | 'yOrigin'>, high: number): Generator<[row: number, foot: number]> {
  for (let row = Math.floor((y0 - yOrigin) / high + 1e-9); yOrigin + row * high < y1 - 1e-9; row++) yield [row, yOrigin + row * high];
}
/** The joints between those rows, from side to side: a layer of its own, with `corner`. */
export function rowJoints(a: Pick<PatternArea, 'x' | 'y' | 'yOrigin' | 'joint'>, high: number): Ring[] {
  const out: Ring[] = [];
  for (const [, y] of rows(a, high)) if (y > a.y[0] + 1e-9) out.push(rect(a.x[0] - 1, y - a.joint / 2, a.x[1] + 1, y + a.joint / 2));
  return out;
}
