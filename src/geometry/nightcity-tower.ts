// A glass tower for a race through a city at night: an outline of your choice,
// glass fronts on every side that print flat, set back in steps if you like, a
// lobby at its foot with doors, a canopy and a name, and a crown on top.
import { painted } from './building-texture.ts';
import { checkText, fitHeight } from './lettering.ts';
import { CROWNS, blockParts, boxOf, crownParts, frontSide, inset, plate, plateThick, sidesOf, stacked } from './nightcity-boxes.ts';
import { BANDS, FINS, FIN_SHAPES, FRAMES, GRIDS, LIT, checkGlass, glassSizes, type GlassLook } from './nightcity-glass.ts';
import { plainKind, type PlainPart } from './plain-kind.ts';
import { FRONT, X, Y, Z, O, board } from './plain-shapes.ts';
import { detailScale } from './thickness.ts';
import type { Ring, Vec2 } from '../types.ts';

type Tower = Pick<GlassLook, keyof GlassLook> & { kind: 'glasstower'; width: number; depth: number; shape: string; storeys: number; storeyHigh: number; steps: number; stepIn: number; lobby: number; pane: number; crown: string; crownHigh: number; text: string; canopy: boolean };
export const SHAPES = [['square', 'Square'], ['cut', 'Its corners cut off'], ['six', 'Six sides'], ['ship', 'A ship’s bow to the front'], ['bow', 'A rounded front']] as const;

/** The outline on the plan, its middle at the origin, the front at the low y. */
export function towerRing(shape: string, w: number, d: number): Ring {
  const a = w / 2, b = d / 2, c = Math.min(w, d) * 0.24;
  if (shape === 'cut') return [[-a + c, -b], [a - c, -b], [a, -b + c], [a, b - c], [a - c, b], [-a + c, b], [-a, b - c], [-a, -b + c]];
  if (shape === 'six') return [[-a * 0.5, -b], [a * 0.5, -b], [a, 0], [a * 0.5, b], [-a * 0.5, b], [-a, 0]];
  if (shape === 'ship') return [[-a * 0.26, -b], [a * 0.26, -b], [a, b * 0.35], [a, b], [-a, b], [-a, b * 0.35]];
  if (shape === 'bow') { const r = Math.min(b * 1.1, a); return [...Array.from({ length: 6 }, (_, i): Vec2 => { const g = Math.PI * (1 + i / 5); return [a * Math.cos(g), -b + r + r * Math.sin(g)]; }), [a, b], [-a, b]]; }
  return [[-a, -b], [a, -b], [a, b], [-a, b]];
}
function plan(t: Tower) {
  const k = detailScale(), p = plateThick(), base = 3 * k, ring = towerRing(t.shape, t.width, t.depth), lip = 0.9 * k, tiers = t.steps + 1;
  const blocks: { ring: Ring; z0: number; z1: number; floors: number[]; tier: number; lobby: boolean }[] = [], plates: { ring: Ring; z0: number; z1: number; above: Ring | null }[] = [];
  const small = (what: string) => Error('The glass tower gets too small ' + what + ': make it wider and deeper, or ' + (t.steps ? 'take fewer steps back.' : 'choose Square for its outline.'));
  let z = base;
  // The lobby stands back under the first floor.
  const foot = t.lobby ? inset(ring, 3 * k) : null;
  if (t.lobby) { if (!foot) throw small('at its foot'); blocks.push({ ring: foot, z0: z, z1: z + t.lobby, floors: [z, z + t.lobby * 0.72, z + t.lobby], tier: 0, lobby: true }); z += t.lobby; }
  const rings = Array.from({ length: tiers }, (_, i) => inset(ring, i * t.stepIn));
  for (let i = 0; i < tiers; i++) {
    const r = rings[i], n = Math.round(((i + 1) * t.storeys) / tiers) - Math.round((i * t.storeys) / tiers);
    if (!r) throw small('at its top');
    for (const many of stacked(n, t.storeyHigh)) {
      if (blocks.length) { plates.push({ ring: inset(i && blocks.at(-1)!.tier !== i ? rings[i - 1]! : r, -lip)!, z0: z, z1: z + p, above: r }); z += p; }
      const z0 = z; z += many * t.storeyHigh;
      blocks.push({ ring: r, z0, z1: z, floors: Array.from({ length: many + 1 }, (_, j) => z0 + j * t.storeyHigh), tier: i, lobby: false });
    }
  }
  const last = rings.at(-1)!, top = z + p;
  plates.push({ ring: inset(last, -lip)!, z0: z, z1: top, above: t.crown === 'fins' || t.crown === 'slope' || t.crown === 'flat' || t.crown === 'spire' ? last : null });
  return { k, p, base, ring, lip, blocks, plates, last, top, foot };
}
type Plan = ReturnType<typeof plan>;
/** The name over the doors: on the first front of glass above the lobby. */
function nameOf(t: Tower, p: Plan) {
  const text = checkText(t.text, 'The name'); if (!text) return null;
  const b = p.blocks.find((q) => !q.lobby)!, side = frontSide(b.ring), s = sidesOf(b.ring)[side], wide = Math.min(s.long * 0.9, 180), high = Math.min(10 * p.k, t.storeyHigh * 0.9 + 1), letters = fitHeight(text, wide - 5 * p.k, high * 0.62);
  return { text, side, block: b, x: (s.a[0] + s.b[0]) / 2, y: s.a[1], wide, high, letters, z: b.z0 + 0.3 };
}

