// Help & Guides: every page and tool has an article, and the articles hang together and use the names on screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { FIRST_STEPS, GROUPS, HELP_TOPICS, opensFromHelp, searchHelp, topicOfTool } from '../src/help.ts';
import { featureNames, solidNames } from '../src/design.ts';
import { editorNavigation, faceActions, trackNavigation } from '../src/inspector.ts';

const src = new URL('../src/', import.meta.url);
const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => /\.(ts|js)$/.test(f) && !/^help[\\/.]/.test(f));
const source = files.map((f) => readFileSync(new URL(f.replaceAll('\\', '/'), src), 'utf8')).join('\n');
const tabs = (html: string) => [...html.matchAll(/data-tab="([^"]+)"/g)].map((m) => m[1]);

test('every page, tool window and tool has an article', () => {
  // What the pills name: helpPill('home') and so on; the settings column builds its own from the open tab.
  const pills = [...source.matchAll(/helpPill\('([^']+)'\)/g)].map((m) => m[1]);
  for (const page of ['home', 'library', 'settings', 'planner', 'buildings', 'layered', 'sketch', 'packs']) assert.ok(pills.includes(page), `${page} has a pill`);
  const tools = new Set([
    ...pills,
    'repair',
    'brush',
    ...tabs(trackNavigation('geometry')).map((t) => 'track/' + t),
    ...[
      'measure',
      'align-parts',
      'combine-parts',
      ...Object.keys(solidNames),
      ...Object.keys(featureNames),
      ...tabs(editorNavigation({ tab: 'select', hasSketches: true })),
      ...tabs(faceActions('select', { planar: true, faceCount: 1 } as Parameters<typeof faceActions>[1])),
    ].map((t) => 'editor/' + t),
  ]);
  assert.ok(tools.size > 40, `found ${tools.size} tools`);
  assert.deepEqual([...tools].filter((t) => !topicOfTool(t)), [], 'tools without an article');
});

test('article ids and tools are unique, every related id exists, and each article has its parts', () => {
  const ids = HELP_TOPICS.map((t) => t.id);
  assert.equal(new Set(ids).size, ids.length, 'ids are unique');
  const tools = HELP_TOPICS.flatMap((t) => t.tools ?? []);
  assert.equal(new Set(tools).size, tools.length, 'a tool has one article');
  const all = new Set(ids);
  assert.ok(!all.has('home-page'), '"home-page" is the start page of Help itself');
  for (const [, , id] of FIRST_STEPS) assert.ok(all.has(id), `first step ${id}`);
  for (const t of HELP_TOPICS) {
    assert.ok(t.title && t.note && t.body, `${t.id} has a title, a plain-words line and a body`);
    for (const r of t.related ?? []) assert.ok(all.has(r) && r !== t.id, `${t.id} is related to ${r}`);
    for (const [, cls] of t.body.matchAll(/class="([^"]+)"/g)) assert.ok(['help-list', 'help-howto', 'help-tip'].includes(cls), `${t.id}: class ${cls}`);
    assert.ok(!/<a\s|style=|<script/i.test(t.body), `${t.id} has no links, styles or scripts`);
    for (const tag of ['ol', 'ul', 'li', 'p', 'b']) assert.equal(t.body.split(`<${tag}>`).length + t.body.split(`<${tag} `).length - 1, t.body.split(`</${tag}>`).length, `${t.id}: <${tag}> is closed`);
  }
});

test('names in bold are the names on screen', () => {
  const wrong: string[] = [];
  const screen = source.replaceAll('&amp;', '&').replaceAll('\\u2019', '’');
  for (const t of HELP_TOPICS)
    for (const [, words] of t.body.matchAll(/<b>([^<]+)<\/b>/g)) {
      if (words === 'Tip:') continue;
      for (const name of words.split(' › ')) if (!screen.includes(name)) wrong.push(`${t.id}: ${name}`);
    }
  assert.deepEqual(wrong, []);
});

test('only pages and tools that need nothing picked first open from Help', () => {
  for (const t of ['home', 'planner', 'track/joints', 'editor/mould']) assert.ok(opensFromHelp(t), t);
  for (const t of ['editor/hole', 'editor/loft', 'sketch', 'repair']) assert.ok(!opensFromHelp(t), t);
});

test('search finds articles by name first, then by what they say', () => {
  assert.equal(searchHelp('hollow out')[0].id, 'hollow');
  assert.equal(searchHelp('  MOULD ')[0].id, 'mould');
  assert.ok(searchHelp('screw').some((t) => t.id === 'hole'));
  assert.deepEqual(searchHelp('   '), []);
  assert.deepEqual(searchHelp('(.*'), []); // no word in it
  assert.deepEqual(searchHelp('xyzzy'), []);
  assert.equal(GROUPS.reduce((n, g) => n + g.topics.length, 0), HELP_TOPICS.length);
});
