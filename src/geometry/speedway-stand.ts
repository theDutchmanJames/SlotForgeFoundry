// What a grandstand can have besides its rows: a catch fence along its front,
// its posts down to the table; an awning edge under the front of its canopy,
// scalloped or in points; and a board with its name on the canopy or on the
// back wall. Straight parts, glued on: round a bend the stand is built in
// straight sections (bent-stand.ts) and each part belongs to one of them.
import { painted } from './building-texture.ts';
import { frontWall, standDepth, standHeight, STAND, canopySpans, type Grandstand } from './grandstand.ts';
import { standFacets } from './bent-stand.ts';
import { LETTERING, checkText, fitHeight, raisedText, textWidth } from './lettering.ts';
import { CATCH_FENCES, buildFence, fenceLayout, fenceSizes, type FencePost } from './speedway-catch-fence.ts';
import { buildCover, checkCover, coverEdge, coverLayout, coverReach, coverSteps } from './nightcity-stand-roof.ts';
import { buildStandTrim, checkStandTrim, standTrimLayout, standTrimSteps } from './trim-stand.ts';
import { buildStandSigns, checkStandSigns, signReach, standSignLayout, tidySigns } from './signs-stand.ts';
import { CANOPY_EDGES, TITLE_SHAPES, hasStandExtras } from './speedway-stand-settings.ts';
import { toolsOf, type Tools } from './plain-kind.ts';
import { atScale, detailScale } from './thickness.ts';
import type { BendCurve } from './facets.ts';
import type { KitPart, KitPartInfo } from './container-crane.ts';
import type { Deletable, Manifold, Own, Ring, Vec2, Wasm } from '../types.ts';

const sizes = () => { const k = detailScale(); return { k, edge: { thick: Math.max(1.4, 1.6 * k), drop: 6.5 * k, wide: 9 * k }, title: { thick: Math.max(1.8, 2.2 * k), high: 15 * k, letters: 8.5 * k } }; };
/** The foot of a fence before the stand: the top of what stands behind it. */
const fenceFoot = (g: Grandstand) => g.raised + (g.build === 'frames' ? g.frontHeight : frontWall(g));

export function checkStandExtras(g: Grandstand) {
  const pick = (v: string, list: readonly (readonly [string, string])[], what: string) => { if (!list.some(([id]) => id === v)) throw Error('Choose ' + what + ' from the list.'); };
  pick(g.canopyEdge, CANOPY_EDGES, 'the edge of the canopy');
  pick(g.titleShape, TITLE_SHAPES, 'the shape of the name board');
  pick(g.fence, CATCH_FENCES, 'the catch fence');
  g.title = checkText(g.title, 'The name on the stand');
  g.frontSigns = tidySigns(g.frontSigns);
  g.backSigns = tidySigns(g.backSigns);
  if (!Number.isInteger(g.aisleSteps)) throw Error('Steps in an aisle are a whole number.');
  const step = g.rowDepth / (g.aisleSteps + 1), least = Math.round(2.4 * detailScale() * 10) / 10;
  if (g.aisles && g.aisleSteps > 1 && step < least) throw Error('The steps in an aisle would be too narrow: take fewer than ' + g.aisleSteps + ', or make the rows deeper.');
  if (g.canopyEdge !== 'plain' && g.roof !== 'canopy' && g.cover === 'none') throw Error('An awning edge hangs from a canopy: choose A canopy on posts for the roof, a large curved roof, or a plain edge.');
  checkStandTrim(g);
  // What is glued to the canopy's front board needs the posts behind it: as thick as at 1:32 they come through it at a small scale.
  // Round a bend the posts at the ends stand at a slant to it: they take a little more, also than the further reach a straight stand's thick posts get.
  const slant = g.curve ? Math.abs(standFacets(g as Grandstand & { curve: BendCurve }).dip(1)) : 0, most = Math.floor((((g.curve ? atScale(6) : STAND.reach) - 0.4) / (1 + slant * 1.5)) * 10) / 10;
  if (g.roof === 'canopy' && hasStandExtras(g) && STAND.post > most) throw Error('The posts of the canopy are too thick for ' + (g.canopyEdge !== 'plain' ? 'an awning edge' : g.title ? 'a name board' : 'open trusses') + ' at this scale: make Posts and beams at most ' + most + ' mm.');
  if (g.fence !== 'none') {
    if (g.roof === 'canopy') throw Error('The posts of the canopy stand where a catch fence would: leave the canopy out, or put a Wall with a catch fence in front of the stand.');
    const high = fenceFoot(g) + g.fenceHeight;
    if (high > 180) throw Error('The posts of the catch fence would be ' + Math.round(high) + ' mm long: at most 180 mm. Make the fence or the stand lower.');
  }
  checkCover(g);
  if (g.canopyEdge !== 'plain' && g.cover !== 'none' && g.fence !== 'none' && edgeAt(g).foot - edgeAt(g).drop < fenceFoot(g) + g.fenceHeight + 2) throw Error('The edge of the curved roof would hang down on the catch fence: make the fence lower, or let the roof rise higher.');
  checkStandSigns(g);
  if (g.title) {
    if (g.roof !== 'canopy' && g.cover === 'none' && g.railings) throw Error('The railing along the back is where the name board goes: take the railings off, or leave the name empty.');
    if (g.build === 'frames') throw Error('A name board needs a canopy or a back wall: choose A stepped shell, or leave the name empty.');
    titleSize(g);
  }
}

