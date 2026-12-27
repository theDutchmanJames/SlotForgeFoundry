// Surprise me: a building drawn again as somebody else might have built it.
// What it is stays: its kind, its scale, the way through it and the room in
// it, its thicknesses, its words, what it stands on. What gives it character
// changes: what the walls and the roof are made of, its doors and windows, its
// add-ons, its colours and a little of its sizes, each as the user allows.
// Choices come from lists of what goes together: a building is first placed in
// a style by what it is made of now, and colours follow what the walls became.
// Every step is put to the test by itself and left out when the building
// cannot have it. The same number draws the same variation. No DOM.
import { ageBuilding, cleanBuilding } from './building-age.ts';
import { checkAged } from './building-aged.ts';
import { addClimber } from './building-dress.ts';
import { resizeWalls } from './building-resize.ts';
import { trimOpenings, trimRoof, trimWalls } from './building-trim-surprise.ts';
import { validateBuilding } from './geometry/building.ts';
import { RALLY_KINDS } from './geometry/rally-kinds.ts';
import { chance } from './geometry/terrace-maker.ts';

// any: a building of any kind and its colours as the page has them.
type Loose = any;
/** What may change. */
export const CHANGES = Object.freeze([
  ['colours', 'Colours'],
  ['walls', 'Walls'],
  ['roof', 'Roof'],
  ['openings', 'Doors and windows'],
  ['extras', 'Add-ons'],
  ['sizes', 'Sizes'],
] as const);
export type Change = (typeof CHANGES)[number][0];
export type May = Partial<Record<Change, boolean>>;
export interface Dressed {
  building: Loose;
  colours: Loose;
}

type Style = 'house' | 'works' | 'modern';
type Family = 'brick' | 'stone' | 'render' | 'wood' | 'metal' | 'concrete' | 'tiles';
/** What walls can be made of, the likeliest more than once. */
const FAMILIES: Readonly<Record<Family, readonly string[]>> = {
  brick: ['brick', 'brick', 'flemish', 'flemish', 'english', 'oldbrick', 'roman'],
  stone: ['stone', 'stone', 'ashlar', 'ashlar', 'rubble', 'flint'],
  render: ['plain', 'plain', 'roughcast', 'timber'],
  wood: ['planks', 'boards', 'clapboard', 'clapboard', 'shakes'],
  metal: ['metal', 'boxprofile', 'boxbroad'],
  concrete: ['block', 'panels', 'boardmarked', 'precast', 'vjoint'],
  tiles: ['glazed', 'glazed', 'mosaicwall'],
};
const familyOf = (texture: string) => (Object.keys(FAMILIES) as Family[]).find((f) => FAMILIES[f].includes(texture)) ?? null;
/** What each style builds with, and what it covers its roofs with. */
const STYLES: Readonly<Record<Style, { walls: readonly Family[]; roofs: readonly string[] }>> = {
  house: { walls: ['brick', 'brick', 'stone', 'render', 'render', 'wood'], roofs: ['tile', 'tile', 'slates', 'slates', 'pantiles', 'shingle', 'fishscale'] },
  works: { walls: ['brick', 'brick', 'metal', 'concrete'], roofs: ['seam', 'metal', 'slates', 'seam'] },
  modern: { walls: ['concrete', 'concrete', 'render', 'brick', 'metal', 'wood'], roofs: ['seam', 'metal', 'plain'] },
};
/** Colours for walls of each family; null: as the material is. */
const WALL_COLOURS: Readonly<Record<Family, readonly (number | null)[]>> = {
  brick: [null, null, 0x9c4f3a, 0xb5684a, 0xc9a86a, 0x874636],
  stone: [null, null, 0xc4b79c, 0xb3ac9f],
  render: [0xe9dfc8, 0xefece4, 0xdcbd82, 0xd8ab97, 0xbcc6a8, 0xb9cad2, 0xc98a68, 0xe6d8a4],
  wood: [null, 0x8a3f33, 0x4a4541, 0x62765c, 0xe6e1d6, 0x7f929b, 0x9a7348],
  metal: [0x8c97a0, 0x66808d, 0x718873, 0xc2c8cc, 0x93503f, 0xd8d3c4],
  concrete: [null, null, 0xd4d1c8, 0xe6e4dd, 0xb9b4a8],
  tiles: [null, 0xe4e6df, 0xf0e6cc, 0xb7cfc4, 0xbcd0da],
};
/** Doors and trim that go together, for houses and for what stands along a track. */
const HOUSE_TRIMS: readonly [trim: number, doors: number][] = [[0xf0ece2, 0x2f4a6b], [0xf0ece2, 0x3f6b4f], [0xf0ece2, 0x7a2f2c], [0xe9dfc8, 0x2f5f62], [0xf0ece2, 0x33383d], [0xcfc4ab, 0x5a4634], [0xe9dfc8, 0x55683f], [0xf0ece2, 0xb07a35]];
const TRACK_TRIMS: readonly [trim: number, doors: number][] = [[0xe8e8e6, 0x2f6fb5], [0xe8e8e6, 0xc8302f], [0xe8e8e6, 0x3a3f46], [0xf0ece2, 0x3f6b4f], [0xe8e8e6, 0x2f5f62], [0xf0ece2, 0xb07a35]];
/** For what is trimmed in a racing colour, the seats of a stand among them. */
const RACING_TRIMS: readonly [trim: number, doors: number][] = [[0xe5484d, 0xe5484d], [0x2f6fb5, 0x2f6fb5], [0xd9a441, 0x4a5561], [0xe2762f, 0x4a5561], [0x3f6b4f, 0x3f6b4f], [0x2f8a86, 0x2f5f62], [0xc8302f, 0x3a3f46]];
/** Strong enough to be a racing colour, not stone or painted wood. */
const isStrong = (colour: unknown) => { if (typeof colour !== 'number') return false; const c = [colour >> 16, (colour >> 8) & 255, colour & 255]; return Math.max(...c) - Math.min(...c) > 75; };
const ROOF_COLOURS: Readonly<Record<string, readonly (number | null)[]>> = {
  tile: [null, null, 0x8f4a36, 0xb0654a], pantiles: [null, null, 0xb0654a], fishscale: [null], slates: [null, null, 0x4b5058, 0x59606b], shingle: [null, 0x5b5048], thatch: [null],
  metal: [null, 0x5d6f66, 0x7d3f34, 0x4b5058], seam: [null, 0x4b5058, 0x56705f, 0x6f7880], plain: [null, 0x4b5058, 0x5b626c],
};
const BASES = [0x6f757b, 0x6f757b, 0x7a746a, 0x5b626c, 0x8a857a];

