import { check, choice, details, field, more } from './ui.ts';
import {
  TRACKSIDE_DEFAULTS,
  TRACKSIDE_END_CHOICES,
  TRACKSIDE_END_SHAPES,
  TRACKSIDE_LIMITS,
  TRACKSIDE_SHAPES,
  TRACKSIDE_TAB_CHOICES,
  TWO_TAB_LENGTH,
} from './geometry/trackside.ts';
import type { FieldOptions } from './ui.ts';
import type { TracksideSettings } from './geometry/trackside.ts';

/** Settings looked up by name: a piece, a pack's rules or the values in the form. */
type Values = Record<string, unknown>;

// The Trackside settings as a form: in Track Set for one piece, and in the
// pack rules for every piece of a pack.

// The settings of one side: '' for the piece (or the outside), 'Inner' for an
// inside that has its own.
function tracksideSet(p: Values, draft: Values, set: string, titles: string[]) {
  const name = (key: string) => key + set;
  const now = (key: string) => draft[name(key)] ?? p[name(key)];
  const shape = now('tracksideShape') as string,
    fence = now('tracksideFence') as boolean;
  const limit = (key: string): FieldOptions => ({ min: TRACKSIDE_LIMITS[key as keyof typeof TRACKSIDE_LIMITS][0], max: TRACKSIDE_LIMITS[key as keyof typeof TRACKSIDE_LIMITS][1] });
  const number = (key: string, label: string, unit: string, opts = limit(key)) => field(name(key), label, p[name(key)], unit, opts);
  // A part of the form for one shape, or for several: 'rail rail2'.
  const only = (kind: string, body: string) =>
    '<fieldset class="border-apex-fields" data-trackside-shape="' + kind + '" data-trackside-set="' + set + '"' +
    (kind.split(' ').includes(shape) ? '>' : ' hidden disabled>') + body + '</fieldset>';
  return (
    details(
      titles[0],
      choice(name('tracksideShape'), 'What it looks like', p[name('tracksideShape')], TRACKSIDE_SHAPES) +
        number('tracksideRise', 'Height above the road', 'mm') +
        more('Exact sizes', only(
          'barrier',
          number('tracksideFaceAngle', 'Face angle', '°') +
            '<p class="hint">The foot of a concrete barrier is as high as the track, so the sloped face starts at the road surface. Face angle is how far that face leans back from upright: 0° is a straight wall, and the measured barrier leans 17.1°.</p>',
        ) +
        only(
          'board',
          number('tracksideThickness', 'Board thickness', 'mm') +
            '<p class="hint">A flat wall for a paper sign: print your sign and glue it to the face. With a fence, the board is at least thick enough for a wall on both sides of each post.</p>',
        ) +
        only(
          'rail rail2 wrail wrail2',
          only('rail wrail', number('tracksideRailHeight', 'Rail height', 'mm')) +
            only('rail2 wrail2', number('tracksideRailGround', 'Clearance above the road', 'mm')) +
            only('rail rail2', number('tracksideRailThickness', 'Rail thickness', 'mm')) +
            only(
              'wrail wrail2',
              number('tracksideBeamDepth', 'Profile depth', 'mm') +
                number('tracksideBeamWall', 'Wall thickness', 'mm') +
                number('tracksideHook', 'Reach of the hooks', 'mm'),
            ) +
            number('tracksidePostWidth', 'Post width', 'mm') +
            number('tracksidePostDepth', 'Post depth', 'mm') +
            only('rail rail2', number('tracksidePostDrop', 'Post top below the rail top', 'mm')) +
            number('tracksidePostInset', 'Post distance from the end', 'mm') +
            number('tracksidePinch', 'Pinch on the rail', 'mm') +
            check(name('tracksideStartPost'), 'Post at the start of the row', p[name('tracksideStartPost')]) +
            '<p class="hint">Height above the road is the top of the rail. A single rail hangs under that top; a double rail fills from the top to just above the road. Each piece has a post near its finish end, and its rail comes from the post of the piece before it. Switch on the start post for the first piece of a row. Barriers on each part sets the number of posts. Post width is along the edge and is never less than the tab width under Joints; post depth is away from the track. Pieces in one row need the same post distance from the end.</p>' +
            only(
              'rail rail2',
              '<p class="hint">A flat rail with two ridges. Two rail ends meet on a post: each drops over the stem of a T-shaped peg and is pinched under its head, by the pinch set here. The posts end flush with the top of the rail. A post prints on its side and a rail prints flat, both without support.</p>',
            ) +
            only(
              'wrail wrail2',
              '<p class="hint">A thin sheet folded into a W, like a real guard rail: two crests, a valley and a lip at the top and bottom, hollow behind. A double rail is one sheet with four crests. The rail snaps between a hook over its top lip and one under its bottom lip; nothing presses on the crests. A cover over each joint hides the seam, and its tab passes through the valley of both rail ends into the post, so the ends butt without a gap. The pinch tightens that tab in its groove.</p>' +
                '<p class="hint">The post prints on its side, the rail on its lips and valley with the crests up, and the cover on its side, all without support. On a bend the rail is still printed straight and bends to follow the posts.</p>',
            ),
        ) +
        '') +
        more('Fixing and spacing', only(
          'barrier board',
          choice(name('tracksideTabs'), 'Tabs per barrier', String(p[name('tracksideTabs')]), TRACKSIDE_TAB_CHOICES) +
            choice(name('tracksideEnds'), 'Barrier ends', p[name('tracksideEnds')], TRACKSIDE_END_CHOICES),
        ) +
        only(
          'barrier',
          choice(name('tracksideEndShape'), 'End shape', p[name('tracksideEndShape')], TRACKSIDE_END_SHAPES),
        ) +
        number('tracksideSegments', 'Barriers on each part', '', { ...limit('tracksideSegments'), step: 1 })),
      true, 'trackside' + set,
    ) +
    only(
      'board',
      details(
        titles[1],
        check(name('tracksideFence'), 'Fence on the board', p[name('tracksideFence')]) +
          '<fieldset class="border-apex-fields" data-trackside-fence="' + set + '"' + (fence ? '>' : ' hidden disabled>') +
          number('tracksideFenceHeight', 'Fence height above the board', 'mm') +
          number('tracksidePost', 'Post size', 'mm') +
          number('tracksideCable', 'Cable spacing', 'mm') +
          number('tracksideMesh', 'Mesh size', 'mm') +
          '</fieldset>',
        true, 'fence' + set,
      ),
    )
  );
}

