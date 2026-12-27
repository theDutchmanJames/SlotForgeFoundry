// Layered vector artwork for STL Edit: a flat drawing (DXF, SVG, or the PDF inside an Illustrator file) read
// as layers of items, each item a set of filled shapes or a text, to be extruded into a solid.
// Unlike the track import (dxf.ts, svg.ts) it keeps what is filled, the blocks a drawing places, and text.
import { ellipsePoints, pointLimit, tau } from './curves.ts';
import type { Ring, Vec2 } from '../types.ts';

/** A text the drawing writes, to be outlined in the page with its font (art-text.ts). */
export interface ArtText {
  text: string;
  /** The font family the drawing names ('' for none), and its weight and slant. */
  font: string;
  bold: boolean;
  italic: boolean;
  /** Capital height in mm (or the font size, with em), and the width factor (1 = as the font draws it). */
  height: number;
  /** height is the font size (SVG), not the capital height (DXF). */
  em?: boolean;
  widthFactor: number;
  /** Where the text is anchored, in mm, and its rotation in radians. */
  x: number;
  y: number;
  rotation: number;
  /** Which point of the text sits at (x, y): 'left' | 'center' | 'right', and 'top' | 'middle' | 'baseline' | 'bottom'. */
  align: 'left' | 'center' | 'right';
  valign: 'top' | 'middle' | 'baseline' | 'bottom';
  /** Lines, for a text of several. */
  lineSpacing: number;
}

/** A filled region: loops filled by the rule the drawing gives (DXF hatches: even-odd). */
export interface Fill {
  loops: Ring[];
  rule: 'evenodd' | 'nonzero';
  /** The colour it is painted in the drawing, where that was asked for. */
  colour?: string;
}

/** One thing in the drawing: a placed block, a text, or the loose shapes of a layer. */
export interface ArtItem {
  id: string;
  label: string;
  layer: string;
  /** Filled regions: each a set of loops and its fill rule (a hatch, a filled SVG path). */
  fills: Fill[];
  /** Closed outlines with no fill of their own: filled even-odd together. */
  outlines: Ring[];
  /** Open lines, which cannot be extruded; counted for the warning. */
  open: number;
  text?: ArtText;
}

export interface Art {
  items: ArtItem[];
  /** The layers in the drawing's order. */
  layers: string[];
  warnings: string[];
}

// ---------------------------------------------------------------- shared

/** A 2D affine transform [a, b, c, d, e, f]: x' = a x + c y + e, y' = b x + d y + f. */
export type Matrix = [number, number, number, number, number, number];
export const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];
export const multiply = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];
export const apply = (m: Matrix, [x, y]: readonly number[]): Vec2 => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

const near = (a: Vec2, b: Vec2, tol: number) => Math.abs(a[0] - b[0]) <= tol && Math.abs(a[1] - b[1]) <= tol;

/** A ring with its closing point (if repeated) and repeated points removed. */
export function cleanRing(points: Vec2[], tol = 1e-6): Ring {
  const out: Vec2[] = [];
  for (const p of points) if (!out.length || !near(out[out.length - 1], p, tol)) out.push(p);
  while (out.length > 1 && near(out[0], out[out.length - 1], tol)) out.pop();
  return out;
}

/** Joins open pieces end to end; pieces that close become rings, the rest stay open. */
export function joinPieces(pieces: Vec2[][], tol: number) {
  const list = pieces.filter((p) => p.length > 1).map((p) => [...p]);
  const used = new Uint8Array(list.length);
  // The pieces by the grid cell of each end, so a join looks only at pieces ending nearby.
  const cell = Math.max(tol * 4, 1e-9);
  const key = (p: Vec2, dx = 0, dy = 0) => Math.floor(p[0] / cell + dx) + ',' + Math.floor(p[1] / cell + dy);
  const ends = new Map<string, number[]>();
  list.forEach((p, i) => {
    for (const e of [p[0], p[p.length - 1]]) {
      const k = key(e);
      if (!ends.has(k)) ends.set(k, []);
      ends.get(k)!.push(i); // set just above
    }
  });
  const nearby = (p: Vec2) => {
    const out: number[] = [];
    for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) for (const i of ends.get(key(p, dx, dy)) ?? []) if (!used[i]) out.push(i);
    return out;
  };
  const rings: Ring[] = [];
  const left: Vec2[][] = [];
  for (let first = 0; first < list.length; first++) {
    if (used[first]) continue;
    used[first] = 1;
    // The chain grows at both ends without copying: tail in order, head reversed (its last point is the start).
    const tail = list[first].slice(),
      head: Vec2[] = [];
    const start = () => (head.length ? head[head.length - 1] : tail[0]);
    const size = () => head.length + tail.length;
    for (let grew = true; grew; ) {
      grew = false;
      if (near(start(), tail[tail.length - 1], tol) && size() > 2) break;
      const end = tail[tail.length - 1],
        begin = start();
      for (const i of [...nearby(end), ...nearby(begin)]) {
        if (used[i]) continue;
        const p = list[i];
        if (near(end, p[0], tol)) for (let k = 1; k < p.length; k++) tail.push(p[k]);
        else if (near(end, p[p.length - 1], tol)) for (let k = p.length - 2; k >= 0; k--) tail.push(p[k]);
        else if (near(begin, p[p.length - 1], tol)) for (let k = p.length - 2; k >= 0; k--) head.push(p[k]);
        else if (near(begin, p[0], tol)) for (let k = 1; k < p.length; k++) head.push(p[k]);
        else continue;
        used[i] = 1;
        grew = true;
        break;
      }
    }
    const chain = head.reverse().concat(tail);
    if (chain.length > 2 && near(chain[0], chain[chain.length - 1], tol)) rings.push(cleanRing(chain, tol));
    else left.push(chain);
  }
  return { rings: rings.filter((r) => r.length > 2), open: left };
}

