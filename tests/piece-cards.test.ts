import test from 'node:test';
import assert from 'node:assert/strict';
import { PIECE_CARDS, PIECE_GROUPS, cardNeeds, cardPicture, packHas, pieceCards } from '../src/piece-cards.ts';
import { ALL_SPECIAL_PIECES, specialTrackParams } from '../src/special-pieces.ts';
import { defaultStartingGrid } from '../src/geometry/starting-grid.ts';
import { defaultTrack, validateTrack } from '../src/track.ts';
import type { TrackPiece } from '../src/geometry/import-track.ts';
import type { PackPiece } from '../src/library-database.ts';
import type { TrackParams } from '../src/track.ts';

const road = (lanes: number, over: object = {}) =>
  ({ ...defaultTrack(), lanes, width: lanes === 1 ? 100 : 100 * lanes, laneSpacing: 100, ...over }) as TrackParams;
const piece = (params: object) => ({ track: { params } }) as unknown as PackPiece;
const card = (id: string) => PIECE_CARDS.find((c) => c.id === id)!;

test('Add pieces has every special piece, each once, and every card a picture and a line of text', () => {
  const specials = PIECE_CARDS.flatMap((c) => c.special ?? []);
  // The power feed is a straight with openings, not a shape of its own.
  const known = ALL_SPECIAL_PIECES.map(([id]) => id).filter((id) => id !== 'powerFeed');
  assert.ok(PIECE_CARDS.some((c) => c.id === 'powerFeed'));
  assert.deepEqual([...specials].sort(), [...known].sort());
  assert.equal(new Set(PIECE_CARDS.map((c) => c.id)).size, PIECE_CARDS.length);
  for (const lanes of [1, 2, 3])
    for (const c of PIECE_CARDS) {
      assert.match(cardPicture(c, road(lanes)), /^<svg/, c.id + ' on ' + lanes);
      assert.ok(c.name && c.text, c.id);
    }
});

test('a card is dimmed exactly when the road cannot have the piece', () => {
  for (const lanes of [1, 2, 3])
    for (const c of PIECE_CARDS.filter((c) => c.special)) {
      let fits = true;
      try {
        validateTrack(specialTrackParams(c.special!, road(lanes)));
      } catch {
        fits = false;
      }
      assert.equal(cardNeeds(c, lanes) === '', fits, c.id + ' on ' + lanes + ': ' + cardNeeds(c, lanes));
    }
  assert.equal(cardNeeds(card('turnout'), 2), 'Needs a one-lane pack');
  assert.equal(cardNeeds(card('straight'), 1), '');
  // Without a pack the road can still change, so nothing is dimmed.
  assert.doesNotMatch(pieceCards(road(1), false), /pc-no/);
  assert.match(pieceCards(road(1), true), /pc-no/);
});

test('a card says whether the pack has the piece already', () => {
  const p = road(2);
  const grid = { ...p, kind: 'straight', length: 200, startingGrid: defaultStartingGrid({ ...p, kind: 'straight', length: 200 } as TrackPiece) };
  const pack = [piece({ ...p, kind: 'curve', radius: 300, angle: 45 }), piece(grid), piece(specialTrackParams('hairpin', p))];
  assert.deepEqual(PIECE_CARDS.filter((c) => packHas(c, pack)).map((c) => c.id), ['grid', 'curve', 'hairpin']);
  assert.equal(packHas(card('straight'), [piece({ ...p, kind: 'straight' })]), true);
});

test('every group has its cards on the page under its own name', () => {
  const html = pieceCards(road(2), true);
  for (const g of PIECE_GROUPS) {
    assert.ok(html.includes('data-group="' + g.id + '"'), g.id);
    assert.ok(html.includes('<h3>' + g.title + '</h3>'), g.title);
  }
  for (const c of PIECE_CARDS) assert.ok(html.includes('data-card="' + c.id + '"') && html.includes('aria-label="' + c.name + '"'), c.id);
});

test('a straight counts as a power feed only with openings for the wires', () => {
  const straight = { ...road(2), kind: 'straight', length: 200 };
  assert.equal(packHas(card('powerFeed'), [piece(straight)]), false);
  assert.equal(packHas(card('powerFeed'), [piece({ ...straight, braidFeedSide: 'both', braidFeedStations: [0.5] })]), true);
});
