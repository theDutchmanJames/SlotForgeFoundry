// A pit building made of modules, one for each bay, like a real modern pit
// building: a garage door set back between columns that stand out, a
// lintel over it, a balcony whose front edge is an angled fascia, a lounge
// whose glazing leans out at the top, a roof with a visor sloping up to
// its edge, and railings on the balcony and round the roof. Each bay is the
// building's side profile stretched to the bay's width and prints standing
// on its end, the profile on the plate: every angle in it prints straight
// up. The bays join end to end with two tabs in the back wall; the first
// bay is closed at its start, the far end has a panel of its own. The
// doors, the number plaques and the railings are flat parts glued on.
// x along the row, y from the front of the columns back (the pit lane at
// negative y), z up.

import { tabInWall } from './section-tab.ts';
import { painted } from './building-texture.ts';
import type { PitFace } from './pit-details.ts';
import { LETTERING, checkText, nameBoard, nameBoardText } from './lettering.ts';
import { kitShapes } from './kit-shapes.ts';
import type { KitLayout, KitPart, KitPartInfo } from './container-crane.ts';
import type { CrossSection, Deletable, Own, Vec2, Vec3, Wasm } from '../types.ts';
import { kindThickness, LEAST, thicknessTable, detailScale } from './thickness.ts';
import { limitsAt } from './model-scale.ts';
import { PIT_DETAIL_DEFAULTS, buildPitDetail, checkPitDetail, doorName, buildEndFrames, deckLines, endFrameParts, endWindows, pitSkins, pitWalls, paneHeights, paneSpans, pitDetailParts, pitDoor, roofLines, wallLines } from './pit-details.ts';
import type { PitDetail } from './pit-details.ts';

/** A pit building's settings, checked. */
export interface PitModule extends PitDetail {
  /** The fascia so much deeper than the kit's own; columns with a foot and a cap between the bays. */
  deepen: number;
  columns: boolean;
  kind: 'pitmodule';
  bays: number;
  bayWidth: number;
  depth: number;
  baseHeight: number;
  groundHeight: number;
  doorWidth: number;
  doorHeight: number;
  recess: number;
  door: string;
  balcony: number;
  loungeHeight: number;
  lean: number;
  visor: number;
  railing: boolean;
  roofRailing: boolean;
  numbers: boolean;
  firstNumber: number;
  text: string;
  textCut: boolean;
}
/** Where sevenSegments draws a number: centred on (cu, cv), digits dw × dh, strokes st, gap apart, from w0 to w1. */
export interface SegmentPlace {
  cu?: number;
  cv: number;
  dw: number;
  dh: number;
  st: number;
  gap: number;
  w0: number;
  w1: number;
}