/** Points on a NURBS curve: degree, knots, control points and weights (all 1 when none). */
export function nurbsPoints(degree: number, knots: number[], control: Vec2[], weights: number[] | null, perSpan = 16): Vec2[] {
  const n = control.length - 1,
    p = degree;
  if (p < 1 || n < p || knots.length !== n + p + 2) {
    // Not a valid B-spline: the control polygon is the closest honest reading.
    return control.slice();
  }
  const w = weights && weights.length === control.length ? weights : control.map(() => 1);
  const point = (u: number): Vec2 => {
    let k = p;
    while (k < n && knots[k + 1] <= u) k++;
    const d = [];
    for (let j = 0; j <= p; j++) {
      const i = k - p + j;
      d.push([control[i][0] * w[i], control[i][1] * w[i], w[i]]);
    }
    for (let r = 1; r <= p; r++)
      for (let j = p; j >= r; j--) {
        const i = k - p + j;
        const den = knots[i + p - r + 1] - knots[i];
        const a = den ? (u - knots[i]) / den : 0;
        for (let c = 0; c < 3; c++) d[j][c] = (1 - a) * d[j - 1][c] + a * d[j][c];
      }
    return [d[p][0] / d[p][2], d[p][1] / d[p][2]];
  };
  const out: Vec2[] = [];
  const lo = knots[p],
    hi = knots[n + 1];
  for (let k = p; k <= n; k++) {
    const a = knots[k],
      b = knots[k + 1];
    if (!(b > a) || a < lo || b > hi) continue;
    for (let s = 0; s < perSpan; s++) out.push(point(a + ((b - a) * s) / perSpan));
  }
  out.push(point(hi - (hi - lo) * 1e-12));
  return out;
}

// ---------------------------------------------------------------- DXF

/** mm per drawing unit for each $INSUNITS value. */
const MM_PER_UNIT: Record<number, number> = { 1: 25.4, 2: 304.8, 4: 1, 5: 10, 6: 1000, 8: 0.0000254, 9: 0.0254, 10: 914.4, 13: 0.001, 14: 100 };

type Tag = [number, string];
interface DxfRecord {
  type: string;
  tags: Tag[];
}

function dxfRecords(text: string) {
  const lines = text.replace(/^﻿/, '').trimEnd().split(/\r\n|\n|\r/);
  if (lines.length % 2 || lines.at(-1)?.trim() !== 'EOF')
    throw Error('This is not a complete ASCII DXF. Save the drawing as ASCII DXF and try again.');
  const sections = new Map<string, DxfRecord[]>();
  const header = new Map<string, Tag[]>();
  let section = '',
    want = false,
    key = '',
    rec: DxfRecord | null = null;
  for (let i = 0; i < lines.length; i += 2) {
    const t = lines[i].trim(),
      value = lines[i + 1].trim();
    if (!/^-?\d{1,4}$/.test(t)) throw Error('This DXF has an invalid group code near line ' + (i + 1) + '.');
    const code = Number(t);
    if (want) {
      section = value;
      want = false;
      if (!sections.has(section)) sections.set(section, []);
      continue;
    }
    if (code === 0 && value === 'SECTION') {
      want = true;
      continue;
    }
    if (code === 0 && value === 'ENDSEC') {
      section = '';
      rec = null;
      continue;
    }
    if (section === 'HEADER') {
      if (code === 9) {
        key = value;
        header.set(key, []);
      } else header.get(key)?.push([code, value]);
      continue;
    }
    if (!section) continue;
    if (code === 0) {
      rec = { type: value, tags: [] };
      sections.get(section)!.push(rec); // set when the section began
    } else rec?.tags.push([code, value]);
  }
  return { sections, header };
}

const get = (tags: Tag[], code: number) => tags.find((t) => t[0] === code)?.[1];
function num(tags: Tag[], code: number, fallback = NaN) {
  const raw = get(tags, code);
  if (raw === undefined) return fallback;
  const v = Number(raw);
  if (!Number.isFinite(v)) throw Error('This DXF has an invalid number in its geometry.');
  return v;
}
const all = (tags: Tag[], code: number) => tags.filter((t) => t[0] === code).map((t) => Number(t[1]));
function pairs(tags: Tag[], xCode: number, yCode: number): Vec2[] {
  const out: Vec2[] = [];
  for (const [c, v] of tags) {
    if (c === xCode) out.push([Number(v), NaN]);
    else if (c === yCode && out.length && Number.isNaN(out[out.length - 1][1])) out[out.length - 1][1] = Number(v);
  }
  if (out.some((p) => !Number.isFinite(p[0]) || !Number.isFinite(p[1]))) throw Error('This DXF has an incomplete point.');
  return out;
}

