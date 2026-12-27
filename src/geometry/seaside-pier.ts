// A pier, a kind made of settings (plain-kind.ts): a deck of planks on rows of
// raked piles with crossed braces, of timber or of iron, with railings, lamp
// posts and a wide head with a pavilion on it. The track can run through under
// it: there two lattice girders carry the deck from one row of piles to the
// next. x along it from the shore, y across it from its middle, z up. Rows of
// piles, girders and railings print flat, the deck as it lies.
import { cloth, dyed } from './paddock-awning.ts';
import { barRing } from './lattice.ts';
import { LETTERING, fitHeight, raisedText } from './lettering.ts';
import { plainKind, type PlainPart, type Tools } from './plain-kind.ts';
import { FRONT, LEFT, O, REAR, RIGHT, X, Y, Z, half, halves, rect, thick } from './plain-shapes.ts';
import { DECK_RAILS, LAMPS, PAINTS, lampPost, plankJoints, railRun, railThick } from './seaside-parts.ts';
import { belfryPart, belfrySizes, roofOver, roofPart, type TowerRoof } from './tower-parts.ts';
import { slabs } from './tall-shapes.ts';
import { detailScale } from './thickness.ts';
import type { Ring, Vec2 } from '../types.ts';

export type Pier = { kind: 'pier'; length: number; width: number; under: string; high: number; span: number; clearance: number; trackAt: number; piles: string; apart: number; head: string; headLength: number; headWidth: number; roof: string; railing: string; railHigh: number; paint: string; lamps: number; lamp: string; text: string }
const KIND = 'Pier';
function plan(t: Pier) {
  const k = detailScale(), td = thick(2.6, 1.8), tb = thick(3.4, 2), through = t.under === 'track', girder = 14 * k, H = through ? t.clearance + girder + td : t.high, head = t.head !== 'none', xh = head ? t.length - t.headLength : t.length, g0 = t.trackAt - t.span / 2, g1 = t.trackAt + t.span / 2, tr = railThick();
  // The rows of piles: where each stands, how wide the deck is there, and how high it goes.
  const rows: { x: number; wide: number; top: number }[] = [], fill = (a: number, b: number, wide: number, skipFirst = false) => { const m = 3 * k + tb / 2; if (b - a < 2 * m) return; if (b - a < 2 * m + tb + 4 * k) { rows.push({ x: (a + b) / 2, wide, top: H - td }); return; } const n = Math.max(1, Math.round((b - a - 2 * m) / t.apart)); for (let j = skipFirst ? 1 : 0; j <= n; j++) rows.push({ x: a + m + (j * (b - a - 2 * m)) / n, wide, top: H - td }); };
  if (through) {
    if (g0 - tb - 1.2 * k > 14 * k) fill(0, g0 - tb - 1.2 * k - 2 * k, t.width);
    rows.push({ x: g0 - tb / 2, wide: t.width, top: t.clearance }, { x: g1 + tb / 2, wide: t.width, top: t.clearance });
    fill(g1 + tb + 3.2 * k, xh, t.width);
  } else fill(0, xh, t.width);
  if (head) fill(xh, t.length, t.headWidth);
  const kiosk: TowerRoof = { roof: t.roof, high: 38 * k, cover: 'seams', finial: 'spike' }, r = Math.min(t.headLength, t.headWidth) / 2 - 8 * k - tr;
  return { k, td, tb, through, girder, H, head, xh, g0, g1, tr, rows, kiosk, r, kc: [xh + t.headLength / 2, 0] as Vec2 };
}

