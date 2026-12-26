// Makes the houses of a row (terrace.ts): each a box building of its own, drawn
// from a style (terrace-styles.ts) and a number. The same settings and the same
// number give the same row. A house starts as walls, a door, windows and a
// roof that are sure to fit; everything more (a bay, a balcony, dormers,
// flowers, a chimney, letters) goes on only where the building is still sound.
// Drawn in mm at 1:32 and brought to the row's scale at the end.
import { validateBuilding } from './building.ts';
import { DRAWN } from './building-texture.ts';
import { DETAIL } from './detail-sizes.ts';
import { textWidth } from './lettering.ts';
import { scaleBuilding, type ModelScale } from './model-scale.ts';
import { ROW_ADVERTS, SHOP_WORDS, styleOf, type Look, type RowStyle, type TopForm } from './terrace-styles.ts';
import { detailScale, withBuilding } from './thickness.ts';

/** What the row is asked to be: its settings at 1:32. */
export interface RowPlan {
  style: string;
  scale: ModelScale;
  depth: number;
  storeysFrom: number;
  storeysTo: number;
  /** 0 all alike, 1 a little, 2 much, 3 all different. */
  differ: number;
  number: number;
  shops: 'none' | 'some' | 'all';
  /** The house with an archway through it, or -1. */
  archway: number;
  relief: boolean;
  roof: string;
  ridge: string;
  /** A pavement in front: the doors have no step of their own. */
  pavement: boolean;
}
/** One house of the row, before it is made. */
export interface Plot {
  i: number;
  width: number;
  /** The top of its base over the table. */
  base: number;
  joined: ('left' | 'right')[];
  /** The free ends that have windows and doors of their own: a corner house. */
  corners: ('left' | 'right')[];
  /** Another house in its place: how many times it was asked for. */
  again: number;
}
// any: a building's settings while it is drawn; validateBuilding checks them.
type Settings = any;
/** What the next house must not look like again. */
export interface Picks { look: number; door: number; top: number; roof: number; word: number }
export interface MadeHouse { building: Settings; colours: Settings; shop: boolean; picks: Picks; left: string[] }

