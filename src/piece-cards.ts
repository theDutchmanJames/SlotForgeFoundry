// The cards of the Add pieces page: every piece there is, in the groups people
// look for them in, each with a picture and a line on what it is for.
import { esc, icon } from './ui.ts';
import { defaultStartingGrid } from './geometry/starting-grid.ts';
import { trackThumbnail } from './library-view.ts';
import { DIGITAL_BADGE, isDigitalSpecial, specialPieceName, specialShelfType, specialTrackParams } from './special-pieces.ts';
import { TWO_LANE_ONLY } from './pack-specials.ts';
import type { TrackParams } from './track.ts';
import type { TrackPiece } from './geometry/import-track.ts';
import type { PackPiece } from './library-database.ts';

/** One piece to add. shape is what the page draws; special names a special piece. */
export interface PieceCard {
  id: string;
  shape: 'straight' | 'curve' | 'freeform' | 'flowing' | 'bezier' | 'special';
  special?: string;
  name: string;
  text: string;
}
const special = (id: string, text: string): PieceCard => ({ id, shape: 'special', special: id, name: specialPieceName(id), text });
export const PIECE_GROUPS: readonly { id: string; title: string; text: string; cards: PieceCard[] }[] = [
  {
    id: 'straight', title: 'Straights', text: 'The basics, in any length.',
    cards: [
      { id: 'straight', shape: 'straight', name: 'Straight', text: 'Any length you like.' },
      { id: 'grid', shape: 'straight', name: 'Starting grid', text: 'A straight with grid boxes.' },
    ],
  },
  {
    id: 'corner', title: 'Corners', text: 'Radii that fit side by side, and tighter ones.',
    cards: [
      { id: 'curve', shape: 'curve', name: 'Corner', text: 'Choose R1 to R8 and an angle.' },
      special('hairpin', 'A tight hairpin where the lanes swap twice.'),
      special('r0Crossover', 'Tighter than R1, with crossing lanes.'),
      special('duel', 'A corner that opens up at the exit.'),
    ],
  },
  {
    id: 'draw', title: 'Draw your own', text: 'For shapes that are not a plain corner.',
    cards: [
      { id: 'flowing', shape: 'flowing', name: 'Flowing curve', text: 'An S-bend or a smooth sweep.' },
      { id: 'freeform', shape: 'freeform', name: 'Free path', text: 'Straights and bends, one after another.' },
      { id: 'bezier', shape: 'bezier', name: 'Bezier path', text: 'A whole track, shaped with handles.' },
    ],
  },
  {
    id: 'cross', title: 'Crossings and chicanes', text: 'Pieces that upset the rhythm.',
    cards: [special('crossover', 'The two lanes change sides.'), special('curvedCrossover', 'The lanes change sides in a bend.'), special('diamond', 'Two roads cross at one level.'), special('chicane', 'A quick left and right.')],
  },
  { id: 'timing', title: 'Timing', text: 'For lap counting.', cards: [special('timing', 'Room for lap sensors under the slots.')] },
  {
    id: 'pit', title: 'Pit lane', text: 'A lane beside the road, whole or in parts.',
    cards: [
      special('pit', 'Entry, bay and exit in one piece.'),
      special('curvedPitLane', 'The pit lane runs along a bend.'),
      special('pitEntry', 'Where the pit lane splits off.'),
      special('pitExit', 'Where it joins the road again.'),
      special('turnout', 'One lane splits in two.'),
    ],
  },
  {
    id: 'digital', title: 'Digital', text: 'For digital track, where cars can change lanes.',
    cards: [
      special('laneChange', 'From one lane to the other.'),
      special('curvedLaneChange', 'A lane change along a bend.'),
      special('crossLaneChange', 'Both ways at once, in an X.'),
      special('hairpinLaneChange', 'A lane change on the way round.'),
      special('digitalPit', 'A car is sent in by its own number.'),
      special('curvedPit', 'The digital pit lane, along a bend.'),
      special('lapSensor', 'Counts laps and sees who starts.'),
      special('joker', 'A longer way round, to take once a race.'),
      { id: 'powerFeed', shape: 'straight', name: specialPieceName('powerFeed'), text: 'A straight with openings for the power wires.' },
    ],
  },
];
export const PIECE_CARDS = PIECE_GROUPS.flatMap((g) => g.cards);

