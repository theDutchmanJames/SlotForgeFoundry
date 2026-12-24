// A flag waver's post: a block of steps rising from the back to a landing
// at the front, where the flag waver stands, a cheek up each side with a
// handrail following the steps, and at the front a rail with a board on it.
// The block prints on its side, its profile on the plate; the cheeks and the
// front print flat. Or built open, of steel: a folded flight between two
// braced side frames, the landing under a tin roof. x across, y from the front (the track at negative y) to
// the back, z up.

import { LETTERING, checkText, fitHeight, letterDepth, raisedText } from './lettering.ts';
import { kitShapes } from './kit-shapes.ts';
import { barRing } from './lattice.ts';
import type { KitLayout, KitPart, Rect } from './container-crane.ts';
import type { CrossSection, Deletable, Own, Vec2, Vec3, Wasm } from '../types.ts';
import { kindThickness, LEAST, thicknessTable } from './thickness.ts';
import { limitsAt } from './model-scale.ts';

/** A flag waver's post's settings, checked. */
export interface FlagPost {
  kind: 'flagpost';
  width: number;
  height: number;
  steps: number;
  tread: number;
  landing: number;
  railHeight: number;
  board: boolean;
  boardHeight: number;
  text: string;
  textCut: boolean;
  /** 'block': steps and cheeks, solid; 'frame': an open flight between braced frames. */
  build: string;
  /** An open post's roof over its landing. */
  roof: boolean;
}

export const FLAG_POST_DEFAULTS = Object.freeze({
  kind: 'flagpost',
  width: 40, // across, between the cheeks
  height: 30, // the landing above the table
  steps: 5, // up to the landing, the landing the last
  tread: 9,
  landing: 16, // front to back
  railHeight: 18, // the handrails above the steps and the landing
  board: true, // a board on the front rail
  boardHeight: 9,
  text: '', // lettered on the board: the post's number
  textCut: false, // its letters cut into the board, not raised
  build: 'block',
  roof: false,
});
export const FLAG_POST_LIMITS = limitsAt({
  width: [LEAST, 80],
  height: [LEAST, 60],
  steps: [2, 12],
  tread: [LEAST, 14],
  landing: [LEAST, 40],
  railHeight: [LEAST, 30],
  boardHeight: [LEAST, 20],
});
export const FLAG_POST = thicknessTable({
  cheek: 2.5, // the side cheeks and the front, thick
  post: 3, // a handrail's posts and the rail itself, square
  band: 4, // the cheek above the nose of each step
  glue: 6, // the front's band down the front of the landing
  open: { plate: 2.6, string: 6, brace: 1.8, bar: 1.4, gap: 6, room: 52, fall: 4, tin: 1.8, rib: [1.6, 0.8, 5], over: [5, 7] }, // built open: its folded steps thick, the string beside them, braces, bars and how far apart; the roof over the landing, how far it falls to the back, thick, its ribs (wide, high, apart), its overhang at the sides and in front
}, { cheek: 'wall', post: 'rail' });
kindThickness('flagpost', { wall: 2.5, rail: 3 });
const LABELS = { width: 'Width', height: 'Height', steps: 'Steps', tread: 'Tread', landing: 'Landing', railHeight: 'Handrail height', boardHeight: 'Board height' };

/** How high the text on the board is lettered: 1 mm clear of its edges. */
export const flagTextHeight = (f: FlagPost) => fitHeight(f.text, f.width - 2 * FLAG_POST.post - 2, f.boardHeight - 2);