/** A row of piles, in outline: u across the pier, v up. The outer ones lean, braces cross between them. */
function row(T: Tools, t: Pier, wide: number, top: number) {
  const { k } = T, iron = t.piles === 'iron', w = iron ? Math.max(1.8, 2.4 * k) : Math.max(2.2, 5 * k), n = Math.max(2, Math.round(wide / (40 * k)) + 1), lean = Math.min(top * 0.09, 7 * k), cap = Math.max(2.4, 4 * k), at = Array.from({ length: n }, (_, j) => (j / (n - 1) - 0.5) * (wide - 1.7 * w - 2 * lean - 0.6 * k)), foot = (u: number) => u * (1 + (2 * lean) / Math.max(1, wide - w - 2 * lean)), shapes: Ring[] = [rect(-wide / 2, top - cap, wide / 2, top)];
  for (const u of at) { const f = foot(u); shapes.push([[f - w / 2, 0], [f + w / 2, 0], [u + w / 2, top - cap + 0.1], [u - w / 2, top - cap + 0.1]], rect(f - w * 0.85, 0, f + w * 0.85, Math.max(1.2, 1.8 * k))); if (iron) for (const q of [0.34, 0.7]) { const v = top * q, c = f + (u - f) * q; shapes.push(rect(c - w * 0.8, v - 0.8 * k, c + w * 0.8, v + 0.8 * k)); } }
  const m = Math.max(1, Math.round((top - cap) / (34 * k))), b = iron ? Math.max(1, 1.2 * k) : Math.max(1.3, 1.9 * k), line = (j: number, v: number): Vec2 => { const f = foot(at[j]); return [f + ((at[j] - f) * v) / (top - cap), v]; };
  if (top - cap > 10 * k) for (let i = 0; i < m; i++) { const v0 = 4 * k + (i * (top - cap - 5 * k)) / m, v1 = 4 * k + ((i + 1) * (top - cap - 5 * k)) / m; for (let j = 0; j + 1 < n; j++) shapes.push(barRing(line(j, v0), line(j + 1, v1), b), barRing(line(j + 1, v0), line(j, v1), b)); if (i) shapes.push(barRing(line(0, v0), line(n - 1, v0), b)); }
  return T.own(T.own(T.wasm.CrossSection.union(shapes.map(T.poly))).intersect(T.poly(rect(-1e3, 0, 1e3, top))));
}

