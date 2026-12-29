// The parts of a tyre mould, each as it stands on the print plate. Cast in
// the print: a tray, a block with the road face, cores and a filling collar.
// In silicone: printed tyres on the pins of a box, and the same loose cores.
// Everything prints upright, so layer lines run round the tyre as it rolls.
import { castTyre, checkTyre, rimProfile, roadRadius, roadStations, sidewall, type CastTyre, type TyreDesign } from './tyre-design.ts';
import { isSlick, treadFacts, treadGrid, treadHooks, treadSolid } from './tyre-tread.ts';
import type { Deletable, Manifold, Vec2, Vec3, Wasm } from '../types.ts';

export interface TyrePart {
  id: string;
  name: string;
  /** What it is made of in the view. */
  role: 'tyre' | 'rim' | 'tray' | 'block' | 'core' | 'collar' | 'box' | 'master' | 'hub';
  /** Where it stands in the mould. */
  solid: Manifold;
  quantity: number;
  /** Where the others of it stand, from the first. */
  copies?: Vec2[];
  /** Prints upside down. */
  flip?: boolean;
  /** Which way it moves in the exploded view, mm. */
  apart: Vec3;
  /** Not printed: shown to look at. */
  shown?: boolean;
}

const SEGMENTS = 144;
/** The handle of a core above the mould, and the pin below it, mm. */
const HANDLE = 9, PIN = 3.5, FLOOR = 5, EDGE = 2.4, COLLAR = 3, SOCKET = 5;
/** An M3 screw: its hole, head and nut, mm. */
const SCREW = { hole: 3.3, head: 6, headDeep: 3.2, nut: 5.8, nutDeep: 2.7, least: 7 };
const LENGTHS = [8, 10, 12, 16, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 90, 100];

/**
 * A profile (radius, height) that prints without support: a step that hangs
 * over is given a slope, into the narrower side. up: it prints on its head.
 */
function printable(p: readonly Vec2[], up: boolean): Vec2[] {
  return p.map((q, i): Vec2 => {
    const before = p[i - 1], after = p[i + 1];
    // Standing, the underside of a wider part hangs over; on its head, the top of it.
    if (up && before && before[1] === q[1] && before[0] > q[0]) return [q[0], q[1] + ease(before[0] - q[0], after ? after[1] - q[1] : 0)];
    if (!up && after && after[1] === q[1] && after[0] > q[0]) return [q[0], q[1] - ease(after[0] - q[0], before ? q[1] - before[1] : 0)];
    return [q[0], q[1]];
  });
}
const ease = (step: number, room: number) => Math.max(0, Math.min(0.55 * step, 0.6 * room));

/** How the mould is laid out: what the parts are made to, and what the page tells about it. */
export interface TyreLayout {
  cast: CastTyre;
  halves: boolean;
  /** Where the tyres stand. */
  places: Vec2[];
  /** The block round them. */
  block: { x: number; y: number };
  /** The screws through the halves: where, how long; none for a mould too low for them. */
  screws: { at: number[]; length: number };
  hooks: { straight: number; halves: number };
  touching: number;
  smallest: number;
  /** ml of rubber to mix, one tyre and all with what is cut off. */
  one: number;
  all: number;
  /** ml of silicone for a mould of silicone, else 0. */
  silicone: number;
}