/** The flag post as kept: known settings only, each checked. */
// any: the post's saved settings, checked here
export function validateFlagPost(input: any): FlagPost {
  const f = { ...FLAG_POST_DEFAULTS, ...(input && typeof input === 'object' ? input : {}) };
  for (const key of Object.keys(f)) if (!Object.hasOwn(FLAG_POST_DEFAULTS, key)) throw Error("The flag waver's post has an unknown setting: " + key + '.');
  for (const [key, [min, max]] of Object.entries(FLAG_POST_LIMITS))
    if (!Number.isFinite(f[key]) || f[key] < min || f[key] > max) throw Error(LABELS[key as keyof typeof LABELS] + ' must be between ' + min + ' and ' + max + (key === 'steps' ? '' : ' mm') + '.');
  if (!Number.isInteger(f.steps)) throw Error('Steps are a whole number.');
  if (typeof f.board !== 'boolean') throw Error('Choose whether the front rail has a board.');
  if (f.height / f.steps > 12) throw Error('Steps of ' + Math.round((f.height / f.steps) * 10) / 10 + ' mm are too high: at most 12 mm, so at least ' + Math.ceil(f.height / 12) + ' steps.');
  if (f.board && f.boardHeight > f.railHeight - FLAG_POST.post - 3) throw Error('The board must leave room under the rail: at most ' + (f.railHeight - FLAG_POST.post - 3) + ' mm high.');
  f.text = checkText(f.text, 'The board text');
  if (!['block', 'frame'].includes(f.build)) throw Error('Choose a solid or an open flag waver\u2019s post.');
  if (typeof f.roof !== 'boolean') throw Error('Choose whether the landing has a roof.');
  if (typeof f.textCut !== 'boolean') throw Error('Choose raised or cut letters for the board.');
  if (f.text && !f.board) throw Error('Text goes on the board: give the front rail its board.');
  if (f.text && flagTextHeight(f) < LETTERING.height[0]) throw Error('The board is too small for “' + f.text + '”: make it wider or higher, or the text shorter.');
  return f;
}

/** Whether it has its roof: an open post. */
export const hasRoof = (f: FlagPost) => f.roof && f.build === 'frame';
/** How deep it is: the landing and the steps below it. */
export const flagDepth = (f: FlagPost) => f.landing + (f.steps - 1) * f.tread;
/** Its outline on the table, [x0, y0, x1, y1]: the cheeks beside it, the front before it. */
export function flagFootprint(f: FlagPost): Rect {
  const c = FLAG_POST.cheek;
  if (hasRoof(f)) {
    const [sx, sy] = FLAG_POST.open.over;
    return [-c - sx, -c - sy, f.width + c + sx, Math.max(flagDepth(f), f.landing + sy)];
  }
  return [-c, -c, f.width + c, flagDepth(f)];
}

/** The parts of a flag post, without geometry. */
// any: as validateFlagPost()
export function flagPostLayout(input: any): KitLayout<FlagPost> {
  const f = validateFlagPost(input);
  const parts = [
    { id: 'steps', name: 'Steps', role: 'wall' },
    { id: 'cheek-left', name: 'Cheek, left', role: 'frame' },
    { id: 'cheek-right', name: 'Cheek, right', role: 'frame' },
    { id: 'front', name: f.board ? 'Front rail and board' : 'Front rail', role: 'frame' },
    ...(hasRoof(f) ? [{ id: 'roof', name: 'Roof', role: 'roof' }] : []),
  ];
  return { building: f, parts };
}

// The top of the steps in (y, z): the landing at the front, each step down towards the back.
function stepOutline(f: FlagPost) {
  const D = flagDepth(f),
    rise = f.height / f.steps;
  const pts: Vec2[] = [[0, 0], [0, f.height], [f.landing, f.height]];
  for (let k = 1; k < f.steps; k++) {
    const y = f.landing + (k - 1) * f.tread,
      z = f.height - k * rise;
    pts.push([y, z], [y + f.tread, z]);
  }
  pts.push([D, 0]);
  return pts;
}

