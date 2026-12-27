// Loudspeakers and small floodlights for any building, extras (extras.ts): along
// a wall, on posts that stand on the table before it, or on the corners of a flat
// roof. A horn prints on its mouth, a box and a floodlight on their backs; each is
// one part. A lamp is a shape in two colours, nothing in it lights up.
import { num, onWallPick, pick, real, type Field } from './extra-fields.ts';
import { rect, thick } from './plain-shapes.ts';
import type { PlainPart } from './plain-kind.ts';
import { SIGN_COLOURS, inColour, lay } from './signs-face.ts';
import { onWall } from './signs-place.ts';
import { detailScale } from './thickness.ts';
import { GAP, OUT, mm, type OnWall, type Side, type Tools, type WallItem, type WallPlace, type WallPlan } from './wall-room.ts';
import type { Manifold, Ring, Vec3 } from '../types.ts';

export const SPEAKERS: [string, string][] = [['horn', 'Horn loudspeakers'], ['box', 'Box loudspeakers'], ['flood', 'Floodlights']];
const DARK = 'black';
const speakerFields = (of: string): Field[] => [pick('kind', 'What they are', of, ...SPEAKERS), num('size', 'Width of each', 12, 6, 40), pick('tilt', 'They look', '12', ['0', 'Straight ahead'], ['12', 'A little down'], ['22', 'Further down']), pick('paint', 'Colour', DARK, ['grey', 'Grey'], ...SIGN_COLOURS.filter(([id]) => id !== 'grey'))];
export interface Device { kind: string; size: number; tilt: string; paint: string }

/** How wide, high and deep each is, as shares of its width. */
const SHARE: Readonly<Record<string, Vec3>> = { horn: [1, 0.72, 0.95], box: [1, 1.45, 0.62], flood: [1, 0.72, 0.62] };
/** From its middle: up and down, and out from what it is fixed to, tilted. */
export const deviceBox = (d: Device) => { const [, h, l] = SHARE[d.kind], a = (Number(d.tilt) * Math.PI) / 180, S = d.size; return { up: S * ((h / 2) * Math.cos(a) + 0.12), down: S * ((h / 2) * Math.cos(a) + l * Math.sin(a) + 0.12), out: S * (l * Math.cos(a) + (h / 2) * Math.sin(a)) + 0.6 }; };
/** The way up on the plate: a horn stands on its mouth, the others lie on their backs, which against a wall are level with it. */
export const devicePose = (d: Device, roof: boolean): Vec3 => { const a = (Number(d.tilt) * Math.PI) / 180; return d.kind === 'horn' ? (a ? [0, Math.cos(a), Math.sin(a)] : [0, 1, 0]) : roof && a ? [0, -Math.cos(a), -Math.sin(a)] : OUT; };

