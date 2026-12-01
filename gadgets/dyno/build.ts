// A slot-car test block (a "dyno"): a standalone gadget, not part of the app.
// The car's guide sits in a slot between two braids that carry the power;
// its rear wheels sit in the cradle between two rollers, so the car runs in
// place. The block prints deck down, hollow underneath; the rollers stand on
// end. Each roller turns on one long bolt, an M4 × 120, pushed through the
// block from side to side and through the roller, a nut on the far side.
// The roller turns on the bolt's smooth middle; for a smoother run, press a
// 604ZZ bearing (4 × 12 × 4) into each end. The rear roller's bolt runs in a
// slot along each side, so it slides closer to the front roller or away from
// it, and the nut clamps it where it is set; marks below the slot every 2 mm. The braids end under two M3
// screws, the terminals, with the wires clamped under their nuts below.
//
// Run: node gadgets/dyno/build.ts   (writes the STLs and meshes.json here)
// x along the block, the front (terminals) at x = 0; y across; z up, the deck on top.

import { writeFile } from 'node:fs/promises';
import Module from 'manifold-3d';
import { encodeSTL } from '../../src/editor.ts';
import type { Manifold as Solid, Vec3 } from '../../src/types.ts';

const wasm = await Module();
wasm.setup();
const { Manifold } = wasm;

// Foundry's own slot and braid, so a car sits as it does on the track.
export const D = {
  length: 206,
  width: 110,
  height: 20, // the deck's top above the table
  deck: 3, // its thickness over the hollows
  wall: 3,
  rib: 2.4,
  slot: [3, 7], // wide, deep
  braid: [5, 0.5], // wide, deep: real braid, as on the track
  slotFrom: -1, // the slot from here: open through the front edge, so the stopper has room on any car
  // The rollers: the car's rear wheels sit between them.
  roller: { r: 8, centres: 20, length: 84, bore: 4.3, bearing: [12.1, 4] },
  front: 158, // the front roller's bolt, fixed
  reach: [17, 30], // the rear roller's bolt from the front one, closest to furthest
  bay: [148, 198], // the rollers' opening, along x
  mark: [0.5, 0.6, 3], // the marks beside the slot: wide, deep, long
  // The stopper: an arm in the slot reaching back to just in front of the
  // car's guide, so the car cannot creep forward; ahead of the car's nose, a
  // fin standing up from it to pinch and slide it by. Between them, two
  // springy beams with a bump in their middle, a little wider than the slot,
  // hold it wherever it is slid.
  stopper: { width: 2.9, deep: 6, arm: 28, beams: [12, 0.8], bump: [4, 3.35], fin: [22, 8, 14], ridge: [0.8, 0.6, 3], at: 64.5 },
  side: 12, // the block's sides beside the bay, where the bolts go through
  // The axles: an M4 bolt through the block from side to side, a nut on the far side.
  axle: { hole: 4.3, bolt: 120, head: 4, nut: 3.2 },
  rise: 2.5, // the rollers' tops above the deck: a wheel of 26 mm lies level
  terminal: { at: 8, hole: 3.3, nut: 5.7, nutDepth: 3, wire: [4, 3] },
  solid: 18, // solid behind the front edge, round the terminals
};
const c = D.width / 2; // the slot's centre line
const rollerZ = D.height + D.rise - D.roller.r;
// The rear roller is shown, and its range checked, at the usual spacing.
const rollerX = [D.front, D.front + D.roller.centres];
const slotTo = D.bay[0] - 8;

const temp: Solid[] = [];
const own = (s: Solid): Solid => (temp.push(s), s);
const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => own(Manifold.cube([x1 - x0, y1 - y0, z1 - z0]).translate([x0, y0, z0]));
const cylX = (r: number, x0: number, x1: number, y: number, z: number) => own(Manifold.cylinder(x1 - x0, r, r, 48).rotate([0, 90, 0]).translate([x0, y, z]));
const cylY = (r: number, y0: number, y1: number, x: number, z: number) => own(Manifold.cylinder(y1 - y0, r, r, 32).rotate([-90, 0, 0]).translate([x, y0, z]));
const cylZ = (r: number, z0: number, z1: number, x: number, y: number, n = 32) => own(Manifold.cylinder(z1 - z0, r, r, n).translate([x, y, z0]));

