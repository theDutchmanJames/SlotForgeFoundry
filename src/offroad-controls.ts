// The Off-road section of Track Set: the surface and its settings, where it
// lies, what your car makes of it, and how it is held and printed. Every
// setting is an ordinary field of the piece form; a field shows only while it
// does something for the chosen surface.
import { button, check, choice, details, esc, field, fmt, icon, more, slider } from './ui.ts';
import {
  DECK_TYPES,
  HILL_TYPES,
  OFFROAD_CHOICES,
  OFFROAD_KEYS,
  OFFROAD_KINDS,
  OFFROAD_LIMITS,
  OFFROAD_TYPES,
  hasHoles,
  hasOffroad,
  isFused,
  isHill,
  isMix,
  offroadBankOn,
  offroadLanes,
  offroadSettings,
  offroadStart,
  takesOffroad,
  validateOffroad,
  type OffroadSettings,
} from './geometry/offroad.ts';
import { listenMix, mixControls, showMix } from './offroad-mix.ts';
import { offroadColours, offroadTop } from './geometry/offroad-surface.ts';
import { hillFor } from './geometry/offroad-hill.ts';
import {
  CAR_LIMITS,
  READY_CARS,
  driveOffroad,
  groundLines,
  highestFor,
  highestSteps,
  judgeOffroad,
  siteOf,
  type CarPose,
  type Finding,
  type GroundLines,
  type OffroadCar,
  type OffroadTrack,
} from './offroad-links.ts';
import { isRise, RISE_KINDS } from './geometry/offroad-rise.ts';
import { hasTracks, tooHighToStand } from './geometry/offroad-surface.ts';

type Key = keyof OffroadSettings;
type Values = Record<string, unknown>;
type Fields = Record<string, HTMLInputElement>;
/** What of the piece the menu itself needs: the rest of it is on other pages of the form. */
interface Piece { kind?: string; lanes?: number; radius?: number; width?: number; borderSide?: string; tracksideSide?: string }
const pieceNote = ({ kind, lanes, radius, width, borderSide, tracksideSide }: Piece) => JSON.stringify({ kind, lanes, radius, width, borderSide, tracksideSide });

// ---- what shows ----
const ROLLING = RISE_KINDS;
/** On a big rise the ground starts higher than on small hills, as far as your car manages it. */
const RISE_HEIGHT = 20;
const SIZED = ['bridge', 'planks', 'arch', 'twin', 'logs', 'tyres', 'sacks', 'bricks', 'bones', 'dry'];
const TRACKS = ['ruts', 'gravel', 'wash', 'holes', 'tracks', 'mruts', 'tread', 'crest', 'humps', 'boards', 'twin', 'ford', 'pool'];
/** The settings that do something for this surface on this piece. */
export function offroadShown(values: Partial<OffroadSettings>, piece: Piece): Set<Key> {
  const o = offroadSettings(values), kind = o.offroadKind, type = o.offroadType, on = kind !== 'none', hill = isHill(o), mix = isMix(o), loose = on && !hill, pads = loose && !mix, tray = type === 'tray';
  const rolling = pads && (ROLLING.includes(kind) || type === 'pool'), patch = pads && o.offroadRun === 'patch', logs = type === 'logs', strip = pads && o.offroadWidth === 'strip';
  const holes = hasHoles(o), banks = on && !mix && !patch && !strip, sides = { ...piece, ...o }, bothBanks = offroadBankOn(sides, 'outer') && offroadBankOn(sides, 'inner');
  const shown = new Set<Key>(['offroadKind']), show = (when: boolean, ...keys: Key[]) => { if (when) for (const key of keys) shown.add(key); };
  show(on, 'offroadType', 'offroadFree');
  show(loose, 'offroadHeight', 'offroadHold');
  show(pads, 'offroadRun', 'offroadWheels', 'offroadWidth');
  show(mix, 'offroadInserts', 'offroadTrack', 'offroadRough');
  show(hill, 'offroadHill', 'offroadHillPart');
  const rises = pads && ROLLING.includes(kind), rise = rises && isRise(o);
  show(rises, 'offroadForm');
  show(rise, 'offroadTop', 'offroadHump');
  // Under wheel tracks a rise is level across.
  show(rise && !hasTracks(o), 'offroadRidges');
  show((rolling && !rise) || type === 'humps', 'offroadWave');
  show(rolling, 'offroadDiff');
  show(['rocky', 'wood', 'path'].includes(kind) || SIZED.includes(type), 'offroadSize');
  show(kind === 'wood' || logs || type === 'twin', 'offroadCount');
  const deck = DECK_TYPES.includes(type), fused = isFused(o), side = o.offroadPrint === 'side';
  show(deck, 'offroadSlot');
  show(type === 'arch' || (deck && (hill || (side && !fused && piece.kind !== 'curve'))), 'offroadOpen');
  show(hill && o.offroadOpen === 'open' && (type === 'arch' || (deck && !side)), 'offroadArches');
  show(on && !(mix && piece.kind === 'curve'), 'offroadPrint');
  show(on && !tray, 'offroadDetail');
  show(logs && o.offroadCount > 1, 'offroadSpacing', 'offroadStagger');
  show(TRACKS.includes(type), 'offroadTrack');
  show(type === 'twin', 'offroadGap');
  show(['ford', 'pool', 'holes', 'mruts'].includes(type) && !rise, 'offroadWater');
  show(type === 'arch' || type === 'twin' || (deck && piece.kind !== 'curve'), 'offroadRails');
  // A high part that prints on its side needs a longer slope than can be set here, to stand on: see slotTaper.
  const stands = pads && !hasTracks(o) && side && !fused && piece.kind !== 'curve' && o.offroadHeight - 0.8 >= OFFROAD_LIMITS.offroadSlotSlope[1];
  show(on && !tray && !mix, 'offroadRough', 'offroadSeed');
  show(on && !tray && !mix && !stands, 'offroadSlotSlope');
  show(pads && !tray, 'offroadBetween', 'offroadStart', 'offroadEnd');
  // With wheel tracks it falls only beside them, where a strip beside the slot has already ended.
  show(pads && !tray && !(strip && hasTracks(o) && o.offroadStrip < o.offroadTrack / 2), 'offroadFall');
  show(loose && piece.kind === 'curve', 'offroadBend');
  show(pads && (piece.lanes ?? 2) > 1, 'offroadLanes');
  show(patch, 'offroadLength', 'offroadAt');
  show(strip, 'offroadStrip');
  show(pads && !tray && !patch && (o.offroadStart === 'on' || o.offroadEnd === 'on'), 'offroadJoin');
  show(pads && !tray && (o.offroadStart === 'out' || o.offroadEnd === 'out'), 'offroadOut');
  show(banks, 'offroadBanks');
  show(banks && o.offroadBanks !== 'none', 'offroadBankWidth');
  show(pads && !tray && !strip && !bothBanks, 'offroadRim');
  show(pads && !tray && (strip || (!bothBanks && o.offroadRim === 'slope')), 'offroadRimWidth');
  show(!hill && !fused, 'offroadHoles');
  show(holes, 'offroadPitch', 'offroadPin', 'offroadPinLength', 'offroadPinFit');
  show(loose && o.offroadHold === 'pins', 'offroadSpare');
  show(!hill && !fused && o.offroadHoles === 'grid', 'offroadCaps');
  return shown;
}
/** A setting is about the parts and the piece, not about the surface: another surface leaves it as it is. */
const KEPT: readonly Key[] = ['offroadLanes', 'offroadBanks', 'offroadBankWidth', 'offroadHold', 'offroadPin', 'offroadPinLength', 'offroadPinFit', 'offroadSpare', 'offroadHoles', 'offroadPitch', 'offroadCaps', 'offroadPrint', 'offroadDetail'];
const RISE_KEYS: readonly Key[] = ['offroadForm', 'offroadTop', 'offroadHump', 'offroadRidges', 'offroadDiff', 'offroadHeight'];
/** The settings of a newly chosen surface. A hill is the road itself, so it is in every lane. */
export function offroadChosen(kind: string, type: string, now: Partial<OffroadSettings>): OffroadSettings {
  const o = offroadSettings(now), next = offroadStart(kind, type);
  for (const key of KEPT) (next as unknown as Values)[key] = o[key];
  if (HILL_TYPES.includes(type)) next.offroadLanes = 'all';
  // A big rise stays when it gets another ground.
  if (isRise(o) && isRise({ ...next, offroadForm: 'rise' })) for (const key of RISE_KEYS) (next as unknown as Values)[key] = o[key];
  return next;
}
/** The type a surface starts with: its first that this piece can take. */
const firstType = (kind: string, piece: Piece) => (OFFROAD_TYPES[kind].find(([id]) => piece.kind === 'straight' || !HILL_TYPES.includes(id)) ?? OFFROAD_TYPES[kind][0])[0];