const corners = (w: number, h: number, y: number): Vec3[] => [[-w / 2, y, -h / 2], [w / 2, y, -h / 2], [w / 2, y, h / 2], [-w / 2, y, h / 2]];
/** One of them, round its own axis, looking along -y: against a wall at y = 0, or on a foot on a roof at z = 0. */
export function deviceSolid(T: Tools, d: Device, roof: boolean): Manifold {
  const { own } = T, S = d.size, [w, h, l] = SHARE[d.kind].map((v) => v * S), a = Number(d.tilt), hull = (...p: Vec3[]) => own(T.wasm.Manifold.hull(p)), paint = (m: Manifold) => inColour(T, m, d.paint), wall = Math.max(0.9, 0.07 * S), far = 0.5 * S;
  const lens = (colour: string, m: Manifold) => inColour(T, m, colour === d.paint ? (colour === 'cream' ? 'white' : 'black') : colour), turn = (m: Manifold) => (a ? own(m.rotate([a, 0, 0])) : m), foot = -(h / 2) - 0.2 * S;
  let solid: Manifold;
  if (d.kind === 'horn') {
    // A flaring mouth, a throat, and the drum of the driver behind it, a little wider where it is fixed.
    const neck = Math.max(0.17 * S, 1.1), throat = neck > 0.17 * S ? Math.max(0.26 * S, 2 * neck) : 0.26 * S, y1 = -l, ym = -0.4 * S, shell = hull(...corners(w, h, y1), ...corners(w, h, y1 + 0.08 * S), ...corners(throat, throat, ym)), drum = (r0: number, r1: number, y0: number, yb: number) => own(own(T.wasm.Manifold.cylinder(y0 - yb, r0, r1, 28).rotate([90, 0, 0])).translate([0, y0, 0]));
    const bell = hull(...corners(w - 2 * wall, h - 2 * wall, y1 - 0.01), ...corners(0.3, 0.3, ym - 0.02 * S)), rib = hull(...corners(w * 0.96, h * 0.96, y1 + 0.1 * S), ...corners(0.7 * w, 0.7 * h, y1 + 0.3 * S));
    const body = [shell, rib, drum(neck, neck, -0.16 * S, ym - 0.1 * S), roof ? drum(0.25 * S, 0.165 * S, 0, -0.22 * S) : drum(0.3 * S + far * 0.3, neck, far, -0.2 * S)];
    // On a roof it stands on a block that begins level with its mouth.
    if (roof) body.push(T.box(-0.2 * S, y1, foot - S, 0.2 * S, y1 + 0.62 * S, -h * 0.22));
    solid = paint(T.minus(T.union(...body), bell));
  } else if (d.kind === 'box') {
    const e = 0.05 * S, y1 = -l, shell = hull(...corners(w, h, roof ? 0 : far), ...corners(w, h, y1 + e), ...corners(w - 2 * e, h - 2 * e, y1)), body = [shell];
    if (roof) body.push(T.box(-0.32 * S, -0.5 * S, foot - S, 0.32 * S, 0, 0));
    // A frame, a cloth in it and the rings of a large and a small loudspeaker.
    const sunk = 0.5, face = rect(-w / 2 + e + wall, -h / 2 + e + wall, w / 2 - e - wall, h / 2 - e - wall), dish = (x: number, z: number, r: number) => own(own(T.wasm.CrossSection.circle(r, 32)).translate([x, z])), big = 0.31 * S, small = 0.15 * S, zb = -0.24 * S, zs = 0.34 * S;
    const room = lay(T, face, y1, -sunk, 1), ring = (z: number, r: number) => { const t = Math.max(0.8, 0.05 * S), o = dish(0, z, r); return r - t > 0.5 ? own(o.subtract(dish(0, z, r - t))) : o; };
    solid = T.union(paint(T.minus(T.union(...body), room)), lens('grey', T.union(lay(T, ring(zb, big), y1, -sunk - 0.05, 0), lay(T, dish(0, zb, big * 0.36), y1, -sunk - 0.05, 0), lay(T, ring(zs, small), y1, -sunk - 0.05, 0))));
  } else {
    // A shallow bowl from its bracket to a frame, the lamp in it, and a lid over it.
    const y1 = -l, ys = -0.36 * S, body = [hull(...corners(0.46 * w, 0.4 * h, 0), ...corners(w, h, ys), ...corners(w, h, y1)), T.box(-w / 2, y1 - 0.16 * S, h / 2 - wall, w / 2, ys, h / 2)];
    body.push(roof ? T.box(-0.2 * S, -0.34 * S, foot - S, 0.2 * S, 0, 0) : T.box(-0.23 * w, -0.05 * S, -0.2 * h, 0.23 * w, far, 0.2 * h));
    const sunk = 0.6, inner = rect(-w / 2 + wall, -h / 2 + wall, w / 2 - wall, h / 2 - wall), room = lay(T, inner, y1, -sunk, 0.01), bar = Math.max(0.8, 0.05 * S);
    solid = T.union(paint(T.minus(T.union(...body), room)), lens('cream', lay(T, own(T.poly(inner).offset(0.05, 'Miter', 4)), y1, -sunk - 0.1, -sunk + 0.2)), ...(w - 2 * wall > 5 * bar ? [paint(lay(T, rect(-bar / 2, -h / 2 + wall - 0.05, bar / 2, h / 2 - wall + 0.05), y1, -sunk, 0))] : []));
  }
  solid = turn(solid);
  if (!roof) return own(solid.trimByPlane([0, -1, 0], 0));
  const z = foot * Math.cos((a * Math.PI) / 180) - (d.kind === 'horn' ? l * 0.65 * Math.sin((a * Math.PI) / 180) : 0);
  const cut = own(solid.trimByPlane([0, 0, 1], z)), q = cut.boundingBox();
  return own(cut.translate([0, -(q.min[1] + q.max[1]) / 2, -z]));
}
/** Half of what one takes on a roof, any way round, and how high it is. */
export const roofReach = (d: Device) => d.size * 0.74 + 0.4;

export const SPEAKER_FIELDS: readonly Field[] = [
  onWallPick('front'), pick('place', 'Fixed to', 'wall', ['wall', 'The wall'], ['post', 'Posts on the table']), ...speakerFields('horn'), num('at', 'Middle of the row from the left end', 60, 0, 1500), num('foot', 'Their middle above the table', 80, 6, 700),
  real('count', 'How many', 2, 1, 12, true), num('spacing', 'From one to the next', 40, 8, 400), pick('heads', 'On each post', '2', ['1', 'One'], ['2', 'Two'], ['3', 'Three'], ['4', 'Four']), num('gap', 'Posts away from the wall', 30, 4, 300),
];
export interface SpeakerSettings extends Device { wall: Side; place: string; at: number; foot: number; count: number; spacing: number; heads: string; gap: number }
export const idleSpeakers = (e: { [key: string]: unknown }) => [...(Number(e.count) > 1 ? [] : ['spacing']), ...(e.place === 'post' ? [] : ['heads', 'gap'])];
export const speakersOnTable = (e: { [key: string]: unknown }) => e.place === 'post';
const WORD: Readonly<Record<string, string>> = { horn: 'loudspeaker', box: 'loudspeaker', flood: 'floodlight' };
const half = (v: number) => Math.floor(v * 10) / 10;