/** The flag post, built. */
// any: as validateFlagPost()
export function buildFlagPost(wasm: Wasm, input: any): KitPart[] {
  const f = validateFlagPost(input);
  const temp: Deletable[] = [];
  const own: Own = (s) => (temp.push(s), s);
  const { box, poly, sweep } = kitShapes(wasm, own);
  const { cheek: c, post: P, band, glue } = FLAG_POST;
  const W = f.width,
    D = flagDepth(f),
    H = f.height,
    R = f.railHeight,
    rise = H / f.steps;
  const parts: KitPart[] = [];
  // Built open: the steps one folded plate; a frame each side with the
  // string, its posts braced under the landing, a handrail over balusters;
  // the front rail of bars, its board; a tin roof on the posts.
  function openPost(): KitPart[] {
    const Q = FLAG_POST.open;
    const block = poly(stepOutline(f));
    const folded = own(block.subtract(own(block.translate([-Q.plate, -Q.plate]))));
    const out: KitPart[] = [{ id: 'steps', name: 'Steps', role: 'wall', solid: sweep(folded, [0, 1, 0], [0, 0, 1], [0, 0, 0], [1, 0, 0], 0, W), outward: [-1, 0, 0], apart: [0, 0, 0] }];
    const y1 = f.landing,
      foot = D,
      slope = rise / f.tread;
    // The line of the noses: level over the landing, then down with the steps to one step up at the foot.
    const line = (y: number) => (y <= y1 ? H : H - (y - y1) * slope);
    const Y0 = -c,
      bar = (a: Vec2, b: Vec2, wide: number) => poly(barRing(a, b, wide));
    const top = f.roof ? H + Q.room : H + R;
    const fallAt = (y: number) => top - (f.roof ? (Q.fall * (y - Y0)) / (y1 - Y0) : 0);
    const inside = poly([[Y0, 0], [foot, 0], [foot, line(foot) + R], [y1, H + R + 0.01], [y1, fallAt(y1)], [Y0, fallAt(Y0)]]);
    const shapes: CrossSection[] = [
      // The string beside the steps and the landing, a sill along the table.
      poly([[Y0, H - Q.string], [y1, H - Q.string], [foot, Math.max(0, line(foot) - Q.string)], [foot, line(foot) + 1], [y1, H + 1], [Y0, H + 1]]),
      poly([[Y0, 0], [foot, 0], [foot, P], [Y0, P]]),
      // Posts: in front, behind the landing, at the foot.
      poly([[Y0, 0], [Y0 + P, 0], [Y0 + P, fallAt(Y0) + 1], [Y0, fallAt(Y0) + 1]]),
      poly([[y1 - P, 0], [y1, 0], [y1, fallAt(y1) + 1], [y1 - P, fallAt(y1) + 1]]),
      poly([[foot - P, 0], [foot, 0], [foot, line(foot) + R], [foot - P, line(foot) + R]]),
    ];
    // The handrail and one half way, over the landing and down the steps.
    for (const [h, w] of [[R - P / 2, P], [R * 0.52, Q.brace]]) shapes.push(bar([Y0, H + h], [y1, H + h], w), bar([y1 - 0.5, H + h + 0.5 * slope], [foot + 1, line(foot + 1) + h], w));
    // Balusters down the steps, one to each.
    for (let k = 1; k < f.steps - 1; k++) {
      const y = y1 + k * f.tread - f.tread / 2;
      if (y < foot - P - 2) shapes.push(bar([y, line(y)], [y, line(y) + R - P / 2], Q.bar));
    }
    // Under the landing an X; under the steps a strut from the foot of the post up to the string.
    const low = P / 2,
      high = H - Q.string + 1;
    if (high - low > 8) {
      shapes.push(bar([Y0 + P / 2, low], [y1 - P / 2, high], Q.brace), bar([Y0 + P / 2, high], [y1 - P / 2, low], Q.brace));
      const y = y1 + (foot - y1) * 0.42,
        z = line(y) - Q.string + 1;
      if (z > 6) shapes.push(bar([y1 - P / 2, low], [y, z], Q.brace), bar([y, 0], [y, z], Q.brace));
    }
    if (f.roof) shapes.push(bar([Y0, fallAt(Y0) - P / 2], [y1, fallAt(y1) - P / 2], P));
    const profile = own(own(wasm.CrossSection.union(shapes)).intersect(inside));
    for (const [side, x0, x1, way] of [['left', -c, 0, [-1, 0, 0]], ['right', W, W + c, [1, 0, 0]]] as [string, number, number, Vec3][])
      out.push({ id: 'cheek-' + side, name: 'Cheek, ' + side, role: 'frame', solid: sweep(profile, [0, 1, 0], [0, 0, 1], [0, 0, 0], [1, 0, 0], x0, x1), outward: way, apart: [way[0] * 10, 0, 0] });
    // The front: a band down the landing, posts, bars, the rail and its board.
    const rect = (x0: number, z0: number, x1: number, z1: number) => poly([[x0, z0], [x1, z0], [x1, z1], [x0, z1]]);
    const face = [rect(0, H - glue, W, H + 1), rect(0, H, P, H + R), rect(W - P, H, W, H + R), rect(0, H + R - P, W, H + R)];
    const n = Math.max(2, Math.round((W - P) / Q.gap));
    for (let k = 1; k < n; k++) face.push(rect(P / 2 + (k * (W - P)) / n - Q.bar / 2, H, P / 2 + (k * (W - P)) / n + Q.bar / 2, H + R - 1));
    if (f.board) face.push(rect(P - 0.01, H + R - P - f.boardHeight, W - P + 0.01, H + R - P + 0.01));
    let front = sweep(own(wasm.CrossSection.union(face)), [1, 0, 0], [0, 0, 1], [0, -c, 0], [0, 1, 0], 0, c);
    if (f.text) {
      const letters = own(raisedText(wasm, own, f.text, flagTextHeight(f), [0, 0], ...letterDepth(f.textCut)).transform([1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, W / 2, -c, H + R - P - f.boardHeight / 2, 1]));
      front = own(f.textCut ? front.subtract(letters) : front.add(letters));
    }
    out.push({ id: 'front', name: f.board ? 'Front rail and board' : 'Front rail', role: 'frame', solid: front, outward: [0, -1, 0], apart: [0, -10, 0] });
    if (f.roof) {
      // A sheet of tin on the frames' top rails, its ribs down the fall; it prints on its underside.
      const [sx, sy] = Q.over,
        [rw, rh, gap] = Q.rib;
      const long = y1 + 2 * sy + c,
        wide = W + 2 * c + 2 * sx,
        tilt = (Math.atan2(Q.fall, y1 - Y0) * 180) / Math.PI;
      const m = Math.round(wide / gap);
      const sheet = [box(0, 0, 0, wide, long, Q.tin), ...Array.from({ length: m }, (_, k) => box(((k + 0.5) * wide) / m - rw / 2, 0, Q.tin - 0.01, ((k + 0.5) * wide) / m + rw / 2, long, Q.tin + rh))];
      const roof = own(own(own(own(wasm.Manifold.union(sheet)).translate([0, -sy, 0])).rotate([-tilt, 0, 0])).translate([-c - sx, Y0, fallAt(Y0)]));
      out.push({ id: 'roof', name: 'Roof', role: 'roof', solid: roof, lie: [tilt, 0, 0], apart: [0, 0, 20] });
    }
    return out;
  }
  try {
    // The block of steps: its profile swept across; it prints on its side.
    if (f.build === 'frame') {
      parts.push(...openPost());
      const kept = new Set<Deletable>(parts.map((p) => p.solid));
      for (const s of temp) if (!kept.has(s)) s.delete();
      return parts;
    }
    const outline = stepOutline(f);
    parts.push({ id: 'steps', name: 'Steps', role: 'wall', solid: sweep(outline, [0, 1, 0], [0, 0, 1], [0, 0, 0], [1, 0, 0], 0, W), outward: [-1, 0, 0], apart: [0, 0, 0] });

    // A cheek: the side of the steps and a band above each nose, a handrail
    // parallel to the steps over them and level over the landing, posts at
    // the front, at the top step and at the foot. In (y, z), as an outline each.
    const nose = (y: number) => (y <= f.landing ? H : H - Math.ceil((y - f.landing) / f.tread - 1e-9) * rise);
    // The line of the noses: from the landing's back edge down to the last step's.
    const y1 = f.landing,
      yN = f.landing + (f.steps - 2) * f.tread;
    const slope = f.steps > 2 ? (rise * (f.steps - 2)) / (yN - y1) : rise / f.tread;
    const line = (y: number) => (y <= y1 ? H : H - (y - y1) * slope);
    const shapes: Vec2[][] = [];
    // The cheek's solid part: under the line of the noses plus the band.
    shapes.push([[-c, 0], [-c, H + band], [y1, H + band], [D, line(D) + band], [D, 0]]);
    // The handrail: level over the landing, then down with the steps.
    const rail = (dz: number): Vec2[] => [[-c, H + R - P + dz], [y1, H + R - P + dz], [D, line(D) + R - P + dz]];
    const r0 = rail(0),
      r1 = rail(P);
    shapes.push([...r0, ...[...r1].reverse()]);
    // Posts: at the front, where the steps begin and at the foot.
    for (const y of [-c, y1 - P / 2, D - P]) {
      const top = (y <= y1 ? H : line(y + P)) + R;
      shapes.push([[y, nose(Math.max(y, 0)) + band - 0.5], [y + P, nose(Math.max(y, 0)) + band - 0.5], [y + P, top], [y, top]]);
    }
    const profile = own(wasm.CrossSection.union(shapes.map(poly)));
    for (const [side, x0, x1, out] of [['left', -c, 0, [-1, 0, 0]], ['right', W, W + c, [1, 0, 0]]] as [string, number, number, Vec3][])
      parts.push({ id: 'cheek-' + side, name: 'Cheek, ' + side, role: 'frame', solid: sweep(profile, [0, 1, 0], [0, 0, 1], [0, 0, 0], [1, 0, 0], x0, x1), outward: out, apart: [out[0] * 10, 0, 0] });

    // The front: a band glued down the front of the landing, posts at its
    // ends, the rail on top as high as the handrails, a board on it.
    const fr = [[0, H - glue], [W, H - glue], [W, H], [0, H]].map(([x, z]): Vec2 => [x, z]);
    const bits = [poly(fr), poly([[0, H - 0.01], [P, H - 0.01], [P, H + R], [0, H + R]]), poly([[W - P, H - 0.01], [W, H - 0.01], [W, H + R], [W - P, H + R]]), poly([[0, H + R - P], [W, H + R - P], [W, H + R], [0, H + R]])];
    if (f.board) bits.push(poly([[P - 0.01, H + R - P - f.boardHeight], [W - P + 0.01, H + R - P - f.boardHeight], [W - P + 0.01, H + R - P + 0.01], [P - 0.01, H + R - P + 0.01]]));
    const front = own(wasm.CrossSection.union(bits));
    let frontRail = sweep(front, [1, 0, 0], [0, 0, 1], [0, -c, 0], [0, 1, 0], 0, c);
    // The text raised on the board's face, or cut into it: the face prints up.
    if (f.text) {
      const letters = own(raisedText(wasm, own, f.text, flagTextHeight(f), [0, 0], ...letterDepth(f.textCut)).transform([1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, W / 2, -c, H + R - P - f.boardHeight / 2, 1]));
      frontRail = own(f.textCut ? frontRail.subtract(letters) : frontRail.add(letters));
    }
    parts.push({ id: 'front', name: f.board ? 'Front rail and board' : 'Front rail', role: 'frame', solid: frontRail, outward: [0, -1, 0], apart: [0, -10, 0] });
    const keep = new Set<Deletable>(parts.map((p) => p.solid));
    for (const s of temp) if (!keep.has(s)) s.delete();
    return parts;
  } catch (e) {
    for (const s of temp) s.delete();
    throw e;
  }
}
