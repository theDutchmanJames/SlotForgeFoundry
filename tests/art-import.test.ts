// Layered drawing to 3D: reading DXF, SVG and PDF (Illustrator) drawings as layers of items, guessing
// what each item is for, and extruding them into a solid.
import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import Module from 'manifold-3d';
import { byRows, groupShapes, itemSets, joinPieces, mtextContent, nurbsPoints, readDxfArt, ringsBox, suggestRoles, type Art, type ArtItem } from '../src/drawings/art.ts';
import { readSvgArt } from '../src/drawings/svg.ts';
import { readPdfArt } from '../src/drawings/pdf-art.ts';
import { readArt } from '../src/drawings/art-read.ts';
import { SKETCH_SHEET, artPreviewSolids, buildArtSolids, checkShaping, type ArtPiece } from '../src/geometry/art-solid.ts';

const wasm = await Module();
wasm.setup();

/** A DXF from groups: [code, value, code, value, ...] per record. */
function dxf({ units = 4, blocks = [] as (string | number)[][], entities = [] as (string | number)[][] }) {
  const lines: (string | number)[] = [0, 'SECTION', 2, 'HEADER', 9, '$INSUNITS', 70, units, 0, 'ENDSEC'];
  lines.push(0, 'SECTION', 2, 'BLOCKS');
  for (const b of blocks) lines.push(...b);
  lines.push(0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES');
  for (const e of entities) lines.push(...e);
  lines.push(0, 'ENDSEC', 0, 'EOF');
  return lines.join('\n') + '\n';
}
const rect = (layer: string, x0: number, y0: number, x1: number, y1: number) => [0, 'LWPOLYLINE', 8, layer, 90, 4, 70, 1, 10, x0, 20, y0, 10, x1, 20, y0, 10, x1, 20, y1, 10, x0, 20, y1];
const area = (a: Art, id: string) => {
  const it = a.items.find((i) => i.id === id)!;
  return itemSets(it).reduce((s, f) => {
    const cs = new wasm.CrossSection(f.loops, f.rule === 'nonzero' ? 'NonZero' : 'EvenOdd');
    const v = cs.area();
    cs.delete();
    return s + v;
  }, 0);
};

test('DXF: units, layers, closed polylines and loose lines joined into shapes', () => {
  const art = readDxfArt(
    dxf({
      units: 5, // cm
      entities: [
        rect('Base', 0, 0, 10, 4),
        // A square of four separate lines on another layer: joined into one loop.
        [0, 'LINE', 8, 'Marks', 10, 1, 20, 1, 11, 2, 21, 1],
        [0, 'LINE', 8, 'Marks', 10, 2, 20, 1, 11, 2, 21, 2],
        [0, 'LINE', 8, 'Marks', 10, 2, 20, 2, 11, 1, 21, 2],
        [0, 'LINE', 8, 'Marks', 10, 1, 20, 2, 11, 1, 21, 1],
        [0, 'CIRCLE', 8, 'Marks', 10, 5, 20, 2, 40, 0.5],
      ],
    }),
  );
  assert.deepEqual(art.layers, ['Base', 'Marks']);
  assert.equal(art.warnings.length, 0);
  const base = art.items.find((i) => i.layer === 'Base')!,
    marks = art.items.find((i) => i.layer === 'Marks')!;
  assert.ok(Math.abs(area(art, base.id) - 100 * 40) < 1e-6, 'a 10 × 4 cm plate is 100 × 40 mm');
  assert.equal(marks.outlines.length, 2, 'the four lines close into one square, and the circle');
  assert.equal(marks.open, 0);
  // The circle is a polygon within 0.1 mm of it: a little less area than the true circle.
  assert.ok(Math.abs(area(art, marks.id) - (100 + Math.PI * 25)) < 3, 'square and circle');
});

test('DXF: a hatch with a hole, its spline edges, and outlines that only repeat a fill are not filled twice', () => {
  // A ring: a hatch of two polyline loops (outer square, inner square), and the same squares drawn again as outlines.
  const loop = (x0: number, x1: number) => [92, 2, 72, 0, 73, 1, 93, 4, 10, x0, 20, x0, 10, x1, 20, x0, 10, x1, 20, x1, 10, x0, 20, x1, 97, 0];
  const art = readDxfArt(
    dxf({
      entities: [
        [0, 'HATCH', 8, 'Ring', 10, 0, 20, 0, 30, 0, 2, 'SOLID', 70, 1, 71, 0, 91, 2, ...loop(0, 10), ...loop(3, 7), 75, 0, 76, 1, 98, 0],
        rect('Ring', 0, 0, 10, 10),
        rect('Ring', 3, 3, 7, 7),
      ],
    }),
  );
  const ring = art.items[0];
  assert.equal(ring.fills.length, 1);
  assert.equal(ring.fills[0].loops.length, 2);
  assert.equal(itemSets(ring).length, 1, 'the outlines that repeat the hatch edges are dropped');
  assert.ok(Math.abs(area(art, ring.id) - (100 - 16)) < 1e-6, 'a ring, not a filled square');
});

test('DXF: blocks placed with scale and turn; their layer-0 contents take the insert’s layer', () => {
  const art = readDxfArt(
    dxf({
      blocks: [[0, 'BLOCK', 8, '0', 2, 'tag', 10, 1, 20, 1], rect('0', 1, 1, 3, 2), [0, 'ENDBLK']],
      entities: [[0, 'INSERT', 8, 'Signs', 2, 'tag', 10, 100, 20, 50, 41, 2, 42, 2, 50, 90]],
    }),
  );
  assert.deepEqual(art.layers, ['Signs']);
  const it = art.items[0];
  assert.equal(it.label, 'tag');
  const b = ringsBox(itemSets(it).flatMap((f) => f.loops))!;
  // The 2 × 1 rectangle from the block's base point, doubled and turned a quarter: 2 wide, 4 tall, at (100, 50).
  assert.deepEqual(b.map((v) => Math.round(v * 1000) / 1000), [98, 50, 100, 54]);
});

test('DXF: splines follow their control points; MTEXT keeps its text, font and placement', () => {
  // A clamped quadratic B-spline from (0,0) through the control point (5,10) to (10,0) peaks at y = 5.
  const pts = nurbsPoints(2, [0, 0, 0, 1, 1, 1], [[0, 0], [5, 10], [10, 0]], null);
  assert.deepEqual(pts[0], [0, 0]);
  assert.ok(Math.abs(Math.max(...pts.map((p) => p[1])) - 5) < 0.05);
  assert.ok(Math.abs(pts.at(-1)![0] - 10) < 1e-6);
  const m = mtextContent('\\fFormula1 Display Bold|b1|i0|c0|p34;\\W1.2;MES\\PFAB');
  assert.deepEqual(m, { text: 'MES\nFAB', font: 'Formula1 Display Bold', bold: true, italic: false, width: 1.2 });
  const art = readDxfArt(
    dxf({
      units: 5,
      entities: [[0, 'MTEXT', 8, 'Text', 10, 3, 20, 1, 40, 1, 71, 7, 1, '\\fArial|b0|i1;Lap']],
    }),
  );
  const t = art.items[0].text!;
  assert.equal(art.items[0].label, '"Lap"');
  assert.equal(t.text, 'Lap');
  assert.equal(t.font, 'Arial');
  assert.equal(t.italic, true);
  assert.equal(t.height, 10, '1 cm capitals');
  assert.deepEqual([t.x, t.y, t.align, t.valign], [30, 10, 'left', 'bottom']);
});

test('DXF: what cannot be read is refused or said', () => {
  assert.throws(() => readDxfArt('0\nSECTION\n'), /not a complete ASCII DXF/);
  assert.throws(() => readDxfArt(dxf({ entities: [[0, 'LINE', 8, 'A', 10, 0, 20, 0, 11, 5, 21, 0]] })), /no closed shapes or text/, 'one open line: nothing to extrude');
  const art = readDxfArt(dxf({ units: 0, entities: [rect('A', 0, 0, 1, 1), [0, 'DIMENSION', 8, 'A']] }));
  assert.ok(art.warnings.some((w) => /does not say its units/.test(w)));
  assert.ok(art.warnings.some((w) => /DIMENSION/.test(w)));
});

const svg = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="100mm" height="50mm" viewBox="0 0 100 50">${body}</svg>`;

test('SVG: top-level groups are layers, their children items; fill rules and unfilled outlines are kept', () => {
  const art = readSvgArt(
    svg(`<g inkscape:groupmode="layer" inkscape:label="Plate"><rect id="plate" x="0" y="0" width="100" height="50"/></g>
      <g id="Logo"><path d="M10 10h20v20h-20zM15 15h10v10h-10z" fill-rule="evenodd"/><path d="M40 10h20v20h-20zM45 15h10v10h-10z"/>
      <circle cx="80" cy="20" r="5" fill="none" stroke="black"/><line x1="0" y1="45" x2="10" y2="45" stroke="black"/></g>`),
  );
  assert.deepEqual(art.layers, ['Plate', 'Logo']);
  const [plate, holed, filled, outline] = art.items;
  assert.equal(plate.label, 'plate');
  assert.ok(Math.abs(area(art, plate.id) - 5000) < 1e-6, '100 × 50 mm');
  assert.equal(holed.fills[0].rule, 'evenodd');
  assert.ok(Math.abs(area(art, holed.id) - (400 - 100)) < 1e-6, 'even-odd: a square with a hole');
  assert.equal(filled.fills[0].rule, 'nonzero');
  assert.ok(Math.abs(area(art, filled.id) - 400) < 1e-6, 'nonzero, both squares drawn the same way: filled');
  assert.equal(outline.outlines.length, 1, 'an unfilled circle is an outline');
  assert.equal(art.items.find((i) => i.open)?.open, 1);
  assert.ok(art.warnings.some((w) => /open/.test(w)));
});

test('SVG: text keeps its font, size and anchor; loose shapes go on one layer', () => {
  const art = readSvgArt(svg(`<text x="50" y="40" font-family="'Formula1 Display', sans-serif" font-size="10" font-weight="700" text-anchor="middle">7.110</text><rect x="0" y="0" width="5" height="5"/>`));
  assert.deepEqual(art.layers, ['Drawing']);
  const t = art.items.find((i) => i.text)!.text!;
  assert.deepEqual([t.text, t.font, t.bold, t.em, t.align], ['7.110', 'Formula1 Display', true, true, 'center']);
  assert.ok(Math.abs(t.height - 10) < 1e-9 && Math.abs(t.x - 50) < 1e-9 && Math.abs(t.y + 40) < 1e-9, 'y up: the page is turned over, its top at 0');
});

/** A one-page PDF around a content stream; compressed if asked. */
function pdf(content: string, { compress = false, extra = '' } = {}) {
  const data = compress ? deflateSync(Buffer.from(content, 'latin1')) : Buffer.from(content, 'latin1');
  const parts: Buffer[] = [];
  let out = '%PDF-1.6\n';
  const obj = (n: number, body: string) => {
    out += n + ' 0 obj\n' + body + '\nendobj\n';
  };
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Resources << /Properties << /MC0 5 0 R /MC1 6 0 R >> ' + extra + ' >> /Contents 4 0 R >>');
  out += '4 0 obj\n<< /Length ' + data.length + (compress ? ' /Filter /FlateDecode' : '') + ' >>\nstream\n';
  parts.push(Buffer.from(out, 'latin1'), data);
  out = '\nendstream\nendobj\n';
  obj(5, '<< /Type /OCG /Name (Plate) >>');
  obj(6, '<< /Type /OCG /Name (Lettering) >>');
  out += 'trailer\n<< /Root 1 0 R >>\n%%EOF\n';
  parts.push(Buffer.from(out, 'latin1'));
  return new Uint8Array(Buffer.concat(parts));
}

test('PDF and Illustrator: painted paths on their layers, in mm, with fill rules; text is said to need outlines', () => {
  const content = '/OC /MC0 BDC 0 0 283.465 141.732 re f EMC\n/OC /MC1 BDC q 1 0 0 1 28.3465 28.3465 cm 0 0 m 56.693 0 l 56.693 56.693 l 0 56.693 l h 14.173 14.173 m 42.52 14.173 l 42.52 42.52 l 14.173 42.52 l h f* Q BT /F1 12 Tf (Hi) Tj ET EMC';
  for (const compress of [false, true]) {
    const art = readPdfArt(pdf(content, { compress }));
    assert.deepEqual(art.layers, ['Plate', 'Lettering']);
    const [plate, frame] = art.items;
    const pb = ringsBox(plate.fills[0].loops)!;
    assert.ok(Math.abs(pb[2] - 100) < 1e-3 && Math.abs(pb[3] - 50) < 1e-3, '283.465 pt is 100 mm');
    assert.equal(frame.fills[0].rule, 'evenodd');
    assert.ok(Math.abs(area(art, frame.id) - (400 - 100)) < 0.01, 'a 20 mm frame with a 10 mm hole, moved by cm');
    assert.ok(art.warnings.some((w) => /Create Outlines/.test(w)));
  }
  assert.throws(() => readPdfArt(new TextEncoder().encode('%!PS-Adobe-3.0 AI')), /PDF Compatible/);
});

test('reading by file type', async () => {
  const bytes = new TextEncoder().encode(svg('<rect width="10" height="10"/>'));
  assert.equal((await readArt('Sign.SVG', bytes)).items.length, 1);
  await assert.rejects(readArt('sign.png', bytes), /Choose an SVG, DXF, Illustrator/);
});

test('a first guess: the outer shape that holds the others is the base, the rest stand raised', () => {
  const item = (id: string): ArtItem => ({ id, label: id, layer: 'L', fills: [], outlines: [], open: 0 });
  const items = ['plate', 'border', 'logo', 'other'].map(item);
  const boxes = new Map<string, [number, number, number, number] | null>([
    ['plate', [0, 0, 100, 30]],
    ['border', [2, 2, 98, 28]],
    ['logo', [10, 10, 20, 20]],
    ['other', [200, 0, 210, 10]], // on its own, holding nothing
  ]);
  const roles = suggestRoles(items, boxes);
  assert.deepEqual([...roles.values()], ['base', 'raised', 'raised', 'raised']);
});

test('extruding: a 1 mm plate with shapes 1 mm above it; second colour; separate pieces; cut in', () => {
  const sq = (x0: number, y0: number, x1: number, y1: number) => ({ loops: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]] as [number, number][][], rule: 'nonzero' as const });
  const plateA: ArtPiece = { sets: [sq(0, 0, 100, 30)], role: 'base', height: 1 };
  const plateB: ArtPiece = { sets: [sq(0, 40, 100, 70)], role: 'base', height: 1 };
  const logo: ArtPiece = { sets: [sq(10, 10, 20, 20)], role: 'raised', height: 1 };
  const box = (s: { boundingBox(): { min: number[]; max: number[] } }) => {
    const b = s.boundingBox();
    return b.max.map((v, i) => Math.round((v - b.min[i]) * 1000) / 1000);
  };
  const free = (list: { solid: { delete(): void } }[]) => list.forEach((p) => p.solid.delete());

  let parts = buildArtSolids(wasm, { pieces: [plateA, logo], base: 1, separate: false });
  assert.equal(parts.length, 1);
  assert.deepEqual(box(parts[0].solid), [100, 30, 2], 'the plate 1 mm, the logo 1 mm above it');
  assert.ok(Math.abs(parts[0].solid.volume() - (3000 + 100)) < 1e-6);
  assert.deepEqual(parts[0].solid.boundingBox().min.slice(0, 3).map((v) => Math.round(v * 1000) / 1000), [-50, -15, 0], 'centred, on the plate');
  free(parts);

  parts = buildArtSolids(wasm, { pieces: [plateA, logo], base: 1, separate: true });
  assert.deepEqual(parts.map((p) => p.name), ['Base', 'Raised']);
  assert.ok(Math.abs(parts[1].solid.volume() - 100) < 1e-6, 'the raised part is only what stands above the plate');
  assert.ok(Math.abs(parts[1].solid.boundingBox().min[2] - 1) < 1e-9, 'it sits on the plate');
  free(parts);

  parts = buildArtSolids(wasm, { pieces: [plateA, plateB, logo], base: 1, separate: true, split: true });
  assert.deepEqual(parts.map((p) => p.name), ['Piece 1 base', 'Piece 2 base', 'Piece 2 raised'], 'top piece first; the logo sits on the lower one');
  free(parts);

  parts = buildArtSolids(wasm, { pieces: [plateA, { ...logo, role: 'cut', height: 0.5 }], base: 1, separate: false });
  assert.ok(Math.abs(parts[0].solid.volume() - (3000 - 50)) < 1e-6, 'the logo sunk 0.5 mm into the plate');
  free(parts);

  assert.throws(() => buildArtSolids(wasm, { pieces: [], base: 1, separate: false }), /at least one shape/);
  assert.throws(() => buildArtSolids(wasm, { pieces: [{ ...logo, role: 'cut' }], base: 1, separate: false }), /sunk into a plate or a raised shape/);
  assert.throws(() => buildArtSolids(wasm, { pieces: [{ ...plateA, height: 0 }], base: 1, separate: false }), /between 0.2 and 50/);
});

test('review: MTEXT turns by radians; mirrored entities read through their own axes; tilted ones left out', () => {
  const art = readDxfArt(
    dxf({
      entities: [
        [0, 'MTEXT', 8, 'T', 10, 0, 20, 0, 40, 5, 50, Math.PI / 2, 1, 'Up'],
        // A circle and a square AutoCAD mirrored: X turned over in their own coordinates.
        [0, 'CIRCLE', 8, 'M', 10, 5, 20, 0, 40, 1, 210, 0, 220, 0, 230, -1],
        [...rect('M', 10, 0, 12, 2), 210, 0, 220, 0, 230, -1],
        [0, 'CIRCLE', 8, 'M', 10, 50, 20, 0, 40, 1, 210, 0.6, 220, 0, 230, 0.8],
      ],
    }),
  );
  assert.ok(Math.abs(art.items.find((i) => i.text)!.text!.rotation - Math.PI / 2) < 1e-9, 'a quarter turn, not 1.6°');
  const m = ringsBox(itemSets(art.items.find((i) => i.layer === 'M')!).flatMap((f) => f.loops))!;
  assert.deepEqual(m.map((v) => Math.round(v * 100) / 100), [-12, -1, -4, 2], 'the circle at x = -5, the square at x = -12..-10; the tilted circle left out');
  assert.ok(art.warnings.some((w) => /3D-tilted/.test(w)));
});

test('review: an older hatch whose spline edge is followed by its source objects reads', () => {
  // R2000 layout: after the spline edge comes 97 (source objects) and a 330 handle, with no fit data.
  const spline = [72, 4, 94, 1, 73, 0, 74, 0, 95, 4, 96, 2, 40, 0, 40, 0, 40, 1, 40, 1, 10, 10, 20, 10, 10, 0, 20, 10];
  const edges = [93, 3, 72, 1, 10, 0, 20, 0, 11, 10, 21, 0, 72, 1, 10, 10, 20, 0, 11, 10, 21, 10, ...spline, 72, 1, 10, 0, 20, 10, 11, 0, 21, 0];
  // The spline edge is the third of four; repeat with it last, as the bug needs.
  const last = [93, 4, 72, 1, 10, 0, 20, 0, 11, 10, 21, 0, 72, 1, 10, 10, 20, 0, 11, 10, 21, 10, 72, 1, 10, 0, 20, 10, 11, 0, 21, 0, 72, 4, 94, 1, 73, 0, 74, 0, 95, 4, 96, 2, 40, 0, 40, 0, 40, 1, 40, 1, 10, 10, 20, 10, 10, 0, 20, 10];
  for (const loop of [edges, last]) {
    const art = readDxfArt(dxf({ entities: [[0, 'HATCH', 8, 'H', 10, 0, 20, 0, 30, 0, 2, 'SOLID', 70, 1, 71, 1, 91, 1, 92, 1, ...loop, 97, 1, 330, '2F', 75, 0, 76, 1, 98, 0]] }));
    assert.ok(Math.abs(area(art, art.items[0].id) - 100) < 1e-6, 'a 10 mm square');
  }
});

test('review: raised shapes stand on the thickest base plate; an outline is a repeat only with the same area', () => {
  const sq = (x0: number, y0: number, x1: number, y1: number) => ({ loops: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]] as [number, number][][], rule: 'nonzero' as const });
  const parts = buildArtSolids(wasm, { pieces: [{ sets: [sq(0, 0, 50, 20)], role: 'base', height: 3 }, { sets: [sq(5, 5, 10, 10)], role: 'raised', height: 1 }], base: 1, separate: false });
  const b = parts[0].solid.boundingBox();
  assert.ok(Math.abs(b.max[2] - b.min[2] - 4) < 1e-9, 'a 3 mm plate with 1 mm on it: 4 mm, not hidden inside');
  parts.forEach((p) => p.solid.delete());
  // A filled square and, over it, an unfilled circle of the same size: the circle is kept.
  const item: ArtItem = { id: 'i', label: 'i', layer: 'L', fills: [sq(0, 0, 10, 10)], outlines: [], open: 0 };
  const circle = Array.from({ length: 32 }, (_, k) => [5 + 5 * Math.cos((k / 32) * 2 * Math.PI), 5 + 5 * Math.sin((k / 32) * 2 * Math.PI)] as [number, number]);
  item.outlines.push(circle, [[0, 0], [10, 0], [10, 10], [0, 10]]);
  const sets = itemSets(item);
  assert.equal(sets.length, 2, 'the fill, and the circle (the square outline repeats the fill and is dropped)');
  assert.equal(sets[1].loops.length, 1);
  assert.equal(sets[1].loops[0].length, 32);
});

test('review: many loose lines join quickly', () => {
  // A 40,000-sided polygon as separate segments, shuffled: joined in place, not by copying the chain each time.
  const n = 40000;
  const pts = Array.from({ length: n }, (_, k) => [Math.cos((k / n) * 2 * Math.PI) * 100, Math.sin((k / n) * 2 * Math.PI) * 100] as [number, number]);
  const pieces = pts.map((p, k) => [p, pts[(k + 1) % n]]);
  for (let k = pieces.length - 1; k > 0; k--) {
    const j = (k * 7919) % (k + 1);
    [pieces[k], pieces[j]] = [pieces[j], pieces[k]];
  }
  const started = performance.now();
  const joined = joinPieces(pieces, 1e-6);
  const took = performance.now() - started;
  assert.ok(took < 2000, 'took ' + Math.round(took) + ' ms (copying the chain took about 5 s)');
  assert.equal(joined.rings.length, 1);
  assert.equal(joined.rings[0].length, n);
  assert.equal(joined.open.length, 0);
});

test('review: SVG class rules from <style> apply (Illustrator writes them so)', () => {
  const art = readSvgArt(svg(`<defs><style>.cls-1{fill:none;stroke:#000}.cls-2,.cls-3{fill-rule:evenodd}</style></defs><g id="Art"><rect class="cls-1" width="50" height="20"/><path class="cls-3" d="M60 0h20v20h-20zM65 5h10v10h-10z"/></g>`));
  const [frame, holed] = art.items;
  assert.equal(frame.fills.length, 0, 'fill:none from the class: an outline');
  assert.equal(frame.outlines.length, 1);
  assert.equal(holed.fills[0].rule, 'evenodd', 'from the second rule of a selector list');
});

