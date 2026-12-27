// A lap pylon: the tall square post in the middle of a speedway that shows who
// is in which place. A stepped foot, a hollow shaft in sections that locate
// into each other, its corners standing out and long panels between them with a
// place on every line, a wider head with the lap, and a top of steps, fins or a
// lamp. The panels print flat, in a colour of their own; the numbers are fixed
// or plates that slide in from the side.
import { painted } from './building-texture.ts';
import { LETTERING, checkText, fitHeight, raisedText, textWidth } from './lettering.ts';
import { plainKind, type PlainPart, type Tools } from './plain-kind.ts';
import { FRONT, LEFT, REAR, RIGHT, X, Y, Z, O, thick, words } from './plain-shapes.ts';
import { LEAN, bevelled, hollow, spigot, turned } from './tall-shapes.ts';
import { detailScale } from './thickness.ts';
import type { Manifold, Ring, Vec2, Vec3 } from '../types.ts';

type Pylon = { kind: 'lappylon'; height: number; width: number; places: number; numbers: string; more: string; text: string; lap: string; faces: string; plates: string; crown: string; foot: string };
const FACES = [['front', 'The front'], ['two', 'The front and the back'], ['four', 'All four sides']] as const;
const SIDES: readonly (readonly [string, number, Vec3])[] = [['front', 0, FRONT], ['back', 180, REAR], ['left', -90, LEFT], ['right', 90, RIGHT]];
const sidesOf = (t: Pylon) => SIDES.slice(0, t.faces === 'four' ? 4 : t.faces === 'two' ? 2 : 1);

function plan(t: Pylon) {
  const k = detailScale(), a = t.width / 2, sheet = Math.max(1.2, 1.5 * k), back = sheet + 0.08, wall = back + Math.max(1.2, 1.6 * k), corner = Math.max(2, 0.12 * t.width), pane = t.width - 2 * corner - 0.3;
  const step = t.foot === 'steps' ? [3.4 * k, 3.4 * k] : [4 * k], foot = step.reduce((s, v) => s + v, 0), headHigh = Math.max(16 * k, t.width * 0.78), out = 3 * k, skirt = Math.max(5 * k, 0.05 * t.height), shaft = t.height - foot - headHigh;
  const row = (shaft - skirt) / t.places, numbers = [...words(t.numbers), ...words(t.more)].map((n) => checkText(n, 'A number')), slide = t.plates === 'slots', play = 0.2, plate = Math.max(1, 1.1 * k), rail = Math.max(1, 1.3 * k);
  // The place on the left, the number beside it. All places in one size, the widest setting it: their strip is wide enough for it, up to a third. The numbers in one size too.
  const names = Array.from({ length: t.places }, (_, i) => String(i + 1)), wanted = Math.max(2.6, row * 0.42), edge = 1.4 * k + 0.6, one = (list: string[], wide: number, high: number) => Math.min(high, ...list.map((n) => fitHeight(n, wide, high)));
  const place = Math.min(pane * 0.34, Math.max(pane * 0.27, Math.max(...names.map((n) => textWidth(n, wanted))) + edge)), small = one(names, place - edge, wanted);
  const most = slide ? row - rail - 2 * (play + plate) - 1 : row * 0.74, room = pane - place - 1.8 * k - (slide ? 0.55 : 0.6), figure = most < 1 ? most : one(numbers.filter(Boolean), room, most);
  const cut = Math.max(1, Math.floor((178 - skirt) / row)), n = Math.ceil(t.places / cut), z0 = foot + skirt;
  // The first place at the top. Sections from the foot up, each with the places from .. to.
  const sections = Array.from({ length: n }, (_, i) => { const lo = Math.round((i * t.places) / n), hi = Math.round(((i + 1) * t.places) / n); return { from: t.places - hi, to: t.places - lo, z0: i ? z0 + lo * row : foot, z1: z0 + hi * row, low: z0 + lo * row }; });
  return { k, a, sheet, back, wall, corner, pane, step, foot, headHigh, out, skirt, row, numbers, slide, play, plate, rail, place, small, most, figure, sections, top: foot + shaft };
}
type Plan = ReturnType<typeof plan>;
/** Letters on a face at the front, y its plane. */
const letter = (T: Tools, text: string, high: number, x: number, z: number, y: number) => painted(T.own, T.own(raisedText(T.wasm, T.own, text, high, [x, z], -0.05, LETTERING.depth).transform([1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, y, 0, 1])), 'trim');
const turnedTo = (T: Tools, m: Manifold, deg: number) => (deg ? T.own(m.rotate([0, 0, deg])) : m);