function bulgeArc(a: Vec2, b: Vec2, bulge: number): Vec2[] {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (!bulge || d < 1e-12) return [a, b];
  const sweep = 4 * Math.atan(bulge);
  const k = (1 / bulge - bulge) / 4;
  const c: Vec2 = [(a[0] + b[0]) / 2 - (b[1] - a[1]) * k, (a[1] + b[1]) / 2 + (b[0] - a[0]) * k];
  const r = Math.hypot(a[0] - c[0], a[1] - c[1]);
  const pts = ellipsePoints(c, r, r, 0, Math.atan2(a[1] - c[1], a[0] - c[0]), sweep);
  pts[0] = a;
  pts[pts.length - 1] = b;
  return pts;
}

/** A polyline's points from its vertices and bulges; closed adds the closing arc. */
function polyPoints(v: { p: Vec2; bulge: number }[], closed: boolean) {
  const out: Vec2[] = [];
  for (let i = 0; i < v.length; i++) {
    out.push(v[i].p);
    const next = v[i + 1] ?? (closed ? v[0] : null);
    if (next && v[i].bulge) out.push(...bulgeArc(v[i].p, next.p, v[i].bulge).slice(1, -1));
  }
  return out;
}

function arcPoints(c: Vec2, r: number, startDeg: number, endDeg: number, ccw = true): Vec2[] {
  let s = (startDeg * Math.PI) / 180,
    e = (endDeg * Math.PI) / 180;
  if (!ccw) {
    s = -s;
    e = -e;
  }
  let sweep = ccw ? e - s : e - s;
  if (ccw) sweep = ((sweep % tau) + tau) % tau || tau;
  else sweep = -(((-sweep % tau) + tau) % tau || tau);
  return ellipsePoints(c, r, r, 0, s, sweep);
}

/** The loops of a HATCH: its boundary paths, read in order. */
function hatchLoops(tags: Tag[]): { loops: Vec2[][]; warning?: string } {
  let i = tags.findIndex((t) => t[0] === 91);
  if (i < 0) return { loops: [] };
  const count = Number(tags[i][1]);
  i++;
  const loops: Vec2[][] = [];
  const next = (code: number) => {
    while (i < tags.length && tags[i][0] !== code) i++;
    return i < tags.length ? Number(tags[i++][1]) : NaN;
  };
  const take = (code: number) => {
    // The next tag must be this one: the edges of a hatch are read strictly in order.
    if (tags[i]?.[0] !== code) throw Error('This DXF has a hatch boundary it cannot read (group ' + code + ').');
    return Number(tags[i++][1]);
  };
  for (let l = 0; l < count; l++) {
    const flags = next(92);
    if (flags & 2) {
      const hasBulge = take(72);
      take(73); // closed: a hatch boundary always is
      const n = take(93);
      const v: { p: Vec2; bulge: number }[] = [];
      for (let k = 0; k < n; k++) {
        const p: Vec2 = [take(10), take(20)];
        const bulge = hasBulge && tags[i]?.[0] === 42 ? take(42) : 0;
        v.push({ p, bulge });
      }
      loops.push(polyPoints(v, true));
    } else {
      const edges = take(93);
      const pieces: Vec2[][] = [];
      for (let k = 0; k < edges; k++) {
        const type = take(72);
        if (type === 1) pieces.push([[take(10), take(20)], [take(11), take(21)]]);
        else if (type === 2) {
          const c: Vec2 = [take(10), take(20)],
            r = take(40),
            s = take(50),
            e = take(51),
            ccw = take(73);
          pieces.push(arcPoints(c, r, s, e, !!ccw));
        } else if (type === 3) {
          const c: Vec2 = [take(10), take(20)],
            m: Vec2 = [take(11), take(21)],
            ratio = take(40),
            s = take(50),
            e = take(51),
            ccw = take(73);
          const rx = Math.hypot(m[0], m[1]),
            rot = Math.atan2(m[1], m[0]);
          let a = (s * Math.PI) / 180,
            b = (e * Math.PI) / 180;
          if (!ccw) [a, b] = [-a, -b];
          let sweep = b - a;
          sweep = ccw ? ((sweep % tau) + tau) % tau || tau : -(((-sweep % tau) + tau) % tau || tau);
          pieces.push(ellipsePoints(c, rx, rx * ratio, rot, a, sweep));
        } else if (type === 4) {
          const degree = take(94),
            rational = take(73);
          take(74);
          const nk = take(95),
            nc = take(96);
          const knots: number[] = [];
          for (let q = 0; q < nk; q++) knots.push(take(40));
          const control: Vec2[] = [],
            weights: number[] = [];
          for (let q = 0; q < nc; q++) {
            control.push([take(10), take(20)]);
            if (rational && tags[i]?.[0] === 42) weights.push(take(42));
          }
          // Fit points and tangents may follow (newer files); the control points already give the curve. In older
          // files the next 97 is the boundary's count of source objects instead: fit points then do not follow.
          if (tags[i]?.[0] === 97 && (tags[i][1].trim() === '0' ? tags[i + 1]?.[0] !== 330 : tags[i + 1]?.[0] === 11)) {
            const nf = take(97);
            for (let q = 0; q < nf; q++) {
              take(11);
              take(21);
            }
          }
          for (const c of [12, 13]) if (tags[i]?.[0] === c) {
            take(c);
            take(c + 10);
          }
          pieces.push(nurbsPoints(degree, knots, control, weights.length ? weights : null));
        } else throw Error('This DXF has a hatch edge of a kind it does not know (' + type + ').');
      }
      const joined = joinPieces(pieces, 1e-6);
      loops.push(...joined.rings, ...joined.open.filter((p) => p.length > 2));
    }
    // Source objects of this boundary.
    if (tags[i]?.[0] === 97) {
      const n = take(97);
      for (let q = 0; q < n; q++) if (tags[i]?.[0] === 330) i++;
    }
  }
  return { loops: loops.map((l) => cleanRing(l)).filter((l) => l.length > 2) };
}

