// The stage's portals, backdrop, podium, flags and edge; the canopy's pointed
// roofs, stripes, scallops and brackets; a dome's ribs and lantern, a flat
// roof's crown and sign; the crane's finer steelwork and its container: every
// part one body that prints without supports, nothing inside another.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { buildingPaint, paintList } from '../src/building-colours.ts';
import { buildGarage, buildingLayout, validateBuilding, type KitPart } from '../src/geometry/building.ts';
import { ACCENT_MARK, jointMarks } from '../src/geometry/building-texture.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';
import { PORTAL_STYLES } from '../src/geometry/stage.ts';
import { DOME_STYLES } from '../src/geometry/footprint-building.ts';
import { BUILDING_PRESETS, presetColours } from '../src/building-presets.ts';
import { checkKit } from './print-checks.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 5 };
const withParts = (b: object, fn: (parts: KitPart[]) => void) => {
  const parts = buildGarage(wasm, b, PLATE) as KitPart[];
  try {
    fn(parts);
  } finally {
    for (const p of parts) p.solid.delete();
  }
};
/** Bridges over sockets, wells and floors, and the floors of the crane's cab and house, as they always were. */
const BRIDGES: [RegExp, number][] = [[/^roof/, 50], [/^lantern$/, 40], [/^(house|cab|fans|load|bogie)/, 140]];
const sound = (b: object, label: string) => {
  const ids = new Set(buildingLayout(b).parts.map((p) => p.id));
  withParts(b, (parts) => {
    checkKit(parts, PLATE, label + ': ', (p) => BRIDGES.find(([id]) => id.test(p.id))?.[1] ?? 0.5);
    for (const p of parts) assert.ok([...ids].some((id) => p.id === id || p.id.startsWith(id + '-')), label + ': ' + p.id + ' is in the list of parts');
  });
};
const scales = [32, 43] as const;
const at = (scale: 32 | 43, b: object, label: string) => sound(scale === 32 ? b : scaleBuilding(validateBuilding(b), scale), label);

test('a stage under each portal, with its edge, podium and flags', () => {
  for (const scale of scales) PORTAL_STYLES.forEach(([portalStyle], i) =>
    at(scale, { kind: 'stage', width: 172, depth: 120, ramps: 'ends', portal: true, portalStyle, portalHeight: 105, text: 'RALLY START', edge: i !== 0, flags: i !== 1, podium: i === 2 }, portalStyle + ' at 1:' + scale));
  sound({ kind: 'stage', width: 172, depth: 116, backdrop: true, backdropTop: 'arch', backdropHeight: 72, backdropText: 'WINNER', podium: true, flags: true, edge: true }, 'curved backdrop');
});

test('a canopy with pointed roofs, stripes, scallops and brackets', () => {
  for (const scale of scales) at(scale, { kind: 'canopy', width: 265, depth: 156, bays: 2, roof: 'peaks', stripes: true, valance: true, brackets: true, text: 'RALLY 01', details: true }, 'peaks at 1:' + scale);
  sound({ kind: 'canopy', roof: 'flat', valance: true, brackets: true }, 'flat, scalloped');
  sound({ kind: 'canopy', roof: 'tent', stripes: true, valance: true }, 'striped tent');
});

const OCTAGON = { kind: 'footprint', shape: 'octagon', width: 181, depth: 181, height: 74, overhang: 3 };
test('a dome in every finish with a lantern on top, taller by the lantern', () => {
  for (const scale of scales) for (const [domeStyle] of DOME_STYLES) sound({ ...OCTAGON, scale, roofShape: 'dome', domeRise: 60, domeStyle, lantern: true }, domeStyle + ' at 1:' + scale);
  assert.throws(() => validateBuilding({ ...OCTAGON, width: 60, depth: 60, roofShape: 'dome', domeRise: 20, lantern: true }), /too small for a lantern/);
});

test('a crown and a sign on a flat roof, refused where they do not fit', () => {
  const flat = { ...OCTAGON, roofShape: 'flat' };
  for (const scale of scales) sound({ ...flat, scale, crown: true, roofText: 'DINER' }, 'crown at 1:' + scale);
  sound({ ...flat, shape: 'rectangle', roofText: 'CAFE' }, 'sign alone');
  sound({ kind: 'footprint', shape: 'rectangle', width: 320, depth: 240, crown: true, roofText: 'HALL' }, 'cut to fit the plate');
  assert.throws(() => validateBuilding({ kind: 'footprint', shape: 'rectangle', width: 60, depth: 50, crown: true }), /too small for a crown/);
  // They go with a flat roof, a lantern with a dome.
  const hip = validateBuilding({ ...flat, roofShape: 'hip', crown: true, roofText: 'DINER', lantern: true }) as unknown as Record<string, unknown>;
  assert.deepEqual([hip.crown, hip.roofText, hip.lantern], [false, '', false]);
});

