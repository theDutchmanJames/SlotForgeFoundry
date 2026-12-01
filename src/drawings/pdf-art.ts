// The first page of a PDF, or of an Illustrator file saved PDF-compatible (Illustrator's default), read as
// layered artwork (drawings/art.ts): every painted path, on the layer (optional content group) it is
// marked with. Text is not outlined here; the reader says so.
import { unzlibSync, inflateSync } from 'fflate';
import { cleanRing, extrudable, groupShapes, multiply, apply, IDENTITY, type Art, type ArtItem, type Matrix } from './art.ts';
import { flattenBezier, pointLimit } from './curves.ts';
import type { Ring, Vec2 } from '../types.ts';

const MM_PER_PT = 25.4 / 72;

// ---------------------------------------------------------------- objects

type PdfValue = number | boolean | null | string | PdfName | PdfRef | PdfValue[] | PdfDict;
interface PdfName {
  name: string;
}
interface PdfRef {
  ref: number;
}
interface PdfDict {
  dict: Map<string, PdfValue>;
  stream?: Uint8Array;
}
const isName = (v: unknown): v is PdfName => !!v && typeof v === 'object' && 'name' in v;
const isRef = (v: unknown): v is PdfRef => !!v && typeof v === 'object' && 'ref' in v;
const isDict = (v: unknown): v is PdfDict => !!v && typeof v === 'object' && 'dict' in v;

const WHITE = new Set([0, 9, 10, 12, 13, 32]);
const DELIM = new Set('()<>[]{}/%'.split('').map((c) => c.charCodeAt(0)));