/** A number from 0 up to 1 out of a row's number, a house and what it is for. */
export function chance(...of: (string | number)[]) {
  let h = 2166136261;
  for (const c of of.join('|')) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** What each front is: which roof, which way its ridge runs, and the board on the front wall. */
export const TOP_FORMS: Readonly<Record<TopForm, { roof: string; ridge: string; board?: string }>> = Object.freeze({
  step: { roof: 'gable', ridge: 'street' }, neck: { roof: 'gable', ridge: 'street', board: 'curve' }, bell: { roof: 'gable', ridge: 'street', board: 'arch' }, point: { roof: 'gable', ridge: 'street', board: 'peak' },
  gable: { roof: 'gable', ridge: 'street' }, eaves: { roof: 'gable', ridge: 'along' }, break: { roof: 'gambrel', ridge: 'along' },
  parapet: { roof: 'flat', ridge: '', board: 'flat' }, crest: { roof: 'flat', ridge: '', board: 'step' }, flat: { roof: 'flat', ridge: '' },
});
/** The fronts a style has under the roofs asked for; of the others that do, where it has none. */
export function topsFor(style: RowStyle, roof: string, ridge: string): TopForm[] {
  const fits = (t: TopForm) => (roof === 'mixed' || TOP_FORMS[t].roof === roof) && (ridge === 'mixed' || !TOP_FORMS[t].ridge || TOP_FORMS[t].ridge === ridge);
  const own = style.tops.filter(fits), rest: TopForm[] = ['gable', 'eaves', 'break', 'parapet', 'crest', 'flat'];
  return own.length ? own : rest.filter(fits);
}
/** A pitch near the one asked for that leaves no hair of a row of slates along the top edge; `runs`: from the eaves to the ridge on plan. At 41° a joint of a brick chimney runs through its foot at 1:24. */
export function clearPitch(want: number, texture: string, runs: readonly number[], scale: number) {
  const row = DRAWN.shingle.course, left = (pitch: number, run: number) => (run / Math.cos((pitch * Math.PI) / 180)) % row;
  const fits = (pitch: number) => pitch <= 45 && pitch !== 41 && (texture !== 'slates' || runs.every((run) => { const v = left(pitch, run); return v > 0.05 && v < row - 1.25 * Math.max(1, scale / 32); }));
  return [0, -1, 1, -2, 2, -3, 3, -4, 4].map((d) => want + d).find(fits) ?? (want === 41 ? 42 : want);
}
/** How high a brick chimney stands over the roof, about as high as asked: no joint between two courses runs through the sharp edge of its foot, which slopes with the roof over `drop` mm. */
export function chimneyHigh(want: number, drop: number, scale: ModelScale) {
  return withBuilding({ scale: scale === 32 ? null : scale }, () => {
    const f = 32 / scale, joint = 0.3, course = DRAWN.brick.course * detailScale(), top = 3 * DETAIL.corbelHigh + 2 * joint;
    for (let more = 0; more <= course; more += 0.1) {
      const over = ((want + drop) * f + more - top) % course;
      if (over > course - 0.9 && over < course - 0.35) return want + more / f;
    }
    return want;
  });
}
const EDGE = 9.2, GAP = 8;
/** Openings side by side from `lo` to `hi`: their middles and their width, `side` more on both sides of each. */
function columns(lo: number, hi: number, n: number, width: number, side: number, least = 9): { at: number[]; width: number } {
  for (; n > 0; n--) {
    const w = Math.min(width, (hi - lo - GAP * (n - 1)) / n - 2 * side);
    if (w < least) continue;
    const half = w / 2 + side, step = n > 1 ? Math.min((hi - lo - 2 * half) / (n - 1), 2.4 * w + 2 * side + 10) : 0, mid = (lo + hi) / 2;
    return { at: Array.from({ length: n }, (_, i) => mid + (i - (n - 1) / 2) * step), width: w };
  }
  return { at: [], width: 0 };
}
const r1 = (v: number) => Math.round(v * 10) / 10;

export function makeHouse(p: RowPlan, plot: Plot, before: Picks | null): MadeHouse {
  // At 1:64 the frame of a set-back window is thinner than two lines of the nozzle: there the bars are part of the wall.
  const small = p.scale === 64;
  const style = styleOf(p.style), W = plot.width, D = p.depth, differ = plot.again ? Math.max(2, p.differ) : p.differ;
  // From here on what is the same for the whole row comes from its number, the rest from the house too.
  const roll = (what: string, level: number) => chance(p.number, style.id, what, level <= differ ? 'h' + plot.i + ':' + plot.again : 'row');
  const often = (what: string, share: number, level = 1) => share > 0 && roll(what, level) < share;
  /** One of a list, not the one the house before has, where they differ in it. */
  const pick = (what: string, level: number, n: number, last: number | undefined) => {
    const i = Math.floor(roll(what, level) * n);
    return level <= differ && n > 1 && i === last ? (i + 1 + Math.floor(roll(what + '+', level) * (n - 1))) % n : i;
  };
  /** All different: dealt like cards, so that none comes again before all have been. Another house asked for takes any but the one before it. */
  const deal = (what: string, level: number, n: number, last: number | undefined) => {
    if (differ < 3 || plot.again) return pick(what, level, n, last);
    const deck = Array.from({ length: n }, (_, i) => i).sort((a, b) => chance(p.number, style.id, what, 'card', a) - chance(p.number, style.id, what, 'card', b)), card = plot.i % n;
    return deck[card] === last ? deck[(card + 1) % n] : deck[card];
  };
  const tops = topsFor(style, p.roof, p.ridge);
  const picks: Picks = { look: deal('look', 2, style.looks.length, before?.look), door: deal('door', 1, style.doors.length, before?.door), top: pick('top', 2, tops.length, before?.top), roof: pick('roof', 3, style.roofs.length, undefined), word: deal('word', 0, SHOP_WORDS.length, before?.word) };
  const look: Look = style.looks[picks.look], top = tops[picks.top], form = TOP_FORMS[top], arch = plot.i === p.archway;
  const shop = !arch && (p.shops === 'all' || (p.shops === 'some' && chance(p.number, 'shop', plot.i, plot.again) < 0.5));
  const free = (['left', 'right'] as const).filter((s) => !plot.joined.includes(s)), corner = plot.corners[0], blank = free.filter((s) => !plot.corners.includes(s));
  const storeys = p.storeysFrom + Math.min(p.storeysTo - p.storeysFrom, Math.floor(roll('storeys', 2) * (p.storeysTo - p.storeysFrom + 1)));
  const jitter = differ >= 2 ? Math.round(6 * roll('high', 2) - 3) : 0;
  const heights = Array.from({ length: storeys }, (_, k) => (k === 0 ? Math.max(style.heights[0], arch ? 80 : 0, shop ? 80 : 0) : k === storeys - 1 ? style.heights[2] : style.heights[1]) + (storeys === 1 ? 6 : 0) + jitter);
  const spec = style.windows[Math.floor(roll('window', 2) * style.windows.length)];
  const board = top === 'step' || !!form.board, timber = look.walls === 'timber';
  const brick = ['brick', 'flemish', 'english'].includes(look.walls);
  const shuttered = !timber && often('shutters', style.often.shutters, 1) && look.shutters !== 'white';
  const boxed = often('boxes', style.often.boxes, 1), flowers = ['red', 'pink', 'white', 'yellow', 'mixed'][Math.floor(roll('flowers', 1) * 5)];
  const left: string[] = [];

  /** The whole house, with a round tower at its free corner or without, its windows in their usual number or fewer, with their usual panes or larger ones (`coarse`). */
  const build = (tower: number, fewer: number, coarse: number, above = 0): Settings => {
    const win = (wall: string, at: number, width: number, height: number, sill: number, more: Settings = {}) => ({ wall, type: 'window', at: r1(at), width: r1(width), height: r1(height), sill: r1(sill), frame: false, across: coarse > 1 ? 1 : width < 15 || coarse ? Math.min(spec.across, spec.sash === 'casement' ? 2 : 1) : spec.across, up: coarse || small ? Math.min(2, spec.up) : spec.up, ...(!small && { sash: spec.sash }), ledge: true, lintel: !!spec.head, ...(spec.head && spec.head !== 'block' && { head: spec.head }), ...more });
    const [lo, hi] = [EDGE + (corner === 'left' ? tower * 0.75 : 0), W - EDGE - (corner === 'right' ? tower * 0.75 : 0)];
    const over = ({ bricks: 7, keystone: 7, hood: 6, block: 4 } as Record<string, number>)[spec.head ?? ''] ?? (spec.head ? 3 + 0.4 * (spec.width / 2 + 5) : 0);
    /** How high a window can be in storey k over its sill. */
    const tall = (k: number, sill: number, want: number, head = over) => Math.min(want, heights[k] - sill - head - (k === storeys - 1 && board ? 10 : 7));
    const floors: Settings[][] = heights.map((_, k): Settings[] => {
      if (k === 0) return [];
      // The upper windows: as many as the house is wide, one above the other.
      const attic = k === storeys - 1 && storeys > 2, side = 2 + (shuttered ? 1 + spec.width / 2 : 0), n = Math.max(1, Math.round((hi - lo) / (style.id === 'village' ? 44 : 32)) - fewer), sill = boxed ? 20 : 16;
      const c = columns(lo, hi, shuttered ? Math.max(1, Math.min(n, 2)) : n, spec.width, side);
      const shut = shuttered && c.width === spec.width, more = { ...(shut && { shutters: true, shutterStyle: ['louvred', 'boards', 'panels'][Math.floor(roll('leaf', 2) * 3)], shutterColour: look.shutters }), ...(boxed && !attic && { boxed: true, flowers, boxColour: look.shutters === 'white' ? 'white' : 'brown' }) };
      return c.at.map((at) => win('front', at, c.width, tall(k, sill, attic ? spec.height - 8 : spec.height), sill, more));
    });
    // The ground floor: a door to one side, and beside it windows, a shop window or the archway.
    const doorLeft = arch ? false : roll('side', 1) < 0.5, dw = W < 80 ? 22 : 25, dh = Math.min(62, heights[0] - 15 - (storeys === 1 && board ? 4 : 0)), half = dw / 2 + 2;
    const doorAt = doorLeft ? lo + half : hi - half, rest: [number, number] = doorLeft ? [lo + 2 * half + GAP, hi] : [lo, hi - 2 * half - GAP];
    const door = { wall: 'front', type: 'door', at: r1(doorAt), width: dw, height: r1(dh), frame: false, leaf: shop ? 'glazed' : style.leaves[Math.floor(roll('door leaf', 1) * style.leaves.length)], lintel: true, ...(spec.head && spec.head !== 'block' && spec.head !== 'pediment' && { head: spec.head }), ...(!p.pavement && { step: true }) };
    const ground: Settings[] = [door];
    let shopAt: { at: number; width: number; top: number } | null = null;
    if (shop) {
      const c = columns(rest[0], rest[1], 1, 72, 2, 12);
      if (c.at.length) {
        const h = Math.min(44, heights[0] - 14 - 24);
        ground.push({ wall: 'front', type: 'window', at: r1(c.at[0]), width: r1(c.width), height: h, sill: 14, frame: false, across: c.width > 40 ? 3 : c.width > 22 ? 2 : 1, up: 1, ...(!small && { sash: 'shop' }), ledge: true });
        shopAt = { at: c.at[0], width: c.width, top: 14 + h };
      }
    } else if (!arch) {
      const c = columns(rest[0], rest[1], Math.max(1, Math.round((rest[1] - rest[0]) / 40)), spec.width + 2, 2 + (shuttered && storeys === 1 ? 1 + spec.width / 2 : 0));
      const sill = 22;
      for (const at of c.at) ground.push(win('front', at, c.width, tall(0, sill, spec.height), sill, boxed && storeys === 1 ? { boxed: true, flowers } : {}));
    }
    // The free end of the row has windows in its side, on a corner house; the back has a door and windows too.
    const plain = (wall: string, at: number, k: number) => win(wall, at, Math.min(22, spec.width + 2), tall(k, 18, 36, 7), 18, { head: undefined, lintel: true });
    for (const s of plot.corners) for (let k = 0; k < storeys; k++) {
      if (!p.relief) for (const at of [D * 0.3, D * 0.68]) (k ? floors[k] : ground).push(plain(s, s === 'left' ? at : D - at, k));
      else (k ? floors[k] : ground).push({ ...plain(s, D / 2, k), width: Math.min(18, D - 26) });
    }
    if (!p.relief) {
      const { at: backs, width: wide } = columns(EDGE, W - EDGE, 2, 22, 2);
      if (!arch) {
        ground.push({ wall: 'back', type: 'door', at: r1(backs[0]), width: r1(wide), height: Math.min(56, heights[0] - 12), frame: false, leaf: 'planks', lintel: true });
        if (backs[1]) ground.push({ ...plain('back', backs[1], 0), width: r1(wide) });
      }
      for (let k = 1; k < storeys; k++) for (const at of backs) floors[k].push({ ...plain('back', at, k), width: r1(wide) });
    }
    const walls = (k: number): Settings => ({
      wallTexture: timber && k === 0 && storeys > 1 ? 'plain' : look.walls,
      ...(plot.joined.length && { wallTextures: Object.fromEntries(plot.joined.map((s) => [s, 'plain'])) }),
    });
    const steep = Math.round(style.pitch[0] + roll('pitch', 3) * (style.pitch[1] - style.pitch[0]));
    const [roofTexture] = style.roofs[picks.roof], along = form.ridge === 'along';
    const pitch = clearPitch(p.relief && along ? Math.min(38, steep) : steep, roofTexture, p.relief && along ? [D + 3] : along ? [D / 2 + 3] : [W / 2, W / 2 + 3], p.scale);
    const roofs: Settings = p.relief && along ? { roof: 'slope', rises: 'back', pitch } : { roof: form.roof, ridge: along ? 'width' : 'depth', pitch: form.board && form.roof === 'gable' ? clearPitch(Math.min(steep, 38), roofTexture, [W / 2, W / 2 + 3], p.scale) : form.roof === 'gambrel' ? 28 : pitch, ...(form.roof === 'gambrel' && { lowerPitch: 66, breakAt: 16 }) };
    const eaves = board || roofs.roof === 'flat' ? 0 : 3, sides = roofs.roof === 'flat' ? 0 : 3;
    const b: Settings = {
      kind: 'garage', door: 'none', width: W, depth: D, height: heights[0], baseHeight: plot.base, ...(plot.joined.length && { joined: plot.joined }), openings: ground, ...walls(0),
      ...roofs, roofTexture: roofs.roof === 'flat' ? 'plain' : roofTexture, ...(roofs.roof === 'flat' ? { felt: true } : { ridgeTiles: roofs.roof === 'gambrel' || (roofTexture !== 'thatch' && roofs.roof !== 'slope') }),
      overhangFront: eaves, overhangBack: p.relief ? 0 : sides, overhangLeft: plot.joined.includes('left') ? 0 : sides, overhangRight: plot.joined.includes('right') ? 0 : sides,
      upper: heights.slice(1).map((height, i) => ({ height, openings: floors[i + 1], ...walls(i + 1) })), extras: [], ...(p.relief && { leaveOut: ['back'] }),
    };
    if (top === 'step') Object.assign(b, { gableFront: 'stepped', gableSteps: W > 84 ? 4 : 3, gableStones: true });
    if (form.board) {
      const rise = roofs.roof === 'flat' ? (top === 'crest' ? 20 : 11) : (W / 2) * Math.tan((roofs.pitch * Math.PI) / 180) + 9;
      b.extras.push({ type: 'front', shape: form.board, face: 'wall', rise: r1(Math.min(80, rise)), text: '' });
    }
    if (tower) {
      const all = heights.reduce((a, h) => a + h, 0) + 4 * (storeys - 1);
      b.extras.push({ type: 'cornertower', corner: 'front' + corner, width: tower, height: r1(plot.base + all + 18 + above), rows: String(Math.min(4, storeys)), count: '3', windowWidth: 9, windowHeight: 28, roofHeight: 48, finial: 'ball' });
    }
    // For the letters and the awning of the shop, below.
    Object.defineProperty(b, 'shopAt', { value: shopAt, enumerable: false });
    return b;
  };
  const sound = (b: Settings): Settings | null => {
    try {
      return validateBuilding(scaleBuilding(b, p.scale));
    } catch (e) {
      why = (e as Error).message;
      return null;
    }
  };
  let why = '', b: Settings = null, made: Settings | null = null;
  const towered = corner && !board && !p.relief && !arch && W >= 88 && storeys > 1 && style.id !== 'village' && roll('tower', 0) < 0.6;
  const tries = [[0, 0], [0, 1], [1, 0], [1, 1], [2, 1], [2, 2]], towers = towered ? [44, 40].flatMap((w) => [0, 1].flatMap((coarse) => [0, 10, 24].map((above) => [w, 0, coarse, above]))) : [];
  for (const [tower, fewer, coarse, above] of [...towers, ...tries.map(([fewer, coarse]) => [0, coarse, fewer, 0])]) if (!made && (made = sound((b = build(tower, fewer, coarse, above)))) === null) left.push((tower ? 'tower' : 'walls') + ': ' + why);
  if (!made) throw Error('House ' + (plot.i + 1) + ' cannot be made at these sizes: ' + why);

  /** Puts something on the house where it is still sound with it: the first of several ways that is. */
  const add = (what: string, ...ways: ((b: Settings) => Settings)[]) => {
    for (const way of ways) {
      const next = structuredClone(b);
      let more = next;
      try { more = way(next) ?? next; } catch (e) { why = (e as Error).message; continue; }
      const ok = sound(more);
      if (ok) { b = more; made = ok; return true; }
    }
    left.push(what + ': ' + why);
    return false;
  };
  const shopAt = b.shopAt as { at: number; width: number; top: number } | null, roofed = b.roof !== 'flat', along = b.ridge === 'width' || b.roof === 'slope';
  // The archway: its middle as far to the left as it goes.
  if (arch) {
    const wide = Math.min(44, Math.max(26, W - 72)), high = Math.min(60, heights[0] - 16);
    const at = (x: number, w: number, edge: string) => (q: Settings) => { q.extras.push({ type: 'passage', way: 'front', at: r1(x), width: r1(w), height: high, top: ['arch', 'segment', 'square'][Math.floor(roll('arch', 0) * 3)], edge, edgeWide: 5, inside: timber ? 'boards' : 'plain' }); return q; };
    add('archway', ...[wide, wide - 6, 22].flatMap((w) => ['stones', 'none'].flatMap((edge) => [12, 14, 17].map((from) => at(from + w / 2 + (edge === 'none' ? 0 : 5), w, edge)))));
  }
  // The foot of the walls: stone, or a plinth; stones at the corners and a band between the storeys.
  if (!brick && look.walls !== 'stone' && look.walls !== 'rubble' && look.walls !== 'clapboard' && often('foot', style.often.foot, 2)) add('foot', (q) => Object.assign(q, { lowerTexture: style.foot, lowerHeight: 16 }));
  else if (!small && often('plinth', 0.6, 2)) add('plinth', (q) => Object.assign(q, { plinth: 5 }));
  if (!timber && look.walls !== 'clapboard' && often('quoins', style.often.quoins, 2)) add('quoins', (q) => Object.assign(q, { quoins: true }));
  if (storeys > 1 && !timber && often('bands', style.often.bands, 2)) add('bands', (q) => Object.assign(q, { bands: true }));
  if (!small && roofed && along && !board && often('cornice', style.often.cornice, 2)) add('cornice', (q) => Object.assign(q, { cornice: 4, corniceStyle: 'dentils' }));
  if (!small && top === 'flat') add('cornice', (q) => Object.assign(q, { cornice: 6, corniceStyle: 'moulded' }));
  // Rows of brick in another colour, and a row standing out under the top.
  if (brick && look.band && often('rows', 0.75, 1)) {
    const kind = roll('rows kind', 2), colour = look.band, walls = ['front', ...free];
    const rows = (k: number, H: number) => walls.flatMap((wall) => (kind < 0.45 ? [{ wall, style: 'colour', from: 14, rows: 1, every: 6, colour }] : kind < 0.8 ? [{ wall, style: 'colour', from: H * 0.3, rows: 2, every: 0, colour }, { wall, style: 'dentil', from: H - (k === storeys - 1 && board ? 16 : 8), rows: 1, every: 0, colour: 'same' }] : [{ wall, style: 'soldier', from: H - (k === storeys - 1 && board ? 18 : 10), rows: 2, every: 0, colour }]));
    add('rows of brick', (q) => { q.brickBands = rows(0, q.height); q.upper.forEach((u: Settings, i: number) => (u.brickBands = rows(i + 1, u.height))); return q; }, (q) => { q.brickBands = walls.map((wall) => ({ wall, style: 'colour', from: 14, rows: 1, every: 6, colour })); q.upper.forEach((u: Settings) => (u.brickBands = q.brickBands)); return q; });
  }
  // The shop: an awning over its window, letters over that, a board out from the wall.
  const word = SHOP_WORDS[picks.word];
  if (shopAt) {
    const { at, top: high } = shopAt, H = heights[0];
    if (often('awning', 0.7, 1)) add('awning', ...[16, 13, 10].map((out) => (q: Settings) => { const o = q.openings.find((o: Settings) => o.wall === 'front' && o.type === 'window'); Object.assign(o, { awning: out, ...(roll('round', 1) < 0.4 && { awningShape: 'round' }) }); return q; }));
    // Over the window where there is room for it, or else in the middle of the house; clear of the ends and of stones at the corners.
    add('letters', ...[0, 1].flatMap((mid) => [8, 7, 6, 5, 4].filter((size) => textWidth(word[0], size) / 2 + (b.quoins ? 11 : 5) < (mid ? W / 2 : Math.min(at, W - at))).flatMap((size) => [H - 8, H - 7, H - 9, (high + H) / 2 + 2].map((up) => (q: Settings) => { q.lettering = [{ wall: 'front', text: word[0], at: r1(mid ? W / 2 : at), up: r1(up), height: size, cut: false }]; return q; }))));
    if (storeys > 1 && often('blade', 0.45, 1)) add('blade', ...[W - 7, 7, W / 2].flatMap((x) => [H + 24, H + 14].map((up) => (q: Settings) => { q.extras.push({ type: 'blade', wall: 'front', at: x, up: r1(up), height: 30, text: word[1] }); return q; })));
  }
  // A bay window over the ground-floor window, up over the next storey as well; or a balcony at a glazed door.
  const bayAt = (q: Settings, k: number, reach: number) => {
    const s = k ? q.upper[k - 1] : q, o = s.openings.filter((o: Settings) => o.wall === 'front' && o.type === 'window'), one = o.sort((a: Settings, c: Settings) => Math.abs(a.at - (q.openings.find((g: Settings) => g.wall === 'front' && g.type === 'window')?.at ?? W / 2)) - Math.abs(c.at - (q.openings.find((g: Settings) => g.wall === 'front' && g.type === 'window')?.at ?? W / 2)))[0];
    if (!one) return q;
    const near = [...s.openings.filter((x: Settings) => x.wall === 'front' && x !== one).map((x: Settings) => Math.abs(x.at - one.at) - x.width / 2 - 5), one.at - 1.5, W - 1.5 - one.at], wide = Math.min(48, 2 * Math.min(...near));
    for (const key of ['ledge', 'lintel', 'head', 'shutters', 'shutterStyle', 'shutterColour', 'boxed', 'flowers', 'boxColour', 'sash']) delete one[key];
    // Its roof has a millimetre over it to the top of the wall: right under it, its own top edge was a hair.
    const sill = k ? 20 : 18, high = Math.min(42, s.height - sill - Math.max(4, 0.6 * reach) - 3);
    Object.assign(one, { sill: sill + 1, height: high - 2, width: r1(Math.min(one.width, wide - 6)) });
    // A band round the house, or stones at its corner, would run into the roof of the bay.
    q.bands = q.quoins = false;
    q.extras.push({ type: 'bay', wall: 'front', storey: String(k + 1), at: one.at, width: r1(wide), reach, height: high, sill, shape: roll('bay shape', 1) < 0.7 ? 'angled' : 'square' });
    return q;
  };
  // Not beside a board that stands out from the wall.
  const blade = b.extras.some((e: Settings) => e.type === 'blade');
  const bayed = !p.relief && !shop && !arch && !p.pavement && often('bay', style.often.bay, 1);
  if (bayed) {
    if (add('bay', (q) => bayAt(q, 0, 11), (q) => bayAt(q, 0, 8)) && storeys > (board ? 2 : 1) && roll('two bays', 1) < 0.6) add('second bay', (q) => bayAt(q, 1, 11), (q) => bayAt(q, 1, 8));
  } else if (!blade && storeys > (board ? 2 : 1) && often('bay', style.often.bay, 1)) add('bay upstairs', (q) => bayAt(q, 1, 10), (q) => bayAt(q, 1, 8));
  else if (!blade && storeys > (board ? 2 : 1) && often('balcony', style.often.balcony, 1)) {
    const balcony = (wide: number, reach: number) => (q: Settings) => {
      // The window nearest the middle becomes the door to it.
      const u = q.upper[0], fronts = u.openings.filter((o: Settings) => o.wall === 'front').sort((a: Settings, c: Settings) => Math.abs(a.at - W / 2) - Math.abs(c.at - W / 2)), o = fronts[0], high = Math.min(54, u.height - (storeys === 2 && board ? 16 : 12));
      u.openings[u.openings.indexOf(o)] = { wall: 'front', type: 'door', at: o.at, width: 20, height: high, frame: false, leaf: 'glazed', lintel: true };
      q.extras.push({ type: 'balcony', wall: 'front', storey: '2', at: o.at, width: r1(Math.min(wide, 2 * Math.min(o.at - 1.5, W - 1.5 - o.at))), reach, railing: 'iron' });
      return q;
    };
    add('balcony', balcony(W - 6, 13), balcony(44, 13), balcony(32, 10));
  }
  // On the roof: a chimney at a party wall, dormers in the slope to the street.
  if (often('dormers', style.often.dormers, 1) && (b.ridge === 'width' || b.roof === 'slope') && !p.relief) {
    // Well under the ridge: a strip of roof between them would be too narrow to print.
    const under = (y: number, height: number) => { if (y + (height + 6) / Math.tan((b.pitch * Math.PI) / 180) + 14 > (b.roof === 'slope' ? D : D / 2)) throw Error('A dormer would come too near the ridge.'); };
    const dormers = (xs: number[], y: number, width: number, height: number, sash = 'casement') => (q: Settings) => under(y, height) ?? Object.assign(q, { dormers: xs.map((x) => ({ x: r1(x), y, width, height, sash: small ? 'none' : sash })) });
    add('dormers', ...[14, 18, 11].flatMap((y) => [...(W > 100 ? [dormers([W * 0.3, W * 0.7], y, 22, 20)] : []), dormers([W / 2], y, 26, 22), dormers([W / 2], y, 20, 18), dormers([W / 2], y, 26, 22, 'none')]));
  }
  if (often('chimney', style.often.chimney, 1) && ['gable', 'slope'].includes(b.roof)) {
    // On the ridge, where its foot is a saddle: at a party wall, or towards the back.
    const at = !along ? [W / 2] : roll('chimney side', 1) < 0.5 ? [12, W - 12] : [W - 12, 12], ys = p.relief ? [D - 12, D - 16] : along ? [D / 2] : [D * 0.72, D * 0.6];
    add('chimney', ...ys.flatMap((y) => at.map((x) => (q: Settings) => Object.assign(q, { chimney: { x: r1(x), y: r1(y), width: p.relief ? 14 : 16, depth: p.relief ? 12 : 16, height: p.relief ? 22 : r1(chimneyHigh(22, Math.tan((b.pitch * Math.PI) / 180) * 8, p.scale)), brick: !p.relief && !small, pots: 2 } }))));
  }
  // What grows up the front, and an old advert on the bare end of the row.
  if (!shop && !arch && often('climber', style.often.climber, 1)) {
    const kind = style.climbers[Math.floor(roll('plant', 1) * style.climbers.length)], root = b.openings[0].at < W / 2 ? 'right' : 'left';
    add('climber', ...[1.5, 1, 0.8].map((tall) => (q: Settings) => Object.assign(q, { climbers: [{ wall: 'front', kind, root, at: 0, width: r1(W * 0.4), height: r1(heights[0] * Math.min(tall, storeys === 1 ? 0.9 : tall)), coverage: 60, number: 1 + Math.floor(roll('leaves', 1) * 99) }] })));
  }
  for (const wall of blank) if (!p.relief && storeys > 1 && often('advert', 0.4, 1)) {
    const lines = ROW_ADVERTS[Math.floor(roll('advert words', 1) * ROW_ADVERTS.length)], long = Math.min(D - 24, 104), start = (D - long) / 2;
    add('advert', (q) => { q.upper[0].adverts = [{ wall, start: r1(start), end: r1(start + long), from: 8, to: q.upper[0].height - 10, lines: [...lines], ground: 'fadedBlue', ink: 'cream', border: 'line', wear: 30, number: 1 + Math.floor(roll('advert wear', 1) * 99), cut: false }]; return q; });
  }
  const paints = style.roofs[picks.roof];
  const colours = { set: 'custom', walls: look.paint, ...(look.walls === 'timber' && { oak: true }), band: null, roof: roofed ? paints[1] : 0x4f5357, trim: look.trim, doors: style.doors[picks.door], base: style.base, floor: null, frames: null };
  return { building: made, colours, shop, picks, left };
}