/** Where the name board is: from x to x along its section, its back at y, its foot at z. */
function titleSize(g: Grandstand) {
  const { k, title: B, edge } = sizes(), canopy = g.roof === 'canopy', back = g.upperTier ? standDepth(g) + standDepth({ ...g, rows: g.upperTier }) : standDepth(g);
  const [fh, ft] = STAND.fascia, over = g.cover === 'none' ? null : coverEdge(g), y = over ? over.y - 0.05 : canopy ? -STAND.reach - ft : back + B.thick;
  const F = g.curve ? standFacets(g as Grandstand & { curve: BendCurve }) : null, room = Math.min(180, (F ? F.least(Math.min(y, back) - B.thick, Math.max(y, 0)) : g.length) - 2 * k);
  const high = fitHeight(g.title, room - 8 * k, B.letters);
  if (high < Math.max(3, 4 * k)) throw Error('“' + g.title + '” is too long for this ' + (F ? 'curved ' : '') + 'stand: a shorter name, or a ' + (F ? 'wider bend.' : 'longer stand.'));
  const wide = Math.min(room, Math.max(textWidth(g.title, high) + 9 * k, 44 * k)), glue = over ? (over.z1 - over.z0) * (g.canopyEdge === 'plain' ? 0.9 : 0.42) : canopy ? fh * 0.42 : 10 * k;
  const z = over ? over.z1 - glue : canopy ? standHeight(g) + STAND.roof + (g.seams ? 0.9 : 0) - glue : standHeight(g) - Math.min(glue, 0.6 * g.backHeight);
  return { y, z, wide, high, thick: B.thick, tall: B.high + (canopy || over ? 0 : standHeight(g) - z), hidden: canopy || over ? 0 : standHeight(g) - z, crown: g.titleShape === 'pediment' ? wide * 0.15 : g.titleShape === 'arch' ? wide * 0.12 : 0, k, edge };
}