function block() {
  const H = D.height,
    W = D.width,
    L = D.length;
  let s = box(0, 0, 0, L, W, H);
  const cuts = [];
  // The slot, open at the front, closed before the rollers; the braids beside it.
  const [sw, sd] = D.slot,
    [bw, bd] = D.braid;
  cuts.push(box(D.slotFrom, c - sw / 2, H - sd, slotTo, c + sw / 2, H + 1));
  for (const side of [-1, 1]) {
    const y0 = side > 0 ? c + sw / 2 : c - sw / 2 - bw;
    cuts.push(box(-1, y0, H - bd, slotTo, y0 + bw, H + 1));
  }
  // The rollers' bay, open through to the table. A hole for the front
  // roller's bolt straight through from side to side; for the rear one's a
  // slot, its range of spacings, with marks below it every 2 mm.
  cuts.push(box(D.bay[0], D.side, -1, D.bay[1], W - D.side, H + 1));
  cuts.push(cylY(D.axle.hole / 2, -1, W + 1, D.front, rollerZ));
  const [r0, r1] = D.reach.map((d) => D.front + d);
  cuts.push(own(Manifold.hull([cylY(D.axle.hole / 2, -1, W + 1, r0, rollerZ), cylY(D.axle.hole / 2, -1, W + 1, r1, rollerZ)])));
  const [mw, md, ml] = D.mark;
  for (let d = D.reach[0] + 1; d <= D.reach[1]; d += 2) {
    const x = D.front + d,
      z1 = rollerZ - D.axle.hole / 2 - 1,
      z0 = z1 - (d % 10 === 0 ? ml + 1.5 : ml);
    cuts.push(box(x - mw / 2, -1, z0, x + mw / 2, md, z1), box(x - mw / 2, W - md, z0, x + mw / 2, W + 1, z1));
  }
  // The hollows underneath: either side of a spine round the slot, between
  // the solid front and the bay, with ribs across.
  const spine = sw / 2 + 4.5;
  const ribs = [70, 112];
  const xs = [D.solid, ...ribs.flatMap((x) => [x - D.rib / 2, x + D.rib / 2]), D.bay[0] - D.wall];
  for (let i = 0; i < xs.length; i += 2)
    for (const [y0, y1] of [
      [D.wall, c - spine],
      [c + spine, W - D.wall],
    ])
      cuts.push(box(xs[i], y0, -1, xs[i + 1], y1, H - D.deck));
  // The terminals: an M3 screw down through each braid's end, its nut in a
  // pocket underneath, a groove from there to the front for the wire.
  const T = D.terminal;
  for (const side of [-1, 1]) {
    const y = c + side * (sw / 2 + bw / 2);
    cuts.push(cylZ(T.hole / 2, -1, H + 1, T.at, y, 24));
    cuts.push(cylZ(T.nut / Math.sqrt(3), -1, T.nutDepth, T.at, y, 6));
    cuts.push(box(-1, y - T.wire[0] / 2, -1, T.at, y + T.wire[0] / 2, T.wire[1]));
  }
  s = own(s.subtract(own(Manifold.union(cuts))));
  return s;
}

function roller() {
  const R = D.roller;
  const x0 = (D.width - R.length) / 2;
  let s = cylX(R.r, x0, x0 + R.length, 0, 0);
  const [bd, bl] = R.bearing;
  s = own(s.subtract(own(Manifold.union([cylX(R.bore / 2, x0 - 1, x0 + R.length + 1, 0, 0), cylX(bd / 2, x0 - 1, x0 + bl, 0, 0), cylX(bd / 2, x0 + R.length - bl, x0 + R.length + 1, 0, 0)]))));
  // Along y in the block, at its place.
  return s;
}

