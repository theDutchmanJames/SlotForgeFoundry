// A lighthouse, a kind made of settings (plain-kind.ts): a tower that draws in
// towards the top, round or eight-sided, with bands of colour, windows up its
// front, a door under a small gable, and the lamp room on top (seaside-
// lightroom.ts). It stands in hollow sections that locate into each other.
import { WALL_TEXTURES, WEAR_LIMITS } from './building-texture.ts';
import { onWalls } from './mountain-wood.ts';
import { plainKind, type PlainPart, type Tools } from './plain-kind.ts';
import { O, X, Y, Z, thick } from './plain-shapes.ts';
import { LIGHT_PAINTS, LIGHT_PANES, LIGHT_ROOFS, LIGHT_TIPS, ROUND_STYLES, checkLight, lightParts, lightReach, type LightRoom } from './seaside-lightroom.ts';
import { clean, dressed, hollow, hoop, lipOf, spigot, storeysOf, turned, wallOf } from './tall-shapes.ts';
import { surround, windowParts, type TowerWindow } from './tower-parts.ts';
import { detailScale } from './thickness.ts';
import type { Manifold, Ring, Vec2 } from '../types.ts';

export type Lighthouse = { kind: 'lighthouse'; height: number; foot: number; head: number; shape: string; profile: string; pattern: string; bandCount: number; colour: string; windowRows: number; door: boolean; glass: number; panes: string; roof: string; tip: string; walk: number; rail: string; railHigh: number; paint: string; walls: string; wear: number }
const KIND = 'Lighthouse';
const COLOURS: [string, string][] = [['red', 'Red'], ['black', 'Black'], ['blue', 'Blue'], ['green', 'Green'], ['orange', 'Orange'], ['yellow', 'Yellow']];
function plan(t: Lighthouse) {
  const k = detailScale(), a0 = t.foot / 2, a1 = t.head / 2, plinth = 5 * k, H = t.height;
  // Straight, or drawn in more quickly at the foot like the trunk of an oak.
  const at = (z: number) => { const q = Math.min(1, Math.max(0, z / H)); return t.profile === 'curved' ? a1 + (a0 - a1) * (1 - q) ** 2 : a0 + (a1 - a0) * q; }, zs = t.profile === 'curved' ? Array.from({ length: 11 }, (_, j) => (H * (j + 1)) / 12) : [];
  const r = Math.max(4.4 * k + 2.4, a1 * 0.8), light: LightRoom = { r, glass: t.glass, panes: t.panes, roof: t.roof, tip: t.tip, paint: t.paint, walk: a1 - r + t.walk, rail: t.rail, railHigh: t.railHigh, foot: a1 };
  const R = Math.max(a0 + 3.2 * k, lightReach(light)) + 0.2, porch = t.door ? { w: 28 * k, out: 8 * k, high: 56 * k } : null;
  return { k, a0, a1, at, zs, H, plinth, light, R, porch, c: [R, R] as Vec2, sections: storeysOf(0, H) };
}
/** Windows up the front, by turns a little to the left and the right, each whole within a section. */
function windowsOf(t: Lighthouse): TowerWindow[] {
  const p = plan(t), { k } = p, z0 = (p.porch ? p.porch.high + 8 * k : p.plinth + 10 * k), z1 = p.H - 12 * k, high = Math.min(22 * k, (z1 - z0) * 0.7), wide = Math.min(13 * k, p.a1 * 0.5), s = surround();
  if (high < 6 * k || z1 - z0 < high) return [];
  const joints = p.sections.slice(1).map(([z]) => z);
  return Array.from({ length: t.windowRows }, (_, j): TowerWindow => {
    let z = t.windowRows > 1 ? z0 + (j * (z1 - high - z0)) / (t.windowRows - 1) : (z0 + z1 - high) / 2;
    // Its sill slopes down into the wall: above the ring that joins two sections, or whole below the joint.
    const above = lipOf() + s.band + 1.1 * (thick(2.4, 2.1) + 2.4 * k) + 0.4, below = s.band + 1.5 * k + 1, cut = joints.find((q) => q > z - above && q < z + high + below);
    if (cut !== undefined) z = cut - z < high / 2 && cut + above + high < z1 ? cut + above + 0.1 : cut - high - below - 0.1;
    return { angle: p.sections.length && t.shape === 'eight' ? (j % 2 ? 45 : 0) : j % 2 ? 24 : 0, wide, z0: z, z1: z + high, shape: 'round' };
  });
}
/** The heights painted in the second colour. */
const zonesOf = (t: Lighthouse): Vec2[] => { const p = plan(t), n = 2 * t.bandCount + 1, from = p.plinth, s = (p.H - from) / n; return t.pattern === 'bands' ? Array.from({ length: t.bandCount }, (_, j) => [from + (2 * j + 1) * s, from + (2 * j + 2) * s]) : t.pattern === 'top' ? [[p.H * 0.72, p.H + 9]] : []; };

