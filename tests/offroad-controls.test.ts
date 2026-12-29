import test from 'node:test';
import assert from 'node:assert/strict';
import { HILL_TYPES, OFFROAD_KEYS, OFFROAD_LIMITS, OFFROAD_CHOICES, OFFROAD_TYPES, isHill, offroadStart, validateOffroad, type OffroadSettings } from '../src/geometry/offroad.ts';
import { hasTracks, offroadGround, offroadSpan, offroadStrips, type OffroadSite } from '../src/geometry/offroad-surface.ts';
import { stopsAbove, carNow, cleanCar, findingRows, offroadBlock, offroadChosen, offroadClash, offroadControls, offroadShown, readOffroadFields, restoredWith } from '../src/offroad-controls.ts';
import { drawPicture, offroadCorners, PICTURE_SIZE } from '../src/offroad-look.ts';
import { READY_CARS, driveOffroad, highestFor, judgeOffroad, siteOf, type OffroadTrack } from '../src/offroad-links.ts';
import { sectionForField, trackInspector, trackNavigation } from '../src/inspector.ts';
import { readTrackShapeFields } from '../src/track-shape-controls.ts';
import { defaultTrack } from '../src/track.ts';
import { newProject } from '../src/project.ts';
import { specialTrackParams } from '../src/special-pieces.ts';

type Key = keyof OffroadSettings;
const kinds = Object.entries(OFFROAD_TYPES).filter(([k]) => k !== 'none').flatMap(([k, list]) => list.map(([t]) => [k, t] as const));
const straight = { kind: 'straight', lanes: 2 }, curve = { kind: 'curve', lanes: 2 };
const piece = (extra: Partial<OffroadSettings> = {}) => ({ ...defaultTrack(), kind: 'straight', length: 200, ...extra }) as unknown as OffroadTrack;

test('every setting can be reached, and every field is in the form once', () => {
  const seen = new Set<Key>();
  for (const [k, t] of kinds)
    for (const at of [straight, curve])
      for (const extra of [{}, { offroadRun: 'patch' }, { offroadWidth: 'strip' }, { offroadStart: 'out' }, { offroadBanks: 'both' }, { offroadHoles: 'grid' }, { offroadForm: 'rise' }] as Partial<OffroadSettings>[])
        for (const key of offroadShown({ ...offroadStart(k, t), ...extra }, at)) seen.add(key);
  assert.deepEqual([...OFFROAD_KEYS].filter((key) => !seen.has(key)), []);
  const html = offroadControls(piece({ offroadKind: 'dunes', offroadType: 'flow' }));
  for (const key of OFFROAD_KEYS) assert.equal(html.split(' name="' + key + '"').length, 2, key);
  // Limits and choices are those of offroad.ts.
  for (const [key, [low, high]] of Object.entries(OFFROAD_LIMITS)) assert.match(html, new RegExp('name="' + key + '"[^>]*min="' + low + '"[^>]*max="' + high + '"'), key);
  for (const list of Object.values(OFFROAD_CHOICES)) for (const [id] of list) assert.ok(html.includes('value="' + id + '"'), id);
});

