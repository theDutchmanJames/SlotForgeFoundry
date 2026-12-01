import assert from 'node:assert/strict';
import test from 'node:test';
import { textOutline } from '../src/text-outline.ts';

test('a browser that gives no 2D canvas gets a plain message, not a crash on null', (t) => {
  const g = globalThis as { document?: unknown };
  const before = g.document;
  g.document = { createElement: () => ({ getContext: () => null }) };
  t.after(() => {
    g.document = before;
  });
  assert.throws(() => textOutline('Pit', 5, null), /cannot draw text outlines/);
});
