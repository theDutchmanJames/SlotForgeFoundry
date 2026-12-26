// Rows of houses held to the printer: every house of a row built as the kit
// builds it, its parts through the print checks, and its neighbours looked at.
// From the command line it goes through as many rows as asked:
// node tests/terrace-checks.ts <style> <first number> <last number> [scale]
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import Module from 'manifold-3d';
import type { KitPart } from '../src/geometry/building.ts';
import { checkKit as printCheck } from '../src/geometry/kit-check.ts';
import { scaleBuilding, type ModelScale } from '../src/geometry/model-scale.ts';
import { ROW_STYLES } from '../src/geometry/terrace-styles.ts';
import { buildHouse, housePlaces, validateTerrace, type Terrace } from '../src/geometry/terrace.ts';
import { chance } from '../src/geometry/terrace-maker.ts';
import { withBuilding } from '../src/geometry/thickness.ts';
import { checkKit } from './print-checks.ts';

export const wasm = await Module();
wasm.setup();
export const PLATE = { width: 200, depth: 200, margin: 5 };
/** A row as the page makes it: its settings, checked, at a scale. */
export const rowAt = (settings: object, scale: ModelScale = 32): Terrace => {
  const at32 = validateTerrace({ kind: 'terrace', ...settings });
  if (scale === 32) return at32;
  const { scale: _, ...next } = scaleBuilding(at32, scale);
  return withBuilding({ scale }, () => validateTerrace(next));
};
/** Settings out of a number: every kind of row comes by. */
export function anyRow(style: string, number: number): Record<string, unknown> {
  const s = ROW_STYLES.find((q) => q.id === style)!, of = <T>(what: string, list: readonly T[]) => list[Math.floor(chance('settings', style, number, what) * list.length)];
  const storeysFrom = of('from', [1, 2, 3]), form = of('form', ['full', 'full', 'full', 'relief']);
  return { style, number, count: of('count', [2, 3, 4]), widthFrom: s.widths[0], widthTo: s.widths[1], storeysFrom, storeysTo: Math.min(4, storeysFrom + of('to', [0, 1, 2])), differ: of('differ', ['3', '3', '2', '1', '0']), form,
    cornerLeft: of('left', [true, false]), cornerRight: of('right', [true, false]), shops: of('shops', ['none', 'some', 'all']), archway: of('arch', [true, false]), roof: of('roof', ['mixed', 'mixed', 'gable', 'gambrel', 'flat']), ridge: of('ridge', ['mixed', 'street', 'along']), fall: of('fall', ['level', 'left', 'right']), pavement: of('pavement', [true, false]) };
}
// What the app's own check marks on any building with these, and prints well: the beams of a timber wall run to a point
// where a brace meets them (7.7 mm³ on a plain box of this size, as before rows); a wall just as thick as a whole number
// of layers is looked at on its very top face, where a slice is a hair; the tip of a keystone; the last hair of a row of tiles or straw at the ridge of a roof, one layer high on its solid panel, half a millimetre wide.
const harmless = (p: ReturnType<typeof printCheck>[number], b: { wallTexture: string; upper: { wallTexture: string }[] }) => {
  const wall = /^(front|back|left|right)(\d)?(-\d+)?$/.exec(p.id), one = !p.hits && !(p.air && p.air.area > 3) && p.thin;
  if (!one) return !p.hits && !p.thin && !(p.air && p.air.area > 3);
  if (wall && (wall[2] ? b.upper[Number(wall[2]) - 2] : b).wallTexture === 'timber') return one.volume < 14;
  return wall ? one.to - one.from < 0.21 || one.volume < 1 : /^roof/.test(p.id) && one.volume < 2.5;
};
/** Builds one house and checks what is printed of it; nothing of it reaches past a wall against a neighbour. */
export function soundHouse(t: Terrace, i: number, label: string, scale: ModelScale = 32) {
  const at = <T>(fn: () => T) => withBuilding({ scale: scale === 32 ? null : scale }, fn);
  const all = at(() => buildHouse(wasm, t, i, PLATE)) as KitPart[], b = t.houses[i].building;
  try {
    withBuilding(b, () => checkKit(all, PLATE, label + ': '));
    assert.deepEqual(printCheck(all).filter((p) => !harmless(p, b)), [], label);
    for (const p of all) {
      const { min, max } = p.solid.boundingBox();
      if (b.joined?.includes('left')) assert.ok(min[0] > -0.11, label + ': ' + p.name + ' reaches ' + -min[0] + ' mm into the house on its left');
      if (b.joined?.includes('right')) assert.ok(max[0] < b.width + 0.11, label + ': ' + p.name + ' reaches ' + (max[0] - b.width) + ' mm into the house on its right');
    }
    assert.equal(new Set(all.map((p) => p.id)).size, all.length, label + ': two parts have one id');
  } finally {
    for (const p of all) p.solid.delete();
  }
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [style, first, last, only] = process.argv.slice(2), bad = new Map<string, number>();
  let houses = 0;
  for (let number = Number(first); number <= Number(last); number++) {
    const scale = (only ? Number(only) : [32, 24, 43, 64][number % 4]) as ModelScale, settings = anyRow(style, number), label = style + ' ' + number + ' at 1:' + scale;
    let t: Terrace;
    try { t = rowAt(settings, scale); } catch (e) { console.log(label, 'ROW', (e as Error).message, JSON.stringify(settings)); continue; }
    assert.equal(housePlaces(t).length, t.houses.length);
    for (let i = 0; i < t.houses.length; i++) {
      houses++;
      try { soundHouse(t, i, label + ' house ' + (i + 1), scale); } catch (e) {
        const text = (e as Error).message.slice(0, 900);
        { const b = t.houses[i].building; console.log('--', b.wallTexture, b.roof, b.roofTexture, JSON.stringify(b.extras.map((e: { type: string }) => e.type)), text.replace(/\s+/g, ' ').slice(0, 700)); }
        bad.set(text.slice(0, 60), 1);
      }
    }
  }
  console.log(style, houses, 'houses,', bad.size, 'bad');
}
