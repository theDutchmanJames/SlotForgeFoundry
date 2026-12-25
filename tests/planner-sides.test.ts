// The edges of a placed section and what the plan draws along them.
import assert from 'node:assert/strict';
import test from 'node:test';
import { beside, marksSvg } from '../src/planner-sides.ts';
import { layoutPart, newLayout, validateLayout } from '../src/planner-model.ts';
import type { Vec2 } from '../src/types.ts';

const edges = { left: [[0, 100], [200, 100]] as Vec2[], right: [[0, -100], [200, -100]] as Vec2[] };

test('beside moves an edge away from the road on either side', () => {
  assert.deepEqual(beside(edges.left, 'left', () => 20).map(([, y]) => y), [120, 120]);
  assert.deepEqual(beside(edges.right, 'right', () => 20).map(([, y]) => y), [-120, -120]);
});

test('the plan draws a border, a line, a kerb and a barrier on their own side', () => {
  const svg = marksSvg(edges, { left: { border: [22, 22], line: true }, right: { kerb: true, barrier: 3 } });
  // The plan has y downwards: left of a road along x is up, so negative.
  assert.match(svg, /pm-new-border" points="0,-100 200,-100 200,-122 0,-122"/);
  assert.match(svg, /pm-line" points="0,-93 200,-93"/);
  assert.match(svg, /pm-kerb red" points="0,95 200,95"/);
  assert.match(svg, /pm-new-barrier" points="0,103 200,103"/);
  assert.equal(marksSvg(edges, {}), '');
});

test('a line beside a kerb is not hidden under it', () => {
  assert.match(marksSvg(edges, { left: { line: true, kerb: true } }), /pm-line" points="0,-87 200,-87"/);
});

test('a layout keeps apart what it set itself, and refuses a faulty list', () => {
  assert.equal(layoutPart('tracksideSide'), 'barriers');
  assert.equal(layoutPart('whiteLineRoad'), 'lines');
  assert.equal(layoutPart('roadTexture'), 'surface');
  assert.equal(layoutPart('width'), null);
  const file = (extra: object) => ({ ...newLayout(), format: 'slotforge-layout', version: 1, name: 'A', nodes: [], sources: { s1: { name: 'Straight', track: { params: {} }, ...extra } } });
  assert.doesNotThrow(() => validateLayout(file({})));
  assert.doesNotThrow(() => validateLayout(file({ own: ['barriers', 'surface'], from: { collectionId: 'a', pieceId: 'b' } })));
  for (const bad of [{ own: 'barriers' }, { own: ['width'] }, { from: null }, { from: { collectionId: 5 } }, { from: { collectionId: 'a', special: {} } }])
    assert.throws(() => validateLayout(file(bad)), /Invalid layout piece recipe/, JSON.stringify(bad));
});