const kindOf = (b: Loose): string => b.kind ?? 'garage';
const isWalled = (b: Loose) => ['garage', 'footprint', 'sections'].includes(kindOf(b));
/** Its storeys, or its sections. */
const partsOf = (b: Loose): Loose[] => (kindOf(b) === 'sections' ? b.sections : [b, ...(b.upper ?? [])]);

/** A source of choices of its own for each thing, so that one more choice in a building leaves the others as they are. */
function drawer(number: number, amount: number, of: string) {
  const at = (...what: (string | number)[]) => chance('surprise', number, of, ...what);
  return {
    at,
    pick: <T>(list: readonly T[], ...of: (string | number)[]) => list[Math.floor(at(...of) * list.length)],
    /** Whether something happens, this often when all may differ. */
    maybe: (share: number, ...of: (string | number)[]) => at(...of) < share * amount,
  };
}
type Drawer = ReturnType<typeof drawer>;
function attempt(b: Loose, change: (next: Loose) => void): Loose {
  const next = structuredClone(b);
  try {
    change(next);
    return validateBuilding(next);
  } catch {
    return b;
  }
}
const half = (v: number) => Math.round(v * 2) / 2;

function styleOf(b: Loose): Style {
  const parts = partsOf(b), main = familyOf(parts[0].wallTexture ?? b.walls ?? b.wallTexture ?? 'plain'), windows = parts.flatMap((s: Loose) => s.openings ?? []).filter((o: Loose) => o.type === 'window');
  const roof = b.roof ?? b.roofShape, roofed = b.roofTexture;
  if (roof === 'sawtooth' || main === 'metal' || windows.filter((o: Loose) => o.sash === 'industrial').length > windows.length / 2 || b.steel) return 'works';
  if (kindOf(b) === 'garage' && b.container !== 'none') return 'modern';
  if (main === 'concrete' || parts.some((s: Loose) => s.open) || (roof === 'flat' && !windows.some((o: Loose) => o.sash === 'sash')) || ['seam', 'metal'].includes(roofed)) return 'modern';
  return 'house';
}

/** What of it cannot move or be another size: the track, cars, devices, rooms and stairs inside. */
const isFitted = (b: Loose) => !!b.lane || !!b.rooms || !!b.partitions?.length || !!b.stairs?.length || !!b.props?.length || !!b.lift || !!b.steel || !!b.unfinished || !!b.cuts?.length || (b.extras ?? []).some((e: Loose) => ['passage', 'slope', 'cars', 'device', 'cable', 'vents', 'scaffold', 'shores', 'dock'].includes(e.type));

