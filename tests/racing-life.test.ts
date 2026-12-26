// The standard buildings of the oval, the speedway and the club meeting: in
// their group and themes, every part prints and nothing runs into anything
// else, at every scale.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import Module from 'manifold-3d';
import { RACING_LIFE_COLOURS, RACING_LIFE_IDS, RACING_LIFE_PRESETS } from '../src/building-presets-racing-life.ts';
import { buildingPaint } from '../src/building-colours.ts';
import { PRESET_GROUPS, presetColours } from '../src/building-presets.ts';
import { HEADINGS } from '../src/building-find.ts';
import { BUILDING_THEMES } from '../src/building-themes.ts';
import { buildGarage, buildingLayout, validateBuilding, type KitPart } from '../src/geometry/building.ts';
import { checkKit } from '../src/geometry/kit-check.ts';
import { SCALES, atScale } from './industry-checks.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 5 };
/** Known of any building: the joint between two sections of a stand, the bars of a window at the small scales, a hair where a split wall or a groove ends. */
const known = (p: { id: string; hits?: unknown; thin?: { volume: number } | null; air?: { area: number } | null }, scale: number) =>
  !p.hits && (!p.thin || p.thin.volume < 6 || /^stand-\d/.test(p.id) || (scale === 64 && /sash/.test(p.id))) && (!p.air || p.air.area <= (/^stand/.test(p.id) ? 36 : 5));

for (const p of RACING_LIFE_PRESETS)
  test(p.name + ' prints at every scale', () => {
    const group = PRESET_GROUPS.find(([title]) => title === 'Ovals, drag strips and club racing')![1] as readonly string[];
    assert.ok(group.includes(p.id) && RACING_LIFE_COLOURS[p.id] && RACING_LIFE_IDS.includes(p.id) && p.note.length > 40);
    assert.ok(BUILDING_THEMES.some((t) => ['oval', 'speedway', 'club'].includes(t.id) && t.buildings.includes(p.id)));
    assert.ok(existsSync(new URL('../src/assets/presets/' + p.id + '.webp', import.meta.url)), 'it has a picture');
    for (const s of SCALES) {
      const b = atScale(p.building, s), parts = buildGarage(wasm, b, PLATE) as KitPart[];
      try {
        assert.equal(new Set(parts.map((q) => q.name)).size, parts.length, 'each part has a name of its own');
        if (!/^(garage|freewall)$/.test((b as { kind?: string }).kind ?? 'garage')) assert.deepEqual(parts.map((q) => q.id).sort(), buildingLayout(validateBuilding(b)).parts.map((q: { id: string }) => q.id).sort());
        assert.deepEqual(checkKit(parts).filter((q) => !known(q as never, s)), [], '1:' + s);
        for (const q of parts) { const { min, max } = q.solid.boundingBox(), sizes = [0, 1, 2].map((i) => max[i] - min[i]).sort((a, c) => a - c); assert.ok(sizes[1] <= 190.01, '1:' + s + ': ' + q.name + ' fits the plate'); }
      } finally { for (const q of parts) q.solid.delete(); }
    }
  });
test('every group of standard buildings is under a heading of Browse buildings, or its buildings would not show', () => {
  const shown = HEADINGS.flatMap(([, groups]) => groups);
  assert.deepEqual(PRESET_GROUPS.map(([title]) => title as string).filter((t) => !shown.includes(t)), []);
});
test('a part without an id is painted as before, and the lights of a drag strip have red lamps in a dark board', () => {
  const paint = buildingPaint(presetColours('dragstrip-start') as never, []);
  assert.doesNotThrow(() => paint({ role: 'wall' } as never));
  const tree = paint({ id: 'strip-tree', role: 'wall' } as never) as { trim: number; door: number };
  assert.equal(tree.trim, 0xc4281e); assert.ok(tree.door < 0x404040);
});
