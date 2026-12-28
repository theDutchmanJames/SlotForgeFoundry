// Make it low relief on every standard building of four walls, and what it
// leaves out where there is no room for it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { BUILDING_PRESETS } from '../src/building-presets.ts';
import { validateBuilding, type Building } from '../src/geometry/building.ts';
import { lowRelief } from '../src/geometry/low-relief.ts';

test('every standard building that can be made in low relief is, and what has no room is named', () => {
  let made = 0;
  for (const p of BUILDING_PRESETS) {
    const b = validateBuilding(p.building) as Building & { kind?: string };
    if ((b.kind && (b.kind as string) !== 'garage') || b.lane || b.container !== 'none' || (b.standType && b.standType !== 'none')) continue;
    const { building } = lowRelief(b);
    assert.ok(building.leaveOut.includes('back'), p.id);
    made++;
  }
  assert.ok(made > 50, String(made));
  const of = (id: string) => lowRelief(validateBuilding(BUILDING_PRESETS.find((p) => p.id === id)!.building) as Building).dropped;
  assert.ok(of('abandoned-garage').includes('the damage to the roof'));
  assert.ok(of('school-clock-tower').includes('an add-on that needs more depth'));
});