test('a setting of the ground shows when it changes the ground, and only then', () => {
  const change: Partial<Record<Key, unknown>> = { offroadForm: 'rise', offroadTop: 40, offroadHump: 75, offroadRidges: 3, offroadWave: 61, offroadGap: 90, offroadSize: 23, offroadCount: 6, offroadSpacing: 27, offroadStagger: true, offroadRough: 90, offroadDiff: 90, offroadFall: 70, offroadBetween: 40, offroadBend: 60, offroadSeed: 99, offroadTrack: 34, offroadHeight: 9, offroadSlotSlope: 12, offroadFree: 4, offroadWheels: 'outer', offroadLanes: '1', offroadWidth: 'strip', offroadRun: 'patch', offroadJoin: 90, offroadStart: 'out', offroadRim: 'wall', offroadRimWidth: 30, offroadOut: 60, offroadStrip: 9, offroadLength: 120, offroadAt: 80 };
  /** The ground as a row of numbers, made as far as it is read. */
  function* measured(o: OffroadSettings, at: OffroadSite) {
    yield* offroadSpan(o, at.length);
    const g = offroadGround(o, at);
    for (const s of [-97, -61, -23, 3, 27, 58, 95])
      for (const { from, to } of offroadStrips(o, at, s)) { yield from; yield to; for (let v = from + 0.5; v < to; v += 6) yield* g(s, v); }
  }
  const differs = (before: number[], o: OffroadSettings, at: OffroadSite) => {
    let i = 0;
    for (const x of measured(o, at)) if (x !== before[i++]) return true;
    return i !== before.length;
  };
  for (const radius of [0, 340])
    for (const [k, t] of kinds) {
      if (HILL_TYPES.includes(t) || k === 'mix') continue; // the hill's own shape is made in offroad-hill.ts
      const at: OffroadSite = { length: 200, half: 70, radius, lanes: () => [-32.5, 32.5], gutter: 6.5 };
      for (const more of [{}, { offroadRun: 'patch', offroadLength: 90 }, { offroadWidth: 'strip' }, { offroadEnd: 'out' }, { offroadForm: 'rise', offroadHeight: 16 }] as Partial<OffroadSettings>[]) {
        const o = { ...offroadStart(k, t), ...more }, shown = offroadShown(o, radius ? curve : straight), before = [...measured(o, at)];
        for (const [key, value] of Object.entries(change) as [Key, unknown][]) {
          if (o[key] === value) continue;
          // Logs thicker than the banks are high are not made: thinner ones show it.
          // Beside wheel tracks there is little room for a slope at the edge: a short one shows it.
          const moves = differs(before, { ...o, [key]: hasTracks(o) && key === 'offroadRimWidth' ? 2 : t === 'twin' ? ({ offroadSize: 3, offroadRimWidth: 1, offroadOut: 20 } as Partial<Record<Key, unknown>>)[key] ?? value : value } as OffroadSettings, at);
          assert.equal(shown.has(key), moves, [k, t, radius ? 'corner' : 'straight', JSON.stringify(more), key].join(' '));
        }
      }
    }
});

test('another surface brings its own shape and leaves holding, side pieces and lanes as they were', () => {
  const mine = { ...offroadStart('dunes', 'flow'), offroadHeight: 9, offroadPin: 3, offroadHold: 'glue', offroadHoles: 'grid', offroadBanks: 'outer', offroadBankWidth: 50, offroadLanes: '2' };
  const next = offroadChosen('rocky', 'slabs', mine);
  assert.equal(next.offroadHeight, offroadStart('rocky', 'slabs').offroadHeight);
  assert.deepEqual([next.offroadPin, next.offroadHold, next.offroadHoles, next.offroadBanks, next.offroadBankWidth, next.offroadLanes], [3, 'glue', 'grid', 'outer', 50, '2']);
  assert.equal(offroadChosen('cross', 'arch', mine).offroadLanes, 'all');
  for (const [k, t] of kinds) validateOffroad({ kind: 'straight', lanes: 2, ...offroadChosen(k, t, mine) });
  // Undoing the surface alone undoes all that it brought, not how it is held.
  assert.ok(restoredWith('offroadType').includes('offroadHeight') && !restoredWith('offroadKind').includes('offroadPin'));
  assert.deepEqual(restoredWith('offroadPin'), ['offroadPin']);
});

test('a piece without a surface keeps no off-road settings, one with holes everywhere does', () => {
  const track = { params: { ...defaultTrack() } as ReturnType<typeof defaultTrack> & Record<string, unknown> };
  const page: Record<string, unknown> = { ...offroadStart('none', 'none') };
  const read = (values: Record<string, unknown>, params = track.params) => ({ left: readTrackShapeFields(values, { params: params as never }), params });
  assert.deepEqual(Object.keys(read(page).left), []);
  const had = { ...track.params, ...offroadStart('dunes', 'flow') };
  read(page, had as typeof track.params);
  assert.ok(!Object.keys(had).some((key) => key.startsWith('offroad')));
  const holes = { ...page, offroadHoles: 'grid', offroadType: 'flow' };
  readOffroadFields(holes, {});
  assert.equal(holes.offroadHoles, 'grid');
  assert.equal(holes.offroadType, 'none');
});