// ---- One group after the other ----
function newSizes(b: Loose, d: Drawer): Loose {
  const kind = kindOf(b), ds = 32 / (b.scale ?? 32);
  if (!isWalled(b)) {
    // Its height alone, and only up where cars stand in it; never of what goes over the track.
    if (!SIZED[kind]) return b;
    const [lo, hi] = SIZED[kind];
    let next = b;
    for (const key of ['height', 'roofRise', 'parapet']) if (Number.isFinite(b[key]) && b[key] > 0) next = attempt(next, (q) => (q[key] = half(b[key] * (lo + (hi - lo) * d.at('size', key)))));
    return next;
  }
  const garage = kind === 'garage' && b.door !== 'none';
  let next = b;
  if (!isFitted(b) && kind !== 'sections') {
    // As many plates as before: what fitted one still does.
    const pieces = (v: number) => Math.ceil((v + 12 * ds) / 188), fit = (v: number, what: string) => { const to = half(v * ((garage ? 1 : 0.92) + (garage ? 0.1 : 0.2) * d.at(what))); return pieces(to) > pieces(v) ? v : to; };
    const resizable = kind === 'garage' ? b.container === 'none' : !['custom', 'octagon', 'round'].includes(b.shape);
    if (resizable)
      try {
        const made = resizeWalls(b, d.maybe(0.8, 'wide?') ? fit(b.width, 'wide') : b.width, d.maybe(0.6, 'deep?') ? fit(b.depth, 'deep') : b.depth);
        if (!made.dropped.length) next = made.building;
      } catch {
        // Not at that size: as wide and deep as it was.
      }
    // Storeys a little higher or lower; the ground floor of what stands over something keeps its height.
    partsOf(next).forEach((s: Loose, i: number) => { if (!s.open && d.maybe(0.8, 'high?', i)) next = attempt(next, (q) => (partsOf(q)[i].height = half(s.height * (((garage && !i) || porchUnderRoof(b) ? 1 : 0.94) + 0.15 * d.at('high', i))))); });
  }
  return next;
}
/** Kinds of which the height may vary: from and to, as a share. */
const SIZED: Readonly<Record<string, readonly [number, number]>> = { freewall: [0.85, 1.2], gardenfence: [0.88, 1.15], huntingtower: [0.92, 1.12], stonewall: [0.9, 1.2], factorychimney: [0.88, 1.12], watertower: [0.9, 1.12], roundtower: [0.94, 1.1], clayhouse: [1, 1], paddocktent: [1, 1.1], brickhut: [1, 1.1], carshelter: [1, 1.1], openpits: [1, 1.08], silos: [0.9, 1.1], storagetank: [0.92, 1.1], gasholder: [0.92, 1.08], coolingtower: [0.92, 1.08], controltower: [1, 1.06], lighthouse: [0.9, 1.08] };

function newWalls(b: Loose, d: Drawer, style: Style): Loose {
  const parts = partsOf(b), main = parts[0].wallTexture, from = familyOf(main), ds = 32 / (b.scale ?? 32), pitched = !['flat', 'dome', 'vault', 'sawtooth'].includes(b.roof ?? b.roofShape ?? 'gable');
  const garage = kindOf(b) === 'garage';
  // What each material becomes, the same everywhere on the building.
  const to = new Map<string, string>();
  const of = (family: Family, ...what: (string | number)[]) => { const t = d.pick(FAMILIES[family], ...what); return t === 'timber' && (style !== 'house' || !pitched) ? 'roughcast' : t; };
  if (from) {
    const family = d.maybe(0.6, 'family?') ? d.pick(STYLES[style].walls, 'family') : from;
    to.set(main, d.maybe(0.95, 'main?') ? of(family, 'main') : main);
  }
  for (const s of parts) for (const t of [s.wallTexture, ...Object.values(s.wallTextures ?? {})] as string[]) if (!to.has(t)) { const f = familyOf(t); to.set(t, f && d.maybe(0.5, 'other?', t) ? of(f, 'other', t) : t); }
  const made = to.get(main) ?? main, solid = ['brick', 'stone', 'render'].includes(familyOf(made) ?? '');
  const recover = (q: Loose) => { for (const s of partsOf(q)) { s.wallTexture = to.get(s.wallTexture) ?? s.wallTexture; for (const w of Object.keys(s.wallTextures ?? {})) s.wallTextures[w] = to.get(s.wallTextures[w]) ?? s.wallTextures[w]; } };
  let next = attempt(b, recover);
  // Rows of coloured brick go with the bricks.
  if (next === b && made !== main && garage) next = attempt(b, (q) => { recover(q); for (const s of partsOf(q)) s.brickBands = []; });
  if (next === b && made !== main) return next;
  // The foot of the walls: another stone, or one where there was none.
  const ground = partsOf(next)[0], foot = ['ashlar', 'stone', 'rubble', 'brick'].filter((t) => t !== made && !(familyOf(t) === familyOf(made)));
  if (ground.lowerTexture !== 'none' ? d.maybe(0.7, 'foot?') : style === 'house' && familyOf(made) !== 'stone' && d.maybe(0.4, 'foot?'))
    next = attempt(next, (q) => { const s = partsOf(q)[0]; s.lowerTexture = ground.lowerTexture !== 'none' && d.maybe(0.2, 'nofoot') ? 'none' : d.pick(foot, 'foot'); if (ground.lowerTexture === 'none') s.lowerHeight = half((11 + 8 * d.at('foothigh')) * ds); });
  if ('quoins' in next && d.maybe(0.8, 'quoins?')) next = attempt(next, (q) => (q.quoins = solid && d.at('quoins') < 0.55));
  if ('bands' in next && partsOf(next).length > 1 && d.maybe(0.7, 'bands?')) next = attempt(next, (q) => (q.bands = d.at('bands') < 0.6));
  if (garage && partsOf(next).some((s) => s.cornice)) next = attempt(next, (q) => (q.corniceStyle = d.pick(['plain', 'moulded', 'dentils'], 'cornice')));
  if (kindOf(next) === 'footprint' && d.maybe(0.6, 'cornice?')) next = attempt(next, (q) => (q.cornice = d.pick(['none', 'plain', 'moulded', 'dentils'], 'cornice')));
  return next;
}

