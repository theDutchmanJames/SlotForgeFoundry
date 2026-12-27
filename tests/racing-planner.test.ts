// The racing buildings in the Track Planner: a layout with them opens again, and the ground each takes on the plan holds all of it that stands on the table.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { buildGarage, validateBuilding, type KitPart } from '../src/geometry/building.ts';
import { ENDURANCE_IDS } from '../src/building-presets-endurance.ts';
import { RACING_LIFE_PRESETS } from '../src/building-presets-racing-life.ts';
import { BUILDING_PRESETS } from '../src/building-presets.ts';
import { baseParts, layoutBuilding, validateBuildings } from '../src/planner-buildings.ts';
import { SCALES, atScale } from './industry-checks.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 5 };

for (const id of [...ENDURANCE_IDS, ...RACING_LIFE_PRESETS.map((p) => p.id)])
  test(id + ' in the Track Planner', () => {
    const preset = BUILDING_PRESETS.find((p) => p.id === id)!;
    for (const scale of SCALES) {
      const building = atScale(validateBuilding(preset.building as never) as never, scale) as never;
      const entry = JSON.parse(JSON.stringify(layoutBuilding({ name: preset.name, building }, { x: 0, y: 0, a: 0 }, 'b-1')));
      validateBuildings([entry]);
      const plan = baseParts(entry).flat(), parts = buildGarage(wasm, building, PLATE) as KitPart[];
      try {
        // The lowest 3 mm: what stands on the table, without what reaches out above it.
        const low = Math.min(...parts.map((p) => p.solid.boundingBox().min[2])), feet = parts.map((p) => p.solid.trimByPlane([0, 0, -1], -(low + 3)));
        const boxes = feet.filter((f) => !f.isEmpty()).map((f) => f.boundingBox());
        feet.forEach((f) => f.delete());
        // The plan puts the middle of a building in its place: compare the sizes.
        for (const a of [0, 1] as const) {
          const real = Math.max(...boxes.map((b) => b.max[a])) - Math.min(...boxes.map((b) => b.min[a])), drawn = Math.max(...plan.map((p) => p[a])) - Math.min(...plan.map((p) => p[a]));
          assert.ok(drawn > real - 1.5, `1:${scale}: ${drawn.toFixed(1)} mm on the plan, ${real.toFixed(1)} mm on the table`);
        }
      } finally { parts.forEach((p) => p.solid.delete()); }
    }
  });
