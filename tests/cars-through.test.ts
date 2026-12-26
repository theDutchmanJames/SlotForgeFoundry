// Whether the cars get through the passage of a building over the track, as the Track Planner says.
import assert from 'node:assert/strict';
import test from 'node:test';
import { BUILDING_PRESETS } from '../src/building-presets.ts';
import { validateBuilding } from '../src/geometry/building.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { carRoom, carsThrough } from '../src/planner-buildings.ts';

type Any = any;
const house = validateBuilding(BUILDING_PRESETS.find((p) => p.id === 'clubhouse-over-track')!.building) as Any;
const passage = (b: Any) => b.extras.find((e: Any) => e.type === 'passage');
const over = (b: Any, more: object) => validateBuilding({ ...b, extras: b.extras.map((e: Any) => (e.type === 'passage' ? { ...e, ...more } : e)) }) as Any;
/** The building over the middle of the plan, its passage along y at x = 0. */
const placed = (building: Any, a = 0) => ({ id: 'b', name: 'b', building, pose: { x: (building.width / 2 - passage(building).at) * Math.cos(a), y: (building.width / 2 - passage(building).at) * Math.sin(a), a } }) as Any;
const lanes = (...at: number[]) => at.map((x) => [[x, -400], [x, 400]]);

test('the room beside the outside slot and over the car', () => {
  const p = passage(house), t = carsThrough(placed(house), lanes(-50, 50), 8)!;
  assert.ok(Math.abs(t.beside - (p.width / 2 - 50)) < 0.01);
  assert.equal(t.width, 100 + 2 * 36);
  // Nearer the wall there is less of it, and an arch is lower there.
  const near = carsThrough(placed(house), lanes(-50, p.width / 2 - 20), 8)!;
  assert.ok(Math.abs(near.beside - 20) < 0.01 && near.over < t.over);
  // The other way round, and no slot at all.
  assert.ok(Math.abs(carsThrough(placed(house, Math.PI), lanes(-50, 50), 8)!.beside - t.beside) < 0.01);
  assert.equal(carsThrough(placed(house), lanes(600), 8), null);
});
test('off the middle it says to put the road there, and only a narrow passage is to be wider', () => {
  const w = passage(house).width;
  assert.equal(carsThrough(placed(house), lanes(w / 2 - 10), 8)!.centred, true);
  assert.equal(carsThrough(placed(house), lanes(-(w / 2 - 10), w / 2 - 10), 8)!.centred, false);
});
test('the height it names is enough, and a millimetre less is not', () => {
  const low = over(house, { height: 44, top: 'segment' }), road = 14, t = carsThrough(placed(low), lanes(-50, 50), road)!;
  assert.ok(t.over < 50);
  assert.ok(carsThrough(placed(over(low, { height: t.height })), lanes(-50, 50), road)!.over >= 50 - 0.05);
  assert.ok(carsThrough(placed(over(low, { height: t.height - 1 })), lanes(-50, 50), road)!.over < 50);
});
test('a smaller car needs less room', () => {
  const b = scaleBuilding(house, 64);
  assert.deepEqual(carRoom(b), { scale: 64, over: 25, beside: 18, half: 15 });
  assert.equal(carsThrough(placed(b), lanes(-25, 25), 5)!.width, 50 + 36);
});