export function speakersPlan(e: SpeakerSettings, P: WallPlace, name = 'Row of loudspeakers or lights'): WallPlan {
  const k = detailScale(), n = e.count, S = e.size, D = deviceBox(e), pose = devicePose(e, false), long = (n - 1) * e.spacing, xs = Array.from({ length: n }, (_, i) => i * e.spacing - long / 2), items: WallItem[] = [], word = WORD[e.kind];
  const device = (x: number, y: number, z: number) => (T: Tools) => T.own(deviceSolid(T, e, false).translate([x, y, z]));
  if (e.place !== 'post') {
    if (n > 1 && e.spacing < S + 0.6) throw Error(name + ' has them overlap: put them at least ' + mm(Math.ceil((S + 0.6) * 10) / 10) + ' mm from one to the next.');
    const boxes = xs.map((x): OnWall => [e.at + x - S / 2, e.foot - D.down, e.at + x + S / 2, e.foot + D.up]);
    boxes.forEach((q, i) => { onWall(name + (n > 1 ? ', number ' + (i + 1) : ''), P, e.wall, e.at + xs[i], S, q[1], q[3], D.out + GAP, 0.4 * k); });
    // Whatever stands out on the wall, its back is made level in front of it.
    xs.forEach((x, i) => items.push({ key: 'speaker-' + (i + 1), name: ', ' + word + (n > 1 ? ' ' + (i + 1) : ''), role: 'wall', up: pose, apart: [0, -22, 0], clear: 'y', make: device(x, -GAP, e.foot) }));
    return { items, from: e.at - long / 2 - S / 2 - 0.2, to: e.at + long / 2 + S / 2 + 0.2, deep: D.out + GAP + 0.2, mirrored: false, at: e.at, on: boxes };
  }
  // Posts with an arm across the top, a sheet each that prints flat, in a slot of a round foot.
  const m = Number(e.heads), t = thick(3, 2), w = thick(4, 2.4), pitch = S * 1.16 + 0.4, arm = Math.max(w, S * 0.5), wide = Math.max(w * 2, (m - 1) * pitch + S * 0.72), r = Math.max(7 * k, 5, S * 0.42), fh = thick(3.4, 2.4), top = e.foot + arm / 2, reach = Math.max(r, wide / 2, ((m - 1) * pitch + S) / 2), out = P.out(e.wall, true), y = -(out + e.gap + t);
  if (n > 1 && e.spacing < 2 * reach + 1) throw Error(name + ' has its posts too close together: at least ' + mm(Math.ceil((2 * reach + 1) * 10) / 10) + ' mm from one to the next.');
  if (e.gap < r - t / 2 + 0.4) throw Error(name + ' has its posts too close to the building: at least ' + mm(Math.ceil((r - t / 2 + 0.4) * 10) / 10) + ' mm away from it.');
  if (e.foot - D.down < fh + 4 * k) throw Error(name + ' would touch the table: put them at least ' + mm(Math.ceil((D.down + fh + 4 * k) * 10) / 10) + ' mm above it.');
  if (top > 190) throw Error(name + ' has posts too high to print in one piece: at most ' + mm(half(190 - arm / 2)) + ' mm.');
  if (wide > 190) throw Error(name + ' has too much on each post for the plate: make them smaller, or put fewer on it.');
  const doors = P.holes(e.wall, 0).filter((q) => q[1] < P.levels[0].floor + 0.2);
  xs.forEach((x, i) => {
    if (e.gap < 34 * k && doors.some((q) => q[0] < e.at + x + r && q[2] > e.at + x - r)) throw Error(name + ' would have a post in front of a door: move them, or put them further from the wall.');
    const which = n > 1 ? ' ' + (i + 1) : '';
    items.push({
      key: 'foot-' + (i + 1), name: ', foot' + which, role: 'frame', up: [0, 0, 1], apart: [0, -20, -10],
      make: (T) => { const drum = T.own(T.wasm.Manifold.hull([...ring(r, 0), ...ring(r, fh - 0.8 * k), ...ring(r - 0.8 * k, fh)])); return T.own(T.minus(inColour(T, drum, 'grey'), T.box(-w / 2 - 0.1, -t / 2 - 0.1, thick(1, 0.8), w / 2 + 0.1, t / 2 + 0.1, 99)).translate([x, y + t / 2, 0])); },
    }, {
      key: 'post-' + (i + 1), name: ', post' + which, role: 'wall', up: OUT, apart: [0, -20, 0],
      make: (T) => { const c = Math.min((wide - w) / 2, 0.14 * top, 9 * k), sheet: Ring[] = [rect(-w / 2, thick(1, 0.8) + 0.1, w / 2, top - 0.1), rect(-wide / 2, top - arm, wide / 2, top), [[-w / 2 - c, top - arm + 0.1], [-w / 2 + 0.1, top - arm - c], [w / 2 - 0.1, top - arm - c], [w / 2 + c, top - arm + 0.1]]]; return inColour(T, T.own(T.union(...sheet.map((q) => lay(T, q, 0, 0, t))).translate([x, y + t, 0])), e.paint === DARK ? 'grey' : e.paint); },
    });
    for (let j = 0; j < m; j++) items.push({ key: 'speaker-' + (i + 1) + '-' + (j + 1), name: ', ' + word + ' ' + (i * m + j + 1), role: 'wall', up: pose, apart: [0, -34, 0], make: device(x + (j - (m - 1) / 2) * pitch, y - 0.1, e.foot) });
  });
  return { items, from: e.at - long / 2 - reach - 0.2, to: e.at + long / 2 + reach + 0.2, deep: -y + D.out + 0.4, mirrored: false, at: e.at };
}
const ring = (r: number, z: number): Vec3[] => Array.from({ length: 48 }, (_, i): Vec3 => [r * Math.cos((i * Math.PI) / 24), r * Math.sin((i * Math.PI) / 24), z]);