function parts(t: Pier): PlainPart[] {
  const p = plan(t), { k, td, tb, H, xh, tr } = p, L = t.length, list: PlainPart[] = [], made = t.piles === 'iron' ? 'black' : 'barrel', W = t.width;
  p.rows.forEach((q, i) => list.push({ id: 'piles-' + (i + 1), name: 'Row of piles ' + (i + 1), role: 'frame', pose: RIGHT, apart: [(q.x / L - 0.5) * 40, 0, -16], make: (T) => cloth(T, T.sweep(row(T, t, q.wide, q.top), Y, Z, O, X, q.x - tb / 2, q.x + tb / 2), made) }));
  if (p.through) {
    const a = p.g0 - tb - 1.2 * k, b = p.g1 + tb + 1.2 * k, tg = thick(2.8, 1.8), cuts = halves(a, b), n = 2 * Math.max(2, Math.round((b - a) / (2 * p.girder * 1.15))), s = (b - a) / n, c = Math.max(1.8, 2.6 * k), z0 = t.clearance + 0.05, z1 = H - td;
    for (const back of [false, true]) cuts.forEach(([u0, u1], i) => list.push({
      id: (back ? 'girder-2' : 'girder-1') + half(cuts, i).id, name: (back ? 'Back girder' : 'Front girder') + half(cuts, i).name, role: 'frame', pose: back ? REAR : FRONT, apart: [(i - (cuts.length - 1) / 2) * 14, back ? 26 : -26, 0],
      make: (T) => {
        const shapes: Ring[] = [rect(a, z0, b, z0 + c), rect(a, z1 - c, b, z1)], v = Math.max(1.4, 1.9 * k);
        for (let j = 0; j <= n; j++) { const x = Math.min(b - v / 2, Math.max(a + v / 2, a + j * s)); shapes.push(rect(x - v / 2, z0, x + v / 2, z1)); if (j < n) shapes.push(barRing(j % 2 ? [a + j * s, z1 - c / 2] : [a + j * s, z0 + c / 2], j % 2 ? [a + (j + 1) * s, z0 + c / 2] : [a + (j + 1) * s, z1 - c / 2], v)); }
        // Where the two halves meet, a plate over the joint.
        for (let i0 = 1; i0 < cuts.length; i0++) shapes.push(rect(cuts[i0][0] - 6 * k, z0, cuts[i0][0] + 6 * k, z1));
        const cs = T.own(T.own(T.wasm.CrossSection.union(shapes.map(T.poly))).intersect(T.poly(rect(u0 + (i ? 0.05 : 0), z0, u1 - (i < cuts.length - 1 ? 0.05 : 0), z1)))), y = back ? W / 2 - tg - 1.2 * k : -W / 2 + 1.2 * k;
        return cloth(T, T.sweep(cs, X, Z, O, Y, y, y + tg), made);
      },
    }));
  }
  const planks = (id: string, name: string, box: readonly number[], share: number, places: readonly number[] = []) => slabs(box, share, places).forEach((s) => list.push({ id: id + s.id, name: name + s.name, role: 'floor', pose: 'up', apart: [s.apart[0], s.apart[1], 20], make: (T) => { const whole = T.minus(T.box(box[0], box[1], H - td + 0.05, box[2], box[3], H), ...plankJoints(T, box, H)); return cloth(T, s.cut(T, whole), 'wood'); } }));
  planks('deck', 'Deck', [0, -W / 2, xh - (p.head ? 0.05 : 0), W / 2], 0.6);
  if (p.head) planks('head', 'Head of the pier', [xh + 0.05, -t.headWidth / 2, L, t.headWidth / 2], 0.5);
  if (t.railing !== 'none') {
    let m = 0; const out: PlainPart[] = [], run = (side: 'front' | 'back' | 'left' | 'right', at: Vec2, len: number) => { if (len < 5 * k) return; const along = side === 'front' || side === 'back'; for (const [i, [a, b]] of halves(0, len, 0.45).entries()) { const from = a + (i ? 0.05 : 0), l = b - from - (b < len - 0.01 ? 0.05 : 0); m++; out.push(railRun('railing-' + m, 'Railing ' + m, side, along ? [at[0] + from, at[1]] : [at[0], at[1] + from], l, H, t.railHigh, t.railing, t.paint, along ? [((at[0] + a) / L - 0.5) * 30, side === 'front' ? -30 : 30, 34] : [side === 'left' ? -16 : 34, 0, 34])); } };
    const e = 0.6 * k, h = W / 2 - e, hw = t.headWidth / 2 - e, start = t.text ? 5 * k : 0;
    run('front', [start, -h], xh - start - 0.1); run('back', [start, h], xh - start - 0.1);
    if (p.head) {
      run('front', [xh + 0.1 + e, -hw], L - xh - 0.1 - 2 * e); run('back', [xh + 0.1 + e, hw], L - xh - 0.1 - 2 * e); run('right', [L - e, -hw + tr + 0.1], 2 * (hw - tr - 0.1));
      const side = hw - tr - 0.1 - h - 0.1; run('left', [xh + 0.1 + e, -hw + tr + 0.1], side); run('left', [xh + 0.1 + e, h + 0.1], side);
    } else run('right', [L - e, -h + tr + 0.1], 2 * (h - tr - 0.1));
    list.push(...out);
  }
  if (t.text) list.push({
    id: 'sign', name: 'Sign over the entrance', role: 'frame', pose: LEFT, apart: [-30, 0, 34],
    make: (T) => {
      // Two posts and a board with a curved top between them, flat on its back.
      const f = Math.max(2, 2.6 * k), w = Math.max(2, 3 * k), hs = 66 * k, bh = Math.max(15 * k, 6), a = W / 2 - 0.6 * k, arc = Array.from({ length: 21 }, (_, j): Vec2 => { const u = 1 - j / 10; return [u * a, hs + bh * 0.96 + bh * 0.28 * Math.cos((u * Math.PI) / 2)]; }), cs = T.own(T.wasm.CrossSection.union([rect(-a, 0, -a + w, hs + bh), rect(a - w, 0, a, hs + bh), [[-a, hs], [a, hs], ...arc] as Ring, [[-a + w - 0.1, hs + 0.1], [-a + w - 0.1, hs - 6 * k], [-a + w + 6 * k, hs + 0.1]] as Ring, [[a - w + 0.1, hs + 0.1], [a - w - 6 * k, hs + 0.1], [a - w + 0.1, hs - 6 * k]] as Ring].map(T.poly)));
      // As you look at it from the shore, y runs to the left.
      const lay = (c: typeof cs, x0: number, x1: number) => T.own(T.own(T.own(c.extrude(x1 - x0)).transform([0, -1, 0, 0, 0, 0, 1, 0, -1, 0, 0, 0, 0, 0, 0, 1])).translate([x1, 0, H + 0.05])), size = fitHeight(t.text, 2 * a - 2 * w, Math.min(LETTERING.height[1], bh * 0.72)), tint = t.paint === 'white' ? 'blue' : t.paint, bits = [cloth(T, lay(cs, 1 * k, 1 * k + f), t.paint)];
      const rim = T.own(T.poly([[-a, hs], [a, hs], ...arc]).subtract(T.own(T.poly([[-a, hs], [a, hs], ...arc]).offset(-Math.max(0.8, 1 * k), 'Miter', 2))));
      bits.push(dyed(T, lay(rim, 1 * k - 0.5, 1 * k + 0.4), tint));
      if (size >= 2) bits.push(dyed(T, T.own(raisedText(T.wasm, T.own, t.text, size, [0, hs + bh * 0.52], -0.4, LETTERING.depth).transform([0, -1, 0, 0, 0, 0, 1, 0, -1, 0, 0, 0, 1 * k, 0, H + 0.05, 1])), tint));
      return T.union(...bits);
    },
  });
  if (t.head === 'pavilion') {
    const high = belfrySizes().slab + belfrySizes().sill + belfrySizes().head + 46 * k;
    list.push({ id: 'pavilion', name: 'Pavilion of the pier', role: 'wall', pose: 'up', apart: [30, 0, 46], make: (T) => belfryPart(T, p.kc, 'eight', p.r, H + 0.05, high, false) },
      { id: 'pavilion-roof', name: 'Roof of the pavilion', role: 'roof', pose: 'up', apart: [30, 0, 70], make: (T) => roofPart(T, p.kc, 'eight', p.r, H + high + 0.1, p.kiosk) });
  }
  lampsOf(t).forEach(([x, y], j) => list.push({ id: 'lamp-' + (j + 1), name: 'Lamp post ' + (j + 1), role: 'frame', pose: FRONT, apart: [0, y > 0 ? 10 : -10, 56], make: (T) => lampPost(T, [x, y], H + 0.05, t.lamp, t.paint === 'wood' ? 'black' : t.paint) }));
  return list;
}
/** Lamp posts along the deck, by turns on one side and the other. */
const lampsOf = (t: Pier): Vec2[] => { const p = plan(t), from = 22 * p.k, y = t.width / 2 - 0.6 * p.k - p.tr - 2.6 * p.k; return Array.from({ length: t.lamps }, (_, j) => [from + ((j + 0.5) * (p.xh - from - 12 * p.k)) / t.lamps, j % 2 ? y : -y]); };