/** Reads PDF values (and, in content streams, operators) from bytes. */
class Lexer {
  i = 0;
  declare b: Uint8Array;
  constructor(bytes: Uint8Array, at = 0) {
    this.b = bytes;
    this.i = at;
  }
  skip() {
    const b = this.b;
    for (;;) {
      while (this.i < b.length && WHITE.has(b[this.i])) this.i++;
      if (b[this.i] === 37) {
        while (this.i < b.length && b[this.i] !== 10 && b[this.i] !== 13) this.i++;
      } else return;
    }
  }
  word() {
    const b = this.b,
      s = this.i;
    while (this.i < b.length && !WHITE.has(b[this.i]) && !DELIM.has(b[this.i])) this.i++;
    let out = '';
    for (let k = s; k < this.i; k++) out += String.fromCharCode(b[k]);
    return out;
  }
  /** The next token: a value, or an operator as { op }. */
  next(): PdfValue | { op: string } | undefined {
    this.skip();
    const b = this.b;
    if (this.i >= b.length) return undefined;
    const c = b[this.i];
    if (c === 47) {
      this.i++;
      return { name: this.word().replace(/#([0-9a-fA-F]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16))) };
    }
    if (c === 40) return this.literal();
    if (c === 60 && b[this.i + 1] === 60) {
      this.i += 2;
      const dict = new Map<string, PdfValue>();
      for (;;) {
        this.skip();
        if (b[this.i] === 62 && b[this.i + 1] === 62) {
          this.i += 2;
          return { dict };
        }
        const key = this.next();
        if (!isName(key)) throw Error('This PDF has a damaged dictionary.');
        dict.set(key.name, this.value());
      }
    }
    if (c === 60) {
      this.i++;
      let hex = '';
      while (this.i < b.length && b[this.i] !== 62) hex += String.fromCharCode(b[this.i++]);
      this.i++;
      hex = hex.replace(/\s/g, '');
      let s = '';
      for (let k = 0; k < hex.length; k += 2) s += String.fromCharCode(parseInt((hex.slice(k, k + 2) + '0').slice(0, 2), 16));
      return s;
    }
    if (c === 91) {
      this.i++;
      const arr: PdfValue[] = [];
      for (;;) {
        this.skip();
        if (b[this.i] === 93) {
          this.i++;
          return arr;
        }
        arr.push(this.value());
      }
    }
    if (c === 93 || c === 62 || c === 41 || c === 123 || c === 125) {
      this.i++;
      return { op: String.fromCharCode(c) };
    }
    const w = this.word();
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(w)) {
      // An indirect reference "n g R".
      const save = this.i;
      const g = this.wordAhead(),
        r = g !== null ? this.wordAhead() : null;
      if (g !== null && /^\d+$/.test(g) && r === 'R' && /^\d+$/.test(w)) return { ref: Number(w) };
      this.i = save;
      return Number(w);
    }
    if (w === 'true') return true;
    if (w === 'false') return false;
    if (w === 'null') return null;
    if (!w) {
      this.i++;
      return { op: '?' };
    }
    return { op: w };
  }
  private wordAhead() {
    this.skip();
    const w = this.word();
    return w || null;
  }
  /** A value; an operator in a value's place is an error in a dictionary or array. */
  value(): PdfValue {
    const t = this.next();
    if (t === undefined || (typeof t === 'object' && t !== null && 'op' in t)) throw Error('This PDF has a damaged value.');
    return t as PdfValue;
  }
  literal() {
    const b = this.b;
    this.i++;
    let depth = 1,
      s = '';
    while (this.i < b.length) {
      const c = b[this.i++];
      if (c === 92) {
        const n = b[this.i++];
        const map: Record<number, string> = { 110: '\n', 114: '\r', 116: '\t', 98: '\b', 102: '\f' };
        if (map[n]) s += map[n];
        else if (n >= 48 && n <= 55) {
          let o = String.fromCharCode(n);
          while (o.length < 3 && b[this.i] >= 48 && b[this.i] <= 55) o += String.fromCharCode(b[this.i++]);
          s += String.fromCharCode(parseInt(o, 8));
        } else if (n !== 10 && n !== 13) s += String.fromCharCode(n);
        continue;
      }
      if (c === 40) depth++;
      if (c === 41 && --depth === 0) break;
      s += String.fromCharCode(c);
    }
    return s;
  }
}

function find(bytes: Uint8Array, text: string, from: number) {
  const first = text.charCodeAt(0);
  outer: for (let i = from; i <= bytes.length - text.length; i++) {
    if (bytes[i] !== first) continue;
    for (let k = 1; k < text.length; k++) if (bytes[i + k] !== text.charCodeAt(k)) continue outer;
    return i;
  }
  return -1;
}

/** Every object of the file, by number: plain ones found by scanning, and those packed in object streams. */
function readObjects(bytes: Uint8Array) {
  const objects = new Map<number, PdfValue>();
  // latin1 keeps every byte as one character, so text offsets are byte offsets.
  const text = new TextDecoder('latin1').decode(bytes);
  const re = /(\d+)\s+\d+\s+obj\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const num = Number(m[1]);
    try {
      const lex = new Lexer(bytes, m.index + m[0].length);
      const v = lex.value();
      // A stream follows its dictionary.
      if (isDict(v)) {
        lex.skip();
        if (lex.word() === 'stream') {
          let s = lex.i;
          if (bytes[s] === 13) s++;
          if (bytes[s] === 10) s++;
          const len = v.dict.get('Length');
          let end = typeof len === 'number' && s + len <= bytes.length && find(bytes, 'endstream', s + len - 2) >= 0 && find(bytes, 'endstream', s + len - 2) - (s + len) < 4 ? s + len : find(bytes, 'endstream', s);
          if (end < 0) end = bytes.length;
          v.stream = bytes.subarray(s, end);
          re.lastIndex = end;
        }
      }
      objects.set(num, v);
    } catch {
      // A damaged object: skip it; what the page needs is checked later.
    }
  }
  // Objects packed in object streams.
  for (const [, v] of [...objects]) {
    if (!isDict(v) || (v.dict.get('Type') as PdfName | undefined)?.name !== 'ObjStm' || !v.stream) continue;
    const data = decode(v, objects);
    const n = Number(v.dict.get('N')),
      first = Number(v.dict.get('First'));
    const lex = new Lexer(data);
    const index: [number, number][] = [];
    for (let k = 0; k < n; k++) index.push([Number(lex.value()), Number(lex.value())]);
    for (const [num, off] of index) {
      if (objects.has(num)) continue;
      try {
        objects.set(num, new Lexer(data, first + off).value());
      } catch {
        // as above
      }
    }
  }
  return objects;
}