export const PIT_MODULE_DEFAULTS = Object.freeze({
  kind: 'pitmodule',
  bays: 3,
  bayWidth: 110,
  depth: 150, // from the front of the columns to the back of the back wall
  baseHeight: 10, // as high as the track, so the doorstep is level with the road
  groundHeight: 65, // from the floor to the underside of the balcony
  doorWidth: 82,
  doorHeight: 52,
  recess: 8, // the doors set back behind the columns
  door: 'panel', // 'panel' or 'roller'
  balcony: 25, // how far the balcony reaches out over the lane
  loungeHeight: 50,
  lean: 15, // degrees the glazing leans out at the top
  visor: 12, // how far the roof reaches out beyond the top of the glazing
  railing: true, // along the front of the balcony
  roofRailing: true, // front and back of the roof
  numbers: true,
  firstNumber: 1,
  text: '', // a name board along the fascia, its letters raised or cut, in place of the numbers
  textCut: false, // the name board's letters cut into it, not raised
  deepen: 0,
  columns: false,
  ...PIT_DETAIL_DEFAULTS,
});
// The fascia, measured up its slope: the name board's room.
/** How high the fascia is: deeper by as much as leaves 2 mm over the doors. */
const fasciaOf = (m: PitModule) => PIT.fascia + Math.max(0, Math.min(m.deepen, m.groundHeight - m.doorHeight - 2 * detailScale() - PIT.fascia + PIT.slab));
const fasciaUp = (m: PitModule) => Math.hypot(6, 8 + fasciaOf(m) - PIT.fascia);
export const PIT_MODULE_LIMITS = limitsAt({
  bays: [1, 24],
  bayWidth: [LEAST, 200],
  depth: [LEAST, 300],
  baseHeight: [LEAST, 40],
  groundHeight: [LEAST, 120],
  doorWidth: [LEAST, 180],
  doorHeight: [LEAST, 110],
  recess: [LEAST, 15],
  balcony: [LEAST, 40],
  loungeHeight: [LEAST, 90],
  lean: [0, 25],
  visor: [0, 30],
  firstNumber: [0, 76],
  deepen: [0, 14],
});
export const PIT = thicknessTable({
  shell: 3,
  slab: 4, // the balcony floor
  fascia: 8, // the fascia: as high at the front edge
  roof: 4,
  column: 4, // at least this much column at each end of a bay, beside the door's reveal
  glass: 0.8, // the panes of the lounge, set into the glazing
  mullion: 5, // the frame between panes, and at the ends of a bay
  insert: 2, // a door, its plate
  pillar: [6, 2, 3, 4], // a column: wide, out of the wall; its foot and cap further out, so high
  tab: [1.8, 8, 4],
  tabPlay: 0.15,
  plaque: [18, 7, 1.5],
  railBalcony: 2.5, // the balcony railing stands back from the edge, where the fascia slopes away under it
  railLow: 15, // the balcony's railing at its lowest, where the glazing leans out close behind it
  rail: { height: 20, thick: 3, band: 2.5, post: 2.5, inset: 1, tab: 1.2 },
  across: 190, // a bay on its end: from the front of what reaches out to the back, and its height, at most
}, { shell: 'wall', slab: 'floor', roof: 'roof', insert: 'door', plaque: ['sign', 2] }, {}, { except: ['tab', 'tabPlay', 'across', 'glass'] });
kindThickness('pitmodule', { wall: 3, floor: 4, roof: 4, door: 2, sign: 1.5 });
const LABELS = {
  bays: 'Bays',
  bayWidth: 'Bay width',
  depth: 'Depth',
  baseHeight: 'Base height',
  groundHeight: 'Ground floor height',
  doorWidth: 'Door width',
  doorHeight: 'Door height',
  recess: 'Door set back',
  balcony: 'Balcony',
  loungeHeight: 'Lounge height',
  lean: 'Glazing lean',
  visor: 'Visor',
  firstNumber: 'First number',
  deepen: 'The deeper fascia',
};
/** How long the name board may be: the row less a little, no longer than it prints flat on the plate. */
const boardWide = (m: PitModule) => Math.min(m.bays * m.bayWidth - 10, PIT.across);

