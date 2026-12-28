// Off-road parts without a road of their own: the pads alone, for track that
// is there already, and a test strip that shows what a car gets over.
import { hasPads, offroadSettings, validateOffroad, type OffroadSettings, isMix } from './offroad.ts';
import { ease, offroadGround, offroadStrips, OFFROAD_SKIN, type Ground, type OffroadSite, offroadTop, offroadSpan, standsOnSide } from './offroad-surface.ts';
import { logLines, logSolids } from './offroad-logs.ts';
import { onEnd, onLongSide } from './offroad-print.ts';
import { offroadSite } from './offroad-site.ts';
import { meshOf, padPlaces, sheetSolid, type OffroadPart, type OffroadTrack, insertSolid } from './offroad-parts.ts';
import { placeInserts } from './offroad-inserts.ts';
import { holeRadius, holeTool, pinSolid } from './offroad-pins.ts';
import { raisedText, textWidth } from './lettering.ts';
import { SolidWorkshop } from './solids.ts';
import type { Vec2, Wasm } from '../types.ts';

const { min, max, abs, floor, round } = Math;
/** Hands the parts to the caller and lets go of everything else. */
function made(wasm: Wasm, build: (work: SolidWorkshop) => OffroadPart[]) {
  const work = new SolidWorkshop(wasm);
  try {
    const parts = build(work);
    for (const part of parts) {
      if (part.solid.status() !== 'NoError' || part.solid.isEmpty()) throw Error('The geometry for ' + part.name + ' could not form a printable solid.');
    }
    for (const part of parts) work.handles.delete(part.solid);
    return parts;
  } finally {
    work.close();
  }
}

/** A flat road of another make. Height, border and barrier play no part. */
export type OtherTrack = Omit<OffroadTrack, 'height' | 'borderSide' | 'tracksideSide'>;
/**
 * The pads alone, for a flat road of this shape, width, slots and braid: no
 * holes and a flat underside at 0, to lie on it with glue or tape. No side
 * pieces: they need to know how the other track is made at its edge.
 * The caller owns the solids.
 */
export function buildOffroadPads(wasm: Wasm, track: OtherTrack): OffroadPart[] {
  const p = { ...track, offroadBanks: 'none', offroadHold: 'glue', offroadHoles: 'needed' };
  if (!hasPads(p)) throw Error('Choose a loose off-road surface first. A hill is part of its own road.');
  validateOffroad({ ...p, borderSide: 'none', tracksideSide: 'none' });
  for (const [value, name] of [[p.width, 'road width'], [p.slotWidth, 'slot width'], [p.kind === 'curve' ? p.radius : p.length, p.kind === 'curve' ? 'radius' : 'length']] as const)
    if (!Number.isFinite(value) || value <= 0) throw Error(`Give the ${name} of the other track.`);
  if (p.kind === 'curve' && p.radius <= p.width / 2) throw Error('The road crosses the centre of the bend. Use a larger radius or a narrower road.');
  if (isMix(p)) {
    const at = offroadSite(p), things = placeInserts(p, at, offroadTop(p, at));
    if (!things.length) throw Error('Put an obstacle on the piece first.');
    return made(wasm, (work) => things.map((q, i): OffroadPart => ({ id: 'offroad-insert-' + (i + 1), name: q.model.name + ' ' + (i + 1), role: 'offroad', solid: insertSolid(work, at, q, meshOf(p), 0).solid })));
  }
  const o = offroadSettings(p), site = offroadSite(p), top = offroadTop(p, site), [from, to] = offroadSpan(p, site.length), middle = (from + to) / 2, near: OffroadSite = { ...site, length: to - from };
  const lines = o.offroadType === 'twin' ? logLines(p, near, top) : null, side = standsOnSide(p, site);
  const ground = offroadGround(p, site, undefined, Boolean(lines)), step = meshOf(p), places = padPlaces(p, site, p.segments, step);
  if (!places.length) throw Error('There is no room for an off-road surface beside the slots. Use a wider road or less room beside the braid.');
  return made(wasm, (work) => {
    const logs = lines ? logSolids(work, o, near, lines, 0, step) : [], seats = logs.map((q) => work.own(q.seat.translate([middle, 0, 0])));
    const pads = places.map((x, i): OffroadPart => {
      const sheet = sheetSolid(work, { site, ...x, step, low: 0, top: (s, v) => ground(s, v)[0] });
      const part: OffroadPart = { id: 'offroad-pad-' + (i + 1), name: 'Loose surface ' + (i + 1), role: 'offroad', solid: seats.length ? work.cut(sheet, seats) : sheet };
      return side ? onLongSide(part, x.edges[0][0] < min(...site.lanes(0)) ? -1 : 1) : part;
    });
    return [...pads, ...logs.map(({ log }, i): OffroadPart => {
      const part: OffroadPart = { id: 'offroad-log-' + (i + 1), name: 'Log ' + (i + 1), role: 'offroad', solid: work.own(log.translate([middle, 0, 0])) };
      return o.offroadPrint === 'side' && !site.radius ? onEnd(part) : part;
    })];
  });
}

export interface TestStripOptions {
  /** How many heights, and the length of the whole strip, mm. */
  steps?: number;
  length?: number;
}
/** The heights a test strip shows: even steps from 1 mm up to the height of the surface. */
export function testStripHeights(p: Partial<OffroadSettings>, steps = 5) {
  const top = offroadSettings(p).offroadHeight, n = max(1, min(steps, floor((top - 1) / 0.2 + 1e-9) + 1));
  return Array.from({ length: n }, (_, i) => (n === 1 ? top : round((1 + ((top - 1) * i) / (n - 1)) * 10) / 10));
}
const TAB = Object.freeze({ width: 13, thick: 1.2, text: 6 });
/**
 * A test strip: two flat strips to tape down left and right of one slot, with
 * the chosen surface at rising heights and the height in mm beside each. With
 * it a small block with three pin holes, each with its own fit, and pins to
 * try. Underside at 0. The caller owns the solids.
 */