// The stopper, its back (where the guide meets it) at x = at, reaching forward:
// the arm, the springy beams, then the fin over the slot ahead of the car.
function stopper() {
  const S = D.stopper,
    H = D.height,
    w = S.width,
    z0 = H - S.deep;
  const a = S.at,
    [bl, gap] = S.beams,
    [bumpL, bumpW] = S.bump,
    [fl, fw, fh] = S.fin;
  const armTo = a - S.arm,
    beamTo = armTo - bl,
    finTo = beamTo - fl;
  // Under the deck, one bar from the fin's front to the back, a slit through
  // its middle where the beams are, a bump on each beam's outside.
  const bar = box(finTo, c - w / 2, z0, a, c + w / 2, H);
  const slit = box(beamTo + 1, c - gap / 2, z0 - 1, armTo - 1, c + gap / 2, H + 1);
  const mid = (beamTo + armTo) / 2;
  const bumps = box(mid - bumpL / 2, c - bumpW / 2, z0 + 1, mid + bumpL / 2, c + bumpW / 2, H - 0.5);
  // The fin: flaring at 45 degrees from the bar's width to its own, then straight up; ridges across its sides.
  const flare = (fw - w) / 2;
  let fin = own(Manifold.hull([box(finTo, c - w / 2, H - 0.01, beamTo, c + w / 2, H), box(finTo, c - fw / 2, H + flare, beamTo, c + fw / 2, H + fh - 1), box(finTo + 1, c - fw / 2 + 1, H + fh - 0.01, beamTo - 1, c + fw / 2 - 1, H + fh)]));
  const [rw, rd, rp] = S.ridge;
  const ridges = [];
  for (let x = finTo + rp; x < beamTo - rp / 2; x += rp) ridges.push(box(x - rw / 2, c - fw / 2 - 1, H + flare + 1, x + rw / 2, c - fw / 2 + rd, H + fh - 2), box(x - rw / 2, c + fw / 2 - rd, H + flare + 1, x + rw / 2, c + fw / 2 + 1, H + fh - 2));
  fin = own(fin.subtract(own(Manifold.union(ridges))));
  // A bevel under the bar's front end, so it finds the slot.
  const lead = own(own(Manifold.cube([3, w + 2, 3]).translate([0, -(w + 2) / 2, 0]).rotate([0, 45, 0])).translate([finTo, c, z0 - 2.1]));
  const under = own(own(Manifold.union([bar, bumps])).subtract(own(Manifold.union([slit, lead]))));
  return own(Manifold.union([under, fin]));
}

// Turned along y (x -> y), on its rod at its place in the bay.

const placed = (s: Solid, x: number) => own(s.rotate([0, 0, 90]).translate([x, 0, rollerZ]));
const b = block();
const r = roller();
const rollers = rollerX.map((x) => placed(r, x));
// Check: one body each, the rollers clear of the block and of each other.
for (const [name, s] of [['block', b], ['roller', r]] as [string, Solid][]) if (s.decompose().length !== 1) throw Error(name + ' is not one body');
for (const s of rollers) {
  const both = own(s.intersect(b));
  if (both.volume() > 1e-6) throw Error('a roller touches the block');
  // And it is in its bay: within the bay's opening, its top the rise over the deck.
  const { min, max } = s.boundingBox();
  if (min[0] < D.bay[0] || max[0] > D.bay[1] || min[1] < D.side || max[1] > D.width - D.side) throw Error('a roller is outside its bay');
  if (Math.abs(max[2] - (D.height + D.rise)) > 1e-3) throw Error('a roller stands at the wrong height: ' + max[2]);
}
// The rollers turn: their ends clear of the bay's sides, with room for the washer.
const gap = (D.width - 2 * D.side - D.roller.length) / 2;
if (gap < 0.5) throw Error('the rollers rub on the sides');
// Slid closest, the rollers clear of each other; furthest, the rear one clear of the bay's end.
if (D.reach[0] < 2 * D.roller.r + 0.8) throw Error('the rollers would touch');
if (D.front + D.reach[1] + D.roller.r > D.bay[1] - 1) throw Error('the rear roller would reach the end of its bay');
if (D.front - D.roller.r < D.bay[0] + 1) throw Error('the front roller would reach the front of its bay');
if (D.length - D.bay[1] < 6) throw Error('too little behind the bay');
// The bolt reaches through the block and its nut, with a thread or two to spare.
const A = D.axle;
if (A.bolt < D.width + A.nut + 1) throw Error('the bolt is too short for the block and its nut');
// Over the bolt's hole, the deck keeps its thickness.
const overBolt = D.height - (rollerZ + A.hole / 2);
if (overBolt < 2) throw Error('too little over the bolt: ' + overBolt);
// The wheel's cradle: a wheel of radius R between the rollers, how high its foot is over the deck.
const foot = (R: number, s = D.roller.centres) => rollerZ + Math.sqrt((R + D.roller.r) ** 2 - (s / 2) ** 2) - R - D.height;
// The spacing at which a wheel of radius R lies level with the deck.
const level = (R: number) => 2 * Math.sqrt((R + D.roller.r) ** 2 - (R + D.height - rollerZ) ** 2);