/** Text from MTEXT, with its formatting codes taken out; and the font its first \f code names. */
export function mtextContent(raw: string) {
  let font = '',
    bold = false,
    italic = false,
    width = 1;
  const f = /\\[fF]([^|;]*)((?:\|[^;|]*)*);/.exec(raw);
  if (f) {
    font = f[1];
    bold = /\|b1/.test(f[2]);
    italic = /\|i1/.test(f[2]);
  }
  const w = /\\W([\d.]+);/.exec(raw);
  if (w && Number(w[1]) > 0) width = Number(w[1]);
  const text = raw
    .replace(/\\P/g, '\n')
    .replace(/\\[fFWHCcTQApK][^;]*;/g, '')
    .replace(/\\[LlOoKk]/g, '')
    .replace(/\\S([^;]*);/g, (_, s: string) => s.replace(/[#^]/, '/'))
    .replace(/\\~/g, ' ')
    .replace(/\\\\/g, '\\')
    .replace(/\\\{/g, '{')
    .replace(/\\\}/g, '}')
    .replace(/[{}]/g, '')
    .replace(/%%[dD]/g, '°')
    .replace(/%%[pP]/g, '±')
    .replace(/%%[cC]/g, 'ø');
  return { text, font, bold, italic, width };
}

const MTEXT_ALIGN: [ArtText['align'], ArtText['valign']][] = [
  ['left', 'top'],
  ['center', 'top'],
  ['right', 'top'],
  ['left', 'middle'],
  ['center', 'middle'],
  ['right', 'middle'],
  ['left', 'bottom'],
  ['center', 'bottom'],
  ['right', 'bottom'],
];

/** Entities whose points are in their own coordinate system (turned over by a (0, 0, -1) extrusion). */
const OCS_TYPES = new Set(['LWPOLYLINE', 'POLYLINE', 'CIRCLE', 'ARC', 'HATCH', 'SOLID', 'TRACE', 'INSERT', 'TEXT']);

interface Block {
  base: Vec2;
  records: DxfRecord[];
}

/** Reads a DXF drawing (ASCII) as layered artwork, in mm. */
export function readDxfArt(text: string): Art {
  const { sections, header } = dxfRecords(text);
  const warnings = new Set<string>();
  const unitTags = header.get('$INSUNITS');
  const units = unitTags ? Number(unitTags.find((t) => t[0] === 70)?.[1]) : 0;
  let scale = 1;
  if (units && MM_PER_UNIT[units]) scale = MM_PER_UNIT[units];
  else if (units) warnings.add('This DXF uses units Foundry does not know; it was read in mm.');
  else warnings.add('This DXF does not say its units; it was read in mm.');

  // Styles: a text style's font, for TEXT and MTEXT without a \f code.
  const styleFont = new Map<string, string>();
  for (const r of sections.get('TABLES') ?? [])
    if (r.type === 'STYLE') {
      const name = get(r.tags, 2) ?? '',
        file = get(r.tags, 3) ?? '';
      styleFont.set(name.toLowerCase(), file.replace(/\.(ttf|otf|shx)$/i, ''));
    }

  // Blocks, by name.
  const blocks = new Map<string, Block>();
  let current: Block | null = null;
  for (const r of sections.get('BLOCKS') ?? []) {
    if (r.type === 'BLOCK') {
      current = { base: [num(r.tags, 10, 0), num(r.tags, 20, 0)], records: [] };
      blocks.set(get(r.tags, 2) ?? '', current);
    } else if (r.type === 'ENDBLK') current = null;
    else current?.records.push(r);
  }

  const layers: string[] = [];
  const seeLayer = (l: string) => {
    if (!layers.includes(l)) layers.push(l);
  };
  const items: ArtItem[] = [];
  const loose = new Map<string, { pieces: Vec2[][]; item: ArtItem }>();
  let pointCount = 0;
  const count = (pts: Vec2[]) => {
    pointCount += pts.length;
    if (pointCount > pointLimit) throw Error('This drawing has too many points. Import a smaller part of it.');
  };
  const skipped = new Set<string>();

  /** Adds what one record draws to `out`, through the transform m; layer "0" inherits `layer`. */
  function emit(records: DxfRecord[], at: number, m: Matrix, layer: string, out: ArtItem, pieces: Vec2[][], depth: number): number {
    const r = records[at];
    const own = get(r.tags, 8) ?? '0';
    const lay = own === '0' ? layer : own;
    if (num(r.tags, 67, 0) === 1 || num(r.tags, 60, 0)) {
      // Paper space or invisible: skip it (and a polyline's vertices).
      if (r.type === 'POLYLINE') while (at + 1 < records.length && records[at + 1].type !== 'SEQEND') at++;
      return r.type === 'POLYLINE' ? at + 1 : at;
    }
    // Entities AutoCAD mirrored carry an extrusion of (0, 0, -1): their own coordinates have X turned over.
    // Tilted ones (a 3D direction) are left out.
    if (Math.abs(num(r.tags, 210, 0)) > 1e-9 || Math.abs(num(r.tags, 220, 0)) > 1e-9) {
      skipped.add('3D-tilted entities');
      if (r.type === 'POLYLINE') while (at + 1 < records.length && records[at + 1].type !== 'SEQEND') at++;
      return r.type === 'POLYLINE' ? at + 1 : at;
    }
    if (num(r.tags, 230, 1) < 0 && OCS_TYPES.has(r.type)) m = multiply(m, [-1, 0, 0, 1, 0, 0]);
    const pts = (list: Vec2[]) => list.map((p) => apply(m, p));
    const path = (list: Vec2[], closed: boolean) => {
      const p = pts(list);
      count(p);
      if (closed) out.outlines.push(cleanRing(p));
      else pieces.push(p);
    };
    switch (r.type) {
      case 'LINE':
        path([[num(r.tags, 10), num(r.tags, 20)], [num(r.tags, 11), num(r.tags, 21)]], false);
        break;
      case 'LWPOLYLINE': {
        const ps = pairs(r.tags, 10, 20);
        const bulges: number[] = [];
        let k = -1;
        for (const [c, v] of r.tags) {
          if (c === 10) {
            k++;
            bulges[k] = 0;
          } else if (c === 42 && k >= 0) bulges[k] = Number(v);
        }
        const closed = !!(num(r.tags, 70, 0) & 1);
        path(polyPoints(ps.map((p, j) => ({ p, bulge: bulges[j] || 0 })), closed), closed || (ps.length > 2 && near(ps[0], ps[ps.length - 1], 1e-9)));
        break;
      }
      case 'POLYLINE': {
        const flags = num(r.tags, 70, 0);
        const v: { p: Vec2; bulge: number }[] = [];
        while (at + 1 < records.length && records[at + 1].type === 'VERTEX') {
          at++;
          const t = records[at].tags;
          v.push({ p: [num(t, 10), num(t, 20)], bulge: num(t, 42, 0) });
        }
        if (records[at + 1]?.type === 'SEQEND') at++;
        if (flags & (16 | 64)) {
          skipped.add('3D meshes');
          break;
        }
        path(polyPoints(v, !!(flags & 1)), !!(flags & 1));
        break;
      }
      case 'CIRCLE': {
        const c: Vec2 = [num(r.tags, 10), num(r.tags, 20)],
          rad = num(r.tags, 40);
        path(ellipsePoints(c, rad, rad, 0, 0, tau), true);
        break;
      }
      case 'ARC':
        path(arcPoints([num(r.tags, 10), num(r.tags, 20)], num(r.tags, 40), num(r.tags, 50), num(r.tags, 51)), false);
        break;
      case 'ELLIPSE': {
        const c: Vec2 = [num(r.tags, 10), num(r.tags, 20)],
          mj: Vec2 = [num(r.tags, 11), num(r.tags, 21)];
        const s = num(r.tags, 41, 0),
          e = num(r.tags, 42, tau);
        let sweep = e - s;
        sweep = ((sweep % tau) + tau) % tau || tau;
        const full = Math.abs(sweep - tau) < 1e-9;
        const rx = Math.hypot(mj[0], mj[1]);
        path(ellipsePoints(c, rx, rx * num(r.tags, 40), Math.atan2(mj[1], mj[0]), s, sweep), full);
        break;
      }
      case 'SPLINE': {
        const degree = num(r.tags, 71, 3);
        const knots = all(r.tags, 40);
        const control = pairs(r.tags, 10, 20);
        const fit = pairs(r.tags, 11, 21);
        const weights = all(r.tags, 41);
        const closedFlag = !!(num(r.tags, 70, 0) & 1);
        const curve = control.length ? nurbsPoints(degree, knots, control, weights.length ? weights : null) : fit;
        const closed = closedFlag || (curve.length > 2 && near(curve[0], curve[curve.length - 1], 1e-6));
        path(curve, closed);
        break;
      }
      case 'HATCH': {
        const { loops } = hatchLoops(r.tags);
        const set = loops.map((l) => {
          const p = pts(l);
          count(p);
          return p;
        });
        if (set.length) out.fills.push({ loops: set, rule: 'evenodd' });
        break;
      }
      case 'SOLID':
      case 'TRACE': {
        const q = [10, 11, 13, 12].map((c) => [num(r.tags, c, NaN), num(r.tags, c + 10, NaN)] as Vec2).filter((p) => Number.isFinite(p[0]));
        if (q.length > 2) out.fills.push({ loops: [pts(q)], rule: 'nonzero' });
        break;
      }
      case 'INSERT': {
        if (depth > 16) throw Error('This DXF nests its blocks too deeply.');
        const block = blocks.get(get(r.tags, 2) ?? '');
        if (!block) {
          warnings.add('A block this DXF places is missing; it was left out.');
          break;
        }
        const sx = num(r.tags, 41, 1),
          sy = num(r.tags, 42, 1),
          rot = (num(r.tags, 50, 0) * Math.PI) / 180;
        const cos = Math.cos(rot),
          sin = Math.sin(rot);
        const place: Matrix = multiply(
          [cos, sin, -sin, cos, num(r.tags, 10, 0), num(r.tags, 20, 0)],
          multiply([sx, 0, 0, sy, 0, 0], [1, 0, 0, 1, -block.base[0], -block.base[1]]),
        );
        const mm = multiply(m, place);
        for (let k = 0; k < block.records.length; k++) k = emit(block.records, k, mm, lay, out, pieces, depth + 1);
        break;
      }
      case 'MTEXT':
      case 'TEXT': {
        const isM = r.type === 'MTEXT';
        const raw = r.tags.filter((t) => t[0] === 3).map((t) => t[1]).join('') + (get(r.tags, 1) ?? '');
        const c = isM ? mtextContent(raw) : { ...mtextContent(raw.replace(/\\/g, '\\\\')), font: '', bold: false, italic: false, width: num(r.tags, 41, 1) };
        if (!c.text.trim()) break;
        const style = (get(r.tags, 7) ?? '').toLowerCase();
        let font = c.font || styleFont.get(style) || '';
        let align: ArtText['align'] = 'left',
          valign: ArtText['valign'] = 'baseline';
        let pos: Vec2 = [num(r.tags, 10, 0), num(r.tags, 20, 0)];
        // MTEXT gives its rotation in radians, TEXT in degrees.
        let rot = isM ? num(r.tags, 50, 0) : (num(r.tags, 50, 0) * Math.PI) / 180;
        if (isM) {
          [align, valign] = MTEXT_ALIGN[num(r.tags, 71, 1) - 1] ?? ['left', 'top'];
          if (get(r.tags, 11) !== undefined) rot = Math.atan2(num(r.tags, 21, 0), num(r.tags, 11, 1));
        } else {
          const h = num(r.tags, 72, 0),
            v = num(r.tags, 73, 0);
          align = h === 1 || h === 4 ? 'center' : h === 2 ? 'right' : 'left';
          valign = v === 3 ? 'top' : v === 2 || h === 4 ? 'middle' : v === 1 ? 'bottom' : 'baseline';
          if ((h || v) && get(r.tags, 11) !== undefined) pos = [num(r.tags, 11), num(r.tags, 21)];
        }
        // The transform's own scale and turn apply to the text as a whole.
        const o = apply(m, pos),
          ux = apply(m, [pos[0] + Math.cos(rot), pos[1] + Math.sin(rot)]);
        const k = Math.hypot(ux[0] - o[0], ux[1] - o[1]);
        out.text = {
          text: c.text,
          font,
          bold: c.bold,
          italic: c.italic,
          height: num(r.tags, 40, 1) * k,
          widthFactor: c.width,
          x: o[0],
          y: o[1],
          rotation: Math.atan2(ux[1] - o[1], ux[0] - o[0]),
          align,
          valign,
          lineSpacing: 1.667 * num(r.tags, 44, 1),
        };
        font = '';
        break;
      }
      default:
        if (!['VERTEX', 'SEQEND', 'POINT', 'ATTDEF', 'ATTRIB', 'VIEWPORT'].includes(r.type)) skipped.add(r.type);
    }
    return at;
  }

  const records = sections.get('ENTITIES') ?? [];
  const scaled: Matrix = [scale, 0, 0, scale, 0, 0];
  let n = 0;
  for (let at = 0; at < records.length; at++) {
    const r = records[at];
    const layer = get(r.tags, 8) ?? '0';
    if (r.type === 'INSERT' || r.type === 'MTEXT' || r.type === 'TEXT') {
      const name = get(r.tags, 2) ?? '';
      const item: ArtItem = { id: 'item-' + ++n, label: '', layer, fills: [], outlines: [], open: 0 };
      const pieces: Vec2[][] = [];
      at = emit(records, at, scaled, layer, item, pieces, 0);
      const joined = joinPieces(pieces, 1e-3 * scale);
      item.outlines.push(...joined.rings);
      item.open = joined.open.length;
      item.label = item.text ? '"' + item.text.text.replace(/\s+/g, ' ').slice(0, 40) + '"' : name.replace(/^\*/, '') || 'Block';
      if (item.text || item.fills.length || item.outlines.length || item.open) {
        seeLayer(layer);
        items.push(item);
      }
      continue;
    }
    // Loose shapes: one item per layer.
    if (!loose.has(layer)) {
      const item: ArtItem = { id: 'item-' + ++n, label: 'Shapes', layer, fills: [], outlines: [], open: 0 };
      loose.set(layer, { pieces: [], item });
    }
    const l = loose.get(layer)!; // set just above
    at = emit(records, at, scaled, layer, l.item, l.pieces, 0);
  }
  for (const [layer, { pieces, item }] of loose) {
    const joined = joinPieces(pieces, 1e-3 * scale);
    item.outlines.push(...joined.rings);
    item.open = joined.open.length;
    if (item.fills.length || item.outlines.length || item.open) {
      seeLayer(layer);
      items.push(item);
    }
  }
  if (skipped.size) warnings.add('Left out what Foundry cannot extrude: ' + [...skipped].join(', ') + '.');
  if (items.some((i) => i.open)) warnings.add('Some lines are open; only closed shapes can be extruded.');
  if (!items.some(extrudable)) throw Error('This drawing has no closed shapes or text Foundry can extrude.');
  return { items, layers, warnings: [...warnings] };
}

// ---------------------------------------------------------------- shapes and roles

/** Whether an item has anything to extrude: a fill, a closed outline or a text. */
export const extrudable = (i: ArtItem) => !!(i.text || i.fills.length || i.outlines.length);

export type Box = [number, number, number, number];
export function ringsBox(rings: readonly Ring[]): Box | null {
  let b: Box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const r of rings) for (const [x, y] of r) b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)];
  return Number.isFinite(b[0]) ? b : null;
}
const sameBox = (a: Box, b: Box, tol: number) => a.every((v, i) => Math.abs(v - b[i]) <= tol);
/** The area a ring encloses (shoelace), whichever way round it runs. */
export function ringArea(r: Ring) {
  let twice = 0;
  for (let i = 0; i < r.length; i++) {
    const [x0, y0] = r[i],
      [x1, y1] = r[(i + 1) % r.length];
    twice += x0 * y1 - x1 * y0;
  }
  return Math.abs(twice) / 2;
}