export function tracksideControls(p: Partial<TracksideSettings>, draft: Values = {}) {
  const side = draft.tracksideSide ?? p.tracksideSide,
    own = side === 'both' && (draft.tracksideInnerOwn ?? p.tracksideInnerOwn);
  return (
    details('Where', choice('tracksideSide', 'Which side of the road', p.tracksideSide, [
      ['none', 'None'],
      ['outer', 'Outside / left'],
      ['inner', 'Inside / right'],
      ['both', 'Both'],
    ]) + '<p class="hint" data-trackside-none' + (side === 'none' ? '>' : ' hidden>') +
      'Choose a side to add a barrier. You then pick what it looks like.</p>', true) +
    '<fieldset class="border-apex-fields" data-trackside' + (side === 'none' ? ' hidden disabled>' : '>') +
    '<fieldset class="border-apex-fields" data-trackside-both' + (side === 'both' ? '>' : ' hidden disabled>') +
    check('tracksideInnerOwn', 'Separate settings for the inside', p.tracksideInnerOwn) +
    '<p class="hint">Switch this on for another shape, height, tabs, ends or fence on the inside (right) than on the outside (left): an advertising board on one side and a concrete barrier on the other, for example.</p></fieldset>' +
    '<div data-trackside-titles>' +
    tracksideSet(p as Values, draft, '', own ? ['Outside barrier', 'Outside catch fence'] : ['Barrier', 'Catch fence']) +
    '</div>' +
    '<fieldset class="border-apex-fields" data-trackside-inner' + (own ? '>' : ' hidden disabled>') +
    tracksideSet(p as Values, draft, 'Inner', ['Inside barrier', 'Inside catch fence']) +
    '</fieldset>' +
    '<p class="hint">A barrier stands on the table beside each border segment, or beside each road segment on a side without a border, and is as long as that edge. Raise Barriers on each part to cut each one into shorter, equal barriers for your print plate. A sloped end is for where a row stops: a concrete barrier runs down to track height over 25 mm, sloped or sloped and rounded, and an advertising board gets a rounded top corner.</p>' +
    '<p class="hint">The tabs and their sockets use the tab size and clearance under Joints. An automatic count gives two tabs from ' +
    TWO_TAB_LENGTH + ' mm of edge. A straight barrier prints on its flat back with the tabs up. A curved one prints standing and needs support under each tab.</p>' +
    '<p class="hint">Each board can carry its own fence: diamond mesh and horizontal cables between two square posts, a quarter and three quarters of the way along. The posts drop 10 mm into sockets in the top of the board. A fence prints flat on the bed in one piece, with no support. On a bend it is still printed flat: its thin mesh bends to follow the board.</p>' +
    '</fieldset>'
  );
}


