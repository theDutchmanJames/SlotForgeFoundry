// Conveyor bridges of every kind at 1:24 and 1:32: every part one body that prints
// without supports, fits the plate and runs into nothing. Smaller: conveyor-small.test.ts; the rest: conveyor.test.ts.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { buildGarage, validateBuilding, type KitPart } from '../src/geometry/building.ts';
import { checkKit as printCheck } from '../src/geometry/kit-check.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { checkKit } from './print-checks.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 5 };
const conveyor = (more: object = {}) => ({ kind: 'conveyor', ...more });
const sound = (b: object, label: string) => {
  const all = buildGarage(wasm, b, PLATE) as KitPart[];
  try {
    checkKit(all, PLATE, label + ': ');
    assert.deepEqual(printCheck(all).filter((p) => p.hits || p.thin || (p.air && p.air.area > 3)), [], label);
  } finally {
    for (const p of all) p.solid.delete();
  }
};
const KITS: Record<string, object> = {
  'coal in a gallery': {}, 'gravel under hoods': { cover: 'hoods', load: 'gravel', text: 'QUARRY', girders: 'beam', trestles: 'beam' },
  'level and open': { cover: 'open', load: 'sand', foot: 'open', head: 'open', low: 60, high: 60, length: 240, trestleCount: 2, walkway: false, text: 'SAND' },
  'long, a name on it, rusty': { text: 'GRAVEL WORKS', walkway: false, load: 'none', wear: 60, length: 480, trestleCount: 5, trestles: 'k' }, 'large': { length: 480, low: 62, high: 125, width: 44, railing: 'mesh', trestles: 'diamond', head: 'open' },
};
for (const scale of [24, 32] as const) test('conveyors of every kind at 1:' + scale, () => { for (const [label, more] of Object.entries(KITS)) sound(scale === 32 ? conveyor(more) : scaleBuilding(validateBuilding(conveyor(more)), scale), label + ' 1:' + scale); });