/** A porch right under the roof: what is over it stays as it is, or the two run into each other. */
const porchUnderRoof = (b: Loose) => !b.upper?.length && !!b.extras?.some((e: Loose) => e.type === 'porch');
function newRoof(b: Loose, d: Drawer, style: Style): Loose {
  const kind = kindOf(b), ds = 32 / (b.scale ?? 32), form = b.roof, flat = (kind === 'garage' ? b.roof : b.roofShape) === 'flat';
  let next = b;
  const free = kind === 'garage' && !b.chimney && !b.dormers.length && !b.rooflights.length && !b.roofRailing && b.gableFront === 'none' && !b.arch && b.sign === 'none' && b.access === 'none' && !b.steel && !b.leaveOut.length && b.container === 'none' && !b.extras.some((e: Loose) => !['porch', 'annex', 'recess', 'balcony', 'bay', 'steelstair', 'dock', 'hoist', 'cable', 'device', 'passage'].includes(e.type));
  // Another form, where nothing stands on it that belongs to the old one.
  const forms: Record<string, readonly string[]> = { gable: ['hip', 'gambrel', 'gable'], hip: ['gable', 'mansard', 'hip'], gambrel: ['gable', 'mansard'], mansard: ['hip', 'gambrel'], slope: ['gable', 'hip'], flat: style === 'house' ? ['hip', 'gable'] : ['flat'] };
  if (free && forms[form] && d.maybe(flat ? 0.4 : 0.5, 'form?')) next = attempt(b, (q) => { q.roof = d.pick(forms[form], 'form'); if (flat && q.roof !== 'flat') Object.assign(q, { roofTexture: 'tile', felt: false, pitch: 26 }); if (['gambrel', 'mansard'].includes(q.roof)) Object.assign(q, { pitch: 24, lowerPitch: 65, breakAt: half(Math.min(24 * ds, Math.min(b.width, b.depth) * 0.18)) }); });
  const pitched = kind === 'sections' || !['flat', 'vault', 'dome'].includes(kind === 'garage' ? next.roof : next.roofShape), sloped = pitched && !['sawtooth'].includes(next.roof ?? next.roofShape);
  if (pitched && !['rustysheets', 'glass'].includes(next.roofTexture) && d.maybe(0.95, 'cover?')) {
    const list = style === 'house' && next.pitch >= 38 && partsOf(next).length < 3 ? [...STYLES.house.roofs, 'thatch'] : STYLES[style].roofs;
    // Tiles keep the rain out from about 15 degrees up; below that, sheets.
    const steep = Math.min(...(kind === 'sections' ? next.sections.filter((s: Loose) => s.roofType !== 'flat').map((s: Loose) => s.pitch) : [next.pitch])) >= 16;
    next = attempt(next, (q) => { q.roofTexture = d.pick(steep ? list : ['seam', 'metal', 'shingle'], 'cover'); if ('ridgeTiles' in q) q.ridgeTiles = ['tile', 'slates', 'pantiles', 'fishscale'].includes(q.roofTexture) && d.at('ridge') < 0.75; });
  }
  if (sloped && Number.isFinite(next.pitch) && d.maybe(0.8, 'pitch?')) next = attempt(next, (q) => (q.pitch = Math.max(10, Math.min(56, Math.round(q.pitch * (0.86 + 0.3 * d.at('pitch')))))));
  if (kind === 'garage' && sloped && !porchUnderRoof(b) && d.maybe(0.6, 'eaves?')) next = attempt(next, (q) => { const out = half((2.5 + 5 * d.at('eaves')) * ds); for (const side of ['overhangFront', 'overhangBack', 'overhangLeft', 'overhangRight']) if (q[side] > 0) q[side] = out; });
  // Down a side wall with nothing against it.
  const pipes = ['left', 'right'].filter((w) => !b.extras?.some((e: Loose) => e.wall === w));
  if (kind === 'garage' && sloped && d.maybe(0.5, 'gutter?')) next = attempt(next, (q) => { q.gutters = d.at('gutter') < 0.6; q.downpipes = q.gutters && d.at('pipe') < 0.7 ? (pipes[Math.floor(pipes.length * d.at('pipeside'))] ?? 'none') : 'none'; });
  if (kind === 'garage' && next.gableFront === 'stepped') next = attempt(next, (q) => { q.gableSteps = 2 + Math.floor(4 * d.at('steps')); });
  if (flat && 'felt' in next && next.roof === b.roof && d.maybe(0.4, 'felt?')) next = attempt(next, (q) => (q.felt = !q.felt));
  return next;
}

