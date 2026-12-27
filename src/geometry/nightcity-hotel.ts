// A hotel that stands on both sides of the track and goes over it: two blocks
// of glass, a long one across both with the track under it, and a tower on
// either block if you like. The long floor, its glass fronts and the beams
// inside them are each cut in another place, so that nothing gives way there.
import { painted } from './building-texture.ts';
import { checkText, fitHeight } from './lettering.ts';
import { CROWNS, blockParts, crownParts, frontSide, inset, plate, plateThick, sidesOf, stacked } from './nightcity-boxes.ts';
import { BANDS, FINS, FIN_SHAPES, FRAMES, GRIDS, LIT, checkGlass, glassSizes, type GlassLook } from './nightcity-glass.ts';
import { plainKind, type PlainPart } from './plain-kind.ts';
import { FRONT, REAR, board, half, halves, rect, thick } from './plain-shapes.ts';
import { detailScale } from './thickness.ts';
import type { Ring, Vec2 } from '../types.ts';

type Hotel = Pick<GlassLook, keyof GlassLook> & { kind: 'trackhotel'; span: number; clearance: number; block: number; depth: number; storeys: number; storeyHigh: number; tower: string; towers: number; pane: number; crown: string; crownHigh: number; text: string };
const TOWERS = [['none', 'None'], ['left', 'On the left'], ['right', 'On the right'], ['both', 'On both sides']] as const;
const box = (x0: number, x1: number, d: number): Ring => rect(x0, -d / 2, x1, d / 2);

function plan(t: Hotel) {
  const k = detailScale(), p = plateThick(), base = 3 * k, S = glassSizes(), a = t.span / 2, L = a + t.block, deck = thick(3, 2.2), ledge = 5 * k;
  const legs = ([['left', -L, -a], ['right', a, L]] as const).map(([side, x0, x1]) => ({ side, x0, x1, ring: box(x0, x1, t.depth), foot: box(x0 - (side === 'left' ? ledge : 0), x1 + (side === 'left' ? 0 : ledge), t.depth + 2 * ledge) }));
  // Their feet stand out all round but towards the track: that is left free.
  const under = t.clearance, z0 = under + deck, z1 = z0 + t.storeys * t.storeyHigh, top = z1 + p, long = box(-L, L, t.depth);
  // The blocks up to the long floor: a high one at the foot, the others over it.
  const n = Math.max(1, Math.round((under - base) / t.storeyHigh)), lobby = n > 1 ? (under - base) * Math.max(1.6 / (n + 0.6), Math.min(0.5, (44 * k) / (under - base))) : under - base, floors = [base, ...Array.from({ length: n }, (_, i) => base + lobby + (n > 1 ? (i * (under - base - lobby)) / (n - 1) : 0))];
  return { k, p, base, S, a, L, deck, ledge, legs, under, z0, z1, top, long, floors, share: { deck: 0.4, front: 0.5, back: 0.6, beam: 0.42, roof: 0.56 } };
}
type Plan = ReturnType<typeof plan>;
const sideTowers = (t: Hotel) => (t.tower === 'none' ? [] : t.tower === 'both' ? ['left', 'right'] : [t.tower]);
/** Its name in large letters across the glass over the track. */
function nameOf(t: Hotel, p: Plan) {
  const text = checkText(t.text, 'The name'); if (!text) return null;
  const wide = Math.min(180, 2 * p.L * 0.8), high = Math.min(17 * p.k, t.storeys * t.storeyHigh * 0.7), letters = fitHeight(text, wide - 6 * p.k, high * 0.66);
  return { text, wide: Math.min(wide, Math.max(letters * text.length * 1.1 + 10 * p.k, 60 * p.k)), high, letters, z: p.z0 + 0.4 };
}