/** The panel of a section on the front: a line for each place, its rim and rails raised. */
function panel(T: Tools, p: Plan, s: Plan['sections'][number]): Manifold {
  const h = p.pane / 2, face = -p.a, rim = Math.max(0.4, 0.5 * p.k), z0 = s.low + 0.05, z1 = s.z1 - 0.05, bits: Manifold[] = [painted(T.own, T.box(-h, face, z0, h, face + p.sheet, z1), 'door')], x1 = -h + p.place, line = Math.max(0.8, 0.8 * p.k);
  for (let i = s.from; i < s.to; i++) {
    const foot = s.low + (s.to - 1 - i) * p.row, mid = foot + p.row / 2;
    if (p.slide) {
      // Rails with an undercut above and below a plate; the block it stops against carries the place.
      // The halves of a rail run into each other: only touching, they could leave a skin without volume.
      const w = p.plate + p.play, c = 0.95 * w, lo = Math.max(z0, foot - 0.02), hi = Math.min(z1, foot + p.row + 0.02), edge = p.rail / 2, rings: Ring[] = [[[0.05, lo], [-w, lo], [-w, foot + edge + c], [0, foot + edge], [0.05, foot + edge]], [[0.05, hi], [-w, hi], [-w, foot + p.row - edge - c], [0, foot + p.row - edge], [0.05, foot + p.row - edge]]];
      for (const r of rings) bits.push(painted(T.own, T.sweep(r.map(([y, z]): Vec2 => [y + face, z]), Y, Z, O, X, x1 - 0.05, h), 'trim'));
      bits.push(painted(T.own, T.box(-h, face - w, lo, x1, face + 0.05, hi), 'door'), letter(T, String(i + 1), p.small, -h + p.place / 2, mid, face - w));
      continue;
    }
    if (i > s.from) bits.push(painted(T.own, T.box(-h, face - rim, foot + p.row - line / 2, h, face + 0.05, foot + p.row + line / 2), 'trim'));
    bits.push(letter(T, String(i + 1), p.small, -h + p.place / 2, mid, face), painted(T.own, T.box(x1 - line / 2, face - rim, foot + (i < s.to - 1 ? 0 : 0.05), x1 + line / 2, face + 0.05, foot + p.row - (i > s.from ? 0 : 0.05)), 'trim'));
    const n = p.numbers[i];
    if (n) bits.push(letter(T, n, p.figure, (x1 + h) / 2, mid, face));
  }
  return T.union(...bits);
}
/** A plate with a number, in its place on the front. */
function plateOf(T: Tools, p: Plan, i: number, foot: number): Manifold {
  const x0 = -p.pane / 2 + p.place + 0.15, x1 = p.pane / 2, lo = foot + p.rail / 2 + p.play * 1.2, hi = foot + p.row - p.rail / 2 - p.play * 1.2, y = -p.a - 0.1, n = p.numbers[i];
  const body = T.sweep([[y, lo], [y, hi], [y - p.plate, hi - p.plate], [y - p.plate, lo + p.plate]], Y, Z, O, X, x0, x1);
  return T.union(painted(T.own, body, 'trim'), painted(T.own, letterDark(T, n, p.figure, (x0 + x1) / 2, (lo + hi) / 2, y - p.plate), 'door'));
}
const letterDark = (T: Tools, text: string, high: number, x: number, z: number, y: number) => T.own(raisedText(T.wasm, T.own, text, high, [x, z], -0.05, 0.5).transform([1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, y, 0, 1]));

