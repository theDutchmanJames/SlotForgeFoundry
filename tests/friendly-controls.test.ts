import test from 'node:test';
import assert from 'node:assert/strict';
import { JOINT_VIEWS, PICKS, jointPicker, laneDrawing, pickFor, pickWord, splitHint } from '../src/friendly-controls.ts';
import { trackInspector } from '../src/inspector.ts';
import { newProject } from '../src/project.ts';
import { defaultTrack } from '../src/track.ts';
import { specialTrackParams } from '../src/special-pieces.ts';
import { TRACKSIDE_SHAPES } from '../src/geometry/trackside.ts';

const options = (...list: [string, string][]) => list.map(([value, text]) => ({ value, text }));

test('a short choice becomes buttons, a long one stays a list', () => {
  assert.deepEqual(pickFor('anything', options(['a', 'Off'], ['b', 'Solid'], ['c', 'Dashed'])), {});
  assert.equal(pickFor('anything', options(['a', 'One']), ), null);
  assert.equal(pickFor('anything', options(['a', 'A'], ['b', 'B'], ['c', 'C'], ['d', 'D'])), null);
  assert.equal(pickFor('anything', options(['a', 'A rather long answer'], ['b', 'Another long answer'])), null);
  assert.ok(pickFor('borderSide', options(['none', 'None'], ['outer', 'Outside'], ['inner', 'Inside'], ['both', 'Both']))!.art);
});

test('a button says the short word where there is one, and the text of the list otherwise', () => {
  const count = pickFor('count_startClips', options(['', 'Same as between parts'], ['1', '1']))!;
  assert.equal(pickWord(count, { value: '', text: 'Same as between parts' }, 'count_startClips'), 'Same');
  assert.equal(pickWord(count, { value: '', text: 'Automatic (2)' }, 'count_seamClips'), 'Automatic (2)');
  assert.equal(pickWord(PICKS.spSide, { value: 'right', text: 'Right lane · mirrored' }), 'Right lane');
  assert.equal(pickWord({}, { value: 'x', text: 'Its own text' }), 'Its own text');
});

test('every trackside shape has a picture', () => {
  for (const name of ['tracksideShape', 'tracksideShapeInner'].filter((n) => PICKS[n]))
    for (const [value] of TRACKSIDE_SHAPES) assert.match(PICKS[name].art!(value), /^<svg/, name + ' ' + value);
});

test('a long explanation keeps its first sentence and folds the rest', () => {
  assert.equal(splitHint('Short.'), null);
  const [first, rest] = splitHint('Every piece has the same width at its ends. ' + 'The borders of two pieces then meet without a step, whichever two you join, on every corner.')!;
  assert.equal(first, 'Every piece has the same width at its ends.');
  assert.match(rest, /^The borders/);
  // A number is not the end of a sentence.
  assert.equal(splitHint('Use a 0.5 mm wall and a 1.25 mm floor ' + 'and so on '.repeat(12)), null);
});

test('the lane drawing is to scale and says how many lanes there are', () => {
  const two = laneDrawing(2, 100, 200);
  assert.match(two, /aria-label="2 lanes on the road"/);
  assert.deepEqual([...two.matchAll(/d="M([\d.]+) 6v30" stroke="var/g)].map((m) => Number(m[1])), [77, 223]);
  assert.match(laneDrawing(1, 100, 100), /aria-label="1 lane on the road"/);
  assert.equal(laneDrawing(2.5, 100, 200), '');
  assert.equal(laneDrawing(0, 100, 200), '');
  assert.equal((laneDrawing(3, NaN, NaN).match(/var\(--d-slot\)/g) ?? []).length, 3);
});

test('the joint drawing offers the borders only on a piece with borders', () => {
  assert.equal(JOINT_VIEWS.length, 4);
  assert.match(jointPicker(true), /data-joint-show="border"/);
  assert.doesNotMatch(jointPicker(false), /data-joint-show="border"/);
});

test('no section of a piece has an empty fold or the same section twice', () => {
  const project = newProject();
  project.mode = 'track';
  for (const params of [defaultTrack(), { ...defaultTrack(), kind: 'straight', length: 200, borderSide: 'both' }, specialTrackParams('pit', { ...defaultTrack(), width: 200, laneSpacing: 100 })])
    for (const tab of ['geometry', 'profile', 'borders', 'markings', 'trackside', 'joints', 'print']) {
      project.track.params = params as typeof project.track.params;
      const html = trackInspector(project, tab);
      assert.doesNotMatch(html, /<div class="details-body"><\/div>/, tab);
      const heads = [...html.matchAll(/<details (?!class="more")[^>]*><summary><span>([^<]+)</g)].map((m) => m[1]);
      assert.equal(new Set(heads).size, heads.length, tab + ': ' + heads.join(', '));
    }
});