// ---- words ----
const TYPE: Record<string, string> = { dunes: 'Kind of dunes', rocky: 'Kind of rock', sandy: 'Kind of sand', wood: 'Kind of woodland', path: 'Kind of path', snow: 'Kind of snow', mud: 'Kind of mud', cross: 'Which crossing', obst: 'Which obstacle' };
const WAVE: Record<string, string> = { dunes: 'Length of a dune', whoops: 'Length of a wave', humps: 'From hump to hump' };
const SIZE: Record<string, string> = { bed: 'Size of the rocks', slabs: 'Size of the slabs', stones: 'Size of the stones', arch: 'Size of the stones', roots: 'Root thickness', leaves: 'Twig thickness', path: 'Size of the gravel', dry: 'Size of the cracked pieces', planks: 'Size of the planks', bridge: 'Log thickness', twin: 'Log thickness', logs: 'Log thickness', tyres: 'Size of the tyres', sacks: 'Size of the sandbags', bricks: 'Size of the bricks', bones: 'Size of the bones' };
const COUNT: Record<string, string> = { roots: 'Number of roots', leaves: 'Number of twigs', logs: 'Number of logs', twin: 'Logs under each wheel (1 to 3)' };
const ROUGH: Record<string, string> = { dunes: 'Sand ripples', sandy: 'Sand ripples', rocky: 'Grain of the rock', wood: 'Forest floor', path: 'Loose gravel', mix: 'Texture', snow: 'Crust of the snow', mud: 'Lumps and tread' };
const RAILS: Record<string, string> = { twin: 'Ropes round the logs', arch: 'Low walls' };
const say = (words: Record<string, string>, o: OffroadSettings, other: string) => words[o.offroadType] ?? words[o.offroadKind] ?? other;
/** The words that follow the surface, by setting. */
const labels = (o: OffroadSettings): Partial<Record<Key, string>> => ({
  offroadType: TYPE[o.offroadKind] ?? 'Kind',
  offroadWave: say(WAVE, o, 'Length of the hills'),
  offroadSize: say(SIZE, o, 'Size'),
  offroadCount: say(COUNT, o, 'Number'),
  offroadRough: say(ROUGH, o, 'Rough ground'),
  offroadRails: say(RAILS, o, 'Railings'),
});
const ABOUT: Record<string, string> = {
  hill: 'The road rises together with its slot and braid, so the guide stays in the slot. A low car needs a low hill or a long piece. It is the track piece itself: no pins.',
  twin: 'The slot stays level with the track. Your wheels go down the bank and over the logs, and the guide arm follows the slot.',
  mix: 'Loose obstacles on the bare road, each in its own place. Their heights are parts of one height, so you can set the whole piece lower or higher at once.',
  tray: 'Glue in your own grass mat, sand or gravel. The rim keeps it out of the slot.',
  rails: 'The rails are 45 mm apart, the usual size at 1:32.',
};

// ---- the form ----
const HEAD = 'data-offroad';
const wrap = (key: Key, shown: Set<Key>, body: string) => '<fieldset class="border-apex-fields" ' + HEAD + '="' + key + '"' + (shown.has(key) ? '>' : ' hidden disabled>') + body + '</fieldset>';
const FOR_ALL = 'data-offroad-any';
/** Shown while one of these settings is. */
const any = (keys: readonly Key[], shown: Set<Key>, body: string) => '<div ' + FOR_ALL + '="' + keys.join(' ') + '"' + (keys.some((k) => shown.has(k)) ? '>' : ' hidden>') + body + '</div>';
const inside = (body: string) => [...body.matchAll(/data-offroad="(\w+)"/g)].map((m) => m[1] as Key);
const note = (name: string) => '<p class="offroad-note" data-offroad-note="' + name + '" hidden></p>';

