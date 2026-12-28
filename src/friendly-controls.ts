// The settings of a track piece as pictures, switches and steppers. Every
// setting stays an ordinary field of the form, which checks, saves and
// restores it as before: these buttons only set that field, and follow it.
import { esc } from './ui.ts';
import { editArt, type EditArt } from './edit-art.ts';
import { OFFROAD_TYPES } from './geometry/offroad.ts';
import { offroadPicture } from './offroad-look.ts';
import { ROAD_TEXTURES } from './geometry/road-texture.ts';

const ROAD = 'var(--d-track)',
  RED = 'var(--accent-fill)',
  INK = 'var(--ink)',
  YELLOW = 'var(--warn)';
const svg = (body: string, box = '0 0 70 38') => '<svg viewBox="' + box + '" aria-hidden="true">' + body + '</svg>';
const rect = (x: number, y: number, w: number, h: number, fill: string, r = 0) =>
  '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + fill + '"' + (r ? ' rx="' + r + '"' : '') + '/>';

// A road seen from above, driving to the right: its left edge is on top.
const sideArt = (colour: string) => (side: string) =>
  svg(
    rect(6, 9, 58, 20, ROAD) +
      (side === 'outer' || side === 'both' ? rect(6, 4, 58, 5, colour) : '') +
      (side === 'inner' || side === 'both' ? rect(6, 29, 58, 5, colour) : ''),
  );
const jointArt = (mode: string) => {
  const clip = mode === 'clips' || mode === 'both',
    tab = mode === 'tabs' || mode === 'both';
  return svg(
    rect(3, 5, 31, 28, ROAD) +
      rect(36, 5, 31, 28, ROAD) +
      (clip ? '<path d="M26 ' + (tab ? 10 : 15) + 'h6l2 2h2l2-2h6v8h-6l-2-2h-2l-2 2h-6z" fill="' + RED + '"/>' : '') +
      (tab ? rect(31, clip ? 24 : 15, 10, clip ? 6 : 8, YELLOW) : ''),
  );
};
const clipArt: Record<string, string> = {
  'draw-key': svg('<path fill="' + RED + '" d="M-13 -3.9L-11.9 -5H-7.45L-6.8 -4.75L-4.6 -2.15H4.6L6.8 -4.75L7.45 -5H11.9L13 -3.9V3.9L11.9 5H7.45L6.8 4.75L4.6 2.15H-4.6L-6.8 4.75L-7.45 5H-11.9L-13 3.9Z"/>', '-16 -8 32 16'),
  'carrera-retained': svg('<path fill="' + RED + '" d="M-30 -5.9L-20 -7.4V-5.9H20V-7.4L30 -5.9V-3L20 -2H9.2A3 3 0 1 0 9.2 2H20L30 3V5.9L20 7.4V5.9H-20V7.4L-30 5.9V3L-20 2H-9.2A3 3 0 1 0 -9.2 -2H-20L-30 -3Z"/>', '-34 -12 68 24'),
  'side-screw': svg(rect(8, 9, 52, 16, RED, 3) + '<circle cx="20" cy="17" r="4" fill="var(--panel)"/><circle cx="48" cy="17" r="4" fill="var(--panel)"/>', '0 0 68 34'),
};
const barrier = (body: string) => svg(rect(4, 28, 62, 6, ROAD) + body);
const rail = (...tops: number[]) =>
  barrier([14, 34, 54].map((x) => rect(x, tops[0], 3, 28 - tops[0], 'var(--muted)')).join('') + tops.map((y) => rect(6, y, 58, 3.5, INK)).join(''));
const beam = (...tops: number[]) =>
  barrier([14, 34, 54].map((x) => rect(x, tops[0], 3, 28 - tops[0], 'var(--muted)')).join('') +
    tops.map((y) => rect(6, y, 58, 2.4, INK) + rect(6, y + 2.4, 58, 1.8, 'var(--muted)') + rect(6, y + 4.2, 58, 2.4, INK)).join(''));