/**
 * The fill sets of an item: its fills, then its own outlines (filled even-odd together) without the ones
 * that only repeat a fill's edge, then its text's outline (from the page: art-text.ts).
 */
export function itemSets(item: ArtItem, textLoops: Ring[] = []): Fill[] {
  const fillLoops = item.fills.flatMap((f) => f.loops);
  const own = item.outlines.filter((o) => {
    const b = ringsBox([o]);
    if (!b) return false;
    const tol = Math.max(0.02, 0.003 * Math.max(b[2] - b[0], b[3] - b[1]));
    const area = ringArea(o);
    return !fillLoops.some((f) => {
      const fb = ringsBox([f]);
      return !!fb && sameBox(b, fb, tol) && Math.abs(ringArea(f) - area) <= 0.02 * Math.max(area, 1e-9);
    });
  });
  const sets = item.fills.map((f) => ({ loops: f.loops.filter((l) => l.length > 2), rule: f.rule })).filter((f) => f.loops.length);
  if (own.length) sets.push({ loops: own, rule: 'evenodd' });
  if (textLoops.length) sets.push({ loops: textLoops, rule: 'evenodd' }); // traced glyph loops: holes by parity
  return sets;
}

/** Whether box a holds box b. */
const holds = (a: Box, b: Box) => a[0] <= b[0] + 1e-6 && a[1] <= b[1] + 1e-6 && a[2] >= b[2] - 1e-6 && a[3] >= b[3] - 1e-6 && (a[2] - a[0]) * (a[3] - a[1]) > (b[2] - b[0]) * (b[3] - b[1]) * 1.0001;

