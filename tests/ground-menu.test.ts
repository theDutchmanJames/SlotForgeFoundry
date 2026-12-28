// The settings of a ground and of a rock in groups, with a picture for every choice.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { FENCE_CAPS, FENCE_GATES, FENCE_LINES, FENCE_STYLES, FENCE_TOPS } from '../src/geometry/garden-fence.ts';
import { EDGE_FACES, OUTER_EDGES, RIMS } from '../src/geometry/ground-edge.ts';
import { ROCK_FACES } from '../src/geometry/rock-shapes.ts';
import { LEVEL_DEFAULTS, ROCK_DEFAULTS, checkRock } from '../src/geometry/rocks.ts';
import { GROUND_LOOKS } from '../src/ground-looks.ts';
import { GROUND_PICKS, setPictures } from '../src/panel-pictures.ts';
import { GROUND_TABS, groundPanel, newGround, type GroundTab } from '../src/planner-ground.ts';
import { hillTool } from '../src/planner-hills.ts';
import { propTool } from '../src/planner-props.ts';
import { ROCK_LOOKS, ROCK_TABS, rockPanel, type RockTab } from '../src/planner-rocks.ts';

const names = readdirSync(new URL('../src/assets/ground/', import.meta.url)).map((f) => f.replace('.webp', ''));
setPictures(Object.fromEntries(names.map((n) => [n, n + '.webp'])));
const filament = { density: 1.24, infill: 15 }, fields = (html: string) => [...html.matchAll(/data-pl-field="([^"]+)"/g)].map((m) => m[1]);

test('every choice made by eye has its picture, and no picture is left over', () => {
  const lists: Record<string, readonly (readonly [string, string])[]> = { 'g-fence': FENCE_STYLES, 'g-fenceCap': FENCE_CAPS, 'g-fenceTop': FENCE_TOPS, 'g-fenceLine': FENCE_LINES, 'g-fenceGateKind': FENCE_GATES, 'g-outer': OUTER_EDGES, 'g-rim': RIMS, 'g-face': EDGE_FACES, 'r-face': ROCK_FACES };
  assert.deepEqual(Object.keys(GROUND_PICKS).sort(), Object.keys(lists).sort());
  const used = new Set<string>();
  for (const [field, list] of Object.entries(lists)) for (const [value] of list) {
    const art = GROUND_PICKS[field].art!(value);
    assert.ok(art, field + ' ' + value);
    const file = art.match(/src="(.+)\.webp"/)?.[1];
    if (file) used.add(file);
  }
  for (const l of GROUND_LOOKS) used.add('look-' + l.id);
  for (const l of ROCK_LOOKS) used.add('rock-' + l.id);
  assert.deepEqual([...used].sort(), names.sort());
});

test('a ground shows one group at a time, and every setting is in exactly one of them', () => {
  const g = { ...newGround([], 'Infield', { kind: 'inside', at: [0, 0] }), fence: 'picket', fenceGates: 1, kerb: 3 } as Parameters<typeof groundPanel>[0];
  const html = (tab: GroundTab, set = {}) => groundPanel({ ...g, ...set }, undefined, { hill: hillTool(), prop: propTool(), filament, nameOf: () => '' }, null, tab);
  const all = GROUND_TABS.flatMap(([id]) => fields(html(id)));
  assert.equal(new Set(all).size, all.length, 'none twice');
  for (const key of ['g-name', 'g-texture', 'g-kerb', 'g-levelWithRoad', 'g-outer', 'g-fence', 'g-fenceGates', 'g-fencePeg', 'g-plugs', 'g-gap', 'g-maxPiece', 'g-hollow', 'g-aroundBuildings']) assert.ok(all.includes(key), key);
  for (const [id] of GROUND_TABS) {
    assert.match(html(id), new RegExp('data-pl="ground-tab-' + id + '" aria-pressed="true"'));
    assert.equal(html(id).match(/aria-pressed="true"[^>]*><svg|data-pl="ground-tab-[a-z]+" aria-pressed="true"/g)!.length, 1);
    assert.match(html(id), /data-pl="remove"/);
    assert.doesNotMatch(html(id), /NaN|undefined/);
  }
  assert.deepEqual(fields(html('fence', { fence: 'none' })), ['g-fence'], 'no fence, nothing to set');
});

test('a rock keeps its levels on top of every group', () => {
  const r = checkRock({ ...ROCK_DEFAULTS, id: 'r-1', name: 'Rock', levels: [{ ...LEVEL_DEFAULTS, points: [[0, 0], [90, 0], [90, 60], [0, 60]] }] });
  const all = ROCK_TABS.flatMap(([id]) => fields(rockPanel(r, 0, undefined, filament, id as RockTab)));
  assert.equal(new Set(all).size, all.length);
  for (const key of ['r-name', 'r-face', 'r-stone', 'r-scale', 'r-height', 'r-steep', 'r-flat', 'r-grass', 'r-gap', 'r-maxPiece']) assert.ok(all.includes(key), key);
  for (const [id] of ROCK_TABS) assert.match(rockPanel(r, 0, undefined, filament, id as RockTab), /class="pl-levels[\s\S]*data-pl="remove"/);
});
