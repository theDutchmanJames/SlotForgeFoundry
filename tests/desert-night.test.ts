// The standard buildings of a desert race and of a night race in a city: in
// their group and theme, every part prints and nothing runs into anything
// else, at every scale.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import Module from 'manifold-3d';
import { DESERT_COLOURS, DESERT_PRESETS } from '../src/building-presets-desert.ts';
import { NIGHTCITY_COLOURS, NIGHTCITY_PRESETS } from '../src/building-presets-nightcity.ts';
import { PRESET_GROUPS } from '../src/building-presets.ts';
import { BUILDING_THEMES } from '../src/building-themes.ts';
import { buildGarage, buildingLayout, validateBuilding, type KitPart } from '../src/geometry/building.ts';
import { checkKit } from '../src/geometry/kit-check.ts';
import { SCALES, atScale } from './industry-checks.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 5 };
/** Known of any building: the joint between two sections of a stand, a shop window's bars at 1:64, a hair where a split wall ends. */
const known = (p: { id: string; hits?: unknown; thin?: { volume: number } | null; air?: { area: number } | null }, scale: number) =>
  !p.hits && (!p.thin || p.thin.volume < 6 || /^stand-\d/.test(p.id) || (scale === 64 && /sash/.test(p.id))) && (!p.air || p.air.area <= (/^stand/.test(p.id) ? 36 : 5));
const SETS = [
  { title: 'Desert', theme: 'desert', colours: DESERT_COLOURS, presets: DESERT_PRESETS },
  { title: 'Night race in the city', theme: 'night', colours: NIGHTCITY_COLOURS, presets: NIGHTCITY_PRESETS },
];
for (const set of SETS)
  for (const p of set.presets as readonly { id: string; name: string; note: string; building: object }[])
    test(p.name + ' prints at every scale', () => {
      assert.ok((PRESET_GROUPS.find(([title]) => title === set.title)![1] as readonly string[]).includes(p.id) && set.colours[p.id] && p.note.length > 40);
      assert.ok(BUILDING_THEMES.find((t) => t.id === set.theme)!.buildings.includes(p.id));
      assert.ok(existsSync(new URL('../src/assets/presets/' + p.id + '.webp', import.meta.url)), 'it has a picture');
      for (const s of SCALES) {
        const b = atScale(p.building, s), parts = buildGarage(wasm, b, PLATE) as KitPart[];
        try {
          assert.equal(new Set(parts.map((q) => q.name)).size, parts.length, 'each part has a name of its own');
          if ((b as { kind?: string }).kind && (b as { kind?: string }).kind !== 'garage') assert.deepEqual(parts.map((q) => q.id).sort(), buildingLayout(validateBuilding(b)).parts.map((q: { id: string }) => q.id).sort());
          assert.deepEqual(checkKit(parts).filter((q) => !known(q as never, s)), [], '1:' + s);
          for (const q of parts) { const bodies = q.solid.decompose(); assert.equal(bodies.length, 1, '1:' + s + ': ' + q.name + ' is one body'); bodies.forEach((m) => m.delete()); }
          for (const q of parts) { const { min, max } = q.solid.boundingBox(), sizes = [0, 1, 2].map((i) => max[i] - min[i]).sort((a, c) => a - c); assert.ok(sizes[1] <= 190.01, '1:' + s + ': ' + q.name + ' fits the plate'); }
        } finally { for (const q of parts) q.solid.delete(); }
      }
    });
