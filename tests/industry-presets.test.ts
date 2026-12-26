// The standard buildings of the group Industry with a dock, pipes or a conveyor:
// each part sound, and in its own colours.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { DOCK_COLOURS, DOCK_PRESETS } from '../src/building-presets-docks.ts';
import { FRAME_MATERIALS, partColours } from '../src/building-colours.ts';
import { PRESET_GROUPS, presetColours } from '../src/building-presets.ts';
import { jointMarks } from '../src/geometry/building-texture.ts';
import { buildGarage, buildingLayout, validateBuilding, type KitPart } from '../src/geometry/building.ts';
import { checkKit as printCheck } from '../src/geometry/kit-check.ts';
import { checkKit } from './print-checks.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 5 };
const sound = (b: object, label: string, only = /./, look: (parts: KitPart[]) => void = () => {}) => {
  const all = buildGarage(wasm, b, PLATE) as KitPart[];
  try {
    const parts = all.filter((p) => only.test(p.id));
    checkKit(parts, PLATE, label + ': ');
    assert.deepEqual(printCheck(all).filter((p) => p.hits || (only.test(p.id) && (p.thin || (p.air && p.air.area > 3)))), [], label);
    look(all);
  } finally {
    for (const p of all) p.solid.delete();
  }
};
test('the standard buildings of Industry are sound, in their own colours', () => {
  const group = PRESET_GROUPS.find(([name]) => name === 'Industry')![1];
  for (const p of DOCK_PRESETS) assert.ok(group.includes(p.id), p.id);
  for (const p of DOCK_PRESETS) {
    assert.ok(DOCK_COLOURS[p.id], p.id + ' has colours');
    sound(p.building, p.id, p.building.kind ? /./ : /^extra/, (parts) => {
      assert.deepEqual(buildingLayout(validateBuilding(p.building)).parts.map((q: { id: string }) => q.id).filter((id: string) => /^extra/.test(id) || p.building.kind), parts.filter((q) => /^extra/.test(q.id) || p.building.kind).map((q) => q.id));
      const shown = partColours(presetColours(p.id), parts.map((q) => ({ id: q.id, name: q.name, role: q.role, joints: jointMarks(q.solid.getMesh()) })) as never);
      if (p.id === 'coal-conveyor') assert.equal(shown.get('hopperload')!.face, FRAME_MATERIALS.iron.face);
    });
  }
});