/** How far they reach out past its front and its back: [front, back]. */
export function standReach(g: Grandstand): Vec2 {
  if (!hasStandExtras(g)) return [0, 0];
  const { edge, title } = sizes(), over = g.cover === 'none' ? null : coverReach(g);
  const sign = signReach(g), reach: Vec2 = [
    Math.max(sign[0], g.fence !== 'none' ? fenceSizes(g).reach + fenceSizes(g).deep / 2 + 0.15 + fenceGap() : g.roof === 'canopy' ? STAND.reach + STAND.fascia[1] + Math.max(g.canopyEdge === 'plain' ? 0 : edge.thick + 0.5, g.title ? title.thick + 1 : 0) : 0),
    Math.max(sign[1], g.title && g.roof !== 'canopy' && !over ? title.thick : 0),
  ];
  return over ? [Math.max(reach[0], over[0] + Math.max(g.title ? title.thick + 1 : 0, g.canopyEdge === 'plain' ? 0 : edge.thick + 0.5)), Math.max(reach[1], over[1])] : reach;
}
/** How far off the front its fence stands: at the smallest scales the tabs that join two sections come through the front wall a little. */
const fenceGap = () => 0.05 + Math.max(0, (STAND.tab[0] - STAND.shell) / 2);
/** The posts of its fence: along its front; round a bend one at every joint between two sections and as many between as it needs. */
function fenceRun(g: Grandstand): FencePost[] {
  const s = fenceSizes(g), z = fenceFoot(g), h = s.deep / 2, bays = (l: number) => Math.max(1, Math.ceil(l / g.fenceSpacing - 1e-9));
  if (!g.curve) {
    const a = s.wide / 2, long = g.length - s.wide, n = bays(long);
    return Array.from({ length: n + 1 }, (_, i) => ({ at: [a + (i * long) / n, -h - fenceGap()] as Vec2, way: 0, z }));
  }
  const F = standFacets(g as Grandstand & { curve: BendCurve }), out: FencePost[] = [];
  const at = (p: { at: Vec2; way: number }, x: number, y: number): FencePost => ({ at: [p.at[0] + x * Math.cos(p.way) - y * Math.sin(p.way), p.at[1] + x * Math.sin(p.way) + y * Math.cos(p.way)], way: p.way, z });
  // Off the front by what the corner of a post at a joint would run into it.
  const off = h + fenceGap() + (s.wide / 2) * Math.tan(F.half), n = bays(F.width(0));
  for (let j = 0; j <= F.n; j++) {
    // At an end wholly before the stand.
    out.push(j === 0 || j === F.n ? at(F.joint(j), j ? -s.wide / 2 : s.wide / 2, -off - Math.abs(F.dip(s.wide))) : at(F.joint(j), 0, -off));
    if (j < F.n) for (let i = 1; i < n; i++) out.push(at(F.section(j), (i / n - 0.5) * F.width(0), -h - fenceGap()));
  }
  return out;
}

/** The spans of its canopy: a straight one's along x, or the sections of a bent one. */
const edgeSpans = (g: Grandstand): { from: number; to: number; k: number }[] => {
  // Along the curved roof in lengths that fit the plate.
  const n = Math.ceil(g.length / 186);
  if (!g.curve) return (g.cover === 'none' ? canopySpans(g) : Array.from({ length: n }, (_, i): Vec2 => [(i * g.length) / n, ((i + 1) * g.length) / n])).map(([from, to], k) => ({ from, to, k }));
  const F = standFacets(g as Grandstand & { curve: BendCurve }), front = edgeAt(g).y, half = F.least(front - sizes().edge.thick - 0.5, front) / 2 - 0.1;
  return Array.from({ length: F.n }, (_, k) => ({ from: -half, to: half, k }));
};
const info = (g: Grandstand): KitPartInfo[] => {
  const out: KitPartInfo[] = [], n = g.canopyEdge === 'plain' ? 0 : edgeSpans(g).length;
  for (let i = 1; i <= n; i++) out.push({ id: 'awning-' + i, name: 'Awning edge' + (n > 1 ? ' ' + i + ' of ' + n : ''), role: 'frame' });
  if (g.title) out.push({ id: 'title', name: 'Name board', role: 'wall' });
  out.push(...coverLayout(g), ...standTrimLayout(g), ...standSignLayout(g));
  return [...out, ...(g.fence === 'none' ? [] : fenceLayout(g, [fenceRun(g)]))];
};
/** Their parts, without geometry. */
export const standExtraLayout = (g: Grandstand) => (hasStandExtras(g) ? info(g) : []);