export const CORNER_SETS: [string, string][] = [['all', 'All four corners'], ['front', 'The two at the front'], ['back', 'The two at the back'], ['left', 'The two at the left'], ['right', 'The two at the right'], ['frontleft', 'Front left only'], ['frontright', 'Front right only'], ['backleft', 'Back left only'], ['backright', 'Back right only']];
export const ROOF_SPEAKER_FIELDS: readonly Field[] = [...speakerFields('horn'), pick('corners', 'On', 'front', ...CORNER_SETS), pick('look', 'Turned', 'out', ['out', 'Outwards at the corner'], ['front', 'To the front or the back'], ['side', 'To the sides']), num('inset', 'In from the edges', 5, 1, 200)];
export interface RoofSpeakerSettings extends Device { corners: string; look: string; inset: number }
/** Those on the corners of a flat roof: where each stands, its angle, and its part. */
export function roofSpeakersPlan(e: RoofSpeakerSettings, P: WallPlace, name = 'Loudspeaker or light on a roof') {
  if (!P.flat || P.open) throw Error(name + ' stands on a flat roof: choose one, or put it on a wall.');
  const top = P.levels.at(-1)!, k = detailScale(), R = roofReach(e), i = e.inset + (P.rail ? 5 * k : 0) + R, W = top.width, D = top.depth;
  const at = (['frontleft', 'frontright', 'backleft', 'backright'] as const).filter((q) => e.corners === 'all' || q.includes(e.corners)).map((q) => { const l = q.endsWith('left'), f = q.startsWith('front'); return { x: l ? i : W - i, y: f ? i : D - i, turn: e.look === 'out' ? (f ? (l ? -45 : 45) : l ? -135 : 135) : e.look === 'front' ? (f ? 0 : 180) : l ? -90 : 90, name: (f ? 'front' : 'back') + ' ' + (l ? 'left' : 'right') }; });
  if (i > W - R || i > D - R || at.some((p, j) => at.some((q, n) => n > j && Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) < 2 * R + 0.4))) throw Error(name + ' has no room beside each other on this roof: make them smaller, or put them on fewer corners.');
  const pose = devicePose(e, true), items = (): PlainPart[] => at.map((p, j): PlainPart => {
    const a = (p.turn * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), near = (v: number) => (Math.abs(v) < 1e-9 ? 0 : v);
    return { id: 'speaker-' + (j + 1), name: WORD[e.kind] + ', ' + p.name, role: 'wall', pose: [near(pose[0] * c - pose[1] * s), near(pose[0] * s + pose[1] * c), pose[2]], apart: [0, 0, 40], make: (T) => T.own(T.own(deviceSolid(T, e, true).rotate([0, 0, p.turn])).translate([top.ox + p.x, top.oy + p.y, top.eave + P.roof + 0.05])) };
  });
  return { boxes: at.map((p) => [p.x - R, p.y - R, p.x + R, p.y + R]), items };
}