/** Paints zones of it, or a stripe that winds round it, on its outside. */
function coloured(T: Tools, t: Lighthouse, s: Manifold): Manifold {
  const p = plan(t);
  let zone: Manifold | null = null;
  const zones = zonesOf(t);
  if (zones.length) zone = T.union(...zones.map(([a, b]) => T.box(-9, -9, a, 2 * p.R + 9, 2 * p.R + 9, b)));
  if (t.pattern === 'spiral') {
    const turns = Math.max(1, t.bandCount) * 0.5, wide = p.R + 9, n = 2, blades = Array.from({ length: n }, (_, j) => T.sweep([[0, 0], ...Array.from({ length: 7 }, (_, i): Vec2 => { const a = ((j * 360) / n + (i * 360) / n / 12) * (Math.PI / 180); return [wide * 1.1 * Math.cos(a), wide * 1.1 * Math.sin(a)]; })], X, Y, O, Z, 0, 1)), cs = T.own(T.wasm.CrossSection.union(blades.map((b) => T.own(b.project()))));
    zone = T.own(T.own(cs.extrude(p.H - p.plinth, Math.ceil(turns * 150), turns * 360)).translate([p.c[0], p.c[1], p.plinth]));
  }
  if (!zone) return s;
  // Only the skin: the inside keeps the colour of the walls.
  const core = turned(T, p.c, t.shape as 'round', [[0, -1], ...[0, ...p.zs, p.H].map((z): Vec2 => [p.at(z) - 0.8, z]), [0, p.H + 1]]), paint = T.own(T.minus(zone, core).intersect(s));
  return paint.isEmpty() ? s : T.union(T.minus(s, T.minus(zone, core)), onWalls(T, paint, t.colour));
}

