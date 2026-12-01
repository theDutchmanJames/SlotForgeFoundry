import assert from 'node:assert/strict';
import test from 'node:test';
import { readDxf } from '../src/drawings/dxf.ts';

const dxf = (tags: (string | number)[]) =>
  [0, 'SECTION', 2, 'HEADER', 9, '$INSUNITS', 70, 4, 0, 'ENDSEC',
    0, 'SECTION', 2, 'ENTITIES', ...tags, 0, 'ENDSEC', 0, 'EOF'].join('\n');

test('a polyline vertex without its 20 group is refused as an incomplete vertex list', () => {
  assert.throws(
    () => readDxf(dxf([0, 'LWPOLYLINE', 10, 0, 20, 0, 10, 10, 10, 20, 20, 5])),
    /incomplete vertex list/,
  );
});

test('a complete polyline still reads every vertex', () => {
  const { paths } = readDxf(dxf([0, 'LWPOLYLINE', 10, 0, 20, 0, 10, 10, 20, 5]));
  assert.deepEqual(paths[0].points, [[0, 0], [10, 5]]);
});
