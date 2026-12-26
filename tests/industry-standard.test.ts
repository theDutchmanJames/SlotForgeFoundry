// The standard kits of a works yard are sound, and a name board can be read.
import assert from 'node:assert/strict';
import test from 'node:test';
import { partColours } from '../src/building-colours.ts';
import { INDUSTRY_PRESETS } from '../src/building-presets-industry.ts';
import { presetColours } from '../src/building-presets.ts';
import { jointMarks } from '../src/geometry/building-texture.ts';
import { sound } from './industry-checks.ts';

test('the standard kits of industry are sound', () => {
  for (const p of INDUSTRY_PRESETS) if ('kind' in p.building && p.building.kind !== 'factorychimney') sound(p.building, p.id);
});
test('the name on a tank that lies down shows in another colour than its board', () => {
  sound({ kind: 'storagetank', shape: 'lying', stair: 'plain', text: 'FUEL' }, 'name board', /./, (parts) => {
    const { id, name, role, solid } = parts.find((p) => p.id.startsWith('board'))!;
    const shown = partColours(presetColours('tanks-lying'), [{ id, name, role, joints: jointMarks(solid.getMesh()) }] as never).get(id)!;
    assert.ok(shown.trim && shown.trim.face !== shown.face);
  });
});