/** p is the piece, with the settings applied to it. */
export function offroadControls(p: Values) {
  const o = offroadSettings(p), shown = offroadShown(o, p as Piece), words = labels(o);
  const number = (key: keyof typeof OFFROAD_LIMITS, label: string, step?: number) => {
    const [min, max, , unit] = OFFROAD_LIMITS[key];
    return wrap(key, shown, field(key, words[key] ?? label, o[key], unit.trim(), { min, max, ...(step && { step }) }));
  };
  const slide = (key: keyof typeof OFFROAD_LIMITS, label: string, low: string, high: string, from?: number, to?: number, step = 1) => {
    const [min, max, , unit] = OFFROAD_LIMITS[key];
    return wrap(key, shown, field(key, words[key] ?? label, o[key], unit.trim(), { min, max }) + slider(key, words[key] ?? label, from ?? min, to ?? max, o[key] as number, step) +
      '<div class="slider-ends"><span>' + low + '</span><span>' + high + '</span></div>');
  };
  const pick = (key: keyof typeof OFFROAD_CHOICES, label: string, after = '') => wrap(key, shown, choice(key, label, o[key], OFFROAD_CHOICES[key]) + after);
  const flag = (key: Key, label: string) => wrap(key, shown, check(key, words[key] ?? label, o[key]));
  const hint = (text: string) => '<p class="hint">' + text + '</p>';
  const part = (label: string, body: string) => any(inside(body), shown, details(label, body, true));
  const fold = (label: string, body: string) => any(inside(body), shown, more(label, body));
  // Every type of every surface is in the list; those of another surface are hidden.
  const types = Object.values(OFFROAD_TYPES).flat();
  const lanes = wrap('offroadLanes', shown, '<label class="field picked offroad-lanes"><span>Lanes</span><input type="text" name="offroadLanes" tabindex="-1" value="' + esc(o.offroadLanes) + '"></label><div class="pick pick-words" role="group" aria-label="Lanes" data-offroad-lanes></div>');
  const seed = wrap('offroadSeed', shown, '<div class="offroad-seed">' + field('offroadSeed', 'Shape number', o.offroadSeed, '', { min: 1, max: 9999, step: 1 }) +
    '<button type="button" class="secondary" data-offroad-act="seed">Another shape</button></div>');
  return (
    '<div data-offroad-piece="' + esc(pieceNote(p as Piece)) + '">' +
    '<div class="offroad-blocked" data-offroad-blocked hidden></div><div data-offroad-page>' +
    details('Surface', wrap('offroadKind', shown, choice('offroadKind', 'Surface', o.offroadKind, OFFROAD_KINDS)) +
      '<p class="hint" data-offroad-none' + (hasOffroad(o) ? ' hidden>' : '>') + 'Choose a surface to lay on this piece. You drive over it: a car in a slot cannot steer round it.</p>' +
      wrap('offroadType', shown, choice('offroadType', words.offroadType!, o.offroadType, types) + '<p class="hint" data-offroad-about hidden></p>') + note('clash'), true) +
    any(['offroadInserts'], shown, details('On this piece', wrap('offroadInserts', shown, mixControls(o.offroadInserts)), true)) +
    part('Bridge', pick('offroadSlot', 'The slot') + pick('offroadOpen', 'Under the bridge') + number('offroadArches', 'Number of arches', 1)) +
    part('Height', slide('offroadHeight', 'Height above the road', 'low', 'high', 1, 30, 0.5) + slide('offroadHill', 'The road rises by', 'low', 'high', 2, 60, 1) +
      '<div class="offroad-top">' + BY_HEIGHT.map((key) => carSize(key, carNow())).join('') + '<p class="hint">Travel is how far the guide can drop below its place on a flat road. A longer arm takes higher ground. Foundry keeps both for every piece.</p><p class="hint" data-offroad-top></p><button type="button" class="secondary full" data-offroad-act="highest">Highest for my car</button></div>' +
      pick('offroadHillPart', 'This piece is', hint('With a way up and a way down, a hill can be as many pieces long as you like: put level pieces of the same height in between.')) +
      fold('Lower in places', slide('offroadBetween', 'Between the wheels', 'lower, more room', 'as high', undefined, undefined, 5) + note('trench') +
      slide('offroadFall', 'Falls to the outside', 'level', 'rounded', undefined, undefined, 5) +
      slide('offroadBend', 'Lower in bends', 'the same', 'much lower', undefined, undefined, 5)) + note('bend')) +
    part('Shape', pick('offroadForm', 'Shape of the ground', hint('One big rise is a long way up with a low hump in it, a high top, and down again.')) + slide('offroadTop', 'Place of the top', 'end A', 'end B', undefined, undefined, 5) +
      slide('offroadHump', 'Low hump before it', 'none', 'high', undefined, undefined, 5) + number('offroadRidges', 'Ridges along the piece', 1) + number('offroadCount', 'Number', 1) + slide('offroadWave', 'Length of the hills', 'short', 'long', 20, 300, 5) + number('offroadSize', 'Size') +
      number('offroadSpacing', 'From log to log') + flag('offroadStagger', 'Left and right take turns') + flag('offroadRails', 'Railings') +
      slide('offroadRough', 'Roughness', 'smooth', 'rough', undefined, undefined, 5) + slide('offroadDiff', 'Left and right differ', 'the same', 'rocks the car', undefined, undefined, 5) +
      pick('offroadWater', 'Pools and puddles', hint('Empty leaves a closed hollow: pour in clear resin, or model it yourself.')) + number('offroadGap', 'Length of the gap under the logs') +
      wrap('offroadTrack', shown, field('offroadTrack', 'Between left and right wheels', o.offroadTrack, 'mm', { min: OFFROAD_LIMITS.offroadTrack[0], max: OFFROAD_LIMITS.offroadTrack[1] }) +
        hint('From the middle of the left wheels to the middle of the right ones.') + '<button type="button" class="secondary full" data-offroad-act="wheels">Same as my car</button>') + seed) +
    part('Where', pick('offroadRun', 'Along the piece') + number('offroadLength', 'Length of the patch') + slide('offroadAt', 'Place of the patch', 'end A', 'end B') +
      lanes + pick('offroadWheels', 'Wheels') + note('wheels') + pick('offroadWidth', 'Across the road') + number('offroadStrip', 'Width on each side of the slot') + note('narrow')) +
    part('Start and end', pick('offroadStart', 'At end A') + pick('offroadEnd', 'At end B') +
      wrap('offroadJoin', shown, slide('offroadJoin', 'Height at the joint', 'low', 'full height', undefined, undefined, 5) + hint('Pieces with the same height here run on into each other.')) + number('offroadOut', 'Length of the slope')) +
    part('Beside the slot and at the sides', number('offroadFree', 'Room beside the braid') + number('offroadSlotSlope', 'Slope down to the slot') +
      pick('offroadBanks', 'Side pieces', hint('Loose parts beside the road that run down to the table and hide the edge of the track.')) + number('offroadBankWidth', 'Width of the side pieces') +
      pick('offroadRim', 'Edge without a side piece') + number('offroadRimWidth', 'Width of the slope at the edge')) +
    any(['offroadType'], shown, details('Your car', carControls(), true)) +
    details('Holding and printing', wrap('offroadHold', shown, choice('offroadHold', 'How it is held', o.offroadHold, OFFROAD_CHOICES.offroadHold) +
        hint('Pins are loose parts: they stand in holes in the road and in the surface, so you can take it off again. Glue or tape needs no holes. One with the track makes a single part, sturdier than a thin loose plate.')) +
      pick('offroadHoles', 'Holes in the road') + '<p class="hint" data-offroad-holes hidden></p>' + flag('offroadCaps', 'Caps for the holes you do not use') +
      number('offroadSpare', 'Spare pins', 1) + pick('offroadPrint', 'How it prints') + pick('offroadDetail', 'Detail', hint('Finer detail makes larger files and takes longer to build.')) +
      fold('Exact sizes', number('offroadPin', 'Pin thickness', 0.05) + number('offroadPinLength', 'Pin length') + number('offroadPinFit', 'Space round a pin', 0.05) + number('offroadPitch', 'From hole to hole') +
        hint('A pin that is too tight needs a little more space, a loose one a little less. A piece of 1.75 mm filament can be a pin too.')) +
      any(['offroadType'], shown, '<p class="hint" data-offroad-print></p><div class="offroad-files" data-offroad-files>' + button('offroad-other', 'For other tracks', 'export', 'secondary full') +
        hint('The same loose parts without pins, to glue or tape on track you already have.') + '<div data-offroad-strip>' + button('offroad-test', 'Test strip', 'export', 'secondary full') +
        hint('A strip with this surface in steps of height. Drive your car over it before you print a whole track.') + '</div></div>'), true) +
    '</div></div>'
  );
}