const barrierArt: Record<string, string> = {
  none: barrier(''),
  barrier: barrier('<path d="M8 28L14 10H56L62 28z" fill="' + INK + '" opacity=".75"/>'),
  board: barrier(rect(6, 9, 58, 19, RED)),
  rail: rail(15),
  rail2: rail(10, 18),
  wrail: beam(14),
  wrail2: beam(8, 16),
};
const braidArt: Record<string, string> = {
  recessed: svg('<path d="M4 12H18v5h12v-5h3v18h4V12h3v5h12v-5h14V32H4z" fill="' + ROAD + '"/>' + rect(18, 13, 12, 4, YELLOW) + rect(40, 13, 12, 4, YELLOW)),
  raised: svg('<path d="M4 16H18v-4h12v4h3v14h4V16h3v-4h12v4h14V32H4z" fill="' + ROAD + '"/>' + rect(18, 9, 12, 3, YELLOW) + rect(40, 9, 12, 3, YELLOW)),
};
// The pattern itself, about three stones high.
const surfaces = new Map<string, string>();
const surfaceArt = (id: string) => {
  const t = ROAD_TEXTURES[id];
  if (!t) return svg(rect(4, 5, 62, 28, 'var(--muted)', 2));
  const known = surfaces.get(id);
  if (known) return known;
  const wide = 62,
    high = 28,
    k = Math.min(9 / t.stone, 0.75);
  let path = '';
  for (let i = -1; i * t.size * k < wide; i++)
    for (let j = -1; j * t.size * k < high; j++)
      for (const stone of t.stones) {
        const points: [number, number][] = [];
        for (let n = 0; n < stone.length; n += 2) points.push([(stone[n] + i * t.size) * k, high - (stone[n + 1] + j * t.size) * k]);
        if (points.every(([x]) => x < 0) || points.every(([x]) => x > wide) || points.every(([, y]) => y < 0) || points.every(([, y]) => y > high)) continue;
        path += 'M' + points.map(([x, y]) => x.toFixed(1) + ' ' + y.toFixed(1)).join('L') + 'z';
      }
  const art = svg('<svg x="4" y="5" width="' + wide + '" height="' + high + '"><path d="' + path + '" fill="var(--muted)"/></svg>');
  surfaces.set(id, art);
  return art;
};

/** How one choice is drawn: a row of words, or pictures with a word under each. */
export interface Pick {
  /** Words that replace the option's own, by value. */
  words?: Record<string, string>;
  /** A picture for each value: the choice is drawn as picture buttons. */
  art?: (value: string) => string;
  /** Picture buttons in a row. */
  across?: number;
  /** The order of the buttons, by value; the rest follow. */
  order?: string[];
  /** Only the words before the ' · ' of each answer. */
  brief?: boolean;
  /** Offered although the list itself hides it. */
  keep?: string[];
}
// Seen along the track, as the Track Planner sets them.
const roadPick = (colour: string): Pick => ({
  words: { none: 'None', left: 'Left', right: 'Right', both: 'Both' },
  art: (side) => sideArt(colour)({ left: 'outer', right: 'inner' }[side] ?? side),
  across: 4,
  order: ['none', 'left', 'right', 'both'],
});
const supportArt = (style: string) =>
  svg(rect(6, 6, 58, 6, ROAD) + (style === 'pegs' ? rect(12, 12, 9, 22, YELLOW) + rect(49, 12, 9, 22, YELLOW) : rect(12, 12, 46, 22, YELLOW)));