/** One change to every window and door it is for: all at once, or else each that can have it. */
function forOpenings(b: Loose, which: (o: Loose, s: Loose) => boolean, change: (o: Loose) => void): Loose {
  const all = attempt(b, (q) => { for (const s of partsOf(q)) for (const o of s.openings ?? []) if (which(o, s)) change(o); });
  if (all !== b) return all;
  let next = b;
  partsOf(b).forEach((s: Loose, k: number) => (s.openings ?? []).forEach((o: Loose, i: number) => { if (which(o, s)) next = attempt(next, (q) => change(partsOf(q)[k].openings[i])); }));
  return next;
}
const WAYS = { attempt, partsOf, forOpenings };
function newOpenings(b: Loose, d: Drawer, style: Style): Loose {
  const ds = 32 / (b.scale ?? 32), garage = kindOf(b) === 'garage', made = familyOf(partsOf(b)[0].wallTexture ?? 'plain');
  const plainWindow = (o: Loose) => o.type === 'window' && !o.state && !o.counter && !o.flap && o.shape !== 'round' && o.sash !== 'shop';
  let next = b;
  // Windows of one make all over the building.
  if (d.maybe(0.85, 'sash?')) {
    const sash = d.pick(style === 'works' ? ['industrial', 'industrial', 'casement'] : style === 'modern' ? ['casement', 'casement', 'industrial'] : ['sash', 'sash', 'casement'], 'sash'), fine = d.at('fine');
    next = forOpenings(next, plainWindow, (o) => {
      const w = o.width / ds, h = o.height / ds, n = (v: number, most: number) => Math.max(1, Math.min(most, Math.round(v)));
      Object.assign(o, { sash, frame: false }, sash === 'sash' ? { across: n(w / (fine < 0.5 ? 13 : 9), 4), up: 2 } : sash === 'casement' ? { across: n(w / 13, 6), up: fine < 0.4 ? 1 : n(h / 16, 3) } : { across: n(w / 9.5, 8), up: n(h / 10, 6) });
    });
  }
  // A counter stands where a ledge would be.
  if (d.maybe(0.8, 'head?')) {
    const head = d.pick(made === 'brick' ? ['bricks', 'bricks', 'keystone', 'block'] : made === 'stone' ? ['keystone', 'block'] : style === 'house' ? ['hood', 'block', 'keystone'] : ['block'], 'head'), over = made === 'wood' || made === 'metal' ? 0.4 : 0.85, lintel = d.at('lintel') < over;
    next = forOpenings(next, (o) => !o.state && !o.awning && !o.counter && (o.shape ?? 'square') === 'square' && (o.type === 'window' ? o.sash !== 'shop' : o.head !== 'pediment'), (o) => Object.assign(o, { lintel, head: lintel ? head : undefined, ...(o.type === 'window' && { ledge: true }) }));
  }
  // Arched windows now and then, all of them.
  if (style !== 'modern' && made !== 'wood' && d.maybe(0.16, 'arch?')) next = forOpenings(next, (o) => plainWindow(o) && (o.shape ?? 'square') === 'square' && o.height > o.width * 0.9 && !o.shutters, (o) => Object.assign(o, { shape: 'arch', lintel: false, head: undefined }));
  if (garage && style === 'house') {
    const had = partsOf(next).some((s) => s.openings.some((o: Loose) => o.shutters)), shutterStyle = d.pick(['louvred', 'boards', 'panels'], 'shutter');
    if (had ? d.maybe(0.3, 'noshutters') : false) next = forOpenings(next, (o) => !!o.shutters, (o) => { o.shutters = false; o.shut = false; });
    else if (had || d.maybe(0.35, 'shutters?')) next = forOpenings(next, (o) => o.type === 'window' && !o.state && !o.counter && !o.flap && (had ? !!o.shutters : o.width <= 27 * ds && (o.shape ?? 'square') === 'square'), (o) => Object.assign(o, { shutters: true, shutterStyle }));
    const boxed = partsOf(next).some((s) => s.openings.some((o: Loose) => o.boxed)), flowers = d.pick(['red', 'pink', 'white', 'yellow', 'mixed', 'none'], 'flowers');
    if (boxed || d.maybe(0.3, 'boxes?')) next = forOpenings(next, (o) => o.type === 'window' && !o.state && !o.counter && !o.flap && (boxed ? !!o.boxed : o.wall === 'front' && o.width <= 34 * ds), (o) => Object.assign(o, { boxed: true, flowers }));
  }
  // Doors: another leaf where there is one; a wide doorway keeps its planks.
  const leaf = d.pick(style === 'house' ? ['panels', 'planks', 'six', 'fanlight', 'glazed'] : ['plain', 'panels', 'glazed', 'planks'], 'leaf');
  if (d.maybe(0.85, 'leaf?')) next = forOpenings(next, (o) => o.type === 'door' && !o.state && !o.swing && o.leaf && o.leaf !== 'open' && o.width <= 38 * ds, (o) => (o.leaf = leaf));
  if (garage && ['roller', 'panel'].includes(b.door) && d.maybe(0.6, 'door?')) next = attempt(next, (q) => (q.door = d.at('door') < 0.5 ? 'roller' : 'panel'));
  return next;
}