export const pier = plainKind<Pier>({
  kind: 'pier', title: KIND, hint: 'A deck of planks on piles, over the beach or over the track, with a pavilion at its end.',
  defaults: { kind: 'pier', length: 420, width: 66, under: 'beach', high: 50, span: 220, clearance: 80, trackAt: 160, piles: 'timber', apart: 58, head: 'pavilion', headLength: 120, headWidth: 120, roof: 'bell', railing: 'rounds', railHigh: 22, paint: 'white', lamps: 4, lamp: 'two', text: 'PIER' },
  limits: { length: [50, 1200], width: [18, 200], high: [10, 150], span: [30, 300], clearance: [20, 130], trackAt: [20, 1100], apart: [16, 120], headLength: [30, 300], headWidth: [30, 300], railHigh: [5, 40], lamps: [0, 16] }, counts: ['lamps'],
  fields: [['length', 'Length'], ['width', 'Width'], ['under', 'It goes over', [['beach', 'The beach'], ['track', 'The track']]], ['high', 'Height of the deck', null, ['under', 'beach']], ['span', 'Width over the track', null, ['under', 'track']], ['clearance', 'Height over the track', null, ['under', 'track']], ['trackAt', 'Middle of the track, from the shore', null, ['under', 'track']], ['piles', 'Piles', [['timber', 'Timber'], ['iron', 'Iron']]], ['apart', 'Rows of piles about apart'], ['head', 'At its end', [['none', 'Nothing'], ['platform', 'A wide platform'], ['pavilion', 'A platform with a pavilion']]], ['headLength', 'Platform, along the pier', null, ['head', 'platform', 'pavilion']], ['headWidth', 'Platform, across it', null, ['head', 'platform', 'pavilion']], ['roof', 'Roof of the pavilion', [['bell', 'Bell-shaped'], ['cone', 'Pointed'], ['dome', 'Dome']], ['head', 'pavilion']], ['text', 'Sign over the entrance'], ['railing', 'Railing', DECK_RAILS], ['railHigh', 'Height of the railing'], ['lamps', 'Lamp posts'], ['lamp', 'Kind of lamp', LAMPS], ['paint', 'Railing, sign and lamps in', PAINTS]],
  check: (t) => {
    const p = plan(t);
    if (p.head && p.xh < 24 * p.k) throw Error(KIND + ': the platform takes up all of it: make the pier at least ' + Math.ceil(t.headLength + 24 * p.k) + ' mm long.');
    if (p.head && t.headWidth < t.width) throw Error(KIND + ': the platform at its end is narrower than the pier: make it at least ' + Math.ceil(t.width) + ' mm across.');
    if (t.width > 188 || (p.head && t.headWidth > 188)) throw Error(KIND + ': its rows of piles do not fit the plate: at most 188 mm wide.');
    if (p.H - p.td < 9 * p.k) throw Error(KIND + ': there is no room for piles under the deck: make it higher.');
    if (p.through) {
      if (p.g0 - p.tb - 1.2 * p.k < 0) throw Error(KIND + ': the track lies too close to the shore: put its middle at ' + Math.ceil(t.span / 2 + p.tb + 1.2 * p.k) + ' mm or more.');
      if (p.g1 + p.tb + 1.2 * p.k > p.xh && p.xh < t.span + 2 * (p.tb + 1.2 * p.k)) throw Error(KIND + ': it is too short to go over the track: make it at least ' + Math.ceil(t.length + t.span + 2 * (p.tb + 1.2 * p.k) - p.xh) + ' mm long.');
      if (p.g1 + p.tb + 1.2 * p.k > p.xh) throw Error(KIND + ': the track runs past the end of the deck: put its middle at ' + Math.floor(p.xh - t.span / 2 - p.tb - 1.2 * p.k) + ' mm or less, or make the pier longer.');
    } else if (p.H - p.td > 188) throw Error(KIND + ': its piles are too long for the plate: make it lower.');
    if (t.head === 'pavilion' && p.r < 11 * p.k + 2) throw Error(KIND + ': there is no room for a pavilion: make the platform at least ' + Math.ceil(2 * (19 * p.k + 2 + p.tr)) + ' mm both ways.');
    if (t.head === 'pavilion' && 2 * (roofOver(p.kiosk, p.r) + 2) > 186) throw Error(KIND + ': the roof of the pavilion is too wide for the plate: make the platform smaller.');
    if (t.text && t.width < 24 * p.k) throw Error(KIND + ': there is no room for a sign over the entrance: make the pier wider, or leave the words out.');
    const xs = lampsOf(t); if (xs.some(([x], j) => (j && x - xs[j - 1][0] < 6 * p.k) || (j > 1 && x - xs[j - 2][0] < 39 * p.k)) || (t.lamps && (p.xh < 60 * p.k || xs[0][0] < 22 * p.k || xs.at(-1)![0] > p.xh - 17 * p.k || t.width < 24 * p.k))) throw Error(KIND + ': there is no room for so many lamp posts: take fewer, or make the pier longer.');
  },
  parts, footprint: (t) => { const h = Math.max(t.width, t.head === 'none' ? 0 : t.headWidth) / 2, o = 8 * detailScale(); return [-0.6 * detailScale(), -h - o * 0, t.length, h]; },
  feet: (t) => { const p = plan(t); return p.rows.map((q) => rect(q.x - p.tb / 2, -q.wide / 2, q.x + p.tb / 2, q.wide / 2)); },
  over: (t) => (t.under === 'track' ? t.clearance : null), way: (t) => t.trackAt,
  about: (t, fmt) => 'A pier ' + fmt(t.length) + ' long and ' + fmt(t.width) + ' wide, its deck ' + fmt(plan(t).H) + ' above the table.' + (t.under === 'track' ? ' The track runs under it, ' + fmt(t.span) + ' wide and ' + fmt(t.clearance) + ' high.' : ''),
  steps: (t) => ['Lay the pieces of the deck upside down, end to end, and glue the rows of piles across them, one over every joint if you can.', ...(t.under === 'track' ? ['Glue the halves of the two girders together, set them on the two lower rows of piles, one each side of the track, and lay the deck on them.'] : []), 'Turn it over and glue on the railings.', ...(t.head === 'pavilion' ? ['Set the pavilion on the platform and its roof on that: the ridge goes into the groove.'] : []), ...(t.text || t.lamps ? ['Glue the ' + [...(t.text ? ['sign'] : []), ...(t.lamps ? ['lamp posts'] : [])].join(' and the ') + ' on the deck.'] : [])],
  printing: 'Piles, girders, railings, lamp posts and the sign lie flat; the deck and the pavilion stand as they are. Nothing needs supports.',
});