function parts(t: Lighthouse): PlainPart[] {
  const p = plan(t), { k, c, at, H } = p, shape = t.shape as 'round' | 'eight', windows = windowsOf(t), n = p.sections.length, list: PlainPart[] = [];
  p.sections.forEach(([z0, z1], i) => list.push({
    id: 'tower' + (n > 1 ? '-' + (i + 1) : ''), name: 'Lighthouse tower' + (n > 1 ? ', section ' + (i + 1) + ' of ' + n : ''), role: 'wall', pose: 'up', apart: [0, 0, i * 14],
    make: (T) => {
      const mine = windows.filter((w) => w.z0 > z0 && w.z1 < z1), zs = p.zs.filter((z) => z > z0 + 1 && z < z1 - 1), last = i === n - 1, s = surround(), keep = [...mine.map((w) => ({ angle: w.angle, wide: w.wide + 2 * s.band + 2 * k, z: [w.z0 - s.band - 2 * k, w.z1 + s.band] as const })), ...(p.porch && !i ? [{ angle: 0, wide: p.porch.w + 1, z: [0, p.porch.high] as const }] : [])], foot = i ? z0 : p.plinth;
      let solid = dressed(T, c, shape, at, [z0, z1], wallOf(at((z0 + z1) / 2)), { kind: t.walls, wear: t.wear, keep, upto: last ? H - 5 * k : z1 }, zs);
      solid = coloured(T, t, solid);
      const extra: Manifold[] = [], cuts = [hollow(T, c, shape, at, [z0, z1], !last, 2.4, zs)];
      if (!i) extra.push(onWalls(T, turned(T, c, shape, [[0, 0], [p.a0 + 2.6 * k, 0], [p.a0 + 2.6 * k, p.plinth * 0.7], [at(foot) - 0.3, p.plinth + 1.4 * k], [0, p.plinth + 1.4 * k]]), 'stone'));
      if (last) extra.push(onWalls(T, hoop(T, c, shape, at, H - 2 * k, 2 * k, 1.2 * k), 'trim'));
      for (const w of mine) {
        // The tower is wider at the foot of the sill than at the window: what of the sill reaches into the hollow there grows out of the wall at 45 degrees, or it would start in the air.
        const a = at((w.z0 + w.z1) / 2), wall = wallOf(at(w.z0)), low = w.z0 - s.band - 9 * k - 9, q = windowParts(T, c, a, wall, w);
        cuts.push(q.cut); extra.push(T.minus(q.frame, T.own(cuts[0].intersect(turned(T, c, shape, [[0, low], [a - wall + w.z0 - low, low], [a - wall, w.z0], [0, w.z0]])))), ...q.bars);
      }
      if (p.porch && !i) {
        // A small gable over the door, standing on the table with the plinth.
        const { w, out, high } = p.porch, h = w / 2, y = -(p.a0 + 2.6 * k + out * 0.4), roof = high - h * 1.12, front: Ring = [[-h, 0], [h, 0], [h, roof], [0, high], [-h, roof]], dw = w * 0.52, dh = roof * 0.86, local = (s0: Manifold) => T.own(s0.translate([c[0], c[1], 0]));
        const head: Ring = [[-dw / 2, 0.6 * k], [dw / 2, 0.6 * k], [dw / 2, dh - dw * 0.5], [0, dh + dw * 0.08], [-dw / 2, dh - dw * 0.5]], deep = 0.9 * k + 0.3, box = T.sweep(front, X, Z, O, Y, y, -at(high) * 0.7), e = Math.max(0.8, 1.2 * k), cap = T.own(T.poly([[-h - e, roof - e * 1.12], [0, high], [h + e, roof - e * 1.12], [h + e, roof + e * 0.6], [0, high + e * 1.7], [-h - e, roof + e * 0.6]]));
        extra.push(local(T.minus(box, T.sweep(head, X, Z, O, Y, y - 1, y + deep))), local(onWalls(T, T.sweep(head, X, Z, O, Y, y + deep - 0.05, y + deep + 0.6), t.pattern === 'none' ? 'green' : t.colour)), local(onWalls(T, T.sweep(cap, X, Z, O, Y, y - 0.8 * k, -at(high) * 0.7), 'trim')));

      }
      const bore = cuts[0], whole = T.union(T.minus(T.union(solid, ...extra.slice(0, (i ? 0 : 1) + (last ? 1 : 0)), ...(p.porch && !i ? extra.slice(-3) : [])), bore, ...cuts.slice(1)), ...extra.slice((i ? 0 : 1) + (last ? 1 : 0), p.porch && !i ? -3 : undefined));
      return clean(T, last ? whole : T.union(whole, spigot(T, c, shape, at, z1)));
    },
  }));
  return [...list, ...lightParts(c, H + 0.05, p.light).map((q): PlainPart => ({ ...q, apart: [0, 0, q.apart[2] + n * 14] }))];
}