// Print poses: the block deck down, the rollers on end.
const onBed = (s: Solid, rot: Vec3) => {
  const t = own(s.rotate(rot));
  const { min } = t.boundingBox();
  return own(t.translate([-min[0], -min[1], -min[2]]));
};
const printBlock = onBed(b, [180, 0, 0]);
const printRoller = onBed(r, [0, 90, 0]);
const st = stopper();
if (st.decompose().length !== 1) throw Error('the stopper is not one body');
// In the slot, it sits on the deck: its prongs and back block within the slot's depth, wider than the slot only where they spring.
{
  const both = own(st.intersect(b));
  const S = D.stopper;
  const squeeze = ((S.bump[1] - D.slot[0]) / 2) * S.bump[0] * S.deep * 2;
  if (both.volume() > squeeze + 0.01) throw Error('the stopper is in the block beyond its bumps: ' + both.volume());
  if (both.volume() < 0.1) throw Error('the stopper’s bumps do not press on the slot');
  if (S.width >= D.slot[0]) throw Error('the stopper’s arm must slide in the slot');
  if (S.deep >= D.slot[1]) throw Error('the stopper must not reach the slot’s floor');
}
const printStopper = onBed(st, [0, 0, 0]);
const dir = new URL('./', import.meta.url);
await writeFile(new URL('dyno-block.stl', dir), encodeSTL(printBlock, 'Slot car test block | millimetres'));
await writeFile(new URL('dyno-roller.stl', dir), encodeSTL(printRoller, 'Slot car test block roller (print 2) | millimetres'));
await writeFile(new URL('dyno-stopper.stl', dir), encodeSTL(printStopper, 'Slot car test block slot stopper | millimetres'));

const mesh = (s: Solid) => {
  const m = s.getMesh();
  return { positions: Array.from(m.vertProperties), numProp: m.numProp, indices: Array.from(m.triVerts) };
};
const size = (s: Solid) => {
  const { min, max } = s.boundingBox();
  return max.map((v, i) => +(v - min[i]).toFixed(1));
};
const info = {
  D,
  c,
  rollerZ,
  rollerX,
  slotTo,
  gap,
  overBolt: +overBolt.toFixed(2),
  feet: Object.fromEntries([10, 11.5, 13, 14.5].map((R) => [R, +foot(R).toFixed(2)])),
  // For each wheel: the spacing that sets it level, and how deep it sits at either end of the slot.
  wheels: Object.fromEntries([10, 11.5, 13, 14.5].map((R) => [2 * R, { level: +level(R).toFixed(1), closest: +foot(R, D.reach[0]).toFixed(2), furthest: +foot(R, D.reach[1]).toFixed(2) }])),
  sizes: { block: size(printBlock), roller: size(printRoller), stopper: size(printStopper) },
  volume: { block: +(b.volume() / 1000).toFixed(1), roller: +(r.volume() / 1000).toFixed(1) },
};
await writeFile(new URL('meshes.json', dir), JSON.stringify({ info, block: mesh(b), rollers: rollers.map(mesh), printBlock: mesh(printBlock), printRoller: mesh(printRoller), stopper: mesh(st), printStopper: mesh(printStopper) }));
console.log(JSON.stringify(info, null, 1));
for (const s of temp) s.delete();