test('grab one: a layer of many letters is gathered per plate it stands on, then by touch; pieces in reading order', () => {
  // Two 100 × 30 mm plates, the lower one first in the file; 15 letters on each; two touching squares and a lone one off the plates.
  const mm = (v: number) => (v * 72) / 25.4;
  const sq = (x: number, y: number, s = 4) => `${mm(x)} ${mm(y)} ${mm(s)} ${mm(s)} re f\n`;
  let letters = '';
  for (const y0 of [10, 60]) for (let k = 0; k < 15; k++) letters += sq(5 + k * 6, y0 + 10);
  letters += sq(150, 10) + sq(153.9, 10) + sq(200, 60);
  const content = `/OC /MC0 BDC ${mm(0)} ${mm(10)} ${mm(100)} ${mm(30)} re f ${mm(0)} ${mm(60)} ${mm(100)} ${mm(30)} re f EMC\n/OC /MC1 BDC ${letters}EMC`;
  const art = readPdfArt(pdf(content));
  const lettering = art.items.filter((i) => i.layer === 'Lettering');
  assert.deepEqual(
    lettering.map((i) => i.label),
    ['Group 1 · 15 shapes', 'Filled shape 2', 'Group 3 · 15 shapes', 'Group 4 · 2 shapes'],
    'the upper plate’s letters first; the lone square to its right; the lower plate; the touching pair below it',
  );
  const box = (id: string) => ringsBox(art.items.find((i) => i.id === id)!.fills.flatMap((f) => f.loops))!;
  assert.ok(Math.abs(box(lettering[0]!.id)[1] - 70) < 1e-3 && Math.abs(box(lettering[2]!.id)[1] - 20) < 1e-3);
  // One layer holding everything: the plate takes its letters with it.
  const one = (id: string, x0: number, y0: number, x1: number, y1: number): ArtItem => ({ id, label: id, layer: 'L', fills: [{ loops: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]], rule: 'nonzero' }], outlines: [], open: 0 });
  const list = [one('plate', 0, 0, 200, 40), ...Array.from({ length: 26 }, (_, k) => one('l' + k, 2 + k * 7, 5, 7 + k * 7, 15)), one('other', 300, 0, 310, 10)];
  let n = 0;
  const groups = groupShapes(list, [], 'L', () => 'g' + ++n);
  assert.deepEqual(groups.map((g) => g.label), ['Group 1 · 27 shapes', 'other 2']);
  // Review: shapes of only open lines are kept (their count), and thousands of loose ones stay quick.
  const lined = groupShapes([...list, { id: 'line', label: 'line', layer: 'L', fills: [], outlines: [], open: 3 }], [], 'L', () => 'g' + ++n);
  assert.equal(lined.at(-1)!.label, 'Open lines');
  assert.equal(lined.reduce((s, g) => s + g.open, 0), 3);
  const many = Array.from({ length: 5000 }, (_, k) => one('m' + k, (k % 100) * 10, Math.floor(k / 100) * 10, (k % 100) * 10 + 5, Math.floor(k / 100) * 10 + 5));
  const t0 = performance.now();
  assert.equal(groupShapes(many, [], 'L', () => 'g' + ++n).length, 5000);
  assert.ok(performance.now() - t0 < 3000, 'no pairwise pass over 5000 loose shapes');
  // Reading order: a box whose top reaches the middle of the row's first is in that row.
  const boxes: [string, [number, number, number, number]][] = [['tab', [186, 83, 196, 103]], ['right', [200, 81, 300, 111]], ['board', [34, 81, 184, 111]], ['top', [33, 152, 183, 182]], ['low', [0, 0, 10, 10]]];
  assert.deepEqual(byRows(boxes, (b) => b[1]).map((b) => b[0]), ['top', 'board', 'tab', 'right', 'low']);
});

