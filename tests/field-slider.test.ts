import test from 'node:test';
import assert from 'node:assert/strict';
import { slider } from '../src/ui.ts';

const attr = (html: string, name: string) => html.match(new RegExp(' ' + name + '="([^"]*)"'))?.[1];

test('a field slider ends inside its range, so a cut at either end is still in the part', () => {
  // The arc read from a mesh: 75° to 105.001°.
  const s = slider('splitAngle', 'Split angle', 75, 105.001, 90, 0.1, ['start', 'end']);
  assert.equal(attr(s, 'min'), '75.0');
  assert.equal(attr(s, 'max'), '105.0');
  assert.equal(attr(s, 'data-slide'), 'splitAngle');
  assert.equal(attr(s, 'data-slide-min'), 'start');
  assert.equal(attr(s, 'data-slide-max'), 'end');
  assert.equal(attr(s, 'name'), undefined, 'the slider has no name: its field is the setting');
  // A part from 20.64 to 379.36 mm.
  const p = slider('position', 'Plane position', 20.64, 379.36, 200);
  assert.equal(attr(p, 'min'), '20.7');
  assert.equal(attr(p, 'max'), '379.3');
  assert.equal(attr(p, 'value'), '200');
});