export const trackHotel = plainKind<Hotel>({
  kind: 'trackhotel',
  title: 'Hotel over the track',
  hint: 'A glass hotel with the track running under it, between its two blocks. Set the way through to your own track, and the clear height to your cars. The Track Planner puts it over the road by itself. The long floor, the glass and the beams inside are cut in different places, so it stays straight.',
  defaults: { kind: 'trackhotel', span: 230, clearance: 84, block: 72, depth: 84, storeys: 3, storeyHigh: 24, tower: 'left', towers: 6, pane: 12, grid: 'diamonds', panes: 'solid', frames: 'white', band: 'none', lit: 'some', fins: 'none', finShape: 'straight', finReach: 4, crown: 'flat', crownHigh: 30, text: 'GRAND HOTEL' },
  limits: { span: [80, 290], clearance: [50, 130], block: [30, 180], depth: [30, 180], storeys: [1, 9], storeyHigh: [9, 50], towers: [1, 24], pane: [4, 60], finReach: [1, 30], crownHigh: [8, 160] },
  counts: ['storeys', 'towers'],
  fields: [['span', 'Room for the track, wide'], ['clearance', 'Clear height over the track'], ['block', 'Width of a block beside it'], ['depth', 'Depth'], ['storeys', 'Storeys over the track'], ['storeyHigh', 'From floor to floor'], ['tower', 'Tower on a block', TOWERS], ['towers', 'Storeys of a tower', null, ['tower', 'left', 'right', 'both']], ['text', 'Name over the track'],
    ['grid', 'The glass', GRIDS], ['pane', 'Width of a pane'], ['panes', 'The panes are', [['solid', 'Printed'], ['open', 'Open, for clear sheet']]], ['frames', 'Its frames', FRAMES], ['band', 'Band at each floor', BANDS], ['lit', 'Lit windows', LIT, ['panes', 'solid']],
    ['fins', 'Fins', FINS], ['finShape', 'Shape of the fins', FIN_SHAPES, ['fins', 'upright', 'level']], ['finReach', 'Fins reach out', null, ['fins', 'upright', 'level']], ['crown', 'On top of the highest', CROWNS], ['crownHigh', 'Height of what is on top', null, ['crown', 'slope', 'fins', 'spire']]],
  check: (t) => {
    checkGlass('The hotel', t, t.pane, t.storeyHigh);
    const p = plan(t), n = nameOf(t, p), up = p.z1 - p.z0;
    if (up > 176) throw Error('The storeys over the track are ' + Math.round(up) + ' mm high together: at most 176 mm. Take fewer, or put a tower on a block.');
    if (up < 14 * p.k) throw Error('The part over the track is too low to carry itself: take more storeys, or higher ones.');
    if (Math.min(t.block, t.depth) + 2 * p.ledge > 190) throw Error('A block of the hotel would not fit the plate: at most ' + Math.floor(190 - 2 * p.ledge) + ' mm wide or deep.');
    if (Math.max(t.block, t.depth) + 2 * p.ledge > 190) throw Error('A block of the hotel would not fit the plate: at most ' + Math.floor(190 - 2 * p.ledge) + ' mm wide and deep.');
    if (n && n.letters < 2.6) throw Error('“' + n.text + '” is too long for this hotel: a shorter name, or more storeys over the track.');
    if (n && t.fins === 'level' && t.storeys < 2) throw Error('The name goes where the ledge is: take more storeys over the track, other fins, or no name.');
    if (t.fins !== 'none' && t.tower !== 'none' && 2 * t.finReach > t.span - 12 * p.k) throw Error('The fins of the tower fill the roof over the track: let them reach out less.');
    if ((t.crown === 'slope' || t.crown === 'fins') && t.crownHigh > 188) throw Error('What is on top is too high for the plate: at most 188 mm.');
    if (t.crown !== 'flat' && t.crownHigh < 8 * p.k) throw Error('What is on top is too low: at least ' + Math.ceil(8 * p.k) + ' mm.');
  },
  parts: (t) => {
    const p = plan(t), { k, S } = p, list: PlainPart[] = [], n = nameOf(t, p), d = t.depth / 2, name = (s: string) => (s === 'left' ? 'Left' : 'Right');
    for (const g of p.legs) {
      list.push({ id: 'base-' + g.side, name: name(g.side) + ' block, base', role: 'buildingBase', pose: 'up', apart: [g.side === 'left' ? -14 : 14, 0, -8], make: (T) => plate(T, g.foot, 0, p.base, g.ring) });
      const side = frontSide(g.ring), long = sidesOf(g.ring)[side].long, door = Math.min(24 * k, long - 8 * k), first = p.floors[1] - p.base;
      list.push(...blockParts({ id: 'block-' + g.side + '-', name: name(g.side) + ' block', ring: g.ring, z0: p.base, z1: p.under, floors: p.floors, look: { ...t, fins: 'none' }, pane: t.pane, seed: g.side === 'left' ? 11 : 12, lift: 0, ...(door > 8 * k && first > 12 * k && { doors: { side, size: [door, Math.min(first - 2 * S.bar, 42 * k)] as Vec2 } }) }));
    }
    // The long floor over the track.
    halves(-p.L, p.L, p.share.deck).forEach(([a, b], i, all) => { const c = half(all, i); list.push({ id: 'deck' + c.id, name: 'Floor over the track' + c.name, role: 'floor', pose: 'up', apart: [(i - (all.length - 1) / 2) * 12, 0, 12], make: (T) => T.box(a + (i ? 0.05 : 0), -d, p.under, b - (i < all.length - 1 ? 0.05 : 0), d, p.z0) }); });
    list.push(...blockParts({ id: 'over-', name: 'Over the track', ring: p.long, z0: p.z0, z1: p.z1, floors: Array.from({ length: t.storeys + 1 }, (_, i) => p.z0 + i * t.storeyHigh), look: t, pane: t.pane, seed: 13, lift: 26, share: (i) => (i === 2 ? p.share.back : p.share.front), ...(n && { board: { side: 0, upto: n.z + n.high + 0.4 } }) }));
    // A beam behind each long front, cut away from the joints in the glass and in the floor.
    const tb = thick(2, 1.6), hb = Math.min(p.z1 - p.z0 - 0.4, 30 * k), in0 = S.thick + 0.15;
    for (const [side, s] of [['front', -1], ['back', 1]] as const) halves(-p.L + in0 + 0.1, p.L - in0 - 0.1, side === 'front' ? 0.66 : 0.34).forEach(([a, b], i, all) => {
      const c = half(all, i), y = s * (d - in0);
      list.push({ id: 'beam-' + side + c.id, name: 'Beam inside, ' + side + c.name, role: 'brace', pose: s < 0 ? FRONT : REAR, apart: [(i - (all.length - 1) / 2) * 10, s * 10, 20], make: (T) => T.box(a + (i ? 0.05 : 0), Math.min(y, y - s * tb), p.z0, b - (i < all.length - 1 ? 0.05 : 0), Math.max(y, y - s * tb), p.z0 + hb) });
    });
    // The roof, the towers on it and what ends them.
    const lip = 0.9 * k, towers = sideTowers(t), rings = p.legs.filter((g) => towers.includes(g.side)).map((g) => ({ side: g.side, ring: g.ring }));
    halves(-p.L - lip, p.L + lip, p.share.roof).forEach(([a, b], i, all) => { const c = half(all, i); list.push({ id: 'roof' + c.id, name: 'Roof' + c.name, role: 'roof', pose: 'up', apart: [(i - (all.length - 1) / 2) * 12, 0, 44], make: (T) => T.box(a + (i ? 0.05 : 0), -d - lip, p.z1, b - (i < all.length - 1 ? 0.05 : 0), d + lip, p.top) }); });
    const terrace = 6 * k;
    for (const g of rings) {
      let z = p.top;
      const parts = stacked(t.towers, t.storeyHigh);
      parts.forEach((many, i) => {
        const z0 = z, nr = parts.length > 1 ? ' ' + (i + 1) + ' of ' + parts.length : ''; z += many * t.storeyHigh;
        list.push(...blockParts({ id: 'tower-' + g.side + '-' + (i + 1) + '-', name: name(g.side) + ' tower' + nr, ring: g.ring, z0, z1: z, floors: Array.from({ length: many + 1 }, (_, j) => z0 + j * t.storeyHigh), look: t, pane: t.pane, seed: (g.side === 'left' ? 21 : 31) + i, lift: 60 + i * 16 }));
        const last = i === parts.length - 1, zp = z;
        list.push({ id: (last ? 'top-' : 'floor-') + g.side + (last ? '' : '-' + (i + 1)), name: name(g.side) + ' tower, ' + (last ? 'roof' : 'floor plate ' + (i + 1)), role: last ? 'roof' : 'floor', pose: 'up', apart: [0, 0, 68 + i * 16], make: (T) => plate(T, inset(g.ring, -lip)!, zp, zp + p.p, g.ring) });
        z += p.p;
      });
      list.push(...crownParts(t.crown, t.crownHigh, g.ring, z, t, t.pane, 76 + parts.length * 16, 'crown-' + g.side + '-', name(g.side) + ' crown'));
    }
    // A low edge round what is left of the long roof; without a tower, in its middle what ends the hotel.
    const off = 1 + (t.fins === 'none' ? 0 : t.finReach + 0.3), x0 = towers.includes('left') ? -p.a + off : -p.L, x1 = towers.includes('right') ? p.a - off : p.L, t0 = S.thick;
    for (const [id, s] of [['front', -1], ['back', 1]] as const) halves(x0, x1, id === 'front' ? 0.5 : 0.62).forEach(([a, b], i, all) => { const c = half(all, i); list.push({ id: 'edge-' + id + c.id, name: 'Roof edge, ' + id + c.name, role: 'frame', pose: [0, s, 0], apart: [(i - (all.length - 1) / 2) * 10, s * 16, 52], make: (T) => T.box(a + (i ? 0.05 : 0), s < 0 ? -d : d - t0, p.top, b - (i < all.length - 1 ? 0.05 : 0), s < 0 ? -d + t0 : d, p.top + terrace) }); });
    if (!towers.length) list.push(...crownParts(t.crown, t.crownHigh, rect(-Math.min(34 * k, p.L - 4), -d + t0 + 3 * k, Math.min(34 * k, p.L - 4), d - t0 - 3 * k), p.top, t, t.pane, 66));
    if (n) list.push({ id: 'scoreboard-name', name: 'Name', role: 'wall', pose: FRONT, apart: [0, -46, 26], make: (T) => {
      const deep = Math.max(1.4, 1.8 * k), y = -d - 0.1 - deep, w = n.wide / 2, rim = Math.max(0.9, 1.1 * k), body = board(T, [-w, n.z, w, n.z + n.high], y, deep, n.text, true);
      return T.union(body, painted(T.own, T.minus(T.box(-w, y - 0.4, n.z, w, y + 0.05, n.z + n.high), T.box(-w + rim, y - 1, n.z + rim, w - rim, y + 1, n.z + n.high - rim)), 'trim'));
    } });
    return list;
  },
  footprint: (t) => { const p = plan(t); return [-p.L - p.ledge, -t.depth / 2 - p.ledge, p.L + p.ledge, t.depth / 2 + p.ledge]; },
  feet: (t) => { const p = plan(t); return p.legs.map((g) => g.foot); },
  over: (t) => t.clearance,
  about: (t, fmt) => { const p = plan(t); return 'A hotel over the track: ' + fmt(t.span) + ' mm of room between its two blocks and ' + fmt(t.clearance) + ' mm clear over the table, ' + fmt(2 * p.L) + ' mm long.'; },
  steps: (t) => [
    ...(t.panes === 'open' ? ['Glue clear sheet behind the open panes before you put the fronts together.'] : []),
    'Stand the fronts of both blocks round the ring on their bases and glue them at the corners.',
    'Lay the pieces of the long floor upside down on a flat table and glue them end to end. Turn it over, stand the fronts over the track on its edge, and glue the beams behind them on the floor: they cross every joint. Let it dry flat.',
    'Set it on the two blocks, its ends level with theirs, and glue it. Then its roof and the low edge on that.',
    ...(t.tower === 'none' ? [] : ['Build ' + (t.tower === 'both' ? 'each tower' : 'the tower') + ' the same way over the block below it, block by block, and what stands on top last.']),
    ...(t.text ? ['Glue the name against the front, at the foot of the glass over the track.'] : []),
  ],
  printing: 'The glass fronts, the beams and the edges print on their backs, the floors and roofs as they lie. No supports. The frames, the glass, the bands and the lit windows each have a colour of their own in the 3MF.',
});