test('the live view: each shape by its role, flat ones as a sheet on the plate they lie on, cuts out of the plate', () => {
  const sq = (x0: number, y0: number, x1: number, y1: number) => [{ loops: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as [number, number][]], rule: 'nonzero' as const }];
  const made = artPreviewSolids(wasm, [
    { id: 'plate', sets: sq(0, 0, 100, 30), role: 'base', height: 2 },
    { id: 'logo', sets: sq(5, 5, 15, 25), role: 'raised', height: 1 },
    { id: 'hole', sets: sq(40, 10, 50, 20), role: 'cut', height: 0.5, at: 2 },
    { id: 'text', sets: sq(60, 10, 90, 20), role: 'flat', height: 1, at: 2 },
    { id: 'other', sets: sq(0, 50, 100, 80), role: 'flat', height: 1, at: 0 },
    { id: 'empty', sets: [], role: 'flat', height: 1 },
  ]);
  try {
    const by = new Map(made.map((m) => [m.id, m]));
    assert.deepEqual([...by.keys()], ['plate', 'logo', 'hole', 'text', 'other'], 'one solid a shape; none for one without area');
    const z = (id: string) => by.get(id)!.solid.boundingBox();
    assert.deepEqual([z('plate').min[2], z('plate').max[2]], [0, 2]);
    assert.deepEqual([z('logo').min[2], z('logo').max[2]], [0, 3], 'raised from the table to 1 mm over the plate');
    assert.ok(Math.abs(by.get('plate')!.solid.volume() - (100 * 30 * 2 - 10 * 10 * 0.5)) < 1e-6, 'the cut taken out of the plate');
    assert.deepEqual([z('text').min[2], z('text').max[2]], [2, 2 + SKETCH_SHEET], 'a flat shape on the plate it lies on');
    assert.deepEqual([z('other').min[2], z('other').max[2]], [0, SKETCH_SHEET], 'one beside it on the table');
    assert.equal(by.get('hole')!.role, 'cut');
    assert.deepEqual([z('hole').min[2], z('hole').max[2]], [1.5, 1.5 + SKETCH_SHEET], 'a cut drawn on its floor');
  } finally {
    made.forEach((m) => m.solid.delete());
  }
});