// ---- your car: kept for the whole app, not in the piece ----
const STORE = 'foundry.offroad.car';
const CAR_NAMES: [string, string][] = [['raid', 'Raid car'], ['quad', 'Quad'], ['rally', 'Rally car'], ['own', 'My own']];
const CAR_KEYS = Object.keys(CAR_LIMITS) as (keyof OffroadCar)[];
export interface MyCar { car: string; own: OffroadCar }
/** A stored car, value by value; anything unreadable is that of the raid car. */
export function cleanCar(raw: unknown): MyCar {
  const r = (raw && typeof raw === 'object' ? raw : {}) as { car?: unknown; own?: Record<string, unknown> };
  const own = Object.fromEntries(CAR_KEYS.map((key) => {
    const v = r.own?.[key], [low, high] = CAR_LIMITS[key];
    return [key, typeof v === 'number' && v >= low && v <= high ? v : READY_CARS.raid[key]];
  })) as unknown as OffroadCar;
  return { car: CAR_NAMES.some(([id]) => id === r.car) ? (r.car as string) : 'raid', own };
}
let mine: MyCar | null = null;
function myCar(): MyCar {
  if (!mine) {
    try { mine = cleanCar(JSON.parse(localStorage.getItem(STORE) ?? 'null')); } catch { mine = cleanCar(null); }
  }
  return mine;
}
function keepCar(next: MyCar) {
  mine = next;
  try { localStorage.setItem(STORE, JSON.stringify(next)); } catch { /* It is kept until the page closes. */ }
}
export const carNow = (m: MyCar = myCar()): OffroadCar => READY_CARS[m.car] ?? m.own;

/** What of the car decides most how high the ground can be: asked for right where the height is set. */
const BY_HEIGHT: readonly (keyof OffroadCar)[] = ['drop', 'room'];
const carSize = (key: keyof OffroadCar, car: OffroadCar) => { const [low, high, label] = CAR_LIMITS[key]; return '<label class="field"><span>' + label + '</span><span class="input-wrap"><input type="number" step="any" min="' + low + '" max="' + high + '" data-offroad-size="' + key + '" value="' + car[key] + '"><small>mm</small></span></label>'; };
const carControls = () => {
  const m = myCar(), car = carNow(m);
  return (
    '<div class="pick pick-words" role="group" aria-label="Your car">' + CAR_NAMES.map(([id, name]) => '<button type="button" data-offroad-car="' + id + '" aria-pressed="' + (id === m.car) + '"><span>' + name + '</span></button>').join('') + '</div>' +
    '<div class="offroad-drive"><div data-offroad-side role="img" aria-label="Your car on this surface, from the side"></div>' +
    '<div class="offroad-ride"><button type="button" class="secondary" data-offroad-act="drive">Drive over it</button><input type="range" min="0" max="1000" value="450" data-offroad-place aria-label="Place of the car"></div></div>' +
    '<div class="offroad-found" data-offroad-found role="status"></div>' +
    more('Measure your car', CAR_KEYS.filter((key) => !BY_HEIGHT.includes(key)).map((key) => carSize(key, car)).join('') + '<p class="hint">These are estimates to start with. Measure your own car, and let a test print decide. Foundry keeps your car for every piece.</p>')
  );
};