const overArt: Record<string, string> = {
  none: barrier(''),
  start: barrier('<path d="M10 28V7H60V28" fill="none" stroke="' + RED + '" stroke-width="4"/>'),
  bridge: barrier('<path d="M4 28L14 10H56L66 28" fill="none" stroke="' + INK + '" stroke-width="4"/>'),
  saved: barrier('<path d="M16 28V12L35 4L54 12V28" fill="none" stroke="var(--muted)" stroke-width="4"/>'),
};
const SIDE_WORDS = { none: 'None', outer: 'Left', inner: 'Right', both: 'Both' };
const sidePick = (colour: string): Pick => ({ words: SIDE_WORDS, art: sideArt(colour), across: 4, order: ['none', 'outer', 'inner', 'both'] });
const jointPick: Pick = {
  words: { clips: 'Clips', tabs: 'Tabs', both: 'Both', none: 'Plain' },
  art: (v) => (v ? jointArt(v) : ''),
  across: 4,
  order: ['', 'clips', 'tabs', 'both', 'none'],
};
export const PICKS: Record<string, Pick> = {
  kind: { words: { curve: 'Corner' }, order: ['straight', 'curve'] },
  laneMode: { words: { uniform: 'The same' } },
  slotLanes: { words: { together: 'All together', each: 'Each lane' } },
  borderSide: sidePick('var(--d-border)'),
  pcBorderSide: sidePick('var(--d-border)'),
  spSide: { brief: true },
  spPitEnds: { brief: true },
  spTurnoutPosition: { brief: true },
  pcMode: {},
  pcIndex: {},
  tracksideSide: sidePick('var(--muted)'),
  whiteLineRoad: sidePick(INK),
  whiteLineBorder: sidePick(INK),
  roadKerbSide: sidePick(RED),
  kerbEdge: { words: { none: 'None', road: 'Road side', free: 'Far side', both: 'Both' } },
  kerbSide: { words: { both: 'Every border', outer: 'Left', inner: 'Right' }, order: ['both', 'outer', 'inner'] },
  roadCentreLine: { words: { none: 'None' } },
  roadTexture: { words: { none: 'Smooth' }, art: surfaceArt, across: 3 },
  textureFit: { words: { fixed: 'Same everywhere', piece: 'Fit the piece' } },
  offroadKind: { art: (v) => (v === 'none' ? '' : offroadPicture(v === 'cross' ? 'bridge' : OFFROAD_TYPES[v]?.[0][0] ?? 'none')), across: 3 },
  offroadType: { art: offroadPicture, across: 3 },
  offroadBanks: sidePick('#b08a58'),
  offroadWheels: { words: { both: 'Both', outer: 'Left', inner: 'Right' } },
  braidStyle: { words: { recessed: 'Sunk into the road', raised: 'Raised, for copper tape' }, art: (v) => braidArt[v] ?? '', across: 2 },
  braidFeedSide: { words: { both: 'Both', left: 'Left', right: 'Right' } },
  joint: jointPick,
  jointStart: jointPick,
  jointEnd: jointPick,
  borderMount: jointPick,
  borderJoint: jointPick,
  clipType: {
    words: { 'draw-key': 'Dovetail key', 'carrera-retained': 'Carrera clip', 'side-screw': 'Kevan Sideclip' },
    art: (v) => clipArt[v] ?? '',
    across: 3,
  },
  roadBorders: roadPick('var(--d-border)'),
  roadLines: roadPick(INK),
  roadKerbs: roadPick(RED),
  borderLines: { words: { none: 'None' }, order: ['none', 'left', 'right', 'both'] },
  borderStop: { words: { taper: 'Tapers in', square: 'Cut square' } },
  supportStyle: { words: { block: 'Full-width block', pegs: 'Two pegs' }, art: supportArt, across: 2 },
  overKind: { words: { none: 'Nothing', start: 'Start gantry', bridge: 'Footbridge', saved: 'Your own' }, art: (v) => overArt[v] ?? '', across: 2 },
  screwDirection: { words: { top: 'Top', bottom: 'Bottom', side: 'Per side' } },
};
PICKS.leftBarrier = PICKS.rightBarrier = {
  words: { none: 'None', barrier: 'Concrete', board: 'Advertising', rail: 'Guard rail', rail2: 'Double rail', wrail: 'W-beam', wrail2: 'Double W-beam' },
  art: (v) => barrierArt[v] ?? '',
  across: 3,
};
for (const set of ['', 'Inner']) {
  PICKS['tracksideShape' + set] = {
    words: { barrier: 'Concrete', board: 'Advertising', rail: 'Guard rail', rail2: 'Double rail', wrail: 'W-beam', wrail2: 'Double W-beam' },
    art: (v) => barrierArt[v] ?? '',
    across: 3,
  };
  PICKS['tracksideTabs' + set] = { words: { auto: 'Automatic', 1: '1', 2: '2' } };
}
// STL Edit: the small drawings of edit-art.ts, by value.
const drawn = (pictures: Record<string, EditArt>, across = 3, words?: Record<string, string>): Pick => ({ art: (v) => (pictures[v] ? editArt(pictures[v]) : ''), across, words });
Object.assign(PICKS, {
  holeKind: drawn({ plain: 'plain', counterbore: 'bore', countersink: 'sink' }, 3, { plain: 'Plain' }),
  holeFromU: {},
  holeFromV: {},
  edgeKind: drawn({ fillet: 'edge', chamfer: 'chamfer' }, 2),
  modifyHoleKind: drawn({ countersink: 'sink', counterbore: 'bore', resize: 'change', fill: 'flat' }, 2),
  shellDirection: drawn({ inside: 'in', outside: 'out', both: 'hollow' }, 3, { inside: 'Inside', outside: 'Outside', both: 'Half each' }),
  reshapeMode: drawn({ outside: 'round', inside: 'inner', both: 'round' }),
  textMethod: drawn({ add: 'raise', cut: 'cut' }, 2),
  profileKind: { ...drawn({ rectangle: 'rect', circle: 'circ', slot: 'slot', face: 'whole', drawing: 'svg' }), brief: true },
  splitKind: drawn({ split: 'split', radialSplit: 'radial' }, 2),
  keep: {},
  axis: { order: ['x', 'y', 'z'] },
  copiesAxis: {},
  stretchAxis: {},
  patternKind: drawn({ mirror: 'mirror', linear: 'row', circular: 'ring' }),
  patternAxis: {},
  combineMethod: drawn({ join: 'join', subtract: 'minus', intersect: 'common' }),
  alignment: drawn({ stack: 'align', centres: 'common', faces: 'both' }),
  primitiveShape: drawn({ box: 'box', cylinder: 'cyl', sphere: 'ball', cone: 'cone', tube: 'tube' }),
  sizeAxis: {},
  surfacePaint: {},
  surfaceMethod: drawn({ smooth: 'smooth', round: 'round', patch: 'bump' }),
  surfaceEdges: drawn({ outside: 'round', inside: 'inner', both: 'round' }),
  surfaceSmoothBy: {},
  pivot: { words: {} },
});
/** How a choice of the form is drawn, or null for a list that stays a list. */
export function pickFor(name: string, options: readonly { value: string; text: string }[]): Pick | null {
  if (PICKS[name]) return PICKS[name];
  if (name.startsWith('count_')) return { words: { 1: '1', 2: '2', 3: '3' }, keep: [''] };
  // Two or three short answers fit side by side.
  const length = options.reduce((n, o) => n + o.text.length, 0);
  return options.length >= 2 && options.length <= 3 && length <= 30 ? {} : null;
}
/** The words on the button of one option. */
export function pickWord(pick: Pick, option: { value: string; text: string }, name = '') {
  if (name.startsWith('count_') && !option.value) return option.text.replace('Same as between parts', 'Same');
  return pick.words?.[option.value] ?? (pick.brief ? option.text.split(' · ')[0] : option.text);
}