// Show the parts of the form that the chosen sides and shapes use.
export function syncTracksideControls(form: HTMLFormElement) {
  const e = form.elements as unknown as Record<string, HTMLInputElement>;
  if (!e.tracksideSide) return;
  const group = form.querySelector<HTMLFieldSetElement>('[data-trackside]')!;
  group.hidden = group.disabled = e.tracksideSide.value === 'none';
  form.querySelector<HTMLElement>('[data-trackside-none]')!.hidden = !group.hidden;
  const both = form.querySelector<HTMLFieldSetElement>('[data-trackside-both]')!;
  both.hidden = both.disabled = e.tracksideSide.value !== 'both';
  const own = !both.disabled && e.tracksideInnerOwn.checked;
  const inner = form.querySelector<HTMLFieldSetElement>('[data-trackside-inner]')!;
  inner.hidden = inner.disabled = !own;
  // With two sets the first one is the outside.
  const titles = form.querySelectorAll('[data-trackside-titles] > details > summary > span, [data-trackside-titles] > fieldset > details > summary > span');
  const names = own ? ['Outside barrier', 'Outside catch fence'] : ['Barrier', 'Catch fence'];
  titles.forEach((title, i) => {
    if (names[i] && title.textContent !== names[i]) title.textContent = names[i];
  });
  for (const set of ['', 'Inner']) {
    if (set && !own) continue;
    const shape = e['tracksideShape' + set].value;
    for (const part of form.querySelectorAll<HTMLFieldSetElement>('[data-trackside-shape][data-trackside-set="' + set + '"]'))
      part.hidden = part.disabled = !part.dataset.tracksideShape!.split(' ').includes(shape);
    const fence = form.querySelector<HTMLFieldSetElement>('[data-trackside-fence="' + set + '"]')!;
    fence.hidden = fence.disabled = shape !== 'board' || !e['tracksideFence' + set].checked;
  }
}

// The trackside settings as the form has them. A part of the form that is
// switched off keeps the value it had.
export function readTracksideFields(form: HTMLFormElement, current: Values = {}) {
  const result: Values = { ...TRACKSIDE_DEFAULTS, ...current };
  for (const input of form.elements as unknown as Iterable<HTMLInputElement>) {
    if (!input.name?.startsWith('trackside') || input.closest('fieldset:disabled')) continue;
    if (input.type === 'checkbox') result[input.name] = input.checked;
    else if (input.type === 'number') {
      if (Number.isFinite(input.valueAsNumber)) result[input.name] = input.valueAsNumber;
    } else result[input.name] = input.value;
  }
  return result;
}