/** Works out the mould without making it. */
export function tyreLayout(raw: TyreDesign, plate?: { width: number; depth: number; margin?: number }): TyreLayout {
  const d = checkTyre(raw), cast = castTyre(d), m = d.mould, printed = m.way === 'print';
  const grid = treadGrid(d.tread, d.diameter, d.width), facts = treadFacts(grid), slick = isSlick(d.tread);
  const hooks = treadHooks(grid, d.tread, cast, (z) => roadRadius(cast, z));
  // One piece is simplest: no seam over the road face. Halves where the tread would hold the tyre in it.
  const halves = printed && (m.split === 'two' || (m.split === 'auto' && hooks.straight > (slick ? 0.8 : 0.25) && hooks.halves < hooks.straight + 0.3));
  const high = cast.width >= SCREW.least, R = cast.outside;
  const between = halves && high ? Math.max(m.wall, SCREW.nut + 3) : m.wall, end = halves && high ? SCREW.nut + 4.5 : m.wall, pitch = 2 * R + between;
  const cover = printed ? 0 : Math.max(5, m.wall);
  const room = plate ? [plate.width - 2 * (plate.margin ?? 0), plate.depth - 2 * (plate.margin ?? 0)] : [Infinity, Infinity];
  // Halves stand in one row on the split; one piece as near to a square as the plate asks.
  let across = m.count;
  if (!halves) {
    const size = (n: number) => { const a = (n - 1) * pitch + 2 * (R + end + EDGE + cover), b = (Math.ceil(m.count / n) - 1) * pitch + 2 * (R + end + EDGE + cover); return { over: Math.max(0, a - room[0]) + Math.max(0, b - room[1]), long: Math.max(a, b), spare: Math.ceil(m.count / n) * n - m.count }; };
    across = Array.from({ length: m.count }, (_, i) => i + 1).sort((a, b) => { const p = size(a), q = size(b); return p.over - q.over || p.spare - q.spare || p.long - q.long || b - a; })[0];
  }
  const rows = Math.ceil(m.count / across);
  const places = Array.from({ length: m.count }, (_, i): Vec2 => [((i % across) - (across - 1) / 2) * pitch, (Math.floor(i / across) - (rows - 1) / 2) * pitch]);
  const block = { x: (across - 1) * pitch + 2 * (R + end), y: (rows - 1) * pitch + 2 * (R + Math.max(m.wall, halves ? 5 : 0)) };
  const at = halves && high ? [-(block.x / 2 - 4.6), ...places.slice(1).map((q, i) => (q[0] + places[i][0]) / 2), block.x / 2 - 4.6] : [];
  const length = LENGTHS.findLast((l) => l <= block.y - SCREW.headDeep) ?? LENGTHS[0];
  let area = 0;
  const z = roadStations(cast);
  for (let i = 1; i < z.length; i++) area += ((z[i] - z[i - 1]) * (roadRadius(cast, z[i]) ** 2 + roadRadius(cast, z[i - 1]) ** 2)) / 2;
  const grooves = grid.depth.reduce((a, b) => a + b, 0) / grid.depth.length * (d.tread.depth ? cast.depth / d.tread.depth : 0) * 2 * Math.PI * R * cast.width;
  let hole = 0, side = 0;
  cast.inside.slice(1).forEach((q, i) => { hole += ((q[1] - cast.inside[i][1]) * (q[0] ** 2 + cast.inside[i][0] ** 2)) / 2; });
  const arch: Vec2[] = [[cast.bore, 0], ...sidewall(cast), [roadRadius(cast, 0), 0]];
  for (let i = 1; i < arch.length; i++) side += (arch[i][0] ** 2 - arch[i - 1][0] ** 2) * -(arch[i][1] + arch[i - 1][1]) / 2;
  const one = (Math.PI * (area - hole + side) - (slick ? 0 : grooves)) / 1000;
  const top = (Math.PI * (roadRadius(cast, cast.width) ** 2 - cast.bore ** 2) * m.cut) / 1000;
  const deep = cast.width + m.cut + Math.max(SOCKET, cast.bulge) + cover, box = ((block.x + 2 * cover) * (block.y + 2 * cover) * deep) / 1000;
  return {
    cast, halves, places, block, screws: { at, length }, hooks, touching: facts.touching, smallest: facts.smallest,
    one, all: (one + top) * m.count,
    silicone: printed ? 0 : box - (m.count * Math.PI * (area + side + m.cut * R * R) + m.count * Math.PI * cast.bore ** 2 * SOCKET) / 1000,
  };
}