const pickName = (select: HTMLSelectElement) => select.name || (select.matches('[data-slot-mode]') ? 'slotMode' : select.matches('[data-size-axis]') ? 'sizeAxis' : '');

function drawPick(group: HTMLElement, select: HTMLSelectElement, pick: Pick) {
  const place = (value: string) => {
    const i = pick.order?.indexOf(value) ?? -1;
    return i < 0 ? 99 : i;
  };
  const options = [...select.options]
    .filter((o) => !o.hidden || pick.keep?.includes(o.value))
    .sort((a, b) => place(a.value) - place(b.value));
  const html = options
    .map((o) => {
      const art = pick.art?.(o.value) ?? '';
      const off = select.disabled || (o.disabled && !pick.keep?.includes(o.value));
      return (
        '<button type="button" data-pick="' + esc(o.value) + '" aria-pressed="' + (o.value === select.value) + '"' +
        (off ? ' disabled' : '') + (pick.art && !art ? ' class="pick-wide"' : '') + '>' + art +
        '<span>' + esc(pickWord(pick, o, select.name)) + '</span></button>'
      );
    })
    .join('');
  if (group.dataset.drawn === html) return;
  const focused = group.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.pick : null;
  group.innerHTML = html;
  group.dataset.drawn = html;
  if (focused != null) group.querySelector<HTMLElement>('[data-pick="' + CSS.escape(focused) + '"]')?.focus();
}