/** Why a road with these lanes cannot have this piece, or ''. */
export function cardNeeds(card: PieceCard, lanes: number) {
  const id = card.id;
  if (id === 'turnout') return lanes === 1 ? '' : 'Needs a one-lane pack';
  if (TWO_LANE_ONLY.has(id)) return lanes === 2 ? '' : 'Needs two lanes';
  if (/laneChange$/i.test(id)) return lanes >= 2 ? '' : 'Needs two lanes';
  return '';
}
const DRAWN: Record<string, string> = {
  flowing: 'M10 52C50 52 60 20 92 20S120 30 134 22',
  freeform: 'M10 54H50A20 20 0 0 0 70 34V30A14 14 0 0 1 84 16H134',
  bezier: 'M30 36C30 6 70 14 84 24S130 16 126 42 70 66 52 56 30 60 30 36Z',
};
/** The picture of a card, on this road; on a road that can have it where this one cannot. */
export function cardPicture(card: PieceCard, base: TrackParams) {
  const path = DRAWN[card.id];
  if (path)
    return '<svg class="lib-thumb" viewBox="0 0 144 72" aria-hidden="true"><path d="' + path + '" fill="none" stroke="var(--d-track)" stroke-width="15"/>' +
      '<path d="' + path + '" fill="none" stroke="var(--d-slot)" stroke-width="1.3"/></svg>';
  const other = cardNeeds(card, base.lanes);
  const p = other ? { ...base, lanes: card.id === 'turnout' ? 1 : 2, width: card.id === 'turnout' ? 100 : 200, laneSpacing: 100 } : { ...base };
  try {
    if (card.special) return trackThumbnail({ params: specialTrackParams(card.special, p), plan: null });
    if (card.shape === 'curve') return trackThumbnail({ params: { ...p, kind: 'curve', radius: 1.5 * p.width, angle: 45 }, plan: null });
    const params = { ...p, kind: 'straight', length: Math.max(p.width, 150) };
    if (card.id === 'grid') params.startingGrid = gridOf(params);
    return trackThumbnail({ params, plan: null });
  } catch {
    return ''; // a road this piece does not fit: the page says why when it is chosen
  }
}
const gridOf = (params: TrackParams) => defaultStartingGrid(params as TrackPiece);

/** True when the pack has a piece like this card. */
export function packHas(card: PieceCard, pieces: readonly PackPiece[]) {
  return pieces.some(({ track: { params: p } }) => {
    if (p.special) return card.special === specialShelfType(p.special);
    if (card.id === 'powerFeed') return p.kind === 'straight' && (p.braidFeedSide ?? 'none') !== 'none';
    if (card.id === 'grid') return p.kind === 'straight' && Boolean(p.startingGrid);
    return card.id === 'straight' ? p.kind === 'straight' && !p.startingGrid : card.id === 'curve' && p.kind === 'curve';
  });
}
/** The cards of the page, group by group. inPack: the road is fixed, so a piece it cannot have is dimmed. */
export function pieceCards(base: TrackParams, inPack: boolean) {
  return PIECE_GROUPS.map(
    (g) =>
      '<section data-group="' + g.id + '" style="--cards:' + g.cards.length + '"><h3>' + esc(g.title) + '</h3><p>' + esc(g.text) + '</p><div class="pc-grid">' +
      g.cards
        .map((c) => {
          const need = inPack ? cardNeeds(c, base.lanes) : '';
          return (
            '<button type="button" class="pc-card' + (c.special ? ' pc-special' : '') + (need ? ' pc-no' : '') + '" data-card="' + c.id +
            '" data-shape="' + c.shape + '"' + (c.special ? ' data-special="' + c.special + '"' : '') +
            ' aria-label="' + esc(c.name) + '" aria-describedby="pc-text-' + c.id + '"><span class="pc-art">' + cardPicture(c, base) + '</span><b>' + esc(c.name) +
            '</b><small id="pc-text-' + c.id + '">' + esc(need || c.text) + '</small>' + (isDigitalSpecial(c.id) ? DIGITAL_BADGE : '') +
            '<span class="pc-tag" hidden>' + icon('check') + 'In your pack</span></button>'
          );
        })
        .join('') +
      '</div></section>',
  ).join('');
}
