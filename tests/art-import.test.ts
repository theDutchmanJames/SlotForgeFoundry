// Layered drawing to 3D: reading DXF, SVG and PDF (Illustrator) drawings as layers of items, guessing
// what each item is for, and extruding them into a solid.
import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import Module from 'manifold-3d';
import { itemSets, mtextContent, nurbsPoints, readDxfArt, ringsBox, suggestRoles, type Art, type ArtItem } from '../src/drawings/art.ts';
import { readSvgArt } from '../src/drawings/svg.ts';
import { readPdfArt } from '../src/drawings/pdf-art.ts';
import { readArt } from '../src/drawings/art-read.ts';
import { buildArtSolids, type ArtPiece } from '../src/geometry/art-solid.ts';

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
  assert.throws(() => buildArtSolids(wasm, { pieces: [{ ...logo, role: 'cut' }], base: 1, separate: false }), /choose a base shape/);
  assert.throws(() => buildArtSolids(wasm, { pieces: [{ ...plateA, height: 0 }], base: 1, separate: false }), /between 0.2 and 50/);
});