const STEPPED = /^(lanes|packLanes|pcLanes|spFromLane|segments|borderSegments|tracksideSegments(Inner)?|supports|pBays|fp-sides|fp-teeth|teeth|gableSteps|stPanes|across|up|drainCount|copiesCount|offroadCount|offroadSpare|patternCount)$/;

/** Puts the buttons, steppers and folded explanations on a freshly drawn panel. */
export function mountFriendlyControls(form: HTMLElement) {
  form.classList.add('friendly');
  for (const select of form.querySelectorAll('select')) {
    const name = pickName(select);
    const pick = pickFor(name, [...select.options]);
    if (!pick || !name) continue;
    const label = select.closest<HTMLElement>('label')!;
    if (label.classList.contains('picked')) continue; // drawn before
    const group = document.createElement('div');
    group.className = 'pick ' + (pick.art ? 'pick-pictures' : 'pick-words');
    group.dataset.pickFor = name;
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', label.querySelector('span')?.textContent ?? '');
    if (pick.across) group.style.setProperty('--across', String(pick.across));
    label.classList.add('picked');
    select.tabIndex = -1;
    label.after(group);
    // A warning or a guide that opens this setting lands on its buttons.
    select.addEventListener('focus', () => group.querySelector<HTMLElement>('[aria-pressed="true"], button')?.focus());
  }
  for (const input of form.querySelectorAll<HTMLInputElement>('input[type="number"]')) {
    if (!STEPPED.test(input.name)) continue;
    const wrap = input.closest('.input-wrap')!;
    if (wrap.classList.contains('stepper')) continue;
    wrap.classList.add('stepper');
    const name = input.closest('label')?.querySelector('span')?.textContent ?? '';
    const step = (by: number, sign: string, word: string) =>
      '<button type="button" data-step-by="' + by + '" aria-label="' + esc(name + ': ' + word) + '">' + sign + '</button>';
    input.insertAdjacentHTML('beforebegin', step(-1, '−', 'one less'));
    input.insertAdjacentHTML('afterend', step(1, '+', 'one more'));
  }
  for (const input of form.querySelectorAll<HTMLInputElement>('label.check input[type="checkbox"]')) input.setAttribute('role', 'switch');
  // The sections: headed, with a line between them. The folds inside stay folds.
  for (const box of form.querySelectorAll('details'))
    if (!box.matches('.more, .hint-fold') && !box.parentElement!.closest('details')) box.classList.add('sect');
  // A setting that is named like its section needs no name twice.
  for (const box of form.querySelectorAll('details.sect'))
    for (const label of box.querySelectorAll(':scope > .details-body > label.picked, :scope > .details-body > .restorable-field > label.picked'))
      if (label.querySelector('span')!.textContent === box.querySelector('summary span')!.textContent) label.classList.add('same-name');
  foldHints(form);
  syncFriendlyControls(form);
}

/** A long explanation shows its first sentence; the rest is one click away. */
export function splitHint(text: string): [string, string] | null {
  if (text.length < 130) return null;
  const end = /[.:!?] (?=[A-Z0-9])/.exec(text);
  if (!end) return null;
  return [text.slice(0, end.index + 1).replace(/:$/, '.'), text.slice(end.index + 2)];
}
function foldHints(form: HTMLElement) {
  for (const hint of form.querySelectorAll<HTMLElement>('p.hint')) {
    if (hint.attributes.length > 1 || hint.children.length || hint.closest('details.retainer-help')) continue;
    const parts = splitHint(hint.textContent ?? '');
    if (!parts) continue;
    const fold = document.createElement('details');
    fold.className = 'hint hint-fold';
    fold.innerHTML = '<summary><span>' + esc(parts[0]) + ' <u>More</u></span></summary><p>' + esc(parts[1]) + '</p>';
    hint.replaceWith(fold);
  }
}