/** Makes the parts. view: also the tyre on its rim, to look at. The caller deletes every solid. */
export function buildTyreMould(wasm: Wasm, raw: TyreDesign, plate?: { width: number; depth: number; margin?: number }): TyrePart[] {
  const d = checkTyre(raw), L = tyreLayout(d, plate), { cast, places, block } = L, m = d.mould, C = wasm.CrossSection, M = wasm.Manifold;
  const kept = new Set<Deletable>(), own = <T extends Deletable>(v: T) => (kept.add(v), v);
  const spin = (ring: Vec2[]) => { const s = own(new C([ring], 'NonZero')); return own(s.revolve(SEGMENTS)); };
  const tube = (r: number, z0: number, z1: number, r2 = r) => own(own(M.cylinder(z1 - z0, r, r2, SEGMENTS)).translate([0, 0, z0]));
  const box = (x: number, y: number, z0: number, z1: number, round = 1.5) => {
    const s = own(C.square([Math.max(0.1, x - 2 * round), Math.max(0.1, y - 2 * round)], true)), r = own(s.offset(round, 'Round', 2, 32));
    return own(own(r.extrude(z1 - z0)).translate([0, 0, z0]));
  };
  const all = (list: Manifold[]) => own(M.union(list)), less = (a: Manifold, list: Manifold[]) => (list.length ? own(a.subtract(all(list))) : a);
  const everywhere = (s: Manifold) => places.map(([x, y]) => own(s.translate([x, y, 0])));
  const parts: TyrePart[] = [], w = cast.width, play = m.play, copies = places.slice(1).map((q): Vec2 => [q[0] - places[0][0], q[1] - places[0][1]]);
  const add = (part: TyrePart) => { kept.delete(part.solid); parts.push(part); };
  /** A copy to hand out, so a solid used twice is owned twice. */
  const copy = (s: Manifold) => s.translate([0, 0, 0]);
  try {
    const tread = treadSolid(wasm, d.tread, cast, SEGMENTS);
    if (tread) own(tread);
    const face = roadStations(cast).map((z): Vec2 => [roadRadius(cast, z), z]);
    // The tyre as a solid plug without its hole, with the tread cut in: the shape of the cavity.
    const wall = sidewall(cast), plug = (extra = 0) => {
      const s = spin([[0, 0], [cast.bore, 0], ...wall, ...face, ...(extra ? [[face.at(-1)![0], w + extra] as Vec2] : []), [0, w + extra]]);
      return tread ? less(s, [tread]) : s;
    };
    // A core: the rim again, a little smaller. Its ridge makes the channel in the tyre.
    const coreOf = (c: CastTyre, from: number, to: number, at: number, up: boolean) =>
      spin([[0, from], [c.bore, from], ...printable(c.inside, up).map(([r, z]): Vec2 => [r, z + at]), [c.bore, to], [0, to]]);
    if (m.way === 'print') {
      const own2 = m.middle === 'rim', rimR = cast.bore, side = own2 ? (w - d.rim.width) / 2 : 0;
      const outer = { x: block.x + 2 * (play + EDGE), y: block.y + 2 * (play + EDGE) }, lip = Math.min(4, w * 0.45);
      // The tray: the bottom of the mould, with an edge that holds the block.
      const pinR = Math.max(1.2, Math.min(cast.bore - 1.5, 6)), push = Math.min(4, pinR);
      const holes = own2 ? [tube(d.rim.axle / 2 + 0.08, -FLOOR - 1, side + 1)] : [tube(pinR + play / 2, -PIN - 0.4, 1), tube(push / 2, -FLOOR - 1, 0)];
      const raised = own2 && side > 0.05 ? [tube(rimR, -0.5, side)] : [];
      // The sidewall you see bulges down into the tray.
      const dish = wall.length ? [spin([[cast.bore, 0.01], [cast.bore, 0], ...wall, [face[0][0], 0], [face[0][0], 0.01]])] : [];
      const tray = less(all([less(box(outer.x, outer.y, -FLOOR, lip), [box(block.x + 2 * play, block.y + 2 * play, 0, lip + 1, 1.5)]), ...raised.flatMap(everywhere)]), [...holes, ...dish].flatMap(everywhere));
      add({ id: 'tray', name: 'Tray', role: 'tray', solid: copy(tray), quantity: 1, apart: [0, 0, -14] });
      // The block, whole or in halves that screw together.
      const cavity = plug(1), whole = less(box(block.x, block.y, 0, w), everywhere(cavity));
      if (L.halves) {
        const { at, length } = L.screws, z = w / 2, y = block.y / 2;
        const along = (r: number, from: number, to: number, n = SEGMENTS / 3) => own(own(own(M.cylinder(to - from, r, r, n)).rotate([-90, 0, 0])).translate([0, from, z]));
        const bore = [along(SCREW.hole / 2, -y - 1, y + 1), along(SCREW.head / 2, -y - 1, y - length), along(SCREW.nut / Math.sqrt(3), y - SCREW.nutDeep, y + 1, 6)];
        const holed = less(whole, at.flatMap((x) => bore.map((b) => own(b.translate([x, 0, 0])))));
        // Upright keys at both ends, so the halves cannot shift along the split.
        const edge = L.screws.at.length ? 0 : 1, key = (grow: number) => [-1, 1].map((s) => own(own(own(new C([[[-1.4 - grow, 0], [0, -1.4 - grow], [1.4 + grow, 0], [0, 1.4 + grow]]], 'NonZero')).extrude(w)).translate([s * (block.x / 2 - (edge ? 2.2 : 9.2)), 0, 0])));
        const roomy = L.screws.at.length ? cast.bore > 0 : m.wall >= 4;
        const front = own(holed.trimByPlane([0, -1, 0], 0)), back = own(holed.trimByPlane([0, 1, 0], 0));
        const a = roomy ? own(front.add(own(all(key(0)).intersect(box(block.x, block.y, 0, w))))) : front, b = roomy ? less(back, key(play / 2)) : back;
        add({ id: 'half-1', name: 'Front half', role: 'block', solid: copy(a), quantity: 1, apart: [0, -16, 0] });
        add({ id: 'half-2', name: 'Back half', role: 'block', solid: copy(b), quantity: 1, apart: [0, 16, 0] });
      } else add({ id: 'block', name: 'Block', role: 'block', solid: copy(whole), quantity: 1, apart: [0, 0, 0] });
      // The collar on top: the rubber stands a little proud in it, and is cut flush with the block.
      const topR = face.at(-1)![0], gap = places.length > 1 ? Math.min(...places.slice(1).map((q) => Math.hypot(q[0] - places[0][0], q[1] - places[0][1]))) : Infinity;
      const collarUp = Math.max(COLLAR, m.cut + 0.6), wide = Math.min(collarUp, (gap - 2 * topR) / 2 - 0.4);
      if (m.cut > 0) {
        const mouth = tube(topR, w - 0.01, w + collarUp + 0.01, topR + Math.max(0.2, wide)), down = Math.min(4, w * 0.45);
        const collar = less(own(box(outer.x, outer.y, w - down, w + collarUp)), [box(block.x + 2 * play, block.y + 2 * play, w - down - 1, w, 1.5), ...everywhere(mouth)]);
        add({ id: 'collar', name: 'Filling collar', role: 'collar', solid: copy(collar), quantity: 1, flip: true, apart: [0, 0, 18] });
      }
      const top = w + (m.cut > 0 ? collarUp : 0) + HANDLE;
      if (own2) {
        // On your own rim: a cap keeps the rubber off the face of the rim.
        const cap = less(tube(rimR, w - side, top), [tube(d.rim.axle / 2 + 0.08, 0, top + 1)]);
        add({ id: 'cap', name: 'Rim cap', role: 'core', solid: cap.translate([...places[0], 0]), quantity: places.length, copies, apart: [0, 0, 34] });
      } else {
        const cross = own(own(own(M.cylinder(4 * cast.bore, 1.6, 1.6, 24, true)).rotate([90, 0, 0])).translate([0, 0, top - HANDLE / 2]));
        const core = (grip: number) => { const c = castTyre(d, grip), bore = c.bore; return less(all([coreOf(c, 0, top, 0, true), spin([[0, -PIN], [pinR - 0.4, -PIN], [pinR, -PIN + 0.4], [pinR, 0.1], [0, 0.1]])]), bore > 4 ? [cross] : []); };
        // Upside down on the plate: the handle below, the pin on top.
        add({ id: 'core', name: 'Core', role: 'core', solid: core(d.grip).translate([...places[0], 0]), quantity: places.length, copies, flip: true, apart: [0, 0, 34] });
        spares(d).forEach((grip, i) => add({ id: 'core-' + (i ? 'tighter' : 'looser'), name: 'Core, ' + grip + ' % grip', role: 'core', solid: core(grip).translate([block.x / 2 + 12 + 2.4 * cast.bore * (i + 0.5), 0, 0]), quantity: 1, flip: true, apart: [0, 0, 0] }));
      }
    } else {
      // Printed tyres on the pins of a box: poured round, they leave their shape and a hole that holds the core straight.
      const high = w + m.cut, cover = Math.max(5, m.wall), deep = high + Math.max(SOCKET, cast.bulge) + cover, inner = { x: block.x + 2 * cover, y: block.y + 2 * cover }, wallT = 2.4;
      const lean = Math.tan((2 * Math.PI) / 180) * deep, room = own(M.hull([box(inner.x, inner.y, 0, 0.01, 3), box(inner.x + 2 * lean, inner.y + 2 * lean, deep, deep + 0.01, 3)]));
      const pin = spin([[0, -0.5], [cast.bore, -0.5], [cast.bore, high + SOCKET - 0.6], [cast.bore - 0.6, high + SOCKET], [0, high + SOCKET]]);
      const cup = all([less(box(inner.x + 2 * lean + 2 * wallT, inner.y + 2 * lean + 2 * wallT, -3, deep, 4), [room]), ...everywhere(pin)]);
      add({ id: 'box', name: 'Pouring box', role: 'box', solid: copy(cup), quantity: 1, apart: [0, 0, -16] });
      // The side that is cut off stands on the floor of the box, so the tyre itself starts above it.
      const lower = m.cut > 0 ? [tube(face.at(-1)![0], 0, m.cut + 0.01)] : [], master = less(all([own(own(plug().rotate([180, 0, 0])).translate([0, 0, high])), ...lower]), [tube(cast.bore + Math.max(0.05, play / 2), -1, high + cast.bulge + 1)]);
      add({ id: 'master', name: 'Printed tyre', role: 'master', solid: master.translate([...places[0], 0]), quantity: places.length, copies, apart: [0, 0, 26] });
      const base = SOCKET - 0.6, core = (grip: number) => {
        const c = castTyre(d, grip), top = base + high + HANDLE;
        // The same pin hole for every core: only what is in the tyre changes.
        const foot = cast.bore - 0.05;
        return all([coreOf(c, base, top, base, false), spin([[0, 0], [foot - 0.6, 0], [foot, 0.6], [foot, base + 0.05], [0, base + 0.05]])]);
      };
      const x0 = inner.x / 2 + lean + wallT + 10 + cast.bore;
      [d.grip, ...spares(d)].forEach((grip, i) => add({ id: i ? 'core-' + (i === 1 ? 'looser' : 'tighter') : 'core', name: i ? 'Core, ' + grip + ' % grip' : 'Core', role: 'core', solid: core(grip).translate([x0 + i * (2 * cast.bore + 6), 0, 0]), quantity: i ? 1 : places.length, apart: [0, 0, 0] }));
    }
    if (m.hub) {
      // As the rim, on a screw or an axle: to sand the tyre round in a drill.
      const W = d.rim.width, r = d.rim.diameter / 2, line = onRim(d);
      const hub = less(spin([[0, 0], ...printable(line, false), [0, W]]), [tube(Math.min(m.hubBore / 2 + 0.05, Math.min(...line.map((q) => q[0])) - 0.8), -1, W + 1)]);
      add({ id: 'hub', name: 'Sanding hub', role: 'hub', solid: hub.translate([-(block.x / 2 + 14 + r + (m.way === 'silicone' ? 14 : 0)), 0, 0]), quantity: 1, apart: [0, 0, 0] });
    }
    return parts;
  } catch (err) {
    for (const p of parts) p.solid.delete();
    throw err;
  } finally {
    for (const h of kept) h.delete();
  }
}
/** The grips of the two spare cores, %. */
export function spares(d: TyreDesign) {
  return d.mould.spares && d.mould.middle === 'core' ? [Math.max(0, d.grip - 1.5), Math.min(15, d.grip + 1.5)] : [];
}