function resolve(v: PdfValue | undefined, objects: Map<number, PdfValue>, depth = 0): PdfValue | undefined {
  while (isRef(v) && depth++ < 32) v = objects.get(v.ref);
  return v;
}

/** A stream's bytes, its filters undone (Flate only: what Illustrator and most PDF writers use). */
function decode(s: PdfDict, objects: Map<number, PdfValue>): Uint8Array {
  let data = s.stream ?? new Uint8Array();
  const f = resolve(s.dict.get('Filter'), objects);
  const filters = Array.isArray(f) ? f : f ? [f] : [];
  for (const one of filters) {
    const name = isName(one) ? one.name : '';
    if (name === 'FlateDecode' || name === 'Fl') {
      try {
        data = unzlibSync(data);
      } catch {
        data = inflateSync(data);
      }
    } else throw Error('This PDF uses a compression Foundry cannot read (' + name + '). Save it again without it, or as SVG.');
  }
  return data;
}

// ---------------------------------------------------------------- the page

export function readPdfArt(bytes: Uint8Array): Art {
  const sig = String.fromCharCode(...bytes.subarray(0, 5));
  if (sig !== '%PDF-')
    throw Error('This file is not PDF-compatible. In Illustrator, save it with "Create PDF Compatible File" on, or export it as SVG.');
  const objects = readObjects(bytes);
  const get = (v: PdfValue | undefined) => resolve(v, objects);
  const dict = (v: PdfValue | undefined) => {
    const r = get(v);
    return isDict(r) ? r : null;
  };
  // The first page: from the catalog's page tree, or any page object.
  let page: PdfDict | null = null;
  for (const [, v] of objects) if (isDict(v) && (v.dict.get('Type') as PdfName | undefined)?.name === 'Catalog') {
    let node = dict(v.dict.get('Pages'));
    for (let k = 0; node && k < 32; k++) {
      if ((node.dict.get('Type') as PdfName | undefined)?.name === 'Page') {
        page = node;
        break;
      }
      const kids = get(node.dict.get('Kids'));
      node = Array.isArray(kids) ? dict(kids[0]) : null;
    }
  }
  if (!page) for (const [, v] of objects) if (isDict(v) && (v.dict.get('Type') as PdfName | undefined)?.name === 'Page') {
    page = v;
    break;
  }
  if (!page) throw Error('This PDF has no page Foundry can read.');
  // Inherited page attributes.
  const inherit = (key: string): PdfValue | undefined => {
    for (let node: PdfDict | null = page, k = 0; node && k < 32; k++, node = dict(node.dict.get('Parent'))) if (node.dict.has(key)) return get(node.dict.get(key));
    return undefined;
  };

  const warnings = new Set<string>();
  const layers: string[] = [];
  const items: ArtItem[] = [];
  let n = 0,
    points = 0;
  const layerItems = new Map<string, ArtItem[]>();

  /** Interprets a content stream: its paths, filled or stroked, on the layer they are marked with. */
  function run(content: Uint8Array, resources: PdfDict | null, start: Matrix, layerStack: string[], depth: number) {
    if (depth > 12) throw Error('This PDF nests its forms too deeply.');
    const lex = new Lexer(content);
    const stack: PdfValue[] = [];
    let ctm = start;
    const states: Matrix[] = [];
    const marks: (string | null)[] = []; // per BDC/BMC: the layer it opened, or null
    let subpaths: { pts: Vec2[]; closed: boolean }[] = [];
    let cur: Vec2[] | null = null;
    let at: Vec2 = [0, 0];
    const layer = () => [...marks].reverse().find((m) => m !== null) ?? layerStack[layerStack.length - 1] ?? 'Drawing';
    const P = (x: number, y: number) => apply(ctm, [x, y]);
    const add = (p: Vec2) => {
      if (++points > pointLimit) throw Error('This drawing has too many points. Import a smaller part of it.');
      cur!.push(p); // a path is open while points are added
    };
    const paint = (fill: boolean, evenOdd: boolean, stroke: boolean) => {
      const closed = subpaths.filter((s) => s.closed || (s.pts.length > 2 && Math.hypot(s.pts[0][0] - s.pts[s.pts.length - 1][0], s.pts[0][1] - s.pts[s.pts.length - 1][1]) < 1e-6));
      const loops: Ring[] = closed.map((s) => cleanRing(s.pts.map(([x, y]) => [x * MM_PER_PT, y * MM_PER_PT] as Vec2))).filter((r) => r.length > 2);
      // A fill closes every subpath of the path.
      const fillLoops: Ring[] = fill ? subpaths.map((s) => cleanRing(s.pts.map(([x, y]) => [x * MM_PER_PT, y * MM_PER_PT] as Vec2))).filter((r) => r.length > 2) : [];
      const name = layer();
      if (!layerItems.has(name)) {
        layerItems.set(name, []);
        layers.push(name);
      }
      const item: ArtItem = { id: 'item-' + ++n, label: fill ? 'Filled shape' : 'Outline', layer: name, fills: [], outlines: [], open: 0 };
      if (fill && fillLoops.length) item.fills.push({ loops: fillLoops, rule: evenOdd ? 'evenodd' : 'nonzero' });
      else if (stroke && loops.length) item.outlines.push(...loops);
      else if (stroke) item.open += subpaths.length;
      if (item.fills.length || item.outlines.length || item.open) layerItems.get(name)!.push(item); // set just above
      subpaths = [];
      cur = null;
    };
    for (;;) {
      const t = lex.next();
      if (t === undefined) break;
      if (!(typeof t === 'object' && t !== null && 'op' in t)) {
        stack.push(t as PdfValue);
        continue;
      }
      const o = t.op;
      const a = stack.map((v) => (typeof v === 'number' ? v : NaN));
      switch (o) {
        case 'q':
          states.push(ctm);
          break;
        case 'Q':
          ctm = states.pop() ?? ctm;
          break;
        case 'cm':
          ctm = multiply(ctm, [a[0], a[1], a[2], a[3], a[4], a[5]]);
          break;
        case 'm':
          cur = [];
          subpaths.push({ pts: cur, closed: false });
          at = [a[0], a[1]];
          add(P(a[0], a[1]));
          break;
        case 'l':
          if (!cur) {
            cur = [];
            subpaths.push({ pts: cur, closed: false });
          }
          at = [a[0], a[1]];
          add(P(a[0], a[1]));
          break;
        case 'c':
        case 'v':
        case 'y': {
          if (!cur) break;
          const c1: Vec2 = o === 'v' ? at : [a[0], a[1]];
          const c2: Vec2 = o === 'v' ? [a[0], a[1]] : [a[2], a[3]];
          const end: Vec2 = o === 'c' ? [a[4], a[5]] : [a[2], a[3]];
          const ctl = o === 'y' ? end : c2;
          const pts: Vec2[] = [];
          flattenBezier([P(...at), P(...c1), P(...ctl), P(...end)], (p) => pts.push(p));
          for (const p of pts) add(p);
          at = end;
          break;
        }
        case 'h':
          if (subpaths.length) subpaths[subpaths.length - 1].closed = true;
          break;
        case 're': {
          const [x, y, w, h] = a;
          cur = [];
          subpaths.push({ pts: cur, closed: true });
          for (const p of [[x, y], [x + w, y], [x + w, y + h], [x, y + h]] as Vec2[]) add(P(p[0], p[1]));
          cur = null;
          break;
        }
        case 'f':
        case 'F':
          paint(true, false, false);
          break;
        case 'f*':
          paint(true, true, false);
          break;
        case 'B':
        case 'b':
          paint(true, false, true);
          break;
        case 'B*':
        case 'b*':
          paint(true, true, true);
          break;
        case 'S':
        case 's':
          if (o === 's' && subpaths.length) subpaths[subpaths.length - 1].closed = true;
          paint(false, false, true);
          break;
        case 'n':
          subpaths = [];
          cur = null;
          break;
        case 'BDC':
        case 'BMC': {
          let opened: string | null = null;
          const tag = stack[0],
            props = stack[1];
          if (o === 'BDC' && isName(tag) && tag.name === 'OC') {
            const p = isName(props) ? dict(dict(resources?.dict.get('Properties'))?.dict.get(props.name)) : dict(props);
            const nm = get(p?.dict.get('Name'));
            if (typeof nm === 'string') opened = nm.replace(/^þÿ/, '').replace(/\u0000/g, '');
          } else if (o === 'BDC' && isName(tag) && tag.name === 'Layer' && isDict(props)) {
            const nm = props.dict.get('Title');
            if (typeof nm === 'string') opened = nm;
          }
          marks.push(opened);
          break;
        }
        case 'EMC':
          marks.pop();
          break;
        case 'Do': {
          const nm = stack[0];
          if (!isName(nm)) break;
          const x = dict(dict(resources?.dict.get('XObject'))?.dict.get(nm.name));
          if (!x || (x.dict.get('Subtype') as PdfName | undefined)?.name !== 'Form') {
            if (x) warnings.add('Images in the drawing were left out: only vector shapes are extruded.');
            break;
          }
          const mx = get(x.dict.get('Matrix'));
          const fm: Matrix = Array.isArray(mx) && mx.length === 6 ? (mx.map(Number) as Matrix) : IDENTITY;
          run(decode(x, objects), dict(x.dict.get('Resources')) ?? resources, multiply(ctm, fm), [...layerStack, layer()], depth + 1);
          break;
        }
        case 'BT':
          warnings.add('Text in this file was left out: in Illustrator, select the text and choose Type → Create Outlines, then save again.');
          break;
        case 'BI': {
          // An inline image: skip to its end.
          const end = find(lex.b, 'EI', lex.i);
          lex.i = end < 0 ? lex.b.length : end + 2;
          warnings.add('Images in the drawing were left out: only vector shapes are extruded.');
          break;
        }
      }
      stack.length = 0;
    }
  }

  const contents = get(page.dict.get('Contents'));
  const streams = (Array.isArray(contents) ? contents : [contents]).map((c) => dict(c)).filter((c): c is PdfDict => !!c);
  if (!streams.length) throw Error('This PDF page has no drawing.');
  const joined: Uint8Array[] = streams.map((s) => decode(s, objects));
  const total = new Uint8Array(joined.reduce((s, d) => s + d.length + 1, 0));
  let o = 0;
  for (const d of joined) {
    total.set(d, o);
    total[o + d.length] = 10;
    o += d.length + 1;
  }
  const res = inherit('Resources');
  run(total, isDict(res) ? res : null, IDENTITY, [], 0);

  // Items: a layer's painted paths; a layer with many is gathered into the pieces they stand on (an outlined
  // text is a path per letter), and into one item if even those are too many for a list.
  for (const name of layers) {
    const list = layerItems.get(name)!; // every name in layers has its list
    if (list.length <= 24) {
      list.forEach((it, k) => items.push({ ...it, label: it.label + ' ' + (k + 1) }));
      continue;
    }
    const others = layers.filter((l) => l !== name).flatMap((l) => layerItems.get(l)!);
    const groups = groupShapes(list, others, name, () => 'item-' + ++n);
    if (groups.length <= 60) items.push(...groups);
    else items.push({ id: 'item-' + ++n, label: list.length + ' shapes', layer: name, fills: list.flatMap((i) => i.fills), outlines: list.flatMap((i) => i.outlines), open: list.reduce((s, i) => s + i.open, 0) });
  }
  if (items.some((i) => i.open)) warnings.add('Some lines are open; only closed shapes can be extruded.');
  if (!items.some(extrudable)) throw Error('This drawing has no closed shapes Foundry can extrude' + (warnings.size ? '. ' + [...warnings].join(' ') : '.'));
  return { items, layers: layers.filter((l) => items.some((i) => i.layer === l)), warnings: [...warnings] };
}