/** Brings the buttons up to date with the fields they stand for. */
export function syncFriendlyControls(form: HTMLElement | null | undefined) {
  if (!form?.classList.contains('friendly')) return;
  for (const group of form.querySelectorAll<HTMLElement>('[data-pick-for]')) {
    const select = group.previousElementSibling!.querySelector('select')!; // its label
    drawPick(group, select, pickFor(group.dataset.pickFor!, [...select.options]) ?? {});
  }
  for (const button of form.querySelectorAll<HTMLButtonElement>('[data-step-by]')) {
    const input = button.parentElement!.querySelector('input')!;
    const next = input.valueAsNumber + Number(button.dataset.stepBy);
    button.disabled = input.disabled || (input.min !== '' && next < Number(input.min)) || (input.max !== '' && next > Number(input.max));
  }
  const inner = form.querySelector<HTMLInputElement>('[data-inner-radius]');
  if (inner && inner !== document.activeElement) {
    const { elements } = form as HTMLFormElement; // only the form of a piece has this field
    const radius = (elements.namedItem('radius') as HTMLInputElement | null)?.valueAsNumber ?? NaN,
      width = (elements.namedItem('width') as HTMLInputElement | null)?.valueAsNumber ?? NaN;
    inner.value = Number.isFinite(radius - width / 2) ? String(Number((radius - width / 2).toFixed(4))) : '';
  }
  const lanes = form.querySelector('[data-lane-diagram]');
  if (lanes) lanes.innerHTML = laneDiagram(form as HTMLFormElement); // a part of a form has no drawing
}

/** The road from above with its slots and braid, as the form has them now. */
function laneDiagram(form: HTMLFormElement) {
  const value = (name: string) => (form.elements.namedItem(name) as HTMLInputElement | null)?.valueAsNumber ?? NaN;
  const has = (name: string) => form.elements.namedItem(name) !== null;
  // Off-centre slots have a drawing of their own over the model; this one would show them in the middle.
  if (form.querySelector<HTMLSelectElement>('[data-slot-mode]')?.value === 'off') return '';
  return has('packLanes')
    ? laneDrawing(value('packLanes'), value('packLaneSpacing'), value('packWidth'))
    : has('pcLanes')
    ? laneDrawing(value('pcLanes'), value('pcSpacing'), value('pcWidth'))
    : laneDrawing(value('lanes'), value('laneSpacing'), value('width'));
}
export function laneDrawing(lanes: number, spacing: number, width: number) {
  if (!Number.isInteger(lanes) || lanes < 1 || lanes > 8) return '';
  // To scale where the numbers are there, spread evenly where they are not.
  const scale = width > 0 && spacing > 0 && spacing * (lanes - 1) < width ? 292 / width : NaN;
  const gap = Number.isFinite(scale) ? spacing * scale : 240 / lanes;
  let marks = '';
  for (let i = 0; i < lanes; i++) {
    const x = Number((150 + (i - (lanes - 1) / 2) * gap).toFixed(2));
    marks +=
      '<path d="M' + (x - 6) + ' 6v30M' + (x + 6) + ' 6v30" stroke="' + YELLOW + '" stroke-width="5" opacity=".7"/>' +
      '<path d="M' + x + ' 6v30" stroke="var(--d-slot)" stroke-width="4"/>' +
      (lanes <= 5 && gap > 42 ? '<text x="' + x + '" y="51" text-anchor="middle">Lane ' + (i + 1) + '</text>' : '');
  }
  return '<svg viewBox="0 0 300 56" role="img" aria-label="' + lanes + (lanes === 1 ? ' lane' : ' lanes') + ' on the road">' + rect(4, 6, 292, 30, ROAD, 2) + marks + '</svg>';
}