export function buildOffroadTestStrip(wasm: Wasm, track: Omit<OtherTrack, 'segments'>, { steps = 5, length = 200 }: TestStripOptions = {}): OffroadPart[] {
  if (isMix(track)) throw Error('A test strip is for one surface. Set the height and print a single obstacle first.');
  if (!hasPads(track)) throw Error('Choose a loose off-road surface first. A hill cannot be tried on a test strip.');
  if (!Number.isInteger(steps) || steps < 1 || steps > 12) throw Error('The number of heights must be between 1 and 12.');
  if (!Number.isFinite(length) || length < steps * 25 || length > 1000) throw Error(`A strip with ${steps} heights must be between ${steps * 25} and 1000 mm long.`);
  validateOffroad({ ...track, kind: 'straight' });
  const o = offroadSettings(track), heights = testStripHeights(o, steps), each = length / heights.length, flat = 3;
  // Wide enough for a wheel, and no wider than half way to the next lane.
  const plain = offroadSite({ ...track, kind: 'straight' }), clear = plain.gutter + o.offroadFree;
  const half = clear + max(14, min(30, o.offroadTrack / 2 + 10 - clear)), site: OffroadSite = { length: each, half, radius: 0, lanes: () => [0], gutter: plain.gutter };
  const bump: OffroadSettings = {
    ...o, offroadRun: 'piece', offroadWidth: 'road', offroadLanes: 'all', offroadWheels: 'both', offroadBanks: 'none', offroadRim: 'wall', offroadBend: 0,
    offroadStart: 'out', offroadEnd: 'out', offroadOut: min(o.offroadOut, each / 4),
    offroadCount: o.offroadType === 'logs' ? max(1, min(o.offroadCount, floor((each - 2 * flat - o.offroadSize) / max(o.offroadSpacing, o.offroadSize)) + 1)) : o.offroadCount,
  };
  const grounds: Ground[] = heights.map((h) => offroadGround(bump, site, h)), n = heights.length;
  const whole: OffroadSite = { ...site, length };
  // Every height starts and ends on the same thin sheet, so the car settles in between.
  const top = (s: number, v: number) => {
    const i = max(0, min(n - 1, floor((s + length / 2) / each))), at = s + length / 2 - (i + 0.5) * each, edge = ease((each / 2 - abs(at)) / flat);
    return OFFROAD_SKIN + max(0, grounds[i](at, v)[0] - OFFROAD_SKIN) * edge;
  };
  const step = max(0.5, meshOf(track)), count = round(length / step), stations = Array.from({ length: count + 1 }, (_, i) => -length / 2 + (length * i) / count);
  return made(wasm, (work) => {
    const own = <T extends { delete(): void }>(x: T) => work.own(x);
    const strips = offroadStrips(bump, site).map(({ from, to }): OffroadPart => {
      const left = from > 0, edge = left ? to : from, out = left ? 1 : -1;
      const sheet = sheetSolid(work, { site: whole, s: stations, edges: stations.map((): Vec2 => [from, to]), step, low: 0, top });
      // The numbers stand on a flat rim beside the wheels.
      const rim = own(wasm.Manifold.cube([length, TAB.width + 1, TAB.thick]).translate([-length / 2, left ? edge - 1 : edge - TAB.width, 0]));
      const numbers = heights.map((h, i) => raisedText(wasm, own, String(h), TAB.text, [-length / 2 + (i + 0.5) * each, edge + out * (TAB.width / 2 + 0.5)], TAB.thick - 0.01, TAB.thick + 0.6));
      return { id: 'offroad-test-' + (left ? 'left' : 'right'), name: 'Test strip ' + (left ? 'left' : 'right'), role: 'offroad', solid: work.union([sheet, rim, ...numbers]) };
    });
    // The pin block: the fit as set, a tighter and a looser one.
    const d = o.offroadPin, fits = [-0.1, 0, 0.1].map((x) => round((max(0.1, o.offroadPinFit) + x) * 100) / 100), pitch = max(14, d + 8, ...fits.map((f) => textWidth(String(f), 4) + 3)), deep = 6;
    const block = own(wasm.Manifold.cube([3 * pitch, d + 14, deep + 1.5]).translate([-1.5 * pitch, 0, 0]));
    const away = half + TAB.width + 10, holes = fits.map((f, i) => own(holeTool(work, holeRadius({ offroadPin: d, offroadPinFit: f }), deep).translate([(i - 1) * pitch, 4 + d / 2, deep + 1.5])));
    const names = fits.map((f, i) => raisedText(wasm, own, String(f), 4, [(i - 1) * pitch, d + 9.5], deep + 1.49, deep + 2.1));
    const pin = pinSolid(work, o, o.offroadPinLength);
    return [
      ...strips,
      { id: 'offroad-test-pins', name: 'Test block for the pins', role: 'offroad', solid: own(work.cut(work.union([block, ...names]), holes).translate([0, away, 0])) },
      { id: 'offroad-pin', name: 'Loose pin', role: 'offroad', solid: own(pin.translate([1.5 * pitch + 4, away + d, 0])), quantity: 3 },
    ];
  });
}