/** Choices of an add-on that are only looks. */
const TWEAKS: Readonly<Record<string, readonly [key: string, list: readonly string[]][]>> = {
  porch: [['roof', ['flat', 'gable', 'curved']]], balcony: [['railing', ['iron', 'bars', 'lattice', 'glass']]], bay: [['shape', ['angled', 'square']]], front: [['shape', ['flat', 'step', 'arch', 'peak', 'curve']]],
  annex: [['roof', ['lean', 'flat']]], steelstair: [['railing', ['bars', 'iron', 'mesh']], ['steps', ['open', 'chequer']]], lantern: [['roof', ['hip', 'gable', 'glass']]], blade: [['shape', ['square', 'round', 'arrow']]], unit: [['kind', ['cooler', 'fan', 'pipes', 'hatch']]],
};
function newExtras(b: Loose, d: Drawer, style: Style): Loose {
  const ds = 32 / (b.scale ?? 32);
  let next = b;
  // A board over the front keeps its shape where something stands against it.
  const alone = (e: Loose) => (e.type === 'porch' ? !porchUnderRoof(b) : e.type !== 'front' || !b.extras.some((q: Loose) => q !== e && q.wall === 'front'));
  b.extras.forEach((e: Loose, i: number) => { if (alone(e)) for (const [key, list] of TWEAKS[e.type] ?? []) if (d.maybe(0.8, 'tweak', i, key)) next = attempt(next, (q) => (q.extras[i][key] = d.pick(style === 'modern' || key !== 'railing' ? list : list.filter((v) => v !== 'glass'), 'to', i, key))); });
  if ((b.railingStyle && b.roofRailing) || b.upper.some((s: Loose) => s.railing)) next = attempt(next, (q) => (q.railingStyle = d.pick(style === 'modern' ? ['bars', 'glass', 'wires', 'lattice'] : ['bars', 'iron', 'lattice'], 'railing')));
  // A porch or a roof unit comes and goes.
  const gone = next.extras.findIndex((e: Loose) => ['porch', 'unit'].includes(e.type));
  if (gone >= 0 && d.maybe(0.25, 'gone')) next = attempt(next, (q) => q.extras.splice(gone, 1));
  // A porch goes over a door without a step, with no balcony or bay near it, and well under the roof.
  const way = b.openings.find((o: Loose) => o.type === 'door' && o.wall === 'front' && o.width <= 38 * ds);
  const porchFits = gone < 0 && style === 'house' && way && !way.step && !way.awning && b.height - way.height >= 22 * ds && !b.extras.some((e: Loose) => e.wall === 'front') && !b.upper.some((s: Loose) => s.balcony || s.y > 0);
  if (porchFits && d.maybe(0.35, 'porch?')) next = attempt(next, (q) => q.extras.push({ type: 'porch', wall: 'front', roof: d.pick(b.height - way.height >= 38 * ds ? ['gable', 'flat', 'curved'] : ['flat'], 'porch'), at: way.at, width: half(way.width + 16 * ds), reach: half((16 + 12 * d.at('reach')) * ds), height: half(way.height + 12 * ds) }));
  if (gone < 0 && style !== 'house' && b.roof === 'flat' && !b.roofRailing && !b.rooflights.length && !b.extras.some((e: Loose) => 'x' in e) && d.maybe(0.45, 'unit?')) for (const [fx, fy] of [[0.3, 0.65], [0.65, 0.35], [0.5, 0.5]]) { const top = { ...b, ...b.upper.at(-1) }, n = next; next = attempt(next, (q) => q.extras.push({ type: 'unit', kind: d.pick(['cooler', 'fan', 'pipes', 'hatch'], 'unit'), rotation: '0', x: half((top.width ?? b.width) * fx), y: half((top.depth ?? b.depth) * fy) })); if (next !== n) break; }
  if (next.chimney) next = attempt(next, (q) => { const c = q.chimney; c.pots = 1 + Math.floor(3 * d.at('pots')); c.height = half(c.height * (0.85 + 0.35 * d.at('stack'))); });
  else if (style === 'house' && !['flat', 'vault', 'sawtooth'].includes(next.roof) && d.maybe(0.5, 'chimney?')) { const top = { ...b, ...b.upper.at(-1) }, W = top.width ?? b.width, D = top.depth ?? b.depth; for (const [fx, fy] of [[0.24, 0.5], [0.76, 0.5], [0.3, 0.7], [0.7, 0.7]].slice(d.at('chimneyside') < 0.5 ? 0 : 1)) { const n = next; next = attempt(next, (q) => (q.chimney = { x: half(W * fx), y: half(D * fy), width: half(13 * ds), depth: half(11 * ds), height: half(16 * ds), brick: true, pots: 1 + Math.floor(3 * d.at('pots')) })); if (next !== n) break; } }
  // What grows on it: another plant, or a first one.
  if (next.climbers.length) next = attempt(next, (q) => q.climbers.forEach((c: Loose, i: number) => Object.assign(c, { kind: d.pick(['ivy', 'creeper', 'wisteria', 'rose'], 'plant', i), number: 1 + Math.floor(99 * d.at('grown', i)) })));
  else if (style === 'house' && d.maybe(0.3, 'plant?'))
    try {
      const grown = addClimber(next, d.at('plantwall') < 0.4 ? ['front', 'left', 'right'] : ['left', 'right', 'back']);
      next = attempt(grown, (q) => Object.assign(q.climbers[0], { kind: d.pick(['ivy', 'wisteria', 'rose', 'creeper'], 'plant'), number: 1 + Math.floor(99 * d.at('grown')) }));
    } catch {
      // No room for one.
    }
  return next;
}

