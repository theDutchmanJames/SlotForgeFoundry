// Rooms for devices and cars and roofs that lift off, together with a building
// cut to half its depth or standing over the track.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { BUILDING_PRESETS } from '../src/building-presets.ts';
import { ROOM_IDS } from '../src/building-presets-rooms.ts';
import { cutToDepth } from '../src/half-depth.ts';
import { buildGarage, validateBuilding, type Building, type KitPart } from '../src/geometry/building.ts';
import { sound } from './industry-checks.ts';
import { comesUp } from './lift-checks.ts';

const wasm = await Module();
wasm.setup();
const preset = (id: string) => validateBuilding(BUILDING_PRESETS.find((p) => p.id === id)!.building) as Building;
/** Every part one body, also of a building too large for the plate in one go. */
function whole(b: object, label: string) {
  for (const p of buildGarage(wasm, b) as KitPart[]) { const bodies = p.solid.decompose(), n = bodies.filter((q) => q.volume() > 0.05).length; for (const q of bodies) q.delete(); p.solid.delete(); assert.equal(n, 1, label + ': ' + p.name + ' is in ' + n + ' pieces'); }
}
const HOUSE = { door: 'none', width: 130, depth: 100, height: 60, roof: 'flat', openings: [] };
const LIFT = { roof: true, floors: false, play: 0.3, ties: 2 };

test('a building with room for a device or cars is cut to half its depth on each side, or says why not', () => {
  let made = 0;
  for (const id of ROOM_IDS) for (const side of ['back', 'left', 'right'] as const) for (const back of ['open', 'holes'] as const) {
    const label = id + ' cut at the ' + side + ', ' + back, from = preset(id);
    let cut;
    try { cut = cutToDepth(from, { side, deep: Math.round((side === 'back' ? from.depth : from.width) * 0.6), back }); }
    catch (e) { console.log(label + ': ' + (e as Error).message); assert.ok((e as Error).message.length > 20); continue; }
    made++;
    whole(cut.building, label);
    if (cut.building.lift?.roof) comesUp(cut.building, 0, label);
  }
  assert.ok(made >= 15, String(made));
});
test('a cable exit in the floor and air slots in the roof stand on no wall, so a flat side does not refuse them', () => {
  const extras = [{ type: 'cable', kind: 'floor', wall: 'back', at: 60, x: 60, y: 50, cableWide: 10, cableHigh: 6 }, { type: 'vents', in: 'roof', wall: 'back', x: 65, y: 50, columns: 3, rows: 1 }];
  sound({ ...HOUSE, extras, backdrop: { side: 'back', holes: false }, lift: LIFT }, 'against a backdrop');
  assert.throws(() => validateBuilding({ ...HOUSE, extras: [{ ...extras[0], kind: 'notch' }], backdrop: { side: 'back', holes: false } }), /backdrop/);
});
test('a cable goes down through the floor and the locating plate under it, and the roof comes off over the track as well', () => {
  const over = { ...HOUSE, width: 210, baseHeight: 10, lift: LIFT, extras: [{ type: 'passage', way: 'front', at: 125, width: 90, height: 45, top: 'square', track: 'yes', seat: 'plates', grip: 'notches' }, { type: 'cable', kind: 'floor', wall: 'back', at: 40, x: 40, y: 50, cableWide: 10, cableHigh: 6 }] };
  const b = validateBuilding(over);
  whole(b, 'over the track');
  comesUp(b, 0, 'over the track');
  const parts = buildGarage(wasm, b) as KitPart[], plates = parts.filter((p) => /-plate-/.test(p.id)), rod = wasm.Manifold.cylinder(40, 4.9, 4.9, 32).translate([40, 50, -10]);
  try {
    assert.ok(plates.length >= 2);
    for (const p of parts.filter((q) => /-plate-|^base/.test(q.id))) { const x = p.solid.intersect(rod), v = x.volume(); x.delete(); assert.ok(v < 0.01, p.name + ' is in the way of the cable, ' + v.toFixed(1)); }
  } finally { rod.delete(); for (const p of parts) p.solid.delete(); }
});