/** The pit building as kept: known settings only, each checked. */
// any: the pit building's saved settings, checked here
export function validatePitModule(input: any): PitModule {
  const m = { ...PIT_MODULE_DEFAULTS, ...(input && typeof input === 'object' ? input : {}) };
  for (const key of Object.keys(m)) if (!Object.hasOwn(PIT_MODULE_DEFAULTS, key)) throw Error('The pit building has an unknown setting: ' + key + '.');
  for (const [key, [min, max]] of Object.entries(PIT_MODULE_LIMITS))
    if (!Number.isFinite(m[key]) || m[key] < min || m[key] > max)
      throw Error(LABELS[key as keyof typeof LABELS] + ' must be between ' + min + ' and ' + max + (['bays', 'firstNumber'].includes(key) ? '' : key === 'lean' ? '°' : ' mm') + '.');
  if (!Number.isInteger(m.bays) || !Number.isInteger(m.firstNumber)) throw Error('Bays and the first number are whole numbers.');
  checkPitDetail(m);
  if (typeof m.columns !== 'boolean') throw Error('Choose whether the pit building has columns.');
  for (const key of ['railing', 'roofRailing', 'numbers']) if (typeof m[key] !== 'boolean') throw Error('Choose whether the pit building has ' + key + '.');
  m.text = checkText(m.text, 'The name board');
  if (typeof m.textCut !== 'boolean') throw Error('Choose raised or cut letters for the name board.');
  if (m.text && m.numbers) throw Error('The name board and the bay numbers both go on the fascia: choose one.');
  if (m.text && nameBoardText(m.text, boardWide(m), fasciaUp(m) - 1) < LETTERING.height[0]) throw Error('The fascia is too short for “' + m.text + '”: add bays, or make the text shorter.');
  const room = m.bayWidth - 2 * (PIT.column + m.recess + 1);
  if (m.doorWidth > room) throw Error('The door is too wide for a bay of ' + m.bayWidth + ' mm with its reveal: at most ' + room + ' mm.');
  // 8 mm of wall over the door at 1:32, in proportion at another scale.
  const over = 8 * detailScale();
  if (m.doorHeight > m.groundHeight - over) throw Error('The door is too high for the ground floor: at most ' + Math.round((m.groundHeight - over) * 100) / 100 + ' mm.');
  if (m.depth < m.recess + 3 * PIT.shell + 20) throw Error('The pit building must be at least ' + (m.recess + 3 * PIT.shell + 20) + ' mm deep.');
  // The balcony railing stands at the front of the balcony, the glazing leaning out over it behind: clear of each other.
  const lean = Math.tan((m.lean * Math.PI) / 180);
  if (m.railing) {
    const least = PIT.railBalcony + PIT.rail.thick + PIT.railLow * lean + 0.5;
    if (m.balcony < least) throw Error('The balcony is too short for its railing in front of the leaning glazing: at least ' + Math.ceil(least) + ' mm, or lean the glazing less, or leave the railing off.');
  }
  // A bay stands on its end to print, its profile on the plate.
  const L = pitLevels(m);
  if (m.depth - L.front > PIT.across) throw Error('A bay stands on its end to print and would be ' + Math.round(m.depth - L.front) + ' mm long: at most ' + PIT.across + ' mm, make it less deep or reach out less.');
  if (L.roof1 > PIT.across) throw Error('A bay stands on its end to print and would be ' + Math.round(L.roof1) + ' mm high: at most ' + PIT.across + ' mm, make the base, the ground floor or the lounge lower.');
  return m;
}

/** Heights and the front of the lounge, from the settings. */
export function pitLevels(m: PitModule) {
  const floor = m.baseHeight,
    slab0 = floor + m.groundHeight,
    slab1 = slab0 + PIT.slab,
    roof0 = slab1 + m.loungeHeight,
    roof1 = roof0 + PIT.roof;
  const lean = m.loungeHeight * Math.tan((m.lean * Math.PI) / 180);
  return { floor, door: floor + m.doorHeight, slab0, slab1, roof0, roof1, lean, front: -Math.max(m.balcony, lean + m.visor) };
}

/** The parts of a pit building, without geometry. */
// any: as validatePitModule()
/** The floors in its ends, where windows can be. */
const endFloors = (m: PitModule) => {
  const L = pitLevels(m), s = PIT.shell;
  return [{ y0: m.recess + s, y1: m.depth - s, z0: L.floor, z1: L.slab0 }, { y0: s, y1: m.depth - s, z0: L.slab1, z1: L.roof0 }];
};
export function pitModuleLayout(input: any): KitLayout<PitModule> {
  const m = validatePitModule(input);
  const parts: KitPartInfo[] = [];
  for (let i = 0; i < m.bays; i++) parts.push({ id: 'bay-' + (i + 1), name: 'Bay ' + (i + 1) + ' of ' + m.bays, role: 'wall' });
  parts.push({ id: 'end', name: 'End panel', role: 'wall' });
  for (let i = 0; i < m.bays; i++) parts.push({ id: 'door-' + (i + 1), name: doorName(m.door) + (i + 1), role: 'door' });
  if (m.numbers) for (let i = 0; i < m.bays; i++) parts.push({ id: 'number-' + (i + 1), name: 'Bay number ' + (m.firstNumber + i), role: 'frame' });
  if (m.text) parts.push({ id: 'name', name: 'Name board', role: 'frame' });
  for (let i = 0; i < m.bays; i++) {
    if (m.railing) parts.push({ id: 'rail-' + (i + 1), name: 'Balcony railing ' + (i + 1), role: 'frame' });
    if (m.roofRailing) {
      parts.push({ id: 'roofrail-' + (i + 1), name: 'Roof railing, front ' + (i + 1), role: 'frame' });
      parts.push({ id: 'roofback-' + (i + 1), name: 'Roof railing, back ' + (i + 1), role: 'frame' });
    }
  }
  for (let i = 0; i < m.bays; i++) parts.push(...pitDetailParts(m, i + 1, true));
  parts.push(...endFrameParts(m, endFloors(m), endFloors(m)));
  return { building: m, parts };
}