/**
 * A first guess at what each item is for: an item that holds others and sits inside none is a base (the
 * plate the rest stands on); everything else is raised. `boxes` gives each item's extent (text included).
 */
export function suggestRoles(items: readonly ArtItem[], boxes: ReadonlyMap<string, Box | null>): Map<string, 'base' | 'raised'> {
  const roles = new Map<string, 'base' | 'raised'>();
  for (const it of items) {
    const b = boxes.get(it.id);
    const outer = !!b && !it.text && !items.some((o) => o !== it && boxes.get(o.id) && holds(boxes.get(o.id)!, b));
    const holdsSome = !!b && items.some((o) => o !== it && boxes.get(o.id) && holds(b, boxes.get(o.id)!));
    roles.set(it.id, outer && holdsSome ? 'base' : 'raised');
  }
  return roles;
}

const itemBox = (it: ArtItem) => ringsBox([...it.fills.flatMap((f) => f.loops), ...it.outlines]);
const boxArea = (b: Box) => (b[2] - b[0]) * (b[3] - b[1]);
const within = (a: Box, b: Box, tol: number) => a[0] <= b[0] + tol && a[1] <= b[1] + tol && a[2] >= b[2] - tol && a[3] >= b[3] - tol;
const touch = (a: Box, b: Box, gap: number) => a[0] <= b[2] + gap && b[0] <= a[2] + gap && a[1] <= b[3] + gap && b[1] <= a[3] + gap;
const boxRing = (b: Box): Ring => [
  [b[0], b[1]],
  [b[2], b[3]],
];