// ---- the form in step with itself ----
const settingsOf = (form: HTMLFormElement): OffroadSettings => {
  const e = form.elements as unknown as Fields;
  return offroadSettings(Object.fromEntries(OFFROAD_KEYS.filter((key) => e[key]).map((key) => {
    const el = e[key];
    return [key, el.type === 'checkbox' ? el.checked : el.type === 'number' ? (Number.isFinite(el.valueAsNumber) ? el.valueAsNumber : undefined) : el.value];
  })));
};
const pieceOf = (form: HTMLFormElement): Piece => JSON.parse(form.querySelector<HTMLElement>('[data-offroad-piece]')!.dataset.offroadPiece!);
const put = (el: Element | null | undefined, text: string) => { if (el && el.textContent !== text) el.textContent = text; };
/** How the parts come out of the printer. */
const printNote = (o: OffroadSettings, piece: Piece) => {
  if (isMix(o)) return isFused(o) ? 'The obstacles are one with the road, which lies on its flat underside.' : 'Every obstacle is a part of its own with a flat underside.' + (o.offroadPrint === 'side' && piece.kind !== 'curve' ? ' Logs beside the edge of the road stand on their end.' : '');
  const side = o.offroadPrint === 'side', bent = piece.kind === 'curve', brim = ' Tall and narrow parts want a brim.';
  if (isHill(o)) return side ? 'The road stands on its long side, so the layers follow the hill.' + brim : 'The road lies on its flat underside. The hill shows its layers.';
  if (isFused(o)) return side && !bent ? 'The road and the surface are one part, standing on its long side. The slot lies across the layers, so check it for sagging or give it supports.' + brim : 'The road and the surface are one part, lying on its flat underside.';
  if (side && bent) return 'In a corner the loose parts print flat side down: they have no straight side to stand on.';
  return side ? 'The loose parts stand on their edge and logs on their end, so the relief comes out much finer. The pins lie down.' + brim : 'The loose parts print flat side down, the pins lying down. Nothing needs supports.';
};
/** Shows what the chosen surface uses, with its own words. */
export function syncOffroadControls(form: HTMLFormElement) {
  const e = form.elements as unknown as Fields;
  if (!e.offroadKind || !form.querySelector('[data-offroad-page]')) return;
  const o = settingsOf(form), piece = pieceOf(form), shown = offroadShown(o, piece), words = labels(o), about = hasOffroad(o);
  for (const box of form.querySelectorAll<HTMLFieldSetElement>('[data-offroad]')) {
    const key = box.dataset.offroad as Key;
    box.hidden = box.disabled = !shown.has(key);
    if (words[key]) put(box.querySelector('label > span') ?? box.querySelector('label.check')?.lastChild as unknown as Element, words[key]!);
  }
  for (const box of form.querySelectorAll<HTMLElement>('[data-offroad-any]')) box.hidden = !box.dataset.offroadAny!.split(' ').some((key) => shown.has(key as Key));
  for (const option of (e.offroadType as unknown as HTMLSelectElement).options) {
    option.hidden = !OFFROAD_TYPES[o.offroadKind]?.some(([id]) => id === option.value);
    option.disabled = piece.kind !== 'straight' && HILL_TYPES.includes(option.value);
  }
  // Two or four pictures stand two in a row, the others three. One alone is no choice.
  const kinds = OFFROAD_TYPES[o.offroadKind]?.length ?? 1;
  for (const part of [e.offroadType.closest<HTMLElement>('label'), form.querySelector<HTMLElement>('[data-pick-for="offroadType"]')]) if (part) part.style.display = kinds === 1 ? 'none' : '';
  form.querySelector<HTMLElement>('[data-pick-for="offroadType"]')?.style.setProperty('--across', kinds === 2 || kinds === 4 ? '2' : '3');
  // Without a surface or pins, "only where used" is no holes at all.
  const holes = (e.offroadHoles as unknown as HTMLSelectElement).options, used = about && o.offroadHold === 'pins';
  holes[0].text = used ? 'Only where used' : 'None';
  const ends = o.offroadRun === 'patch' ? 'Straight' : 'Runs on';
  for (const key of ['offroadStart', 'offroadEnd'] as const) (e[key] as unknown as HTMLSelectElement).options[0].text = ends;
  const tell = (name: string, text: string) => {
    const el = form.querySelector<HTMLElement>(name);
    if (!el) return;
    el.hidden = !text;
    put(el, text);
  };
  form.querySelector<HTMLElement>('[data-offroad-none]')!.hidden = about;
  tell('[data-offroad-about]', [isHill(o) && ABOUT.hill, ABOUT[o.offroadType], piece.kind !== 'straight' && OFFROAD_TYPES[o.offroadKind]?.some(([id]) => HILL_TYPES.includes(id)) && 'Where the road itself rises, the piece has to be a straight.'].filter(Boolean).join(' '));
  tell('[data-offroad-holes]', isHill(o) ? '' : o.offroadHoles === 'grid' ? 'Every hole is in the same pattern, so that any surface fits on any piece with holes.' : '');
  const flat = shownPiece && o.offroadPrint === 'side' && piece.kind !== 'curve' && hasOffroad(o) && tooHighToStand({ ...shownPiece, ...o } as OffroadTrack, siteOf({ ...shownPiece, ...o } as OffroadTrack));
  tell('[data-offroad-print]', flat ? 'With wheel tracks on top, this height leaves no room to stand on its side: it prints flat side down. Lower it to print it on its side.' : printNote(o, piece));
  tell('[data-offroad-note="trench"]', shown.has('offroadBetween') && o.offroadBetween < 85 ? 'Lower than under the wheels: it can look like driving in a trench.' : '');
  tell('[data-offroad-note="wheels"]', o.offroadWheels !== 'both' && shown.has('offroadWheels') ? 'Under the wheels of one side only, the car leans over. Keep it low.' : '');
  const reach = carNow().wide / 2;
  tell('[data-offroad-note="narrow"]', shown.has('offroadStrip') && o.offroadStrip + 7 < reach - 3 ? 'Narrower than your car: its wheels run partly beside it.' : '');
  // Files of loose parts: a hill has none.
  form.querySelector<HTMLElement>('[data-offroad-files]')!.hidden = isHill(o);
  form.querySelector<HTMLElement>('[data-offroad-strip]')!.hidden = isMix(o);
  // Lanes.
  const lanes = form.querySelector<HTMLElement>('[data-offroad-lanes]')!, count = piece.lanes ?? 2, chosen = new Set(offroadLanes(o, count));
  const html = Array.from({ length: count }, (_, i) => '<button type="button" data-offroad-lane="' + (i + 1) + '" aria-pressed="' + chosen.has(i) + '"><span>' + (count > 4 ? '' : 'Lane ') + (i + 1) + '</span></button>').join('');
  if (lanes.dataset.drawn !== html) {
    const focused = lanes.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.offroadLane : null;
    lanes.innerHTML = lanes.dataset.drawn = html;
    if (focused) lanes.querySelector<HTMLElement>('[data-offroad-lane="' + focused + '"]')?.focus({ preventScroll: true });
  }
}
/** A surface or a type was chosen: its starting values go into the form. Gives the fields it changed. */
export function applyOffroadChoice(el: HTMLInputElement): HTMLInputElement[] {
  // A road that rises does so in every lane.
  if (el.name === 'offroadSlot' && el.value === 'rise') return fill(el.form!, { ...settingsOf(el.form!), offroadLanes: 'all' });
  if (el.name === 'offroadForm') {
    const now = settingsOf(el.form!), next = { ...now, offroadHeight: isRise(now) ? RISE_HEIGHT : offroadStart(now.offroadKind, now.offroadType).offroadHeight };
    return fill(el.form!, shownPiece ? startFor({ ...shownPiece, ...next } as OffroadTrack, next) : next);
  }
  if (el.name !== 'offroadKind' && el.name !== 'offroadType') return [];
  const form = el.form!, e = form.elements as unknown as Fields, piece = pieceOf(form);
  const kind = e.offroadKind.value, type = el.name === 'offroadKind' ? (kind === 'none' ? 'none' : firstType(kind, piece)) : e.offroadType.value;
  const next = offroadChosen(kind, type, settingsOf(form));
  return fill(form, shownPiece && kind !== 'none' ? startFor({ ...shownPiece, ...next } as OffroadTrack, next) : next);
}
/** What another height does not help: the width of the car and the grain of the surface. */
const SIDEWAYS = new Set(['laneSpacing', 'width', 'offroadBanks', 'offroadRough']);
/** The height a surface starts with, lowered to what your car manages on this piece. */
function startFor(p: OffroadTrack, next: OffroadSettings): OffroadSettings {
  try {
    const key = heightKey(p) as 'offroadHeight' | 'offroadHill', least = OFFROAD_LIMITS[key][0];
    // A hill also has to fit on the length of the road.
    let high = isHill(p) ? Math.max(least, Math.min(next[key], hillFor(p, siteOf(p).length))) : next[key];
    const q = { ...p, [key]: high };
    if (judgeOffroad(q, siteOf(q), carNow()).some((f) => f.tone !== 'good' && !SIDEWAYS.has(f.field ?? '')))
      high = Math.min(high, Math.max(least, highestFor(q, siteOf(q), carNow())));
    return { ...next, [key]: high };
  } catch { return next; }
}
/** Puts settings in the form; gives the fields that changed. */
function fill(form: HTMLFormElement, next: OffroadSettings) {
  const e = form.elements as unknown as Fields, changed: HTMLInputElement[] = [];
  for (const key of OFFROAD_KEYS) {
    const el = e[key], value = next[key];
    if (el.type === 'checkbox' ? el.checked === value : el.value === String(value)) continue;
    if (el.type === 'checkbox') el.checked = value as boolean;
    else el.value = String(value);
    form.querySelectorAll<HTMLInputElement>('[data-slide="' + key + '"]').forEach((s) => { s.value = String(value); });
    changed.push(el);
  }
  return changed;
}
/** The settings to put back together with this one: a surface comes back with everything it brought. */
export const restoredWith = (name: string): readonly string[] =>
  name === 'offroadKind' || name === 'offroadType' ? OFFROAD_KEYS.filter((key) => !KEPT.includes(key) || key === 'offroadLanes') : [name];