const SEGMENTS = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'];

/**
 * A number in seven segments, as boxes made by `box(u0, v0, w0, u1, v1, w1)`:
 * digits dw wide and dh high, strokes st thick, gap apart, centred on
 * (cu, cv), standing from w0 to w1.
 */
export function sevenSegments<T>(text: string, box: (u0: number, v0: number, w0: number, u1: number, v1: number, w1: number) => T, { cu = 0, cv, dw, dh, st, gap, w0, w1 }: SegmentPlace): T[] {
  const total = text.length * dw + (text.length - 1) * gap;
  const bits: T[] = [];
  [...text].forEach((ch, k) => {
    const x = cu - total / 2 + k * (dw + gap),
      zz = cv - dh / 2;
    const seg = { a: [x, zz + dh - st, x + dw, zz + dh], g: [x, zz + dh / 2 - st / 2, x + dw, zz + dh / 2 + st / 2], d: [x, zz, x + dw, zz + st], f: [x, zz + dh / 2, x + st, zz + dh], b: [x + dw - st, zz + dh / 2, x + dw, zz + dh], e: [x, zz, x + st, zz + dh / 2], c: [x + dw - st, zz, x + dw, zz + dh / 2] };
    for (const name of SEGMENTS[Number(ch)]) {
      const [u0, v0, u1, v1] = seg[name as keyof typeof seg];
      bits.push(box(u0, v0, w0, u1, v1, w1));
    }
  });
  return bits;
}

