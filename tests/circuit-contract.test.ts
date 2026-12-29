// Contract test against SlotForge Circuit's live CAD exporter. Runs when the
// Circuit sources sit beside Foundry (or SLOT_FORGE_CIRCUIT points at them),
// so a change to either side of the hand-off fails here instead of in a user's
// import. Elsewhere, such as CI, it is skipped and the static fixtures in
// tests/drawings/ still cover the format.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { readCircuitFile } from '../src/circuit-file.ts';
import { customTrackPlan } from '../src/custom-track.ts';
import { laneOffsetAt } from '../src/lane-adjustment.ts';
import { xyOf } from '../src/planner-model.ts';
import { parseDrawing, type InferredWidths } from '../src/imports.ts';
import { profileWarnings, type CurrentProfile } from '../src/import-profile.ts';
import { inspectFlatImport } from '../src/drawings/flat-import.ts';
import { defaultTrack, nativePath } from '../src/track.ts';
import type { Crossing } from '../src/flat-crossing.ts';

// any: Circuit's layout, read from its example JSON
interface CircuitLayout {
  definitions: Record<string, { parameters: { routed?: any; widthMm?: number } }>;
}

const here = fileURLToPath(new URL('.', import.meta.url));
const circuitRoot = resolve(
  process.env.SLOT_FORGE_CIRCUIT || join(here, '..', '..', 'Circuit'),
);
// Circuit's exporter is TypeScript since its move (app/cad-export.ts, an ES
// module Node runs directly); older Circuit sources have app/cad-export.js.
const exporterPath = ['cad-export.ts', 'cad-export.js']
  .map((name) => join(circuitRoot, 'app', name))
  .find((file) => existsSync(file)) ?? join(circuitRoot, 'app', 'cad-export.ts');
const examples = join(
  circuitRoot,
  'integration',
  'slotforge-timing',
  'routed-examples',
);
const available = existsSync(exporterPath) && existsSync(examples);
const skip = available ? false : 'Circuit sources not found at ' + circuitRoot;
const require = createRequire(import.meta.url);
const cad = () => require(exporterPath);
const layout = (name: string): CircuitLayout =>
  structuredClone(require(join(examples, name + '.slotforge.json')));
const everything = {
  slots: true,
  slotEdges: true,
  conductors: true,
  surfaces: true,
  table: true,
  timing: false,
  scale: false,
};
const routedSpec = (l: CircuitLayout) =>
  Object.values(l.definitions).find((d) => d.parameters.routed)!.parameters
    .routed;
const roadWidth = (l: CircuitLayout) =>
  Object.values(l.definitions).find((d) => d.parameters.routed)!.parameters
    .widthMm;
const current = { slotWidth: 3, braidWidth: 5, braidGap: 0 };
// A track tall enough for Circuit's routed slot depth.
const roomy = {
  ...current,
  height: 12,
  slotDepth: 7,
  braidDepth: 0.5,
  hollow: true,
  wall: 2,
  deck: 2.5,
};
// The sizes Foundry can measure from the drawn edges alone.
const measuredOnly = (w: InferredWidths) => ({
  slotWidth: w.slotWidth,
  braidWidth: w.braidWidth,
  braidGap: w.braidGap,
});
const stripMetadata = (svg: string) => svg.replace(/<metadata>.*?<\/metadata>/s, '');
const near = (a: number, b: number, tol = 1e-4) =>
  assert.ok(Math.abs(a - b) <= tol, a + ' is not within ' + tol + ' of ' + b);

test('Circuit closed oval with all layers imports its full routed profile', { skip }, () => {
  const oval = layout('closed-routed-oval'),
    spec = routedSpec(oval);
  for (const [text, ext] of [
    [cad().svg(oval, everything, 'compact'), 'svg'],
    [cad().svg(oval, everything, 1), 'svg'],
    [cad().dxf(oval, everything), 'dxf'],
  ]) {
    const drawing = parseDrawing(text, ext);
    assert.equal(drawing.profileSource!.circuit, true, ext);
    assert.equal(drawing.profileSource!.slot, 'metadata', ext);
    assert.equal(drawing.lanes.length, spec.laneCount);
    assert.deepEqual(drawing.inferredWidths, {
      width: roadWidth(oval),
      slotWidth: spec.slotWidthMm,
      slotDepth: spec.slotDepthMm,
      braidWidth: spec.conductorWidthMm,
      braidGap: spec.conductorGapMm,
      braidDepth: spec.recessDepthMm,
    });
    assert.equal(drawing.profileSource!.conductorType, 'braid');
    // The drawn edges and the metadata agree, so nothing to report.
    assert.deepEqual(drawing.warnings.filter((w) => /differ/.test(w)), []);
    assert.deepEqual(profileWarnings(drawing, roomy), [], ext);
  }
});