/** The fields of the page for the piece itself: a piece without a surface and without holes keeps no off-road settings. */
export function readOffroadFields(fields: Values, p: Values) {
  if (!('offroadKind' in fields)) return;
  if (fields.offroadKind !== 'none') return;
  fields.offroadType = 'none';
  if (fields.offroadHoles === 'grid') return;
  for (const key of OFFROAD_KEYS) { delete fields[key]; delete p[key]; }
}

// ---- what clashes with the piece ----
/** Why this piece cannot have an off-road surface at all, and the setting that helps. */
export function offroadBlock(p: Values): { text: string; field?: string } | null {
  if (p.endStop) return { text: 'This piece is an end stop, and that keeps a plain road. Switch End stop off first.', field: 'endStop' };
  if (!takesOffroad(p as Piece)) return { text: 'An off-road surface goes on a plain straight or a plain corner. This piece needs its whole road for itself.' };
  try {
    validateOffroad({ ...p, ...offroadStart('dunes', 'flow') });
    return null;
  } catch {
    if (p.startingGrid) return { text: 'This piece has a starting grid, and an off-road surface would cover it. Switch the starting grid off first.', field: 'gridEnabled' };
    return { text: 'This piece is sloped, and a sloped piece cannot carry an off-road surface. Set Slope to Level first.', field: 'slopeForm' };
  }
}
/** Why the chosen surface does not go on this piece, although another one would. */
export function offroadClash(p: Values): { text: string; field?: string } | null {
  if (!isHill(p)) return null;
  if (p.kind !== 'straight' && DECK_TYPES.includes(offroadSettings(p).offroadType)) return { text: 'Here the road itself rises, and that needs a straight piece. Let the slot stay level, or make this piece a straight.', field: 'offroadSlot' };
  if (p.kind !== 'straight') return { text: 'Here the road itself rises, and that needs a straight piece. Choose another surface, or make this piece a straight.', field: 'kind' };
  if ((p.segments ?? 1) !== 1) return { text: 'Here the road itself rises, and it prints as one piece. Set Cut the road into to 1.', field: 'segments' };
  return null;
}

// ---- your car on the ground, worked out while the page is at rest ----
interface Ride { lines: GroundLines; poses: CarPose[]; car: OffroadCar; length: number; colour: string; high: number }
let ride: Ride | null = null, found: Finding[] = [], doneFor = '', topFor = '', top = 0, later: ReturnType<typeof setTimeout> | undefined, place = 0.45, driving = 0;
let shownPiece: OffroadTrack | null = null, shownForm: HTMLFormElement | null = null;
const heightKey = (p: Values) => (isHill(p) ? 'offroadHill' : 'offroadHeight');
const keyOf = (p: Values) => JSON.stringify([p, carNow()]);
const topKeyOf = (p: Values) => JSON.stringify([{ ...p, [heightKey(p)]: 0 }, carNow()]);
function measure(p: OffroadTrack): Ride {
  const site = siteOf(p), car = carNow(), lane = offroadLanes(p, p.lanes)[0] ?? 0, lines = groundLines(p, site, car, lane);
  let high = 0;
  for (let s = -site.length / 2; s <= site.length / 2; s += 2) high = Math.max(high, lines.left(s), lines.right(s));
  return { lines, poses: driveOffroad(p, site, car, lane), car, length: site.length, colour: '#' + offroadColours(p)[0].toString(16).padStart(6, '0'), high };
}
const mm = (v: number) => fmt(Math.round(v * 10) / 10) + ' mm';
/** Settings a finding can point at, as a button says them. */
const GO: Record<string, string> = { offroadBanks: 'Choose side pieces', offroadHeight: 'Set the height', offroadHill: 'Set the height', offroadBetween: 'Set the height between the wheels', offroadWave: 'Set the length of the hills', laneSpacing: 'Set the distance between lanes', width: 'Set the width of the road', offroadRough: 'Set the roughness', offroadSize: 'Set the size', offroadSlotSlope: 'Set the slope to the slot', offroadWheels: 'Choose the wheels', offroadDiff: 'Set how much left and right differ', offroadStart: 'Choose the start', offroadEnd: 'Choose the end' };
const rows = (list: readonly Finding[]) =>
  list.map(({ tone, text, field: go }) => '<div class="offroad-finding" data-tone="' + tone + '">' + icon(tone === 'good' ? 'check' : 'warning') + '<p>' + esc(text) +
    (go ? ' <button type="button" class="link" data-offroad-go="' + esc(go) + '">' + esc(GO[go] ?? (go.startsWith('car.') ? 'Measure your car' : 'Go to the setting')) + '</button>' : '') + '</p></div>').join('');
