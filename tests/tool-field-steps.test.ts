// Every number field of the solid tools' panels starts at a value its own min and step allow: a browser refuses
// a form with an invalid field even when it is hidden (the Triangle size once blocked every Reduce triangles edit).
import test from 'node:test';
import assert from 'node:assert/strict';
import { solidToolControls } from '../src/solid-tool-controls.ts';

test('each number field starts at a value its min and step allow', () => {
  const ops: Record<string, object[]> = {
    simplify: [{}, { remesh: 0.5 }],
    reshape: [{}, { mode: 'offset', amount: -0.15 }, { mode: 'outside', amount: 1, detail: 0.1 }],
    mould: [{}, { split: 12.3 }],
    hollow: [{}, { drain: { count: 2, diameter: 3 }, infill: { cell: 10, wall: 0.8 } }],
  };
  for (const [tab, list] of Object.entries(ops))
    for (const op of list) {
      const html = solidToolControls(tab, op);
      for (const input of html.match(/<input type="number"[^>]*>/g) ?? []) {
        const attr = (name: string) => input.match(new RegExp(' ' + name + '="([^"]*)"'))?.[1];
        const value = attr('value');
        if (!value) continue;
        const n = Number(value),
          min = Number(attr('min') ?? 0),
          step = attr('step');
        const name = attr('name');
        if (attr('min') != null) assert.ok(n >= min, tab + ' ' + name + ': ' + n + ' under ' + min);
        if (step && step !== 'any') {
          const k = (n - (attr('min') != null ? min : 0)) / Number(step);
          assert.ok(Math.abs(k - Math.round(k)) < 1e-6, tab + ' ' + name + ': ' + n + ' is off its step ' + step + ' from ' + min);
        }
      }
    }
});