export const lighthouse = plainKind<Lighthouse>({
  kind: 'lighthouse', title: KIND, hint: 'A tower with bands of colour and a lamp room with a railing on top.',
  defaults: { kind: 'lighthouse', height: 230, foot: 78, head: 52, shape: 'round', profile: 'straight', pattern: 'bands', bandCount: 2, colour: 'red', windowRows: 3, door: true, glass: 26, panes: 'diamonds', roof: 'dome', tip: 'ball', walk: 9, rail: 'bars', railHigh: 18, paint: 'white', walls: 'plain', wear: 0 },
  limits: { height: [40, 700], foot: [20, 170], head: [14, 150], bandCount: [1, 6], windowRows: [0, 10], glass: [6, 80], walk: [0, 40], railHigh: [4, 30], wear: WEAR_LIMITS }, counts: ['bandCount', 'windowRows'],
  fields: [['height', 'Height of the tower, to the lamp'], ['foot', 'Width at the foot'], ['head', 'Width at the top'], ['shape', 'Shape', [['round', 'Round'], ['eight', 'Eight-sided']]], ['profile', 'Its sides', [['straight', 'Straight'], ['curved', 'Curved, wide at the foot']]], ['pattern', 'Painted', [['bands', 'In bands'], ['spiral', 'With a stripe winding round it'], ['top', 'Only the top'], ['none', 'In one colour']]], ['bandCount', 'Bands, or turns of the stripe', null, ['pattern', 'bands', 'spiral']], ['colour', 'Second colour', COLOURS, ['pattern', 'bands', 'spiral', 'top']], ['windowRows', 'Windows up the front'], ['door', 'A door with a small gable'], ['glass', 'Glass of the lamp room, high'], ['panes', 'Glass', LIGHT_PANES], ['roof', 'Roof over the lamp', LIGHT_ROOFS], ['tip', 'On top', LIGHT_TIPS], ['walk', 'Floor round the lamp, past the tower'], ['rail', 'Railing', ROUND_STYLES], ['railHigh', 'Height of the railing'], ['paint', 'Lamp room in', LIGHT_PAINTS], ['walls', 'Built of', WALL_TEXTURES], ['wear', 'Wear, %']],
  check: (t) => {
    const p = plan(t);
    if (t.head > t.foot) throw Error(KIND + ': it would be wider at the top than at the foot: make the top at most ' + Math.floor(t.foot) + ' mm wide.');
    if ((p.a0 - p.a1) / p.H > 0.6) throw Error(KIND + ': its sides lean in too much: make it higher, or the foot narrower.');
    if (2 * p.R > 187) throw Error(KIND + ': it is too wide for the plate: make its foot or the floor round the lamp narrower.');
    checkLight(p.light, KIND);
    if (p.porch && p.porch.w > p.a0 * 1.5) throw Error(KIND + ': there is no room for a door: make the foot at least ' + Math.ceil((p.porch.w / 1.5) * 2) + ' mm wide, or leave the door out.');
    if (p.porch && p.H < p.porch.high + 14 * p.k) throw Error(KIND + ': it is too low for a door: make it at least ' + Math.ceil(p.porch.high + 14 * p.k) + ' mm high.');
    const w = windowsOf(t), s = surround();
    if (w.some((q) => p.at(q.z0) - p.at(q.z1) > 0.17 * (q.z1 - q.z0))) throw Error(KIND + ': its sides lean in too much for windows: make it higher or the foot narrower, or set the windows to 0.');
    if (t.windowRows && (w.length < t.windowRows || w.some((q, i) => (i && q.z0 < w[i - 1].z1 + 2 * s.band + 5 * p.k) || q.z0 < p.plinth + 4 * p.k || q.z1 > p.H - 7 * p.k || (p.porch && q.z0 < p.porch.high + 5 * p.k)))) throw Error(KIND + ': there is no room for so many windows: take fewer, or make it higher.');
  },
  parts, footprint: (t) => { const p = plan(t); return [0, Math.min(0, p.R - p.a0 - 2.6 * p.k - 8 * p.k), 2 * p.R, 2 * p.R]; },
  about: (t, fmt) => 'A lighthouse; its lamp stands ' + fmt(t.height) + ' above the table.',
  steps: (t) => [...(plan(t).sections.length > 1 ? ['Glue the sections of the tower on top of each other: the ring of one goes into the next.'] : []), ...(plan(t).light.walk ? ['Glue the floor of the lamp room on the tower and set the railing in its groove.'] : []), 'Stand the lamp in the middle, set the glass round it and the roof on top. Leave the roof loose if you want to put a light inside.'],
  printing: 'Everything prints standing as it is, without supports. A brim helps the glass and the railing.',
});