/** What is wrong first; several things that are fine go in a fold. */
export function findingRows(list: readonly Finding[]): string {
  const fine = list.filter((f) => f.tone === 'good'), wrong = [...list.filter((f) => f.tone === 'bad'), ...list.filter((f) => f.tone === 'warn')];
  if (fine.length < 2) return wrong.some((f) => f.tone === 'bad') ? rows([...wrong, ...fine]) : rows([...fine, ...wrong]);
  const verdict: Finding[] = wrong.some((f) => f.field === 'offroadHeight' || f.field === 'offroadHill' || f.tone === 'bad') ? [] : [{ tone: 'good', text: 'This car should get over it.' }];
  return rows([...verdict, ...wrong]) + more(fine.length + ' checks are fine', rows(fine));
}
/** The car on the ground from the side, in true proportion, with its front axle at `at` (0 to 1) of the piece. */
export function sideView(r: Ride, at: number): string {
  const { car, lines, length: L } = r, W = 288, wheel = car.wheel / 2, tall = r.high + car.wheel + 16, k = Math.min(W / Math.max(190, car.axles + 80), 132 / tall);
  const H = Math.max(84, (tall + 12) * k), base = H - 12 * k, pose = r.poses[Math.round(at * (r.poses.length - 1))], s = pose.s, middle = s - car.axles / 2;
  const x = (q: number) => ((q - middle) * k + W / 2).toFixed(1), y = (z: number) => (base - z * k).toFixed(1), from = middle - W / 2 / k, to = middle + W / 2 / k;
  const line = (f: (q: number) => number) => { let d = ''; for (let q = from; q <= to + 1; q += 1) d += 'L' + x(q) + ' ' + y(f(q)); return d; };
  const land = (f: (q: number) => number, fill: string) => '<path d="M' + x(from) + ' ' + H.toFixed(1) + line(f) + 'V' + H.toFixed(1) + 'z" ' + fill + '/>';
  const lift = Math.max(0, pose.drop - car.drop), g = s + 8, road = lines.road(g), lean = (-Math.atan2(pose.front - pose.rear, car.axles) * 180) / Math.PI;
  const A = car.axles, R = wheel, b = -car.room, state = car.guide - lift < 2.5 ? 'bad' : lift > 1 ? 'warn' : 'good';
  const body = 'M' + (-R - 5) + ' ' + (-R) + 'V' + (-2 * R - 1) + 'H' + A * 0.1 + 'l7-10H' + A * 0.52 + 'l11 9L' + (A + R) + ' ' + (-2 * R + 1) + 'q5 2 5 ' + (R - 2) + 'H' + (A - R) + 'V' + b + 'H' + R + 'V' + -R + 'z';
  const wheelAt = (c: number) => '<circle cx="' + c + '" cy="' + -R + '" r="' + R + '" class="offroad-tyre"/><circle cx="' + c + '" cy="' + -R + '" r="' + R * 0.45 + '" class="offroad-rim"/>';
  const tick = [-L / 2, L / 2].filter((q) => q > from && q < to).map((q) => '<path d="M' + x(q) + ' ' + y(-1) + 'V' + H.toFixed(1) + '" class="offroad-end"/>').join('');
  return '<svg viewBox="0 0 ' + W + ' ' + H.toFixed(0) + '" aria-hidden="true">' +
    land((q) => Math.max(lines.left(q), lines.right(q)), 'fill="' + r.colour + '" opacity=".6"') + land((q) => Math.min(lines.left(q), lines.right(q)), 'fill="' + r.colour + '"') +
    land(lines.road, 'class="offroad-road"') + '<path d="M' + x(from) + ' ' + y(lines.road(from) - 7) + line((q) => lines.road(q) - 7) + '" class="offroad-slot"/>' + tick +
    '<g transform="translate(' + x(s - A) + ' ' + y(pose.rear) + ') scale(' + k.toFixed(3) + ') rotate(' + lean.toFixed(2) + ')"><path d="' + body + '" class="offroad-body"/>' + wheelAt(0) + wheelAt(A) + '</g>' +
    '<path d="M' + x(s - 24) + ' ' + y(pose.front + car.room) + 'L' + x(g) + ' ' + y(road + lift + 1) + '" class="offroad-arm" data-tone="' + state + '"/>' +
    '<path d="M' + x(g - 6) + ' ' + y(road + lift) + 'H' + x(g + 6) + 'V' + y(road + lift - car.guide) + 'H' + x(g - 6) + 'z" class="offroad-guide" data-tone="' + state + '"/></svg>';
}
function drawSide() {
  const box = shownForm?.querySelector('[data-offroad-side]');
  if (box && ride) box.innerHTML = sideView(ride, place);
}
/** What stops the car just above the highest it manages, so that it is clear which of its sizes would help. */
let topWhy = { key: '', text: '' };
export function stopsAbove(p: OffroadTrack, high: number): string {
  const key = heightKey(p) as 'offroadHeight' | 'offroadHill', more = high + 0.3;
  if (!high || more > OFFROAD_LIMITS[key][1]) return '';
  const q = { ...p, [key]: more };
  return judgeOffroad(q, siteOf(q), carNow()).find((f) => f.tone !== 'good' && !SIDEWAYS.has(f.field ?? ''))?.text ?? '';
}
function drawFound() {
  const form = shownForm, p = shownPiece;
  if (!form || !p) return;
  if (topFor === topKeyOf(p) && topWhy.key !== topFor) topWhy = { key: topFor, text: stopsAbove(p, top) };
  const known = doneFor === keyOf(p), box = form.querySelector<HTMLElement>('[data-offroad-found]')!, html = findingRows(found);
  box.classList.toggle('stale', !known);
  if (known && box.dataset.drawn !== html) {
    const open = box.querySelector('details')?.open;
    box.innerHTML = box.dataset.drawn = html;
    if (open) box.querySelector('details')?.setAttribute('open', '');
  }
  const line = form.querySelector<HTMLElement>('[data-offroad-top]')!, now = Number(p[heightKey(p)]), knownTop = topFor === topKeyOf(p);
  if (knownTop) {
    put(line, !top ? 'Even the lowest is more than this car should manage.' : now > top + 0.05 ? 'More than your car should manage: up to ' + mm(top) + ' here.' : 'Your car should manage up to ' + mm(top) + ' here.' + (topWhy.key === topFor && topWhy.text ? ' Above that: ' + topWhy.text : ''));
    line.classList.toggle('over', now > top + 0.05);
  } else put(line, 'Working out what your car can manage…');
}
function workOut() {
  const p = shownPiece;
  if (!p) return;
  const key = keyOf(p);
  clearTimeout(later);
  try {
    if (doneFor !== key) {
      ride = measure(p);
      // Single obstacles have no side pieces to point at.
      found = judgeOffroad(p, siteOf(p), carNow()).map((f) => (isMix(p) && f.field === 'offroadBanks' ? { ...f, field: undefined } : f));
      doneFor = key;
    }
    drawSide();
    drawFound();
    // The highest takes longer: after the page has shown the rest.
    const topKey = topKeyOf(p);
    if (topFor === topKey) return;
    const steps = highestSteps(p, siteOf(p), carNow());
    const step = () => {
      try {
        const { done, value } = steps.next();
        if (!done) { later = setTimeout(step, 8); return; }
        top = value;
        topFor = topKey;
      } catch { /* A half-typed setting: worked out with the next one. */ }
      drawFound();
    };
    later = setTimeout(step, 250);
  } catch { /* A half-typed setting: worked out with the next one. */ }
}
/** Brings the section up to date with the piece as it is being changed, from any page of the form. */
export function showOffroad(form: HTMLFormElement, params: Values) {
  const page = form.querySelector<HTMLElement>('[data-offroad-page]'), blocked = form.querySelector<HTMLElement>('[data-offroad-blocked]');
  if (!page || !blocked) return;
  form.querySelector<HTMLElement>('[data-offroad-piece]')!.dataset.offroadPiece = pieceNote(params as Piece);
  const why = offroadBlock(params), o = offroadSettings(params), tied = hasOffroad(o) || o.offroadHoles === 'grid';
  const go = (at?: string) => (at ? '<button type="button" class="secondary full" data-offroad-go="' + at + '">' + { endStop: 'Go to End stop', offroadSlot: 'Go to the slot', gridEnabled: 'Go to the starting grid', slopeForm: 'Go to Slope', kind: 'Go to the kind of piece', segments: 'Go to the parts' }[at] + '</button>' : '');
  page.hidden = Boolean(why);
  blocked.hidden = !why;
  blocked.innerHTML = why ? '<p>' + esc(why.text) + '</p>' + go(why.field) + (tied ? '<button type="button" class="secondary full" data-offroad-act="none">Take off-road off this piece</button>' : '') : '';
  shownForm = form;
  if (why) { shownPiece = null; return; }
  const clash = offroadClash(params), note = form.querySelector<HTMLElement>('[data-offroad-note="clash"]')!;
  note.hidden = !clash;
  const html = clash ? esc(clash.text) + go(clash.field) : '';
  if (note.innerHTML !== html) note.innerHTML = html;
  syncOffroadControls(form);
  showMix(form, params);
  const bend = form.querySelector<HTMLElement>('[data-offroad-note="bend"]')!, p = params as OffroadTrack;
  bend.hidden = params.kind !== 'curve' || !hasOffroad(o) || isHill(o);
  if (!bend.hidden) put(bend, 'In this bend it is ' + mm(offroadTop(p, siteOf(p))) + ' high. Cars roll over sooner in a bend.');
  shownPiece = hasOffroad(o) && !clash ? p : null;
  clearTimeout(later);
  if (!shownPiece) return;
  drawFound();
  if (doneFor === keyOf(p)) workOut();
  else later = setTimeout(workOut, 120);
}