test('a piece that cannot take a surface says what to change', () => {
  assert.equal(offroadBlock(piece()), null);
  assert.equal(offroadBlock({ ...piece(), ...offroadStart('obst', 'logs') }), null);
  assert.equal(offroadBlock({ ...piece(), slopeForm: 'climbFoot' })?.field, 'slopeForm');
  assert.equal(offroadBlock({ ...piece(), startingGrid: {} })?.field, 'gridEnabled');
  assert.match(offroadBlock({ ...piece(), kind: 'import' })!.text, /plain straight/);
  assert.match(offroadBlock(specialTrackParams('pit', defaultTrack()) as unknown as Record<string, unknown>)!.text, /plain straight/);
  const hill = { ...piece(), ...offroadStart('dunes', 'road') };
  assert.equal(offroadClash(hill), null);
  assert.equal(offroadClash({ ...hill, kind: 'curve' })?.field, 'kind');
  assert.equal(offroadClash({ ...hill, segments: 2 })?.field, 'segments');
  assert.equal(offroadClash({ ...piece(), ...offroadStart('dunes', 'flow'), segments: 2 }), null);
});

test('the section stands between Trackside and Joints, and its settings open it', () => {
  const tabs = [...trackNavigation('offroad').matchAll(/data-tab="(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual(tabs.slice(tabs.indexOf('trackside'), tabs.indexOf('joints') + 1), ['trackside', 'offroad', 'joints']);
  assert.equal(sectionForField('offroadHeight'), 'offroad');
  const project = newProject();
  assert.match(trackInspector(project as never, 'offroad'), /Off-road<\/h3>/);
});

test('a stored car is read value by value', () => {
  assert.deepEqual(cleanCar(null), { car: 'raid', own: READY_CARS.raid });
  assert.deepEqual(cleanCar({ car: 'tank', own: { drop: 14, room: 'x', axles: 9999 } }), { car: 'raid', own: { ...READY_CARS.raid, drop: 14 } });
  assert.equal(carNow(cleanCar({ car: 'own', own: { wide: 58 } })).wide, 58);
  assert.deepEqual(carNow(cleanCar({ car: 'quad' })), READY_CARS.quad);
});

test('the car drives from one end to the other, and a finding leads to its setting', () => {
  const p = piece(offroadStart('dunes', 'flow')), site = siteOf(p), poses = driveOffroad(p, site, READY_CARS.raid, 0);
  assert.ok(poses[0].s <= -99 && poses.at(-1)!.s >= 99 && poses.every((c) => [c.front, c.rear, c.drop].every(Number.isFinite)));
  assert.ok(judgeOffroad({ ...p, offroadHeight: 25 }, site, READY_CARS.rally).some((f) => f.tone !== 'good' && f.field === 'offroadHeight'));
  const top = highestFor(p, site, READY_CARS.raid);
  assert.ok(top > highestFor(p, site, READY_CARS.rally));
  assert.ok(top === 0 || judgeOffroad({ ...p, offroadHeight: top }, site, READY_CARS.raid).every((f) => f.field !== 'offroadHeight'));
  assert.match(findingRows([{ tone: 'bad', text: '<b>', field: 'offroadHeight' }]), /&lt;b&gt;.*data-offroad-go="offroadHeight"/);
});

test('warnings come first, and a list of things that are fine is folded away', () => {
  const html = findingRows([{ tone: 'good', text: 'A' }, { tone: 'warn', text: 'B', field: 'laneSpacing' }, { tone: 'bad', text: 'C', field: 'offroadBetween' }, { tone: 'good', text: 'D' }]);
  const at = ['C', 'B', '2 checks are fine', 'A', 'D'].map((x) => html.indexOf(x === '2 checks are fine' ? x : '<p>' + x));
  assert.ok(at.every((x, i) => x >= 0 && (!i || x > at[i - 1])));
  assert.ok(!html.includes('should get over it'));
  assert.ok(findingRows([{ tone: 'good', text: 'A' }, { tone: 'good', text: 'D' }]).includes('should get over it'));
});

test('every type has a picture of its own', () => {
  const [w, h] = PICTURE_SIZE, seen = new Set<string>();
  for (const [, t] of kinds) {
    const out = new Uint8ClampedArray(w * h * 4);
    for (const _ of drawPicture(t, out));
    assert.ok(out.every((c, i) => i % 4 !== 3 || c === 255), t);
    seen.add(Buffer.from(out).toString('base64'));
  }
  assert.equal(seen.size, kinds.length);
});

test('the corners of a surface take the colour of what lies there; a hill colours only its top', () => {
  const p = { ...piece(offroadStart('cross', 'pool')), height: 12 } as never;
  const part = { id: 'offroad-pad-1', role: 'offroad', positions: Float32Array.from([0, 0, 13, 95, 0, 13, 0, 3, 13]), indices: Uint32Array.from([0, 1, 2]) };
  const { colours, split } = offroadCorners(p, part, 0)!;
  assert.equal(split, null);
  assert.ok(colours[2] > colours[0], 'water is blue');
  assert.ok(colours[5] < colours[3], 'sand is not');
  assert.equal(offroadCorners(p, { ...part, id: 'offroad-pin' }, 0), null);
  assert.equal(offroadCorners(p, { ...part, id: 'road-1', role: 'road' }, 0), null);
  const hill = { ...piece({ ...offroadStart('dunes', 'road'), offroadHillPart: 'up' }), height: 12 } as unknown as OffroadTrack;
  assert.ok(isHill(hill));
  const road = { id: 'road-1', role: 'road', positions: Float32Array.from([-99, 0, 13, -95, 0, 13, -99, 2, 13, -99, 0, 0, -95, 0, 0, -99, 2, 0]), indices: Uint32Array.from([0, 1, 2, 3, 5, 4]) };
  const up = offroadCorners(hill as never, road, 0x3d424a)!;
  assert.equal(up.split!.length, 18);
  assert.ok(up.colours[0] > up.colours[9] * 2, 'the top is sand, the underside the road');
});

test('one big rise: it stays under another ground, and starts as high as your car manages', () => {
  const rise = { ...offroadStart('dunes', 'flow'), offroadForm: 'rise', offroadTop: 45, offroadHump: 60, offroadRidges: 3, offroadDiff: 70, offroadHeight: 17 };
  const rock = offroadChosen('rocky', 'bed', rise);
  assert.deepEqual([rock.offroadForm, rock.offroadTop, rock.offroadHump, rock.offroadRidges, rock.offroadDiff, rock.offroadHeight, rock.offroadSize], ['rise', 45, 60, 3, 70, 17, offroadStart('rocky', 'bed').offroadSize]);
  // What cannot have one starts as always.
  for (const [k, t] of [['obst', 'logs'], ['cross', 'twin'], ['dunes', 'road'], ['mix', 'mix']]) assert.deepEqual([offroadChosen(k, t, rise).offroadForm, offroadChosen(k, t, rise).offroadHeight], ['waves', offroadStart(k, t).offroadHeight], t);
  const shown = (o: Partial<OffroadSettings>) => offroadShown({ ...offroadStart('mud', 'mruts'), ...o }, straight);
  assert.ok(shown({ offroadForm: 'rise' }).has('offroadTop') && !shown({ offroadForm: 'rise' }).has('offroadWave'));
  assert.ok(!shown({}).has('offroadTop') && shown({}).has('offroadWave'));
  const dry = (o: Partial<OffroadSettings>) => offroadShown({ ...offroadStart('mud', 'dry'), ...o }, straight);
  assert.ok(dry({ offroadHeight: 9 }).has('offroadSlotSlope') && !dry({ offroadHeight: 18 }).has('offroadSlotSlope') && dry({ offroadHeight: 18, offroadPrint: 'flat' }).has('offroadSlotSlope'));
  // Wheel tracks lie level on a rise, and no water stays on it.
  assert.ok(shown({ offroadHeight: 18 }).has('offroadSlotSlope') && shown({}).has('offroadWater') && !shown({ offroadForm: 'rise' }).has('offroadWater') && !shown({ offroadForm: 'rise' }).has('offroadRidges') && dry({ offroadForm: 'rise' }).has('offroadRidges'));
});
test('the page says what stops the car above the highest it manages', () => {
  const p = piece({ ...offroadStart('dunes', 'flow'), offroadForm: 'rise' }) as never, high = highestFor(p, siteOf(p), carNow()), why = stopsAbove(p, high);
  assert.ok(high > 3 && /guide|underside|leans|crest|steep/i.test(why), high + ': ' + why);
  assert.equal(stopsAbove(p, 0), '');
});