/** The pit building, built: each bay in its place along the row. */
// any: as validatePitModule()
export function buildPitModule(wasm: Wasm, input: any): KitPart[] {
  const { Manifold, CrossSection } = wasm;
  const m = validatePitModule(input);
  const L = pitLevels(m);
  const s = PIT.shell,
    D = m.depth,
    W = m.bayWidth;
  const temp: Deletable[] = [];
  const own: Own = (x) => (temp.push(x), x);
  // An outline, whichever way round it is written: counter-clockwise, or it would be empty.
  const poly = (pts: Vec2[]) => {
    let twice = 0;
    for (let i = 0; i < pts.length; i++) twice += pts[i][0] * pts[(i + 1) % pts.length][1] - pts[(i + 1) % pts.length][0] * pts[i][1];
    return own(new CrossSection([twice < 0 ? [...pts].reverse() : pts], 'Positive'));
  };
  const rect = (y0: number, z0: number, y1: number, z1: number) => poly([[y0, z0], [y1, z0], [y1, z1], [y0, z1]]);
  const union = (list: CrossSection[]) => own(CrossSection.union(list));
  // A profile in (y, z) stretched along x from x0 to x1.
  const run = (cs: CrossSection, x0: number, x1: number) => own(own(cs.extrude(x1 - x0)).transform([0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, x0, 0, 0, 1]));
  const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => own(Manifold.cube([x1 - x0, y1 - y0, z1 - z0]).translate([x0, y0, z0]));
  const parts: KitPart[] = [];
  try {
    const fascia = fasciaOf(m);
    const bal = m.balcony,
      gTop = -L.lean; // the front of the glazing at its top
    // The profile, in pieces that the bays share.
    const back = rect(D - s, 0, D, L.roof1);
    const slab = union([rect(0, L.slab0, D, L.slab1), poly([[0, L.slab0 - fascia + PIT.slab], [-bal + 6, L.slab0 - fascia + PIT.slab], [-bal, L.slab1], [0, L.slab1]])]);
    const roof = union([rect(gTop, L.roof0, D, L.roof1), poly([[gTop - m.visor, L.roof1 - 2.5], [gTop, L.roof0], [gTop, L.roof1], [gTop - m.visor, L.roof1]])]);
    // The glazing: a band leaning out from the balcony to the roof.
    const glazing = poly([[0, L.slab1], [s, L.slab1], [s + gTop, L.roof0], [gTop, L.roof0]]);
    // Hollow: the ground floor behind the doors, open to the table; the lounge behind its glass.
    const hollow = union([
      rect(m.recess + s, -1, D - s, L.slab0),
      poly([[s + 0.01, L.slab1], [D - s, L.slab1], [D - s, L.roof0], [s + gTop + 0.01, L.roof0]]),
    ]);
    const closed = own(union([rect(0, 0, D, L.slab0), slab, glazing, roof, back]));
    // Lines along the walls and felt on the roof, clear of the railings.
    const lines = [...(m.lines ? [...(m.wallTexture === 'plain' ? wallLines(poly, D, 1, L.floor, L.roof1) : []), ...deckLines(poly, L.slab1, -bal, 0)] : []), ...(m.felt ? roofLines(poly, L.roof1, gTop, D - 6) : [])];
    const whole = own(closed.subtract(hollow));
    const profile = lines.length ? own(whole.subtract(union(lines))) : whole;
    // With windows in them, the ends close the lounge too, up to its leaning glazing.
    const ending = m.ends ? union([closed, poly([[0, L.slab1 - 0.01], [D, L.slab1 - 0.01], [D, L.roof0 + 0.01], [gTop, L.roof0 + 0.01]])]) : closed;
    const side = lines.length ? own(ending.subtract(union(lines))) : ending;
    const windowed = (x0: number, x1: number) => {
      const wall = run(side, x0, x1), cuts = m.ends ? endWindows(box, x0, x1, endFloors(m)) : [];
      return cuts.length ? own(wall.subtract(own(Manifold.union(cuts)))) : wall;
    };
    // A column's profile: a shaft, a foot from the table to a little over the floor, a cap under the fascia.
    const [pillarWide, shaftOut, footOut, footHigh] = PIT.pillar as unknown as number[];
    const capAt = L.slab0 - fascia + PIT.slab;
    const pillar = union([rect(-shaftOut, 0, 0.01, capAt + 0.01), rect(-footOut, 0, 0.01, L.floor + footHigh), rect(-footOut, capAt - footHigh * 0.75, 0.01, capAt + 0.01)]);
    const pillarRoom = Math.min(pillarWide, (W - m.doorWidth) / 2 - m.recess - 1);
    // The door's reveal: set back between the columns, its sides at 45°, so
    // the opening is wider at the front than at the door and every face
    // prints standing. The doorway is as wide as the door at the back.
    const reveal = (cx: number) => {
      const r = m.recess + 1,
        h = m.doorWidth / 2;
      const cs = poly([[cx - h - r, -1], [cx + h + r, -1], [cx + h, m.recess], [cx - h, m.recess]]);
      return own(own(cs.extrude(m.doorHeight)).translate([0, 0, L.floor]));
    };
    // A pane: set in the glazing by PIT.glass, its sides at 45° into the
    // glass, between a sill and a head of 3 mm.
    const H = m.loungeHeight,
      len = Math.hypot(L.lean, H);
    const t = [-L.lean / len, H / len],
      n = [H / len, L.lean / len]; // up the glass, into it
    const at = (u: number, d: number): Vec2 => [t[0] * u + n[0] * d, L.slab1 + t[1] * u + n[1] * d];
    const pane = (a: number, b: number, [u0, u1]: Vec2) => {
      const g = PIT.glass;
      let cut = run(poly([at(u0, -0.5), at(u0, g), at(u1, g), at(u1, -0.5)]), a - 1, b + 1);
      const k = Math.hypot(1, n[0], n[1]),
        p0 = n[1] * L.slab1;
      cut = own(cut.trimByPlane([1 / k, -n[0] / k, -n[1] / k], (a - p0) / k));
      return own(cut.trimByPlane([-1 / k, -n[0] / k, -n[1] / k], (-b - p0) / k));
    };
    const M = PIT.mullion;
    const tabs = (grow: number) => [L.slab0 / 2, (L.slab1 + L.roof0) / 2].map((z) => {
      const [a, b] = tabInWall(s, PIT.tab[0], PIT.tabPlay, grow);
      return rect(D - b, z - PIT.tab[1] / 2 - grow, D - a, z + PIT.tab[1] / 2 + grow);
    });
    // The colours of a stretch of the row: felt on the roof, boards on the balcony, the fascia in the trim, glass in the panes.
    const zf = L.slab0 - fascia + PIT.slab;
    const finish = (solid: KitPart['solid'], xa: number, xb: number, panes: Vec2[] = []) =>
      pitSkins(wasm, own, solid, [
        ['roofing', m.felt ? box(xa, gTop - m.visor + 1.6, L.roof1 - 0.7, xb, D - 1.6, L.roof1 + 0.01) : null],
        ['decking', m.lines && bal > 4 ? box(xa, -bal + 1.4, L.slab1 - 0.7, xb, 0, L.slab1 + 0.001) : null],
        ['trim', m.lines && bal > 6 ? run(poly([[-bal + 6 - 0.5, zf - 0.1], [-bal + 6 + 0.8, zf - 0.1], [-bal + 0.8, L.slab1 + 0.1], [-bal - 0.5, L.slab1 + 0.1]]), xa, xb) : null],
        ['trim', m.lines ? run(poly([[gTop - m.visor - 0.1, L.roof1 - 2.6], [gTop - m.visor + 1, L.roof1 - 2.6], [gTop - m.visor + 1, L.roof1 + 0.1], [gTop - m.visor - 0.1, L.roof1 + 0.1]]), xa, xb) : null],
        ['glass', panes.length ? own(Manifold.union(panes.flatMap(([a, b]) => paneHeights(m, len).map(([u0, u1]) => run(poly([at(u0 + PIT.glass + 0.05, PIT.glass - 0.02), at(u0 + PIT.glass + 0.05, PIT.glass + 0.4), at(u1 - PIT.glass - 0.05, PIT.glass + 0.4), at(u1 - PIT.glass - 0.05, PIT.glass - 0.02)]), a + PIT.glass + 0.05, b - PIT.glass - 0.05))))) : null],
      ]);
    // The walls' texture: on the back of every bay and on both ends, up to the lounge's floor and over it behind its glass.
    const endFaces = (x: number, out: 1 | -1): PitFace[] => [
      { axis: 'x', at: x, out, u0: m.recess + 1, u1: D, z0: 0, z1: L.slab0, windows: m.ends ? endFloors(m) : [] },
      ...(m.ends ? [{ axis: 'x' as const, at: x, out, u0: s, u1: D, z0: L.slab1, z1: L.roof0, windows: endFloors(m) }] : []),
    ];
    for (let i = 0; i < m.bays; i++) {
      const x0 = i * W,
        x1 = x0 + W,
        cx = x0 + W / 2;
      // The bay: the profile stretched to its width, the door's reveal and
      // two panes cut in, a mullion at each end and in the middle.
      let body = run(profile, x0, x1);
      body = own(body.subtract(own(Manifold.union([reveal(cx), ...paneSpans(m, x0 + M, x1 - M, M).flatMap(([a, b]) => paneHeights(m, len).map((u) => pane(a, b, u)))]))));
      if (i === 0) body = own(body.add(windowed(x0, x0 + s)));
      body = pitWalls(wasm, own, m, body, s, [{ axis: 'y', at: D, out: 1, u0: x0, u1: x1, z0: 0, z1: L.roof1, clear: i ? [L.slab0 / 2, (L.slab1 + L.roof0) / 2].map((z) => [x0 - 1, z - PIT.tab[1] / 2 - 1, x0 + PIT.tab[2] + 1, z + PIT.tab[1] / 2 + 1]) : [] }, ...(i ? [] : endFaces(x0, -1))]);
      body = finish(body, x0, x1, paneSpans(m, x0 + M, x1 - M, M));
      // Tabs into the next bay, sockets for the one before; the first bay closed at its start.
      if (i < m.bays - 1) body = own(body.add(run(union(tabs(0)), x1 - 0.01, x1 + PIT.tab[2])));
      if (i > 0) body = own(body.subtract(run(union(tabs(PIT.tabPlay)), x0 - 0.01, x0 + PIT.tab[2] + 0.2)));
      if (m.columns) {
        body = own(body.add(run(pillar, x0, x0 + pillarRoom)));
        // The last column widens at 45° from the wall, so it prints on the standing bay.
        if (i === m.bays - 1) {
          const k = Math.SQRT1_2, grow = own(run(pillar, x1 - pillarRoom, x1).trimByPlane([k, k, 0], (x1 - pillarRoom) * k));
          body = own(body.add(grow));
        }
      }
      parts.push({ id: 'bay-' + (i + 1), name: 'Bay ' + (i + 1) + ' of ' + m.bays, role: 'wall', solid: body, lie: [0, -90, 0], apart: [i * 10, 0, 0] });
    }
    const X = m.bays * W;
    parts.push({ id: 'end', name: 'End panel', role: 'wall', solid: finish(pitWalls(wasm, own, m, m.columns ? own(windowed(X, X + s).add(run(pillar, X, X + s))) : windowed(X, X + s), s, endFaces(X + s, 1)), X, X + s), lie: [0, -90, 0], apart: [m.bays * 10 + 10, 0, 0] });
    // The doors: a plate in each recess, panels or the ribs of a roller door, facing out.
    for (let i = 0; i < m.bays; i++) {
      const cx = i * W + W / 2,
        dx0 = cx - m.doorWidth / 2,
        dx1 = cx + m.doorWidth / 2;
      const plate = pitDoor(wasm, own, box, m.door, dx0, dx1, m.recess - PIT.insert, m.recess, L.floor, L.door);
      parts.push({ id: 'door-' + (i + 1), name: doorName(m.door) + (i + 1), role: 'door', solid: plate, outward: [0, -1, 0], apart: [0, 20, 0] });
    }
    // A name board along the fascia, as high as it, in the middle of the row: placed like a bay number.
    if (m.text) {
      const z0 = L.slab0 - fascia + PIT.slab,
        y0 = -bal + 6;
      const up = [0, -6, L.slab1 - z0],
        ul = Math.hypot(up[1], up[2]);
      const v: Vec3 = [0, up[1] / ul, up[2] / ul],
        n: Vec3 = [0, -v[2], v[1]];
      const { solid, height } = nameBoard(wasm, own, m.text, nameBoardText(m.text, boardWide(m), ul - 1), m.textCut);
      const placed = own(solid.transform([1, 0, 0, 0, ...v, 0, ...n, 0, (m.bays * W) / 2, y0 + v[1] * ((ul - height) / 2), z0 + v[2] * ((ul - height) / 2), 1]));
      parts.push({ id: 'name', name: 'Name board', role: 'frame', solid: placed, lie: [(Math.atan2(n[1], n[2]) * 180) / Math.PI, 0, 0], apart: [0, -12, 0] });
    }
    // Bay numbers: a plaque on the angled fascia of the balcony, over each door, its number raised in seven segments.
    if (m.numbers) {
      const [pw, ph, pt] = PIT.plaque;
      const z0 = L.slab0 - fascia + PIT.slab,
        y0 = -bal + 6;
      // The fascia's plane: up it from (y0, z0) to (-bal, slab1).
      const up = [0, -6, L.slab1 - z0],
        ul = Math.hypot(up[1], up[2]);
      const v: Vec3 = [0, up[1] / ul, up[2] / ul],
        n: Vec3 = [0, -v[2], v[1]]; // out of the fascia, towards the lane
      for (let i = 0; i < m.bays; i++) {
        const number = String(m.firstNumber + i);
        const cx = i * W + W / 2;
        const B = (u0: number, v0: number, w0: number, u1: number, v1: number, w1: number) => own(Manifold.cube([u1 - u0, v1 - v0, w1 - w0]).translate([u0, v0, w0]));
        const bits = [B(-pw / 2, (ul - ph) / 2, 0, pw / 2, (ul + ph) / 2, pt), painted(own, own(Manifold.union(sevenSegments(number, B, { cv: ul / 2, dw: 4, dh: 5, st: 0.9, gap: 1.4, w0: pt - 0.01, w1: pt + 0.8 }))), 'trim')];
        const local = own(Manifold.union(bits));
        // u along x, v up the fascia, w out of it.
        const placed = own(local.transform([1, 0, 0, 0, ...v, 0, ...n, 0, cx, y0, z0, 1]));
        const deg = (Math.atan2(n[1], n[2]) * 180) / Math.PI;
        parts.push({ id: 'number-' + (i + 1), name: 'Bay number ' + number, role: 'frame', solid: placed, lie: [deg, 0, 0], apart: [0, -12, 0] });
      }
    }
    // Railings: flat panels, a solid band, posts and a top rail, two tabs
    // down into pockets: along the front of the balcony and round the roof.
    const R = PIT.rail;
    // On a short balcony its railing is lower, clear of the glazing leaning out over it.
    const lean = Math.tan((m.lean * Math.PI) / 180),
      low = lean > 0 ? Math.max(PIT.railLow, Math.min(R.height, (bal - PIT.railBalcony - R.thick - 0.5) / lean)) : R.height;
    const { railing: panelAlong } = kitShapes(wasm, own);
    const railing = (x0: number, x1: number, y: number, z: number, out: number, inset = R.inset, height = R.height) => panelAlong({ from: [x0, y], dir: [1, 0], len: x1 - x0, inward: [0, out < 0 ? 1 : -1], z, inset, spec: { ...R, height } });
    const railings: (ReturnType<typeof railing> & { id: string; name: string; out: Vec3; on: string })[] = [];
    for (let i = 0; i < m.bays; i++) {
      const x0 = i * W + 0.1,
        x1 = (i + 1) * W - 0.1;
      if (m.railing) railings.push({ id: 'rail-' + (i + 1), name: 'Balcony railing ' + (i + 1), ...railing(x0, x1, -bal, L.slab1, -1, PIT.railBalcony, low), out: [0, -1, 0], on: 'bay' });
      if (m.roofRailing) {
        railings.push({ id: 'roofrail-' + (i + 1), name: 'Roof railing, front ' + (i + 1), ...railing(x0, x1, gTop - m.visor, L.roof1, -1), out: [0, -1, 0], on: 'bay' });
        railings.push({ id: 'roofback-' + (i + 1), name: 'Roof railing, back ' + (i + 1), ...railing(x0, x1, D, L.roof1, 1), out: [0, 1, 0], on: 'bay' });
      }
    }
    // Their pockets go into the bays they stand on: each railing on its own bay.
    for (const r of railings) {
      const k = Number(r.id.split('-').at(-1)) - 1;
      const bay = parts[k];
      bay.solid = own(bay.solid.subtract(own(Manifold.union(r.pockets))));
      parts.push({ id: r.id, name: r.name, role: 'frame', solid: r.panel, outward: r.out, apart: [0, r.out[1] * 10, 15] });
    }
    for (let i = 0; i < m.bays; i++) parts.push(...buildPitDetail(wasm, own, box, m, i + 1, { x0: i * W, x1: (i + 1) * W, back: D, floor: L.floor, ceiling: L.slab0, upper: [L.slab1, L.roof0], roof: L.roof1 }));
    parts.push(...buildEndFrames(wasm, own, box, m, endFloors(m), endFloors(m), 0, m.bays * W + s));
    const keep = new Set<Deletable>(parts.map((p) => p.solid));
    for (const x of new Set(temp)) if (!keep.has(x)) x.delete();
    return parts;
  } catch (e) {
    for (const x of new Set(temp)) x.delete();
    throw e;
  }
}