// ---- its own buttons ----
const tell = (el: HTMLInputElement) => { el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
/** The clicks and typing of the section, for a panel that is drawn again and again. `go` opens another setting of the piece. */
export function listenOffroad(panel: HTMLElement, go: (field: string) => void) {
  listenMix(panel, tell);
  const carChanged = (form: HTMLFormElement) => {
    const car = carNow();
    for (const b of form.querySelectorAll<HTMLElement>('[data-offroad-car]')) b.setAttribute('aria-pressed', String(b.dataset.offroadCar === myCar().car));
    for (const input of form.querySelectorAll<HTMLInputElement>('[data-offroad-size]')) input.value = String(car[input.dataset.offroadSize as keyof OffroadCar]);
    syncOffroadControls(form);
    clearTimeout(later);
    workOut();
  };
  const drive = (button: HTMLButtonElement) => {
    const range = button.form!.querySelector<HTMLInputElement>('[data-offroad-place]')!, stop = () => { driving = 0; put(button, 'Drive over it'); };
    if (driving) { cancelAnimationFrame(driving); return stop(); }
    const begin = performance.now(), time = Math.max(2500, ((ride?.length ?? 200) / 90) * 1000);
    put(button, 'Stop');
    const step = (now: number) => {
      place = Math.min(1, Math.max(0, (now - begin) / time));
      if (!button.isConnected) { driving = 0; return; }
      range.value = String(Math.round(place * 1000));
      drawSide();
      if (place < 1) driving = requestAnimationFrame(step);
      else stop();
    };
    driving = requestAnimationFrame(step);
  };
  panel.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button'), form = b?.form;
    if (!b || !form?.querySelector('[data-offroad-page]')) return;
    const fields = form.elements as unknown as Fields, d = b.dataset;
    if (d.offroadLane) {
      const count = pieceOf(form).lanes ?? 2, on = new Set(offroadLanes(settingsOf(form), count)), i = Number(d.offroadLane) - 1;
      if (!on.delete(i)) on.add(i);
      if (!on.size) return; // at least one
      fields.offroadLanes.value = on.size === count ? 'all' : [...on].sort((a, c) => a - c).map((q) => q + 1).join(',');
      tell(fields.offroadLanes);
    } else if (d.offroadCar) {
      keepCar({ ...myCar(), car: d.offroadCar });
      carChanged(form);
    } else if (d.offroadGo?.startsWith('car.')) {
      const input = form.querySelector<HTMLInputElement>('[data-offroad-size="' + d.offroadGo.slice(4) + '"]');
      input?.closest('details')?.setAttribute('open', '');
      input?.focus();
    } else if (d.offroadGo) go(d.offroadGo);
    else if (d.offroadAct === 'seed') {
      fields.offroadSeed.value = String(((fields.offroadSeed.valueAsNumber || 0) % 9999) + 1);
      tell(fields.offroadSeed);
    } else if (d.offroadAct === 'wheels') {
      const [low, high] = OFFROAD_LIMITS.offroadTrack;
      fields.offroadTrack.value = String(Math.min(high, Math.max(low, carNow().wide)));
      tell(fields.offroadTrack);
    } else if (d.offroadAct === 'none') {
      fields.offroadHoles.value = 'needed';
      tell(fields.offroadHoles);
      fields.offroadKind.value = 'none';
      tell(fields.offroadKind);
    } else if (d.offroadAct === 'drive') drive(b);
    else if (d.offroadAct === 'highest' && shownPiece) {
      const p = shownPiece, key = heightKey(p);
      if (topFor !== topKeyOf(p)) { top = highestFor(p, siteOf(p), carNow()); topFor = topKeyOf(p); }
      if (!top) return drawFound();
      fields[key].value = String(Math.max(OFFROAD_LIMITS[key][0], top));
      tell(fields[key]);
    }
  });
  panel.addEventListener('input', (e) => {
    const el = e.target as HTMLInputElement;
    if (!el.matches('[data-offroad-place]')) return;
    place = Number(el.value) / 1000;
    drawSide();
  });
  panel.addEventListener('change', (e) => {
    const el = e.target as HTMLInputElement, key = el.dataset.offroadSize as keyof OffroadCar | undefined;
    if (!key) return;
    const [low, high] = CAR_LIMITS[key], v = el.valueAsNumber;
    // A ready car with a number of your own is your own car.
    if (Number.isFinite(v)) keepCar({ car: 'own', own: { ...carNow(), [key]: Math.min(high, Math.max(low, v)) } });
    carChanged(el.form!);
  });
  // The lanes are a field without a face: what opens it lands on its buttons.
  panel.addEventListener('focusin', (e) => {
    const el = e.target as HTMLInputElement;
    if (el.name === 'offroadLanes') el.form!.querySelector<HTMLElement>('[data-offroad-lanes] button')?.focus();
  });
}