test('a block with a hole through it and a wider recess at its top: two cuts, one deeper than the plate', () => {
  const circle = (cx: number, cy: number, r: number) => ({
    loops: [Array.from({ length: 64 }, (_, i) => [cx + r * Math.cos((i * Math.PI) / 32), cy + r * Math.sin((i * Math.PI) / 32)] as [number, number])],
    rule: 'nonzero' as const,
  });
  const block: ArtPiece = { sets: [{ loops: [[[0, 0], [10, 0], [10, 20], [0, 20]]], rule: 'nonzero' }], role: 'base', height: 3 };
  const recess: ArtPiece = { sets: [circle(5, 15, 3.75)], role: 'cut', height: 1 };
  const hole: ArtPiece = { sets: [circle(5, 15, 2.5)], role: 'cut', height: 5 };
  const [part] = buildArtSolids(wasm, { pieces: [block, recess, hole], base: 3, separate: false });
  try {
    // Centred: the drawing's (5, 15) is at (0, 5).
    const solidAt = (x: number, y: number, z: number) => {
      const probe = wasm.Manifold.cube([0.05, 0.05, 0.05], true).translate([x, y, z]);
      const hit = part.solid.intersect(probe);
      const yes = hit.volume() > 1e-5;
      probe.delete();
      hit.delete();
      return yes;
    };
    for (const z of [0.2, 1.5, 2.8]) assert.equal(solidAt(0, 5, z), false, 'the hole goes through, at ' + z + ' mm');
    assert.equal(solidAt(3.1, 5, 2.5), false, 'the recess, 1 mm deep');
    assert.equal(solidAt(3.1, 5, 1.5), true, 'its floor below that');
    assert.equal(solidAt(4.2, 5, 2.5), true, 'the block beyond the recess');
    const b = part.solid.boundingBox();
    assert.deepEqual(b.max.map((v, i) => Math.round((v - b.min[i]) * 1000) / 1000), [10, 20, 3]);
  } finally {
    part.solid.delete();
  }
  // In the live view the hole shows through the recess: its sheet on the table, the recess's on its floor with the hole left open.
  const view = artPreviewSolids(wasm, [
    { id: 'block', ...block },
    { id: 'recess', ...recess, at: 3 },
    { id: 'hole', ...hole, at: 3 },
  ]);
  try {
    const by = new Map(view.map((m) => [m.id, m.solid]));
    assert.deepEqual([by.get('hole')!.boundingBox().min[2], by.get('recess')!.boundingBox().min[2]], [0, 2]);
    const ring = Math.PI * (3.75 ** 2 - 2.5 ** 2) * SKETCH_SHEET;
    assert.ok(Math.abs(by.get('recess')!.volume() - ring) < ring * 0.01, 'the recess sheet is a ring');
  } finally {
    view.forEach((m) => m.solid.delete());
  }
});

