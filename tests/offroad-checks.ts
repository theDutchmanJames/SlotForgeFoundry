import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { OFFROAD_TYPES, isHill, offroadStart } from '../src/geometry/offroad.ts';
import { roadHoleDepth } from '../src/geometry/offroad-pins.ts';
import { SolidWorkshop } from '../src/geometry/solids.ts';
import { buildTrack, defaultTrack, type TrackParams, type TrackResult } from '../src/track.ts';
import type { Manifold } from '../src/types.ts';

// What every off-road piece must be, for the tests of its parts.

export const wasm = await Module();
wasm.setup();
export const types = Object.entries(OFFROAD_TYPES).flatMap(([k, list]) => list.map(([t]) => [k, t] as const)).filter(([k, t]) => k !== 'none' && k !== 'mix' && !isHill(offroadStart(k, t)));
export const STRAIGHT = { kind: 'straight', length: 200 }, CORNER = { kind: 'curve', radius: 220, angle: 45 };
export const piece = (more: object): TrackParams => ({ ...defaultTrack(), ...STRAIGHT, ...more });
export const surface = (kind: string, type: string, more: object = {}) => piece({ ...offroadStart(kind, type), ...more });

/** Builds a piece, hands it to `look` and cleans up. */
export function built(p: TrackParams, look: (parts: TrackResult[], work: SolidWorkshop) => void) {
  const work = new SolidWorkshop(wasm);
  try {
    const parts = buildTrack(wasm, p);
    for (const part of parts) work.own(part.solid);
    look(parts, work);
  } finally { work.close(); }
}
export const pick = (parts: TrackResult[], start: string) => parts.filter((q) => q.id.startsWith(start));
/** The holes in a flat face: hollows of their own, that open nowhere else. */
export function sockets(work: SolidWorkshop, solid: Manifold, low: number, high: number, face: number) {
  const plan = work.own(solid.project()), hollow = work.own(work.prism(plan, low, high).subtract(solid));
  return hollow.decompose().map((x) => work.own(x)).filter((x) => {
    const { min, max } = x.boundingBox();
    return Math.abs((face > 0 ? max : min)[2] - (face > 0 ? high : low)) < 1e-3 && max[0] - min[0] < 6 && max[1] - min[1] < 6 && x.volume() > 3;
  });
}
export function check(p: TrackParams, name: string) {
  built(p, (parts, work) => {
    const roads = parts.filter((q) => q.role === 'road'), off = parts.filter((q) => q.role === 'offroad'), pads = pick(off, 'offroad-pad'), banks = pick(off, 'offroad-bank');
    assert.ok(pads.length >= (p.segments ?? 1), name);
    assert.equal(new Set(parts.map((q) => q.id)).size, parts.length);
    for (const q of parts) { assert.equal(q.solid.status(), 'NoError', name + q.id); assert.ok(q.solid.volume() > 0); }
    for (const q of [...pads, ...banks]) {
      assert.equal(q.solid.decompose().map((x) => work.own(x)).length, 1, `${name}: ${q.id} is one solid`);
      assert.equal(q.solid.genus(), 0, `${name}: nothing goes through ${q.id}`);
      for (const road of roads) assert.ok(work.and(road.solid, q.solid).volume() < 1e-2, `${name}: ${q.id} overlaps ${road.id}`);
    }
    for (let i = 0; i < pads.length; i++) for (const q of [...pads.slice(i + 1), ...banks]) assert.ok(work.and(pads[i].solid, q.solid).volume() < 1e-3, `${name}: ${pads[i].id} overlaps ${q.id}`);
    for (const q of pads) assert.ok(Math.abs(q.solid.boundingBox().min[2] - p.height) < 1e-4);
    for (const q of banks) assert.ok(Math.abs(q.solid.boundingBox().min[2]) < 1e-6);
    for (const q of off.filter((x) => x.quantity)) for (const other of parts) if (other !== q) assert.ok(work.and(q.solid, other.solid).volume() < 1e-6, `${name}: ${q.id} lies in ${other.id}`);
    // Every pin has its own closed hole in the road, and one in its pad with enough above it.
    const wanted = pads.reduce((sum, q) => sum + (q.pins ?? 0), 0), pin = parts.find((q) => q.id === 'offroad-pin');
    const holes = roads.flatMap((road) => sockets(work, road.solid, 0, p.height, 1)), depth = roadHoleDepth(p);
    assert.equal(holes.length, wanted, name + ': holes in the road');
    for (const x of holes) assert.ok(Math.abs(x.boundingBox().min[2] - (p.height - depth)) < 1e-3);
    assert.equal(pin?.quantity ?? 0, wanted && wanted + 2, name);
    if (!pin) return;
    const box = pin.solid.boundingBox(), long = box.max[0] - box.min[0];
    for (const pad of pads) {
      assert.equal(pad.note === undefined, (pad.pins ?? 0) > 1);
      if (!pad.pins) continue;
      const own = sockets(work, pad.solid, p.height, p.height + 0.79, -1);
      assert.equal(own.length, pad.pins, `${name}: holes in ${pad.id}`);
      for (const x of own) {
        const { min, max } = x.boundingBox(), mid = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2] as const;
        // Straight up from the hole: first air as deep as it is, then pad for at least 0.75 mm.
        const probe = work.own(wasm.Manifold.cylinder(30, 0.9).translate([mid[0], mid[1], p.height]));
        const solid = work.and(probe, pad.solid), at = solid.boundingBox();
        assert.ok(at.min[2] - p.height >= 1.2 - 1e-3 && long <= depth + at.min[2] - p.height, `${name}: the pin is no longer than its holes`);
        const roof = work.own(wasm.Manifold.cylinder(0.75, 0.9).translate([mid[0], mid[1], at.min[2] + 0.001]));
        assert.ok(work.and(roof, pad.solid).volume() > roof.volume() * 0.999, `${name}: enough above the hole of ${pad.id}`);
      }
    }
  });
}
