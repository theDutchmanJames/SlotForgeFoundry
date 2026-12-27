// A kit's parts sorted over the plates by colour, for a printer with one, two or four filaments.
import assert from 'node:assert/strict';
import test from 'node:test';
import { packByColour, plateLines } from '../src/kit-extras.ts';
import { plateCount } from '../src/plate-colours.ts';

const PLATE = { width: 200, depth: 200, margin: 5 };
const NAMES = ['Walls', 'Roof', 'Trim', 'Doors', 'Base', 'Frames'];
const parts = Array.from({ length: 34 }, (_, i) => {
  const c = i % 7;
  return { id: i, size: c < 2 ? [120, 90 + i] : [20 + i, 14], colour: c === 6 ? null : { name: NAMES[c], face: 0x111111 * (c + 1) } };
});

for (const most of [0, 1, 2, 4])
  test(`at most ${most || 'any number of'} colours on a plate: every part once, none on another`, () => {
    const placed = packByColour(parts, PLATE, most);
    assert.deepEqual(placed.map((q) => q.part.id), parts.map((p) => p.id), 'in the order of the parts');
    const plates = Math.max(...placed.map((q) => q.plate)) + 1;
    for (let p = 0; p < plates; p++) {
      const on = placed.filter((q) => q.plate === p);
      assert.ok(on.length, `plate ${p + 1} is not empty`);
      if (most) assert.ok(new Set(on.map((q) => q.part.colour?.face)).size <= most, `plate ${p + 1}`);
      for (const [i, a] of on.entries()) {
        assert.ok(a.x + a.size[0] <= 190.001 && a.y + a.size[1] <= 190.001);
        for (const b of on.slice(i + 1)) assert.ok(a.x + a.size[0] <= b.x || b.x + b.size[0] <= a.x || a.y + a.size[1] <= b.y || b.y + b.size[1] <= a.y);
      }
    }
    const lines = plateLines(placed);
    assert.equal(lines.length, plates);
    assert.equal(lines.join().match(/(\d+) parts?/g)!.reduce((n, w) => n + parseInt(w), 0), parts.length);
  });

test('how many plates, in words', () => {
  assert.equal(plateCount([], PLATE, 1), '');
  const small = [0, 1, 2].map((i) => ({ size: [20, 20], colour: { face: i } }));
  assert.equal(plateCount(small, PLATE, 0), '1 plate for 3 colours.');
  assert.equal(plateCount(small, PLATE, 1), '3 plates for 3 colours, 2 more than with the colours mixed.');
  assert.equal(plateCount(small, PLATE, 4), '1 plate for 3 colours.');
});

test('one colour under two names is one colour on the plate', () => {
  const placed = packByColour([{ size: [20, 20], colour: { name: 'Doors', face: 5 } }, { size: [20, 20], colour: { name: 'Windows and trim', face: 5 } }], PLATE, 1);
  assert.deepEqual(plateLines(placed), ['- Plate 1: #000005 (Doors), 2 parts.']);
});