test('shaping: chamfered and rounded edges, sloped sides, cuts from below and shapes stacked on raised ones', () => {
  const sq = (x0: number, y0: number, x1: number, y1: number) => ({ loops: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]] as [number, number][][], rule: 'nonzero' as const });
  const circle = (cx: number, cy: number, r: number) => ({
    loops: [Array.from({ length: 96 }, (_, i) => [cx + r * Math.cos((i * Math.PI) / 48), cy + r * Math.sin((i * Math.PI) / 48)] as [number, number])],
    rule: 'nonzero' as const,
  });
  const plate: ArtPiece = { sets: [sq(0, 0, 20, 10)], role: 'base', height: 3 };
  const volume = (pieces: ArtPiece[]) => {
    const parts = buildArtSolids(wasm, { pieces, base: 3, separate: false });
    try {
      assert.equal(parts.length, 1);
      assert.equal(parts[0].solid.decompose().length, 1);
      return parts[0].solid.volume();
    } finally {
      parts.forEach((p) => p.solid.delete());
    }
  };
  const near = (a: number, b: number, tol: number, what: string) => assert.ok(Math.abs(a - b) < tol, what + ': ' + a + ' should be ' + b);
  // A 1 mm chamfer round the top: half a square millimetre off each millimetre of edge, less the four corners met twice.
  near(volume([{ ...plate, edge: { kind: 'chamfer', size: 1 } }]), 600 - 60 * 0.5 + 4 / 3, 1e-6, 'chamfered top edge');
  // A 1 mm round, top and bottom: a quarter circle's corner off each edge.
  const quarter = 1 - Math.PI / 4;
  near(volume([{ ...plate, edge: { kind: 'round', size: 1 }, edgeBottom: true }]), 600 - 2 * 60 * quarter, 1, 'rounded top and bottom');
  // A 5 mm hole through, its rim chamfered 1 mm: the hole and a ring that narrows to it.
  const ring = Math.PI * ((3.5 ** 3 - 2.5 ** 3) / 3 - 2.5 ** 2);
  near(volume([plate, { sets: [circle(10, 5, 2.5)], role: 'cut', height: 5, edge: { kind: 'chamfer', size: 1 } }]), 600 - Math.PI * 2.5 ** 2 * 3 - ring, 0.3, 'chamfered rim');
  // Sides at 45°: a circle cut 2 mm deep is a cone narrowing by 2 mm; one deeper than its radius comes to a point.
  near(volume([plate, { sets: [circle(10, 5, 3)], role: 'cut', height: 2, slope: 45 }]), 600 - (Math.PI * 2 / 3) * (9 + 3 + 1), 0.1, 'cone cut');
  near(volume([plate, { sets: [circle(10, 5, 2)], role: 'cut', height: 5, slope: 45 }]), 600 - (Math.PI * 4 * 2) / 3, 0.1, 'cone to a point');
  // From below: a 1.5 mm pocket in the underside, the top left whole.
  const parts = buildArtSolids(wasm, { pieces: [plate, { sets: [circle(10, 5, 3)], role: 'cut', height: 1.5, fromBelow: true }], base: 3, separate: false });
  try {
    near(parts[0].solid.volume(), 600 - Math.PI * 9 * 1.5, 0.1, 'pocket from below');
    const probe = (z: number) => {
      const cube = wasm.Manifold.cube([0.05, 0.05, 0.05], true).translate([0, 0, z]);
      const hit = parts[0].solid.intersect(cube);
      const yes = hit.volume() > 1e-5;
      cube.delete();
      hit.delete();
      return yes;
    };
    assert.deepEqual([probe(0.5), probe(2.5)], [false, true], 'open at the bottom, closed at the top');
  } finally {
    parts.forEach((p) => p.solid.delete());
  }
  // Stacked: a block 2 mm on the plate, a smaller one 1 mm on the block (its own start, at 5 mm).
  near(volume([plate, { sets: [sq(2, 2, 18, 8)], role: 'raised', height: 2 }, { sets: [sq(5, 4, 15, 6)], role: 'raised', height: 1, at: 5 }]), 600 + 96 * 2 + 20, 1e-6, 'stacked');
  // A raised shape that leans in: a 10 mm square 2 mm high at 45° is a frustum 10 to 6 mm across.
  near(volume([plate, { sets: [sq(5, 0, 15, 10)], role: 'raised', height: 2, slope: 45 }]), 600 + (2 / 3) * (100 + 36 + 60), 1e-3, 'sloped sides');
  // A cut from the top takes away all above it: through a raised shape it only partly lies under.
  near(volume([plate, { sets: [sq(0, 0, 10, 10)], role: 'raised', height: 2 }, { sets: [sq(8, 2, 12, 8)], role: 'cut', height: 1 }]), 600 + 200 - 24 - 2 * 6 * 2, 1e-6, 'cut through what stands over it');
  // Settings that cannot be made are refused in words.
  assert.throws(() => checkShaping({ role: 'base', height: 3, slope: 10 }), /plate stands straight up/);
  assert.throws(() => checkShaping({ role: 'raised', height: 1, slope: 75 }), /from 0° \(straight\) to 60°/);
  assert.throws(() => checkShaping({ role: 'raised', height: 1, edge: { kind: 'round', size: 2 } }), /does not fit a shape 1 mm high/);
  assert.throws(() => checkShaping({ role: 'base', height: 3, edge: { kind: 'chamfer', size: 2 }, edgeBottom: true }), /1.5 mm or less, as it is on the bottom edge too/);
  // In the live view a cut from below is drawn on its floor, seen from underneath.
  const view = artPreviewSolids(wasm, [
    { id: 'plate', ...plate },
    { id: 'pocket', sets: [circle(10, 5, 3)], role: 'cut', height: 1.5, fromBelow: true, at: 3 },
  ]);
  try {
    const pocket = view.find((m) => m.id === 'pocket')!.solid.boundingBox();
    assert.deepEqual([pocket.min[2], pocket.max[2]].map((v) => Math.round(v * 1000) / 1000), [1.5 - SKETCH_SHEET, 1.5]);
  } finally {
    view.forEach((m) => m.solid.delete());
  }
});