test('the measured edges match Circuit’s profile without the metadata', { skip }, () => {
  const oval = layout('closed-routed-oval'),
    spec = routedSpec(oval);
  const drawing = parseDrawing(
    stripMetadata(cad().svg(oval, everything, 1)),
    'svg',
  );
  assert.deepEqual(measuredOnly(drawing.inferredWidths!), {
    slotWidth: spec.slotWidthMm,
    braidWidth: spec.conductorWidthMm,
    braidGap: spec.conductorGapMm,
  });
});

test('compact SVG, full-size SVG and DXF from Circuit land on the same coordinates', { skip }, () => {
  const oval = layout('closed-routed-oval');
  const compact = parseDrawing(cad().svg(oval, everything, 'compact'), 'svg');
  const full = parseDrawing(cad().svg(oval, everything, 1), 'svg');
  const dxf = parseDrawing(cad().dxf(oval, everything), 'dxf');
  for (const other of [full, dxf]) {
    assert.equal(other.lanes.length, compact.lanes.length);
    compact.lanes.forEach((lane, i) => {
      assert.equal(lane.length, other.lanes[i].length);
      lane.forEach((p, j) => {
        near(p[0], other.lanes[i][j][0]);
        near(p[1], other.lanes[i][j][1]);
      });
    });
  }
});

test('Circuit’s default export has no edge layers but still carries its profile', { skip }, () => {
  const oval = layout('closed-routed-oval'),
    spec = routedSpec(oval);
  for (const [text, ext] of [
    [cad().svg(oval), 'svg'],
    [cad().dxf(oval), 'dxf'],
  ]) {
    const drawing = parseDrawing(text, ext);
    assert.equal(drawing.slotEdges.length, 0, ext);
    assert.equal(drawing.profileSource!.slot, 'metadata', ext);
    assert.equal(drawing.inferredWidths!.slotWidth, spec.slotWidthMm);
    assert.equal(drawing.inferredWidths!.braidWidth, spec.conductorWidthMm);
    assert.deepEqual(profileWarnings(drawing, roomy), [], ext);
  }
});

test('without metadata or edge layers Foundry keeps its sizes and says so', { skip }, () => {
  const drawing = parseDrawing(
    stripMetadata(cad().svg(layout('closed-routed-oval'))),
    'svg',
  );
  assert.deepEqual(drawing.inferredWidths, {});
  const [note] = profileWarnings(drawing, current as CurrentProfile);
  assert.match(note, /no slot edges/);
  assert.match(note, /3 mm/);
});

test('copper tape tracks get their size but no recess', { skip }, () => {
  const oval = layout('closed-routed-oval');
  for (const d of Object.values(oval.definitions))
    if (d.parameters.routed) d.parameters.routed.conductor = 'tape';
  const spec = routedSpec(oval);
  for (const [text, ext] of [
    [cad().dxf(oval, everything), 'dxf'],
    [cad().svg(oval), 'svg'],
  ]) {
    const drawing = parseDrawing(text, ext);
    assert.equal(drawing.braidEdges.length, 0);
    assert.deepEqual(measuredOnly(drawing.inferredWidths!), {
      slotWidth: spec.slotWidthMm,
      braidWidth: spec.conductorWidthMm,
      braidGap: spec.conductorGapMm,
    });
    assert.equal(drawing.inferredWidths!.braidDepth, 0, ext);
    assert.equal(drawing.profileSource!.conductorType, 'tape', ext);
    assert.match(profileWarnings(drawing, roomy).join(' '), /copper tape/);
  }
});