/**
 * A layer with many shapes (every letter of an outlined text is one) gathered into the pieces they belong to,
 * so one board of a sheet can be taken on its own: each shape goes with the smallest filled shape of another
 * layer that holds it (the plate it stands on), or else with the largest of its own layer that holds it; the
 * rest join the shapes they touch. Groups come in reading order (byRows). `others` are the items of the
 * drawing's other layers.
 */
export function groupShapes(list: readonly ArtItem[], others: readonly ArtItem[], layer: string, nextId: () => string): ArtItem[] {
  const boxes = list.map(itemBox);
  // Items with only open lines have no box: they are kept as one, so the note about open lines still shows.
  const lines = list.filter((_, k) => !boxes[k]);
  const openOnes: ArtItem[] = lines.length ? [{ id: nextId(), label: 'Open lines', layer, fills: [], outlines: [], open: lines.reduce((s, i) => s + i.open, 0) }] : [];
  const all = ringsBox(boxes.filter((b): b is Box => !!b).map(boxRing));
  if (!all) return openOnes;
  const tol = Math.max(all[2] - all[0], all[3] - all[1]) * 1e-4;
  const plates = others
    .filter((o) => o.fills.length)
    .map((o) => ({ o, box: itemBox(o) }))
    .filter((p): p is { o: ArtItem; box: Box } => !!p.box);
  const own = list.map((it, k) => ({ it, k, box: boxes[k] })).filter((p): p is { it: ArtItem; k: number; box: Box } => !!p.box && p.it.fills.length > 0);
  // Each shape's anchor: a key shared by the shapes of one piece.
  const parent = list.map((_, k) => k);
  const root = (k: number): number => (parent[k] === k ? k : (parent[k] = root(parent[k]!)));
  const anchor = new Map<number, string>();
  list.forEach((_, k) => {
    const b = boxes[k];
    if (!b) return;
    let best: { key: string; area: number } | null = null;
    for (const p of plates) if (within(p.box, b, tol) && (!best || boxArea(p.box) < best.area)) best = { key: 'plate:' + p.o.id, area: boxArea(p.box) };
    if (best) {
      anchor.set(k, best.key);
      return;
    }
    let big: { k: number; area: number } | null = null;
    for (const p of own) if (p.k !== k && within(p.box, b, tol) && boxArea(p.box) > boxArea(b) * 1.0001 && (!big || boxArea(p.box) > big.area)) big = { k: p.k, area: boxArea(p.box) };
    if (big) parent[k] = big.k; // goes with its holder, plate and all
  });
  const keyOf = (k: number) => anchor.get(k) ?? anchor.get(root(k));
  // Shapes with no plate: the ones that touch form one piece (a holder brings what it holds). Pairs are
  // compared one by one: past a few thousand, each stays its own (the reader then merges the layer).
  const gap = tol * 10;
  const loose = list.map((_, k) => k).filter((k) => boxes[k] && !keyOf(k));
  if (loose.length <= 3000)
    for (let i = 0; i < loose.length; i++)
      for (let j = i + 1; j < loose.length; j++) {
        const a = loose[i]!,
          b = loose[j]!;
        if (touch(boxes[a]!, boxes[b]!, gap)) parent[root(a)] = root(b);
      }
  const groups = new Map<string, number[]>();
  list.forEach((_, k) => {
    if (!boxes[k]) return;
    const key = keyOf(k) ?? 'own:' + root(k);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(k);
  });
  const made = [...groups.values()].map((ks) => ({ items: ks.map((k) => list[k]!), box: ringsBox(ks.map((k) => boxRing(boxes[k]!)))! }));
  return byRows(made, (m) => m.box)
    .map(({ items }, g): ArtItem =>
      items.length === 1
        ? { ...items[0]!, label: items[0]!.label + ' ' + (g + 1) }
        : { id: nextId(), label: 'Group ' + (g + 1) + ' · ' + items.length + ' shapes', layer, fills: items.flatMap((i) => i.fills), outlines: items.flatMap((i) => i.outlines), open: items.reduce((s, i) => s + i.open, 0) },
    )
    .concat(openOnes);
}

/** Reading order: rows top to bottom (a box whose top reaches the middle of a row's first box is in that row), each left to right. */
export function byRows<T>(list: readonly T[], box: (t: T) => Box): T[] {
  const sorted = [...list].sort((a, b) => box(b)[3] - box(a)[3]);
  const rows: T[][] = [];
  for (const t of sorted) {
    const row = rows[rows.length - 1];
    const lead = row && box(row[0]!);
    if (lead && box(t)[3] >= (lead[1] + lead[3]) / 2) row.push(t);
    else rows.push([t]);
  }
  return rows.flatMap((r) => r.sort((a, b) => box(a)[0] - box(b)[0]));
}