export const glassTower = plainKind<Tower>({
  kind: 'glasstower',
  title: 'Glass tower',
  hint: 'A tall building of glass for a race through a city at night. Every side is a flat front that prints on its back; they stand on floor plates, one block on the other. Print the panes, or leave them open and glue clear sheet behind them. Lit windows are panes in a warm colour: print them in another colour or paint them.',
  defaults: { kind: 'glasstower', width: 100, depth: 90, shape: 'cut', storeys: 12, storeyHigh: 22, steps: 0, stepIn: 8, lobby: 46, pane: 10, grid: 'tall', panes: 'solid', frames: 'iron', band: 'frame', lit: 'some', fins: 'none', finShape: 'straight', finReach: 4, crown: 'slope', crownHigh: 40, text: '', canopy: true },
  limits: { width: [30, 190], depth: [30, 190], storeys: [1, 40], storeyHigh: [9, 60], steps: [0, 4], stepIn: [3, 40], lobby: [0, 70], pane: [4, 60], finReach: [1, 30], crownHigh: [8, 160] },
  counts: ['storeys', 'steps'],
  fields: [['width', 'Width'], ['depth', 'Depth'], ['shape', 'Outline', SHAPES], ['storeys', 'Storeys above the lobby'], ['storeyHigh', 'From floor to floor'], ['steps', 'Steps back on the way up'], ['stepIn', 'Each step back by'], ['lobby', 'Height of the lobby, 0 for none'], ['canopy', 'Canopy over the doors'], ['text', 'Name over the doors'],
    ['grid', 'The glass', GRIDS], ['pane', 'Width of a pane'], ['panes', 'The panes are', [['solid', 'Printed'], ['open', 'Open, for clear sheet']]], ['frames', 'Its frames', FRAMES], ['band', 'Band at each floor', BANDS], ['lit', 'Lit windows', LIT, ['panes', 'solid']],
    ['fins', 'Fins', FINS], ['finShape', 'Shape of the fins', FIN_SHAPES, ['fins', 'upright', 'level']], ['finReach', 'Fins reach out', null, ['fins', 'upright', 'level']], ['crown', 'On top', CROWNS], ['crownHigh', 'Height of what is on top', null, ['crown', 'slope', 'fins', 'spire']]],
  check: (t) => {
    checkGlass('The glass tower', t, t.pane, t.storeyHigh);
    if (t.steps + 1 > t.storeys) throw Error('The glass tower has ' + t.storeys + ' storeys: too few for ' + t.steps + ' steps back.');
    const p = plan(t), k = p.k, least = Math.max(5 * k, 2 * glassSizes().edge + 2.5);
    for (const b of p.blocks) for (const s of sidesOf(b.ring)) if (s.long < least) throw Error('The glass tower has a side only ' + Math.round(s.long * 10) / 10 + ' mm wide: make it wider and deeper' + (t.steps ? ', take fewer steps back' : '') + ', or choose Square for its outline.');
    if (!inset(p.last, glassSizes().thick + 0.15 + Math.max(1.4, 1.8 * k) + 1)) throw Error('The glass tower gets too small at its top: make it wider and deeper' + (t.steps ? ', or take fewer steps back.' : '.'));
    if (t.lobby && t.lobby < 16 * k) throw Error('The lobby is too low for its doors: at least ' + Math.ceil(16 * k) + ' mm, or 0 for none.');
    // A pointed corner takes more off the back of a front than its edge is wide.
    const S = glassSizes(t.panes === 'open'), turns = sidesOf(p.ring).map((s, i, all) => { const n = all[(i + 1) % all.length]; return Math.acos(Math.max(-1, Math.min(1, s.t[0] * n.t[0] + s.t[1] * n.t[1]))); });
    const back = S.thick * Math.tan(Math.max(...turns) / 2);
    if ((t.panes === 'open' && back > S.edge - 0.9) || (t.crown === 'fins' && back > S.thick * 1.02)) throw Error('The corners of the glass tower are too pointed for ' + (t.panes === 'open' && back > S.edge - 0.9 ? 'open panes: print the panes, or make its width and depth more alike.' : 'a crown of fins: make its width and depth more alike, or choose another top.'));
    const b = boxOf(inset(p.ring, -5 * k)!), wide = b[2] - b[0], deep = b[3] - b[1];
    if (Math.max(wide, deep) > 190) throw Error('The base of the glass tower would not fit the plate: at most ' + Math.floor(190 - Math.max(wide - t.width, deep - t.depth)) + ' mm wide and deep with this outline.');
    if ((t.crown === 'slope' || t.crown === 'fins') && t.crownHigh > 188) throw Error('What is on top of the glass tower is too high for the plate: at most 188 mm.');
    if (t.fins !== 'none') for (const q of p.blocks.filter((v) => !v.lobby)) if (q.z1 - q.z0 > 188) throw Error('The glass tower is too high for its fins.');
    const n = nameOf(t, p);
    if (n && n.letters < 2.4) throw Error('“' + n.text + '” is too long for this tower: a shorter name, or a wider front.');
    if (t.crown !== 'flat' && t.crownHigh < 8 * k) throw Error('What is on top is too low: at least ' + Math.ceil(8 * k) + ' mm.');
  },
  parts: (t) => {
    const p = plan(t), { k } = p, list: PlainPart[] = [], n = nameOf(t, p), under = 8 * k, S = glassSizes(), feet = inset(p.ring, -5 * k)!;
    // The square in front of it: a plate in paving, a step under the doors.
    list.push({ id: 'base', name: 'Base', role: 'buildingBase', pose: 'up', apart: [0, 0, -under], make: (T) => {
      const body = plate(T, feet, 0, p.base, p.blocks[0].ring), [x0, y0, x1, y1] = boxOf(feet), g = Math.max(0.5, 0.6 * k), step = 14 * k, lines = [], keep = T.sweep(inset(p.blocks[0].ring, -0.6)!, X, Y, O, Z, -1, 1e3);
      for (let x = x0 + step / 2; x < x1; x += step) lines.push(T.box(x, y0 - 1, p.base - 0.4, x + g, y1 + 1, p.base + 9));
      for (let y = y0 + step / 2; y < y1; y += step) lines.push(T.box(x0 - 1, y, p.base - 0.4, x1 + 1, y + g, p.base + 9));
      return T.minus(body, T.minus(T.union(...lines), keep));
    } });
    let many = 0;
    p.blocks.forEach((b, i) => {
      const seen = p.blocks.filter((q) => !q.lobby).length, nr = b.lobby ? 0 : ++many, lift = i * 16;
      list.push(...blockParts({
        id: b.lobby ? 'lobby-' : 'glass-' + nr + '-', name: b.lobby ? 'Lobby' : 'Glass' + (seen > 1 ? ' ' + nr + ' of ' + seen : ''), ring: b.ring, z0: b.z0, z1: b.z1, floors: b.floors, pane: b.lobby ? Math.max(t.pane, 11 * k) : t.pane, seed: i + 1, lift,
        look: b.lobby ? { ...t, grid: 'tall', fins: 'none', band: 'none', lit: t.lit === 'none' ? 'none' : 'many' } : t,
        ...(b.lobby && sidesOf(b.ring)[frontSide(b.ring)].long > 20 * k && { doors: { side: frontSide(b.ring), size: [Math.min(24 * k, sidesOf(b.ring)[frontSide(b.ring)].long - 8 * k), t.lobby * 0.72 - S.bar / 2] as Vec2 } }),
        ...(n && n.block === b && { board: { side: n.side, upto: n.z + n.high + 0.4 } }),
      }));
    });
    p.plates.forEach((q, i) => list.push({ id: i === p.plates.length - 1 ? 'roof' : 'floor-' + (i + 1), name: i === p.plates.length - 1 ? 'Roof' : 'Floor plate ' + (i + 1), role: i === p.plates.length - 1 ? 'roof' : 'floor', pose: 'up', apart: [0, 0, (i + 1) * 16 - (t.lobby ? 0 : 0)], make: (T) => plate(T, q.ring, q.z0, q.z1, q.above) }));
    if (t.lobby && t.canopy) {
      const s = sidesOf(p.foot!)[frontSide(p.foot!)], w = Math.min(s.long * 0.45, 24 * k), D = 14 * k, h = Math.max(1.6, 2 * k), z = p.base + t.lobby * 0.72 + S.bar / 2 + 0.2, y = s.a[1] - 0.15, x = (s.a[0] + s.b[0]) / 2;
      list.push({ id: 'canopy', name: 'Canopy', role: 'roof', pose: 'up', apart: [0, -34, 0], make: (T) => T.union(T.sweep([[x - w, y], [x - w, y - D + 3 * k], [x - w + 3 * k, y - D], [x + w - 3 * k, y - D], [x + w, y - D + 3 * k], [x + w, y]], X, Y, O, Z, z, z + h), T.box(x - w, y - 1.6 * k, z + h - 0.1, x + w, y, z + h + 1.2 * k)) });
    }
    if (n) list.push({ id: 'scoreboard-name', name: 'Name', role: 'wall', pose: FRONT, apart: [0, -40, 16], make: (T) => {
      const y = n.y - 0.1 - Math.max(1.4, 1.6 * k), x = n.x, rim = Math.max(0.8, 0.9 * k), plate = board(T, [x - n.wide / 2, n.z, x + n.wide / 2, n.z + n.high], y, Math.max(1.4, 1.6 * k), n.text, true);
      return T.union(plate, painted(T.own, T.minus(T.box(x - n.wide / 2, y - 0.4, n.z, x + n.wide / 2, y + 0.05, n.z + n.high), T.box(x - n.wide / 2 + rim, y - 1, n.z + rim, x + n.wide / 2 - rim, y + 1, n.z + n.high - rim)), 'trim'));
    } });
    list.push(...crownParts(t.crown, t.crownHigh, p.last, p.top, t, t.pane, p.blocks.length * 16 + 6));
    return list;
  },
  footprint: (t) => { const p = plan(t), r = t.fins === 'none' ? 0 : Math.max(0, t.finReach - 5 * p.k), [x0, y0, x1, y1] = boxOf(inset(p.ring, -5 * p.k)!); return [x0 - r, y0 - r, x1 + r, y1 + r]; },
  about: (t, fmt) => { const p = plan(t); return 'A glass tower of ' + t.storeys + ' storeys' + (t.lobby ? ' over a lobby' : '') + ', ' + fmt(t.width) + ' by ' + fmt(t.depth) + ' mm and ' + fmt(p.top + (t.crown === 'flat' ? 9 * p.k : t.crownHigh)) + ' mm high.'; },
  steps: (t) => [
    ...(t.panes === 'open' ? ['Glue clear sheet behind the open panes before you put the fronts together.'] : []),
    'Stand the fronts of ' + (t.lobby ? 'the lobby' : 'the lowest block') + ' round the ring on the base and glue them at the corners: their edges are cut to meet. Then the floor plate on top, its ring up.',
    'Go on like that, block by block, each round the ring of the plate below it, up to the roof.',
    ...(t.lobby && t.canopy ? ['Glue the canopy over the doors.'] : []), ...(t.text ? ['Glue the name against the first front above the doors, at its foot.'] : []),
    'Glue ' + { flat: 'the low edge round the ring on the roof and the plant room in the middle', slope: 'the sloping glass round the ring on the roof', fins: 'the crown of fins round the ring on the roof', spire: 'the low edge round the ring on the roof and the spire in the middle' }[t.crown as 'flat'] + '.',
  ],
  printing: 'The glass fronts and the crown print on their backs, the floor plates as they lie, the ring up, a spire standing. No supports. The frames, the glass, the bands and the lit windows each have a colour of their own in the 3MF.',
});