/** Where the edge hangs: its back at y, from its top down to where its flaps begin, and how far they come down. On the board along a canopy, or the front of a large curved roof. */
function edgeAt(g: Grandstand) {
  const { edge: E } = sizes(), [fh, ft] = STAND.fascia, drop = g.canopyEdge === 'trim' ? E.drop * 0.62 : E.drop;
  if (g.cover !== 'none') { const c = coverEdge(g), top = c.z1 - (c.z1 - c.z0) * 0.45; return { y: c.y - 0.05, top, foot: c.z0, drop }; }
  const top = standHeight(g) + STAND.roof + (g.seams ? 0.9 : 0) - fh * 0.45;
  return { y: -STAND.reach - ft, top, foot: top - fh * 0.55, drop };
}
/** A length of awning from x to x: scallops or points, every other one a stripe raised a little, a line of stitching over them. */
function awning(T: Tools, g: Grandstand, from: number, to: number): Manifold {
  const { k, edge: E } = sizes(), { y, top, foot, drop } = edgeAt(g), one = g.canopyEdge === 'trim';
  const n = Math.max(1, Math.round((to - from) / (E.wide * (one ? 0.62 : 1)))), w = (to - from) / n;
  const flap = (i: number, inset: number): Ring => {
    const a = from + i * w + inset, b = from + (i + 1) * w - inset, m = (a + b) / 2, r = (b - a) / 2;
    if (g.canopyEdge === 'points') return [[a, top], [a, foot], [m, foot - drop], [b, foot], [b, top]];
    return [[a, top], ...Array.from({ length: 13 }, (_, j): Vec2 => [m - r * Math.cos((j * Math.PI) / 12), foot - Math.min(drop, r) * Math.sin((j * Math.PI) / 12)]), [b, top]];
  };
  const run = (ring: Ring, a: number, b: number) => T.sweep(ring, [1, 0, 0], [0, 0, 1], [0, 0, 0], [0, 1, 0], y - b, y - a);
  const plate = T.union(run([[from, foot], [to, foot], [to, top], [from, top]], 0, E.thick), ...Array.from({ length: n }, (_, i) => run(flap(i, 0), 0, E.thick)));
  // All in one colour: a bead along it over the scallops.
  if (one) return painted(T.own, T.union(plate, run([[from, foot + 0.4 * k], [to, foot + 0.4 * k], [to, foot + 1.5 * k], [from, foot + 1.5 * k]], E.thick - 0.2, E.thick + 0.45)), 'trim');
  const stripes = Array.from({ length: n }, (_, i) => i).filter((i) => i % 2 === 0).map((i) => run(flap(i, 0.3 * k), E.thick - 0.2, E.thick + 0.45));
  return T.union(plate, painted(T.own, T.union(...stripes), 'door'));
}
/** The name board, its middle at x 0. */
function nameBoard(T: Tools, g: Grandstand): Manifold {
  const s = titleSize(g), h = s.wide / 2, z1 = s.z + s.tall, rim = Math.max(1, 1.3 * s.k);
  const outline = (d: number): Ring => {
    const a = h - d, foot = s.z + (d ? s.hidden + d : 0), eave = z1 - (s.crown ? d * 0.6 : d);
    if (!s.crown) return [[-a, foot], [a, foot], [a, eave], [-a, eave]];
    const up = Math.max(0.2, s.crown * (a / h) - (d ? d * 0.5 : 0));
    return [[-a, foot], [a, foot], ...(g.titleShape === 'pediment' ? ([[a, eave], [0, eave + up], [-a, eave]] as Vec2[]) : Array.from({ length: 25 }, (_, i): Vec2 => { const t = Math.PI * (i / 24); return [a * Math.cos(t), eave + up * Math.sin(t)]; }))];
  };
  const run = (ring: Ring, a: number, b: number) => T.sweep(ring, [1, 0, 0], [0, 0, 1], [0, 0, 0], [0, 1, 0], s.y - b, s.y - a);
  const body = T.minus(run(outline(0), 0, s.thick), run(outline(rim), s.thick - 0.5, s.thick + 1)), face = painted(T.own, run(outline(rim + 0.01), s.thick - 0.9, s.thick - 0.49), 'door');
  // Letters stand up from the face, a hair past the rim.
  const letters = T.own(raisedText(T.wasm, T.own, g.title, s.high, [0, s.z + s.hidden + (s.tall - s.hidden) / 2], 0, LETTERING.depth + 0.2).transform([1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, s.y - s.thick + 0.6, 0, 1]));
  const studs = s.crown > 5 * s.k ? [T.own(T.own(T.wasm.Manifold.cylinder(1, 1.7 * s.k, 1.7 * s.k, 24).rotate([90, 0, 0])).translate([0, s.y - s.thick + 0.7, z1 + s.crown * 0.38]))] : [];
  return T.union(body, face, painted(T.own, T.union(letters, ...studs), 'trim'));
}
/** Their parts, built where they stand. */
export function buildStandExtras(wasm: Wasm, g: Grandstand): KitPart[] {
  if (!hasStandExtras(g)) return [];
  const temp = new Set<Deletable>(), own: Own = (m) => (temp.add(m), m), T = toolsOf(wasm, own), F = g.curve ? standFacets(g as Grandstand & { curve: BendCurve }) : null;
  try {
    const made: Omit<KitPart, 'id' | 'name' | 'role'>[] = [], set = (piece: Omit<KitPart, 'id' | 'name' | 'role'>, k: number) => made.push(F ? F.sectionPart(own, piece, k) : piece);
    if (g.canopyEdge !== 'plain') for (const s of edgeSpans(g)) set({ solid: awning(T, g, s.from, s.to), outward: [0, -1, 0], apart: [0, -22, 30] }, s.k);
    if (g.title) {
      const board = nameBoard(T, g);
      set({ solid: F ? board : own(board.translate([g.length / 2, 0, 0])), outward: [0, -1, 0], apart: g.roof === 'canopy' || g.cover !== 'none' ? [0, -34, 36] : [0, 18, 10] }, F ? Math.floor(F.n / 2) : 0);
    }
    made.push(...buildCover(T, g), ...buildStandTrim(T, g), ...buildStandSigns(T, g));
    if (g.fence !== 'none') made.push(...buildFence(T, g, [fenceRun(g)], { foot: fenceFoot(g) }));
    const parts = info(g).map((p, i): KitPart => ({ ...made[i], ...p }));
    for (const p of parts) temp.delete(p.solid);
    return parts;
  } finally {
    for (const m of temp) m.delete();
  }
}
/** How they go together, for the notes. */
export const standExtraSteps = (g: Grandstand) => [
  ...coverSteps(g),
  ...standTrimSteps(g),
  ...(g.frontSigns || g.backSigns ? ['Glue the signs flat against the walls of the stand, each over the smooth part of the wall that is left for it.'] : []),
  ...(g.canopyEdge === 'plain' ? [] : ['Glue the ' + (g.canopyEdge === 'trim' ? 'scalloped trim' : 'awning edge') + ' against the front ' + (g.cover === 'none' ? 'of the canopy board' : 'edge of the curved roof') + ', end to end, its flaps hanging down.']),
  ...(g.title ? [g.cover !== 'none' ? 'Glue the name board against the front edge of the curved roof, over its middle, standing up above it.' : g.roof === 'canopy' ? 'Glue the name board against the canopy board, over its middle, standing up above it.' : 'Glue the name board against the back of the back wall, its letters towards the track.'] : []),
];