function newColours(was: Loose, b: Loose, d: Drawer, style: Style): Loose {
  const c = { ...was }, parts = isWalled(b) ? partsOf(b) : [], textures = new Set(parts.flatMap((s: Loose) => [s.wallTexture, ...Object.values(s.wallTextures ?? {})])), one = isWalled(b) ? (textures.size === 1 ? [...textures][0] : null) : (b.walls ?? b.wallTexture ?? b.texture ?? b.base);
  const family = typeof one === 'string' ? (one === 'timber' || one === 'fallenplaster' ? 'render' : familyOf(one)) : null, [trim, doors] = d.pick(isStrong(was?.trim) ? RACING_TRIMS : style === 'house' && isWalled(b) ? HOUSE_TRIMS : TRACK_TRIMS, 'trim');
  // One colour over all the walls only where they are all of one material.
  c.walls = family ? d.pick(WALL_COLOURS[family], 'walls') : isWalled(b) || one ? null : d.pick([null, 0xe8e8e6, 0xd8d3c4, 0x8c97a0, 0xc2c8cc], 'walls');
  c.band = null;
  c.roof = d.pick(ROOF_COLOURS[b.roofTexture ?? 'plain'] ?? [null], 'roof');
  c.trim = trim;
  c.doors = doors;
  c.base = d.pick(BASES, 'base');
  c.frames = isWalled(b) ? was.frames ?? null : d.pick([null, null, 0xe8e8e6, 0x565c62, trim], 'frames');
  c.set = 'custom';
  return c;
}

// ---- Buildings made of settings of their own ----
/** Settings of theirs that are looks, and which of the changes each belongs to. */
const LOOKS: Readonly<Record<string, Change>> = {
  walls: 'walls', base: 'walls', piers: 'walls', sides: 'walls', texture: 'walls', wallTexture: 'walls', towerTexture: 'walls', members: 'walls', plinth: 'walls', grid: 'walls', band: 'walls',
  roof: 'roof', roofShape: 'roof', towerRoof: 'roof', crown: 'roof', top: 'roof',
  opening: 'openings', joinery: 'openings', panes: 'openings',
  railing: 'extras', railingStyle: 'extras', backWall: 'walls', ladder: 'extras', trestles: 'extras', edge: 'extras', beams: 'extras', foot: 'extras', stripes: 'extras', hem: 'extras', cap: 'extras', tents: 'extras', turned: 'extras', boardShape: 'extras', canopyEdge: 'extras', benchStyle: 'extras', style: 'extras', portalStyle: 'extras', shape: 'extras', arrow: 'extras',
  pillars: 'extras', piles: 'extras', lamp: 'extras', rail: 'extras', tip: 'extras', profile: 'extras',
  roofColour: 'colours', second: 'colours', colours: 'colours', paint: 'colours', frames: 'colours', seats: 'colours', back: 'colours', colour: 'colours', pattern: 'colours', doors: 'colours',
};
/** What only looks the part in some kinds: there it is what the building is. */
const FIXED: Readonly<Record<string, readonly string[]>> = {
  trackbridge: ['style'], freewall: ['opening'], glasstower: ['shape', 'foot'], trackhotel: ['foot'], factorychimney: [], storagetank: ['shape', 'foot'], silos: ['base', 'foot'], gardenfence: ['style'], farmfence: [], walkway: [], billboard: ['style'], conveyor: ['foot'], pipebridge: ['foot'], gasholder: ['foot'], scaffoldstand: [], numberboard: ['foot'], lappylon: ['crown'], roadsign: ['arrow'], openpits: ['top'], coolingtower: [], clayhouse: ['edge'], containerstack: [],
  // Its top may carry the user's own track.
  viaduct: ['top'],
  // How their doors stand, and where, not the colour of them.
  hangar: ['doors'], curvedhut: ['doors'], brickhut: ['doors'],
};
/** The lists of the kinds that are not a table of fields. */
const LISTS: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
  grandstand: { benchStyle: ['seats', 'wood', 'block', 'blocks'], canopyEdge: ['plain', 'scallops', 'points', 'trim'], backWall: ['panels', 'boards'] }, gantry: { boardShape: ['flat', 'arch', 'peak'], railingStyle: ['bars', 'lattice', 'wires', 'mesh'] }, platform: { railingStyle: ['bars', 'lattice', 'wires', 'mesh', 'iron'] }, switchback: { railingStyle: ['bars', 'lattice', 'wires', 'mesh', 'iron'] },
  walkway: { towerTexture: ['plain', 'brick', 'block', 'ashlar', 'planks'], towerRoof: ['flat', 'hip'] }, marshalpost: { walls: ['slats', 'boards', 'plain'], roof: ['tin', 'flat', 'pergola'] }, bench: { style: ['planks', 'plain'] }, stage: { portalStyle: ['piers', 'truss', 'arch'] },
  pitmodule: { wallTexture: ['brick', 'block', 'ashlar', 'plain', 'panels'], door: ['panel', 'roller', 'windows'] }, pitbays: { wallTexture: ['brick', 'block', 'ashlar', 'plain', 'panels'], door: ['panel', 'roller', 'windows'] },
};
/** Never by chance: it would take something away, or make the building old. */
const NOT = new Set(['none', 'ruined', 'broken', 'rust', 'fallenplaster', 'rustysheets', 'crack', 'weathered', 'mixed', 'open', 'dome', 'glass']);
const changeOf = (kind: string, key: string): Change | null => (FIXED[kind]?.includes(key) ? null : key === 'door' ? 'openings' : LOOKS[key] ?? null);
function listsOf(b: Loose): [key: string, list: readonly string[], change: Change][] {
  const kind = kindOf(b), rally = Object.hasOwn(RALLY_KINDS, kind) ? (RALLY_KINDS as Record<string, { fields: readonly (readonly unknown[])[] }>)[kind].fields.flatMap(([key, , list]): [string, readonly string[]][] => (Array.isArray(list) ? [[key as string, list.map(([id]: [string]) => id)]] : [])) : Object.entries(LISTS[kind] ?? {});
  return rally.flatMap(([key, list]): [string, readonly string[], Change][] => { const change = changeOf(kind, key); return change && typeof b[key] === 'string' && !NOT.has(b[key]) ? [[key, list.filter((v) => !NOT.has(v)), change]] : []; });
}
function newLooks(b: Loose, d: Drawer, may: May, style: Style): Loose {
  let next = b;
  for (const [key, list, change] of listsOf(b)) {
    if (!may[change] || !d.maybe(change === 'walls' || change === 'colours' ? 0.9 : 0.65, 'look?', key)) continue;
    const now = b[key], family = change === 'walls' ? familyOf(now) : null;
    // Materials from what the style builds with; everything else from its own list.
    const from = family && list.length > 12 ? FAMILIES[d.maybe(0.6, 'family?', key) ? d.pick(STYLES[style].walls, 'family', key) : family].filter((t) => list.includes(t) && t !== 'timber') : key === 'roof' && list.includes('slates') ? STYLES[style].roofs.filter((t) => list.includes(t)) : list;
    if (from.length) next = attempt(next, (q) => (q[key] = d.pick(from, 'look', key)));
  }
  return next;
}