/** A section of the shaft: a square tube, open where a panel goes in, fluted on a side without one. */
function shaft(T: Tools, t: Pylon, p: Plan, i: number): Manifold {
  const s = p.sections[i], at = () => p.a, c: Vec2 = [0, 0], faces = sidesOf(t).map(([id]) => id), e = Math.max(0.4, 0.5 * p.k), solid = T.own(T.wasm.Manifold.hull(([[-1, -1], [1, -1], [1, 1], [-1, 1]] as Vec2[]).flatMap(([x, y]) => [s.z0, s.z1].flatMap((z): Vec3[] => [[x * (p.a - e), y * p.a, z], [x * p.a, y * (p.a - e), z]])))), cuts: Manifold[] = [hollow(T, c, 'square', at, [s.z0, s.z1], true, p.wall)];
  for (const [id, deg] of SIDES) {
    const h = p.pane / 2 + 0.15;
    if (faces.includes(id)) cuts.push(turnedTo(T, T.box(-h, -p.a - 1, s.low, h, -p.a + p.back, s.z1 + 1), deg));
    else for (let j = 0, n = 3, w = (2 * h) / (2 * n + 1); j < n; j++) cuts.push(turnedTo(T, T.box(-h + (2 * j + 1) * w, -p.a - 1, s.z0 - 1, -h + (2 * j + 2) * w, -p.a + Math.max(0.5, 0.7 * p.k), s.z1 + 1), deg));
  }
  const body = T.minus(solid, ...cuts), more = [spigot(T, c, 'square', at, s.z1, p.wall)];
  return T.union(body, ...more);
}
const headAt = (p: Plan) => { const flare = p.top + p.out / LEAN; return { flare, at: (z: number) => (z <= p.top ? p.a : z >= flare ? p.a + p.out : p.a + (z - p.top) * LEAN) }; };
function head(T: Tools, t: Pylon, p: Plan): Manifold {
  const { flare, at } = headAt(p), z1 = p.top + p.headHigh, c: Vec2 = [0, 0], A = p.a + p.out, solid = turned(T, c, 'square', [[0, p.top], [p.a, p.top], [A, flare], [A, z1], [0, z1]]), h = headPane(p) / 2 + 0.15;
  const cuts = [hollow(T, c, 'square', at, [p.top, z1], false, p.wall, [flare])];
  for (const [, deg] of sidesOf(t)) cuts.push(turnedTo(T, T.box(-h, -A - 1, flare + 0.6 * p.k, h, -A + p.back, z1 + 1), deg));
  return T.minus(solid, ...cuts);
}
const headPane = (p: Plan) => 2 * (p.a + p.out) - 2 * Math.max(1.8, 0.09 * (p.a + p.out) * 2) - 0.3;
function headPanel(T: Tools, t: Pylon, p: Plan): Manifold {
  const { flare } = headAt(p), A = p.a + p.out, h = headPane(p) / 2, z0 = flare + 0.6 * p.k + 0.05, z1 = p.top + p.headHigh - 0.05, H = z1 - z0, rim = Math.max(0.9, 1 * p.k), y = -A, title = checkText(t.text), lap = checkText(t.lap), split = !title ? 1 : !lap ? 0 : 0.62;
  const bits = [painted(T.own, T.box(-h, y, z0, h, y + p.sheet, z1), 'door'), painted(T.own, T.minus(T.box(-h, y - 0.5, z0, h, y + 0.05, z1), T.box(-h + rim, y - 9, z0 + rim, h - rim, y + 9, z1 - rim)), 'trim')], room = 2 * h - 2 * rim - 1.6 * p.k;
  if (lap) bits.push(letter(T, lap, fitHeight(lap, room, (H * split - 2 * rim) * 0.84), 0, z0 + rim + (H * split - 2 * rim) / 2, y));
  if (title) bits.push(letter(T, title, fitHeight(title, room, (H * (1 - split) - rim) * 0.7), 0, z1 - rim - (H * (1 - split) - rim) / 2, y));
  return T.union(...bits);
}
/** Its top: two steps, and on them fins or a lamp; printed as it stands. */
function crown(T: Tools, t: Pylon, p: Plan): Manifold {
  const { k } = p, A = p.a + p.out, z = p.top + p.headHigh, e = Math.max(0.4, 0.6 * k), box = (r: number, z0: number, z1: number) => bevelled(T, -r, -r, r, r, z0, z1, e), z1 = z + 2.2 * k, z2 = z1 + 2 * k, bits = [box(A + 1.4 * k, z, z1), box(A - 2 * k, z1 - 0.1, z2)];
  // Fins cross in the middle, wide at the foot.
  if (t.crown === 'fins') {
    const w = thick(2, 1.4) / 2, r = A - 3 * k, high = Math.max(12 * k, 0.9 * p.a), ring: Ring = [[-r, z2 - 0.1], [r, z2 - 0.1], [r, z2 + high * 0.18], [w * 1.2, z2 + high], [-w * 1.2, z2 + high], [-r, z2 + high * 0.18]];
    const fins = T.union(T.sweep(ring, X, Z, O, Y, -w, w), T.sweep(ring, Y, Z, O, X, -w, w));
    bits.push(painted(T.own, fins, 'trim'));
  } else if (t.crown === 'lamp') {
    const r = Math.min(A * 0.5, 8 * k), c: Vec2 = [0, 0], high = r * 1.1, dome = turned(T, c, 'round', [[0, z2 - 0.1], [r, z2 - 0.1], [r, z2 + high], ...Array.from({ length: 9 }, (_, i): Vec2 => [r * Math.cos((i * Math.PI) / 16), z2 + high + r * 0.8 * Math.sin((i * Math.PI) / 16)]), [0, z2 + high + r * 0.8]]);
    const ribs = Array.from({ length: 8 }, (_, i) => T.own(T.box(-0.4 * k - 0.2, -r - 0.8 * k, z2 - 0.1, 0.4 * k + 0.2, -r + 1, z2 + high).rotate([0, 0, i * 45])));
    bits.push(painted(T.own, dome, 'trim'), painted(T.own, T.union(...ribs, turned(T, c, 'round', [[0, z2 - 0.1], [r + 1.4 * k, z2 - 0.1], [r + 1.4 * k, z2 + 0.9 * k], [0, z2 + 0.9 * k]])), 'door'));
  }
  return T.union(...bits);
}

