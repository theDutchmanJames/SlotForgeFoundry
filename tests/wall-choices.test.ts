// What a kind's walls, roof and railings are made of can be chosen wherever
// they have a look of their own: every choice is sound and shows.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import Module from 'manifold-3d';
import { BUILDING_PRESETS } from '../src/building-presets.ts';
import { buildGarage, printSize, validateBuilding, type KitPart } from '../src/geometry/building.ts';
import { ROOF_TEXTURES, WALL_TEXTURES } from '../src/geometry/building-texture.ts';
import { checkKit } from '../src/geometry/kit-check.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { RAILING_STYLES } from '../src/geometry/railing-panel.ts';
import { RALLY_KINDS } from '../src/geometry/rally-kinds.ts';
import { STONE_WALLS } from '../src/geometry/stone-wall.ts';
import { sound } from './plain-kinds.ts';

const ONLY = process.env.ONLY_SCALE;
const wasm = await Module();
wasm.setup();
type Choice = [key: string, choices: readonly (readonly string[])[], own: string, rest?: object];
const CHOICES: Record<string, Choice[]> = {
  openpits: [['walls', WALL_TEXTURES, 'planks']],
  pitwall: [['fenceStyle', RAILING_STYLES, 'mesh'], ['railing', RAILING_STYLES, 'bars']],
  carshelter: [['walls', WALL_TEXTURES, 'planks'], ['roof', ROOF_TEXTURES, 'seam']],
  hangar: [['walls', WALL_TEXTURES, 'boards']],
  roundtower: [['walls', WALL_TEXTURES, 'plain']],
  trackbridge: [['piers', WALL_TEXTURES, 'brick'], ['sides', WALL_TEXTURES, 'boards', { style: 'covered' }]],
  floodtower: [['railing', RAILING_STYLES, 'bars']],
  archhouse: [['base', WALL_TEXTURES, 'stone'], ['walls', WALL_TEXTURES, 'plain']],
  tunnelportal: [['walls', WALL_TEXTURES, 'stone']],
  huntingtower: [['walls', WALL_TEXTURES, 'planks'], ['roof', ROOF_TEXTURES, 'plain']],
  levelcrossing: [['walls', WALL_TEXTURES, 'brick'], ['roof', ROOF_TEXTURES, 'plain']],
  stonewall: [['walls', STONE_WALLS, 'stone']],
};
/** What a kit is like: how much plastic and surface, and each part's bodies, size and what it prints over air. */
function measure(b: object) {
  const parts = buildGarage(wasm, validateBuilding(b) as never) as KitPart[];
  try {
    const check = checkKit(parts);
    return {
      volume: parts.reduce((v, p) => v + p.solid.volume(), 0), area: parts.reduce((v, p) => v + p.solid.surfaceArea(), 0),
      parts: parts.map((p) => { const bodies = p.solid.decompose(), c = check.find((q) => q.id === p.id); bodies.forEach((q) => q.delete()); return { id: p.id, bodies: bodies.length, size: printSize(p), air: c?.air?.area ?? 0, hits: Boolean(c?.hits) }; }),
    };
  } finally { parts.forEach((p) => p.solid.delete()); }
}
/** No worse to print than its own look: as many bodies, as large, nothing more over air than the ledge of a joint, running into nothing new. */
function asGood(got: ReturnType<typeof measure>, own: ReturnType<typeof measure>, label: string) {
  assert.deepEqual(got.parts.map((p) => p.id), own.parts.map((p) => p.id), label);
  got.parts.forEach((p, i) => {
    const o = own.parts[i];
    assert.equal(p.bodies, o.bodies, label + ' ' + p.id + ' in pieces');
    p.size.forEach((v, j) => assert.ok(v <= o.size[j] + 0.8, label + ' ' + p.id + ' larger: ' + p.size + ' was ' + o.size));
    assert.ok(p.air <= o.air + 3, label + ' ' + p.id + ' over air ' + p.air + ' was ' + o.air);
    assert.ok(o.hits || !p.hits, label + ' ' + p.id + ' runs into another part');
  });
}
for (const [kind, choices] of Object.entries(CHOICES))
  for (const [key, list, own, rest] of choices)
    test(kind + ': every choice of ' + key + ' is sound and shows', () => {
      const b = validateBuilding({ kind, ...rest }) as unknown as Record<string, unknown>;
      assert.equal(b[key], own, 'as it was before there was a choice');
      for (const [n, scale] of ([32, 24, 43, 64] as const).entries()) {
        if (ONLY && +ONLY !== scale) continue;
        const at = (id: string) => measure(scaleBuilding({ ...b, [key]: id } as never, scale)), was = at(own);
        for (const [i, [id]] of list.entries()) {
          // As drawn, and at one other scale in turn; ONLY_SCALE=43 takes them all at that scale.
          if (id === own || (n && i % 3 !== n - 1 && !ONLY)) continue;
          const got = at(id), label = kind + ' ' + key + ' ' + id + ' 1:' + scale;
          asGood(got, was, label);
          assert.ok(Math.abs(got.volume - was.volume) + Math.abs(got.area - was.area) > 1, label + ' looks like ' + own);
        }
      }
      assert.throws(() => validateBuilding({ kind, [key]: 'cheese' }), /from the list/);
      // Offered on its card.
      assert.ok(RALLY_KINDS[kind as keyof typeof RALLY_KINDS].fields.some((f) => f[0] === key), key + ' has a field');
    });
test('the hangar’s curved roof can be smooth', () => {
  sound({ kind: 'hangar', ribs: false }, 'smooth hangar');
  assert.ok(measure({ kind: 'hangar', ribs: false }).volume > measure({ kind: 'hangar' }).volume);
});
test('a card for more than one kind names real kinds, so that it can show', () => {
  const kinds = new Set(BUILDING_PRESETS.map((p) => (p.building as { kind?: string }).kind ?? 'garage'));
  const page = readFileSync(new URL('../src/buildings-page.ts', import.meta.url), 'utf8');
  const named = [...page.matchAll(/data-bd-(?:kinds|detail-for)="([^"$]+)"/g)].flatMap((m) => m[1].split(' '));
  assert.ok(named.length > 5);
  for (const k of named) assert.ok(kinds.has(k), k + ' is not a kind of building');
});