test('a Circuit SVG that lost its metadata in another editor still imports full size', { skip }, () => {
  const svg = cad().svg(layout('closed-routed-oval'), everything, 'compact');
  assert.match(svg, /scale 1:\d+/);
  const reference = parseDrawing(svg, 'svg');
  for (const stripped of [
    stripMetadata(svg),
    // Title and description gone too: the reduced page and layer names remain.
    stripMetadata(svg)
      .replace(/<title>.*?<\/title>/s, '')
      .replace(/<desc>.*?<\/desc>/s, ''),
  ]) {
    const drawing = parseDrawing(stripped, 'svg');
    assert.match(drawing.warnings.join(' '), /lost its SlotForge metadata/);
    near(drawing.lanes[0][0][0], reference.lanes[0][0][0]);
    near(drawing.lanes[0][0][1], reference.lanes[0][0][1]);
    assert.deepEqual(
      drawing.inferredWidths,
      measuredOnly(reference.inferredWidths!),
    );
  }
});

test('an unknown Circuit coordinate convention is refused instead of mirrored', { skip }, () => {
  const svg = cad()
    .svg(layout('closed-routed-oval'))
    .replace('builder-world-positive-y-down', 'builder-world-positive-y-up');
  assert.throws(() => parseDrawing(svg, 'svg'), /coordinate convention/);
});

test('the Circuit figure eight carries its slot size and puts the bridge pass on top', { skip }, () => {
  const eight = layout('figure-eight-with-bridge'),
    spec = routedSpec(eight);
  for (const [text, ext] of [
    [cad().dxf(eight, everything), 'dxf'],
    [cad().svg(eight), 'svg'],
  ]) {
    const drawing = parseDrawing(text, ext);
    assert.ok(drawing.lanes.length >= 1);
    assert.equal(drawing.inferredWidths!.slotWidth, spec.slotWidthMm);
    // Older Circuit builds exported no heights; newer ones must.
    if (!drawing.heights) continue;
    // Circuit's road width must be enough on its own: no manual entry.
    const profile = { ...defaultTrack(), ...drawing.inferredWidths };
    assert.ok(drawing.inferredWidths!.width! > 0, ext + ': no road width');
    const result = inspectFlatImport(drawing, profile.width, profile);
    assert.ok(result?.flatCrossing, result?.warning || ext);
    assert.ok(result.heightNote, ext + ': heights did not choose a pass');
    for (const c of result.flatCrossing.crossings as (Crossing & { circuitHeightDifference: number })[])
      assert.ok(c.circuitHeightDifference >= 1);
  }
});

// The track file itself against the same track through Circuit's exporter.
const reach = (p: readonly number[], line: readonly (readonly number[])[]) => {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]], dx = b[0] - a[0], dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy));
  }
  return best;
};
for (const name of ['closed-freeform-circuit', 'l-table-with-squeeze', 'figure-eight-with-bridge'])
  test('Circuit track file: the lanes of ' + name + ' lie where its DXF has them', { skip }, () => {
    const drawn = parseDrawing(cad().dxf(layout(name), everything), 'dxf');
    const file = readCircuitFile(layout(name));
    assert.ok(file.kind === 'freeform');
    assert.equal(file.drawing.lanes.length, drawn.lanes.length);
    for (const [a, b] of [[file.drawing.lanes, drawn.lanes], [drawn.lanes, file.drawing.lanes]])
      for (const p of a.flat()) assert.ok(Math.min(...b.map((line) => reach(p, line))) < 0.05);
  });
for (const name of ['closed-flowing-track', 'closed-routed-oval', 'closed-tabletop-track'])
  test('Circuit track file: the pieces of ' + name + ' carry their lanes where its DXF has them', { skip }, () => {
    const drawn = parseDrawing(cad().dxf(layout(name), everything), 'dxf');
    const file = readCircuitFile(layout(name));
    assert.ok(file.kind === 'pieces');
    assert.deepEqual(file.pieces.skipped, []);
    for (const { source, pose } of file.pieces.placements) {
      const { params: p, custom } = file.pieces.sources[source].track;
      const path = nativePath(p);
      const lanes = custom
        ? customTrackPlan(custom, p).lanes
        : Array.from({ length: p.lanes }, (_, i) => Array.from({ length: 21 }, (_, k) => path.point(k / 20, laneOffsetAt(p, i, k / 20))));
      for (const q of lanes.flat())
        assert.ok(Math.min(...drawn.lanes.map((line) => reach(xyOf(pose, q), line))) < 0.15);
    }
  });