/** The rim itself: its radius at each height, from 0 to its width. */
export function onRim(d: TyreDesign): Vec2[] {
  const side = (d.width - d.bulge - d.rim.width) / 2, W = d.rim.width;
  // The tyre can be narrower than the rim: the ends of the rim are its own.
  return rimProfile(d).map(([r, z], i, all): Vec2 => [r, i === 0 ? 0 : i === all.length - 1 ? W : Math.max(0, Math.min(W, z - side))]);
}

/** The tyre as it sits on its rim, and the rim, to look at. open: a quarter cut away, to see how it holds. */
export function buildTyre(wasm: Wasm, raw: TyreDesign, open = false): TyrePart[] {
  const d = checkTyre(raw), C = wasm.CrossSection;
  // The size it has when it is worn: as if cast without stretch, shrink or anything to sand off.
  const c = castTyre({ ...d, grip: 0, rubber: { ...d.rubber, shrink: 0 }, mould: { ...d.mould, truing: 0, middle: 'core' } });
  const spin = (ring: Vec2[]) => { const s = new C([ring], 'NonZero'), v = s.revolve(SEGMENTS); s.delete(); return v; };
  const face = roadStations(c).map((z): Vec2 => [roadRadius(c, z), z]), z0 = (c.width - d.rim.width) / 2, z1 = z0 + d.rim.width, r = Math.min(...rimProfile(d).map((q) => q[0]));
  let tyre = spin([...c.inside.slice().reverse(), ...sidewall(c), ...face]);
  const tread = treadSolid(wasm, d.tread, c, SEGMENTS);
  if (tread) { const cut = tyre.subtract(tread); tyre.delete(); tread.delete(); tyre = cut; }
  // A plain dished wheel.
  const lip = Math.max(0.8, r * 0.13), web = Math.max(1, d.rim.width * 0.25), a = d.rim.axle / 2, boss = Math.max(a + 0.8, r * 0.28);
  const outer = onRim(d).map(([q, z]): Vec2 => [q - 0.02, z + z0]), mid = (z0 + z1) / 2;
  let rim = a + 1 < r - lip ? spin([[a, z0], [boss, z0], [boss, mid - web / 2], [r - lip, mid - web / 2], [r - lip, z0], ...outer, [r - lip, z1], [r - lip, mid + web / 2], [boss, mid + web / 2], [boss, z1], [a, z1]]) : spin([[a, z0], ...outer, [a, z1]]);
  // The side you see on top, and for a look inside a quarter taken out.
  const D = d.diameter + 4, box = open ? wasm.Manifold.cube([D, D, D]).translate([0, -D, -D / 2]) : null;
  [tyre, rim] = [tyre, rim].map((s) => {
    const up = s.rotate([180, 0, 0]), at = up.translate([0, 0, c.width]);
    s.delete();
    up.delete();
    if (!box) return at;
    const cut = at.subtract(box);
    at.delete();
    return cut;
  });
  box?.delete();
  return [
    { id: 'tyre', name: 'Tyre', role: 'tyre', solid: tyre, quantity: 1, apart: [0, 0, 0], shown: true },
    { id: 'rim', name: 'Your rim', role: 'rim', solid: rim, quantity: 1, apart: [0, 0, 0], shown: true },
  ];
}