/** What of a building can change by chance: the boxes to show for it. */
export function surpriseParts(b: Loose): Change[] {
  const kind = kindOf(b);
  if (['props', 'fittest', 'terrace'].includes(kind)) return [];
  if (isWalled(b)) return CHANGES.map(([id]) => id).filter((id) => (id !== 'extras' || kind === 'garage') && !(kind === 'garage' && b.container !== 'none' && ['walls', 'roof'].includes(id)) && (id !== 'sizes' || !isFitted(b) && kind !== 'sections'));
  const has = new Set<Change>(['colours', ...listsOf(b).map(([, , change]) => change), ...(SIZED[kind] ? (['sizes'] as const) : [])]);
  return CHANGES.map(([id]) => id).filter((id) => has.has(id));
}

const same = (p: Dressed, q: Dressed) => JSON.stringify([p.building, p.colours]) === JSON.stringify([q.building, q.colours]);
/**
 * A variation of a building; null when nothing of it may or can change.
 * `amount` 0 to 1: how much it differs. A building that was made old is drawn
 * again as new and then made as old as it was.
 */
export function surprise(from: Dressed, number: number, { may = {}, amount = 1 }: { may?: May; amount?: number } = {}): Dressed | null {
  const allowed: May = {}, building = validateBuilding(from.building) as Loose;
  for (const id of surpriseParts(building)) allowed[id] = may[id] !== false;
  if (!Object.values(allowed).some(Boolean) || amount <= 0) return null;
  const aged = checkAged(from.colours?.aged), start = aged ? cleanBuilding(building, from.colours) : { building, colours: from.colours ?? {} };
  for (let again = 0; again < 8; again++) {
    // Two buildings with one number are not dressed alike.
    const d = drawer(number + again * 1009, amount, [kindOf(building), building.width ?? building.span, building.height, building.wallTexture ?? building.walls].join()), style = styleOf(start.building);
    let b = start.building;
    if (allowed.sizes) b = newSizes(b, d);
    if (!isWalled(b)) b = newLooks(b, d, allowed, style);
    else {
      const steel = kindOf(b) === 'garage' && b.container !== 'none';
      if (allowed.walls && !steel) b = trimWalls(newWalls(b, d, style), d, WAYS);
      if (allowed.roof && !steel) b = trimRoof(newRoof(b, d, style), d, WAYS);
      if (allowed.openings) b = trimOpenings(newOpenings(b, d, style), d, WAYS);
      if (allowed.extras && kindOf(b) === 'garage') b = newExtras(b, d, style);
    }
    let made: Dressed = { building: b, colours: allowed.colours && d.maybe(1.2, 'colours?') ? newColours(start.colours, b, d, style) : start.colours };
    if (same(made, start)) continue;
    if (aged) made = ageBuilding(made.building, made.colours, aged.level, aged.number);
    return made;
  }
  return null;
}