// Every road of every track system in Circuit's catalogue, with the borders
// Circuit itself lays along it: turned, mirrored, and each on its own side.
test('Circuit track file: borders Circuit lays along its own pieces come in on that side of them', { skip }, () => {
  const F = require(join(circuitRoot, 'app', 'core.ts'));
  // any: Circuit's own definitions and placed pieces
  const packs: any[] = [];
  runInNewContext(readFileSync(join(circuitRoot, 'app', 'catalogue.js'), 'utf8'), { window: { set TRACK_PACKS(v: any) { packs.push(...v); } } });
  let bordered = 0, crossed = 0;
  for (const pack of packs) {
    const defs: Record<string, any> = Object.fromEntries(pack.pieces.map((d: any) => [d.id, { ...d, family: d.family ?? pack.id }]));
    for (const d of Object.values(defs)) {
      const p = d.parameters;
      if (!['straight', 'curve'].includes(p.type) || p.slotless) continue;
      const swaps = p.laneRoutes && p.laneRoutes[0].at(-1)[1] > p.laneRoutes[1].at(-1)[1];
      for (const lie of [{ angle: 0, flip: false }, { angle: 200, flip: true }])
        for (const sides of [['inner'], ['outer'], ['inner', 'outer']]) {
          const road = { ...F.pose(d), x: 700, y: -300, ...lie };
          const plan = F.planBorders([road], [road], defs, sides);
          if (!plan.added.length && !(swaps && sides.length > 1)) continue;
          const pieces = [road, ...plan.added];
          const file = readCircuitFile({ format: 'slotforge.layout', version: 1, title: 't', pieces, definitions: [...new Set(pieces.map((q: any) => q.definitionId))].map((id) => defs[id as string]) });
          assert.ok(file.kind === 'pieces');
          assert.deepEqual(file.pieces.skipped, [], d.name);
          assert.equal(file.pieces.placements.length, 1);
          const { pose, source } = file.pieces.placements[0], own = file.pieces.sources[source].track.params;
          if (swaps) {
            crossed++;
            assert.equal(own.special?.type, 'crossover', d.name);
          }
          const covered = new Set(plan.added.map((q: any) => {
            // Which side of the road the middle of a border is on.
            const [x, y, w, h] = F.bounds([q], defs), path = nativePath(own), at = [x + w / 2, -(y + h / 2)];
            const off = (sign: number) => Math.min(...[0, 0.25, 0.5, 0.75, 1].map((t) => { const e = xyOf(pose, path.point(t, sign * (own.width / 2 + 30))); return Math.hypot(e[0] - at[0], e[1] - at[1]); }));
            return off(1) < off(-1) ? 'outer' : 'inner';
          }));
          assert.equal(own.borderSide, covered.size === 2 ? 'both' : covered.size ? [...covered][0] : 'none', d.name);
          if (!plan.added.length) continue;
          bordered++;
          // All along the road; Circuit sometimes picks an end border, which tapers away.
          const tapers = plan.added.some((q: any) => defs[q.definitionId].parameters.taper && !defs[q.definitionId].parameters.narrowMm);
          const cuts = Object.values(own.borderEnds ?? {}).flatMap((e: any) => [e.start, e.finish]).filter(Boolean);
          assert.equal(cuts.length > 0, tapers, d.name);
          assert.ok(cuts.every((e: any) => e.shape === 'rounded' && (e.at === 0 || e.at === 1)), d.name);
          assert.ok(plan.added.some((q: any) => Math.abs(defs[q.definitionId].parameters.widthMm - own.borderApex) < 0.01), d.name);
        }
    }
  }
  assert.ok(bordered > 200 && crossed > 60, bordered + ' with borders, ' + crossed + ' crossovers');
});
for (const name of ['closed-freeform-circuit', 'l-table-with-squeeze'])
  test('Circuit DXF and track file of ' + name + ' both become road in two halves', { skip }, () => {
    const drawn = parseDrawing(cad().dxf(layout(name), everything), 'dxf');
    const file = readCircuitFile(layout(name));
    assert.ok(file.kind === 'freeform');
    for (const drawing of [drawn, file.drawing]) {
      const sizes = { ...roomy, ...drawing.inferredWidths };
      const answer = inspectFlatImport(drawing, drawing.inferredWidths!.width ?? 2, sizes, { road: true, widen: true });
      assert.equal(answer?.warning, undefined);
      assert.equal(answer?.flatCrossing?.sections.length, 2);
      assert.equal(answer?.width, drawn.lanes.length * 100);
    }
  });