test('the crane with its finer steelwork and a container, its hook clear of the table', () => {
  const crane = { kind: 'containercrane', details: true, load: true };
  sound(crane, 'crane');
  sound({ ...crane, span: 120, gauge: 60, backreach: 45, height: 110, clearance: 70 }, 'small crane');
  // At a small scale with a smaller container; with the boom too low for one, without.
  for (const to of [43, 64] as const) assert.ok(buildingLayout(scaleBuilding(validateBuilding(crane), to)).parts.some((p) => p.id === 'load'), 'at 1:' + to);
  sound({ ...crane, height: 75, clearance: 50 }, 'low crane');
  assert.ok(!buildingLayout({ ...crane, height: 75, clearance: 50 }).parts.some((p) => p.id === 'load'));
  withParts(crane, (parts) => assert.ok(parts.find((p) => p.id === 'load')!.solid.boundingBox().min[2] >= 19.99));
});

test('saved stages, canopies, domes and cranes keep the parts they had', () => {
  const ids = (b: object) => buildingLayout(b).parts.map((p) => p.id).join(' ');
  for (const b of [{ kind: 'stage', portal: true, backdrop: true }, { kind: 'canopy' }, { ...OCTAGON, roofShape: 'dome' }, { ...OCTAGON }, { kind: 'containercrane' }])
    assert.doesNotMatch(ids(b), /podium|flag|arch|valance|bracket|crown|roofsign|lantern|hand-|fans|load/);
});

test('letters, checks and stripes have paint of their own', () => {
  for (const id of ['victory-lane', 'rally-start-ramp', 'rally-service-tent', 'paddock-diner', 'research-habitat']) {
    const p = BUILDING_PRESETS.find((q) => q.id === id)!;
    withParts(p.building, (parts) => {
      const painted = parts.map((q) => ({ id: q.id, name: q.name, role: q.role, joints: jointMarks(q.solid.getMesh()) }));
      const paint = buildingPaint(presetColours(id), painted), colours = new Set<number>();
      for (const q of painted) {
        const c = paint(q);
        for (const face of c ? [c.face, c.trim, c.door, ...(c.accents ?? [])] : []) if (face !== undefined) colours.add(face);
      }
      // Every mark has a colour: none falls back to the part's own.
      for (const q of painted) for (const m of new Set(q.joints?.marks ?? [])) if (m >= ACCENT_MARK) assert.ok(paint(q)?.accents?.[m - ACCENT_MARK] !== undefined, id + ': ' + q.id + ' has a colour for mark ' + m);
      assert.ok(colours.size > 3, id + ' has ' + colours.size + ' colours');
    });
  }
});

test('letters show on their board, on an arch, a podium and a sign on the roof', () => {
  const light = (v: number) => (0.3 * (v >> 16) + 0.59 * ((v >> 8) & 255) + 0.11 * (v & 255)) / 255;
  const paint = buildingPaint(presetColours('rally-start-ramp'), []);
  for (const id of ['arch', 'podium']) assert.ok(Math.abs(light(paint({ id, role: 'door' })!.trim!) - light(paint({ id, role: 'door' })!.face)) > 0.3, id);
  const sign = buildingPaint(presetColours('paddock-diner'), [])({ id: 'roofsign', role: 'wall' })!;
  assert.ok(Math.abs(light(sign.trim!) - light(sign.door!)) > 0.3);
});

test('the paint list names stripes and checks, and leaves out a finish on a part that has no colour for it', () => {
  const joints = (kind: string) => ({ surface: 'trim', kind: 'plain', accents: [kind] });
  const list = (id: string, role: string, kind: string) => paintList(null, [{ id, name: id, role, joints: joints(kind) }] as never).join('\n');
  assert.match(list('roof-1', 'roof', 'stripes'), /Stripes/);
  assert.match(list('backdrop-1', 'wall', 'checks'), /Black checks/);
  for (const role of ['buildingBase', 'door']) assert.doesNotMatch(list('x', role, 'moss'), /Moss/);
});
