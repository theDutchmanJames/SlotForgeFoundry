import assert from 'node:assert/strict';
import test from 'node:test';
import { readSvg } from '../src/drawings/svg.ts';

test('a group with an empty id and no inkscape:label keeps its parent layer', () => {
  const { paths } = readSvg(
    '<svg><g id="road"><g id=""><path d="M0 0h10"/></g></g></svg>',
  );
  assert.equal(paths.length, 1);
  assert.equal(paths[0].layer, 'road');
});

test('a group with an empty id at the top stays on layer 0, not null', () => {
  const { paths } = readSvg('<svg><g id=""><path d="M0 0h10"/></g></svg>');
  assert.equal(paths[0].layer, '0');
});