export const lapPylon = plainKind<Pylon>({
  kind: 'lappylon',
  title: 'Lap pylon',
  hint: 'The tall post at a speedway that shows who runs in which place. Write the numbers from the first place down, a comma between two; a line without one stays empty. Fixed numbers are part of the panels. As plates they slide in from the right, so that you can change the order during a race. It is cut into sections that stand on the plate and locate into each other.',
  defaults: { kind: 'lappylon', height: 260, width: 34, places: 10, numbers: '24, 7, 12, 3, 88, 21, 5, 43, 11, 9', more: '', text: 'LAP', lap: '57', faces: 'four', plates: 'fixed', crown: 'fins', foot: 'steps' },
  limits: { height: [60, 520], width: [18, 80], places: [1, 20] },
  counts: ['places'],
  fields: [['height', 'Height, without what stands on top'], ['width', 'Width'], ['places', 'Places on it'], ['numbers', 'Numbers, a comma between places'], ['more', 'More numbers'], ['text', 'Heading'], ['lap', 'The lap'], ['faces', 'Numbers on', FACES], ['plates', 'The numbers', [['fixed', 'Fixed'], ['slots', 'Plates that slide in']]], ['crown', 'On top', [['flat', 'Two steps'], ['fins', 'Fins'], ['lamp', 'A lamp']]], ['foot', 'Foot', [['steps', 'Two steps'], ['block', 'A block']]]],
  check: (t) => {
    const p = plan(t);
    checkText(t.text, 'The heading'); checkText(t.lap, 'The lap');
    if (p.numbers.length > t.places) throw Error('The lap pylon has ' + t.places + ' places and ' + p.numbers.length + ' numbers: give it more places, or take fewer numbers.');
    const least = 3.4;
    if (p.most < least) throw Error('Each place would be only ' + Math.max(0, Math.round(p.row * 10) / 10) + ' mm high: make the pylon higher, or take fewer places.');
    if (p.row > 170) throw Error('Each place would be ' + Math.round(p.row) + ' mm high: take more places, or a lower pylon.');
    if (p.figure < 2.8) { const n = p.numbers.reduce((a, b) => (textWidth(b, 5) > textWidth(a, 5) ? b : a)); throw Error('“' + n + '” is too long for a pylon ' + Math.round(t.width) + ' mm wide: make it wider.'); }
  },
  parts: (t) => {
    const p = plan(t), sides = sidesOf(t), list: PlainPart[] = [], many = p.sections.length, of = (i: number) => (many > 1 ? ' ' + (i + 1) + ' of ' + many : '');
    list.push({ id: 'foot', name: 'Foot', role: 'buildingBase', pose: 'up', apart: [0, 0, -14], make: (T) => { let z = 0; const steps = p.step.map((h, i) => { const r = p.a + (p.step.length - i) * 4 * p.k, m = bevelled(T, -r, -r, r, r, z, z + h + (i < p.step.length - 1 ? 0.1 : 0), Math.max(0.4, 0.7 * p.k)); z += h; return m; }); return T.union(...steps, spigot(T, [0, 0], 'square', () => p.a, p.foot, p.wall)); } });
    p.sections.forEach((s, i) => {
      list.push({ id: 'shaft' + (many > 1 ? '-' + (i + 1) : ''), name: 'Shaft' + of(i), role: 'wall', pose: 'up', apart: [0, 0, 14 * i], make: (T) => shaft(T, t, p, i) });
      for (const [id, deg, out] of sides) {
        list.push({ id: 'pylon-panel-' + id + (many > 1 ? '-' + (i + 1) : ''), name: 'Panel, ' + id + of(i), role: 'wall', pose: out, apart: [out[0] * 22, out[1] * 22, 14 * i], make: (T) => turnedTo(T, panel(T, p, s), deg) });
        if (p.slide) for (let q = s.from; q < s.to; q++) if (p.numbers[q]) list.push({ id: 'digit-' + id + '-' + (q + 1), name: 'Plate ' + p.numbers[q] + ', ' + id + ', place ' + (q + 1), role: 'wall', pose: out, apart: [out[0] * 40, out[1] * 40, 14 * i], make: (T) => turnedTo(T, plateOf(T, p, q, s.low + (s.to - 1 - q) * p.row), deg) });
      }
    });
    list.push({ id: 'head', name: 'Head', role: 'wall', pose: 'up', apart: [0, 0, 14 * many], make: (T) => head(T, t, p) });
    for (const [id, deg, out] of sides) list.push({ id: 'pylon-lap-' + id, name: 'Lap panel, ' + id, role: 'wall', pose: out, apart: [out[0] * 24, out[1] * 24, 14 * many], make: (T) => turnedTo(T, headPanel(T, t, p), deg) });
    list.push({ id: 'crown', name: 'Top', role: 'roof', pose: 'up', apart: [0, 0, 14 * many + 14], make: (T) => crown(T, t, p) });
    return list;
  },
  footprint: (t) => { const p = plan(t), r = Math.max(p.a + p.step.length * 4 * p.k, p.a + p.out + 1.4 * p.k); return [-r, -r, r, r]; },
  about: (t, fmt) => 'A lap pylon ' + fmt(t.height) + ' mm high and ' + fmt(t.width) + ' mm wide with ' + t.places + ' places, on ' + { front: 'one side', two: 'two sides', four: 'four sides' }[t.faces as 'four'] + '.',
  steps: (t) => ['Stand the shaft on the foot, each section over the ring of the one below, with a drop of glue; the head on top.', 'Glue the panels between the corners of the shaft, the first place at the top, and the lap panels in the head.', 'Glue the top on the head.', ...(t.plates === 'slots' ? ['Slide the plates into their lines from the right, under the rails. No glue, so that you can change the order.'] : [])],
  printing: 'The foot, the shaft, the head and the top print standing, the panels and plates on their backs, their numbers up. No supports.',
});
