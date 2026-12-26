// What the tests of the works yard share: a building built, its parts held to
// the printer, and its measures as one text.
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import { buildGarage, buildingLayout, validateBuilding, type KitPart } from '../src/geometry/building.ts';
import { checkKit as printCheck } from '../src/geometry/kit-check.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { checkKit } from './print-checks.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 5 };
export const SCALES = [24, 32, 43, 64] as const;
export const atScale = (b: object, scale: (typeof SCALES)[number]) => (scale === 32 ? validateBuilding(b) : scaleBuilding(validateBuilding(b), scale));
/** Builds it, checks the parts it is about, and gives them to `look`. */
export const sound = (b: object, label: string, only = /./, look: (parts: KitPart[]) => void = () => {}) => {
  const all = buildGarage(wasm, b, PLATE) as KitPart[];
  try {
    const parts = all.filter((p) => only.test(p.id));
    assert.ok(parts.length >= 2, label);
    checkKit(parts, PLATE, label + ': ');
    assert.deepEqual(printCheck(all).filter((p) => only.test(p.id) && (p.hits || p.thin || (p.air && p.air.area > 3))), [], label);
    assert.deepEqual(parts.map((p) => p.id), buildingLayout(validateBuilding(b)).parts.map((p: { id: string }) => p.id).filter((id: string) => only.test(id)), label + ': the layout lists what is built');
    assert.equal(new Set(parts.map((p) => p.name)).size, parts.length, label + ': each part has a name of its own');
    look(parts);
  } finally {
    for (const p of all) p.solid.delete();
  }
};
/** Every part's name, volume and place: another text for any other building. */
export const measures = (b: object, only = /./) => {
  const parts = buildGarage(wasm, b, PLATE) as KitPart[];
  const text = parts.filter((p) => only.test(p.id)).map((p) => p.id + ':' + p.solid.volume().toFixed(2) + ':' + p.solid.boundingBox().min.map((q) => q.toFixed(1))).join();
  parts.forEach((p) => p.solid.delete());
  return text;
};
