// Lifts the roof or a floor of a building straight up through whatever stays.
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { buildGarage, type KitPart } from '../src/geometry/building.ts';

const wasm = await Module();
wasm.setup();
/** What comes up with the roof (n: 0), or with the floor of storey n: by its id. Whatever else there is stays. */
function goesUp(id: string, n: number) {
  if (/^(roof|chimney|dormer|gutter|sign|light)/.test(id)) return true;
  if (/^extra-\d+-(unit|shape|board|kerb|sides|lantern|slab-roof|bars|frame-)/.test(id)) return true;
  const storey = Number(/^(?:floor|front|back|left|right|sash|frame|brace|railing|counter|flap|awning|leaf)(\d)/.exec(id)?.[1] ?? 1);
  return !!n && storey >= n;
}
/** Lifts them straight up, step by step, through whatever stays. */
export function comesUp(b: object, n: number, label: string, up = goesUp) {
  const parts = buildGarage(wasm, b) as KitPart[];
  try {
    const moving = parts.filter((p) => up(p.id, n)), rest = parts.filter((p) => !up(p.id, n));
    assert.ok(moving.length && rest.length, label);
    for (const by of [0.4, 1.5, 3.5, 8, 20, 45, 90])
      for (const m of moving) {
        const s = m.solid.translate([0, 0, by]);
        for (const q of rest) { const both = s.intersect(q.solid), v = both.volume(); both.delete(); assert.ok(v < 0.01, label + ': ' + m.name + ' catches on ' + q.name + ' ' + by + ' mm up, ' + v.toFixed(2)); }
        s.delete();
      }
  } finally {
    for (const p of parts) p.solid.delete();
  }
}