// Which joint the Joints section shows. Kept while pieces and sections change.
let jointShown = 'seam';
export const JOINT_VIEWS: [string, string, string, string[]][] = [
  ['start', 'End A', 'Where this piece meets the one before it.', ['start']],
  ['seam', 'Between parts', 'Where a long piece is cut into parts you can print.', ['seam']],
  ['finish', 'End B', 'Where this piece meets the next one.', ['finish']],
  ['border', 'Borders', 'Where a border meets the road, and where two borders meet.', ['side', 'end']],
];
/** The drawing in Joints: click a joint to see its settings. */
export function jointPicker(borders: boolean) {
  const shown = jointShown === 'border' && !borders ? 'seam' : jointShown;
  const line = (id: string, d: string) =>
    '<path data-joint-line="' + id + '" d="' + d + '" stroke-width="4"' + (id === 'seam' ? ' stroke-dasharray="5 4"' : '') + '/>';
  return (
    '<div class="joint-picker" data-joint-view="' + shown + '"><svg viewBox="0 0 300 70" aria-hidden="true">' +
    rect(14, 10, 272, 52, ROAD) + '<path d="M14 26H286M14 46H286" stroke="var(--d-slot)" stroke-width="4"/>' +
    line('start', 'M14 10V62') + line('seam', 'M150 10V62') + line('finish', 'M286 10V62') + (borders ? line('border', 'M14 6H286') : '') +
    '</svg><div class="pick pick-words" role="group" aria-label="Which joint">' +
    JOINT_VIEWS.filter(([id]) => id !== 'border' || borders)
      .map(([id, label]) => '<button type="button" data-joint-show="' + id + '" aria-pressed="' + (id === shown) + '"><span>' + label + '</span></button>')
      .join('') +
    '</div><p class="hint" data-joint-note>' + JOINT_VIEWS.find(([id]) => id === shown)![2] + '</p></div>'
  );
}
export function showJoint(form: HTMLElement, id: string) {
  const picker = form.querySelector<HTMLElement>('[data-joint-view]');
  const view = JOINT_VIEWS.find(([key]) => key === id);
  if (!picker || !view || !picker.querySelector('[data-joint-show="' + id + '"]')) return;
  jointShown = id;
  picker.dataset.jointView = id;
  picker.querySelector('[data-joint-note]')!.textContent = view[2];
  for (const b of picker.querySelectorAll<HTMLElement>('[data-joint-show]')) b.setAttribute('aria-pressed', String(b.dataset.jointShow === id));
}
/** Shows the joint a setting belongs to, before the setting is given the focus. */
export function showJointOf(control: Element) {
  const scope = control.closest<HTMLElement>('[data-joint-scope]')?.dataset.jointScope;
  const view = scope && JOINT_VIEWS.find(([, , , scopes]) => scopes.includes(scope));
  if (view) showJoint(control.closest('form')!, view[0]);
}

const tell = (el: HTMLElement) => {
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
};
/** The clicks and typing of the buttons, for a panel that is drawn again and again. */
export function listenFriendlyControls(panel: HTMLElement) {
  panel.addEventListener('click', (e) => {
    const button = (e.target as Element).closest<HTMLButtonElement>('button');
    const form = button?.closest('form');
    if (!button || !form) return;
    if (button.dataset.cutRoad) {
      const cuts = form.elements.namedItem('segments') as HTMLInputElement;
      cuts.value = button.dataset.cutRoad;
      return tell(cuts);
    }
    if (button.dataset.jointShow) return showJoint(form, button.dataset.jointShow);
    if (button.dataset.stepBy) {
      const input = button.parentElement!.querySelector('input')!;
      e.preventDefault(); // the label would give the field the focus
      input.value = String((Number.isFinite(input.valueAsNumber) ? Math.round(input.valueAsNumber) : 0) + Number(button.dataset.stepBy));
      return tell(input);
    }
    const group = button.closest<HTMLElement>('[data-pick-for]');
    if (!group || button.dataset.pick === undefined) return;
    const name = group.dataset.pickFor!;
    const select = group.previousElementSibling!.querySelector('select')!;
    if (select.value === button.dataset.pick) return;
    select.value = button.dataset.pick;
    // Lit at once: what it changes can take a moment.
    for (const b of group.querySelectorAll('[data-pick]')) b.setAttribute('aria-pressed', String(b === button));
    delete group.dataset.drawn;
    tell(select);
    // A choice can draw the panel again: the keyboard stays on it.
    if (!button.isConnected)
      panel.querySelector<HTMLElement>('[data-pick-for="' + name + '"] [aria-pressed="true"]')?.focus({ preventScroll: true });
  });
  // The inside radius is the corner's own radius less half the road.
  panel.addEventListener('input', (e) => {
    const inner = e.target as HTMLInputElement;
    if (!inner.matches('[data-inner-radius]')) return;
    e.stopImmediatePropagation();
    const fields = inner.form!.elements as unknown as Record<string, HTMLInputElement>;
    const radius = inner.valueAsNumber + fields.width.valueAsNumber / 2;
    fields.radius.value = Number.isFinite(radius) ? String(Number(radius.toFixed(6))) : '';
    fields.radius.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
