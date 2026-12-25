// The menus of STL Edit: every tool has a place, and only what can be used now can be clicked.
import assert from 'node:assert/strict';
import test from 'node:test';
import { ADD_GROUPS, addDetail, addPageMarkup, designMenu, EDIT_SECTIONS, editTool, faceTools, partRows, railFoot, railHead, sectionNav, sectionOf, stepRows, toolGrid, toolKeyOf, viewOfStep, type ToolKey } from '../src/edit-menus.ts';
import { featureNames } from '../src/design.ts';

const all = (html: string, name: string) => [...html.matchAll(new RegExp(name + '="([^"]+)"', 'g'))].map((m) => m[1]);

test('every tool that changes a part is in one section', () => {
  const tabs = [...Object.keys(featureNames), 'move-face', 'trim-face', 'trim-top', 'split', 'tilt', 'hollow', 'text', 'shape', 'cut-shape', 'transform', 'reshape', 'mould', 'simplify', 'copies', 'combine-parts', 'align-parts'];
  assert.deepEqual(tabs.filter((t) => !sectionOf(t)), []);
  const tools = EDIT_SECTIONS.flatMap((s) => s.tools);
  assert.equal(new Set(tools).size, tools.length, 'no tool twice');
  for (const s of EDIT_SECTIONS) if (s.first) assert.ok(s.tools.includes(s.first), s.id);
});
test('one section is lit, and an empty design offers only Repair', () => {
  assert.equal(sectionNav('cut').split('aria-current').length, 2);
  const shut = [...sectionNav('faces', false).matchAll(/data-section="(\w+)"[^>]* disabled/g)].map((m) => m[1]);
  assert.deepEqual(shut, EDIT_SECTIONS.map((s) => s.id).filter((id) => id !== 'repair'));
});
test('the buttons of one tool know their own side', () => {
  assert.equal(toolKeyOf('transform', 'size'), 'size');
  assert.equal(toolKeyOf('transform'), 'move');
  assert.equal(toolKeyOf('copies', 'ring'), 'ring');
  assert.equal(viewOfStep({ type: 'transform', scale: 1, rotate: [0, 0, 90], move: [0, 0, 0] }), 'turn');
  assert.equal(viewOfStep({ type: 'transform', scale: 2, rotate: [0, 0, 0], move: [1, 0, 0] }), 'size');
  assert.equal(viewOfStep({ type: 'reshape', mode: 'offset' }), 'grow');
  assert.equal(viewOfStep({ type: 'copies', kind: 'row' }), 'row');
  const pressed = [...toolGrid(['move', 'turn'] as ToolKey[], 'turn').matchAll(/data-tool="(\w+)"[^>]*aria-pressed="true"/g)].map((m) => m[1]);
  assert.deepEqual(pressed, ['turn']);
});
test('a chosen face offers what works on a face', () => {
  const flat = all(faceTools({ planar: true, faceCount: 1 } as Parameters<typeof faceTools>[0]), 'data-tool');
  for (const key of ['push', 'hole', 'text', 'edge']) assert.ok(flat.includes(key), key);
});
test('names typed by a person are shown as text', () => {
  const bad = '<b onclick="x">&';
  const rows = partRows({ parts: [{ id: 'a"b', name: bad, size: '1 mm' }], selected: new Set(), hidden: new Set(), joining: true });
  for (const html of [rows, railHead(bad, 1, ''), stepRows([{ id: 's', type: 'copies', kind: 'copy', partId: 'p' }] as Parameters<typeof stepRows>[0], [], () => bad, null)]) assert.ok(!html.includes('<b onclick'), html);
});
test('parts can be ticked only while joining', () => {
  const rows = (joining: boolean) => partRows({ parts: ['p', 'q'].map((id) => ({ id, name: 'Block', size: '1 mm' })), selected: new Set(['p']), hidden: new Set(), joining });
  assert.equal(all(rows(false), 'data-include-part').length, 0);
  assert.equal(all(rows(true), 'data-include-part').length, 2);
});
test('the foot says what fits, and the page shows every way to add', () => {
  assert.notEqual(railFoot(0, { width: 200, depth: 200 }, 1), railFoot(1, { width: 200, depth: 200 }, 1));
  const cards = all(addPageMarkup(), 'data-ap-card');
  assert.deepEqual(cards.sort(), ADD_GROUPS.flatMap((g) => g.cards.map((c) => c.id)).sort());
  for (const id of cards) assert.ok(addDetail(id, '').foot.includes('data-ap-put'), id);
  assert.deepEqual(all(designMenu(), 'data-action'), ['new-design', 'import-context', 'rename', 'save-stl-part']);
  for (const s of EDIT_SECTIONS) for (const k of s.tools) assert.ok(editTool(k).name && (editTool(k).tab || editTool(k).action), k);
});
