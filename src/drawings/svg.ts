import { DOMParser } from '@xmldom/xmldom';
import svgpath from 'svgpath';
import type { Element as XmlElement } from '@xmldom/xmldom';
import { flattenBezier, pointLimit, svgArc } from './curves.ts';
import type { Vec2 } from '../types.ts';
import { cleanRing, extrudable, type Art, type ArtItem } from './art.ts';

/** A path read from the drawing, in mm. */
interface SvgPath {
  layer: string;
  points: Vec2[];
  closed: boolean;
}
/** How the page maps to mm, and whether Circuit drew it. */
interface Page {
  transform: string;
  circuit: boolean;
  circuitOptions?: unknown;
  // any: Circuit's metadata, JSON from the file
  circuitMeta?: any;
  warning?: string;
}
/** What readSvg() returns. */
interface SvgDrawing {
  paths: SvgPath[];
  pointCount: number;
  warnings: Set<string>;
  circuit: boolean;
  circuitOptions: unknown;
  // any: Circuit's metadata, JSON from the file
  circuitMeta: any;
}

const pxMm = 25.4 / 96;
const numberPattern = /[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g;
const unitMm = {
  px: pxMm,
  mm: 1,
  cm: 10,
  in: 25.4,
  pt: 25.4 / 72,
  pc: 25.4 / 6,
  q: 0.25,
};
const ignored = new Set([
  'defs',
  'metadata',
  'title',
  'desc',
  'style',
  'script',
  'clipPath',
  'mask',
  'marker',
  'pattern',
  'symbol',
]);
const knownLayer =
  /^(SLOT_CENTRES|SLOT_EDGES|BRAID_EDGES|TAPE_EDGES|SURFACE_EDGES|TABLE|SCALE_CHECK|TIMING_LINE|STOCK_SHEET)$/i;

const circuitCoordinates = 'builder-world-positive-y-down';
// Page reductions Circuit offers for its compact SVG export.
const circuitScales = [2, 5, 10, 20, 25, 50, 100, 200, 500, 1000, 2000, 5000, 10000];

// A Circuit SVG re-saved in another editor can lose its <metadata> while the
// paths still hold full-size millimetres. Recognise it from Circuit's own
// title/description or its layer names on a reduced page, and keep the drawing
// at full size instead of importing it at 1:N.
function strippedCircuitPage(root: XmlElement): Page | null {
  const text = (tag: string) =>
    root.getElementsByTagName(tag)[0]?.textContent?.trim() || '';
  const title = text('title'),
    desc = text('desc');
  const byText =
    /Coordinates remain full-size millimetres/i.test(desc) ||
    /routed construction/i.test(title) ||
    /^Millimetres; 1 SVG user unit = 1 mm\..*Routed construction paths/i.test(
      desc,
    );
  let byLayers = false,
    denominator = 1;
  const groups = [...root.getElementsByTagName('g')];
  const circuitLayers = groups.filter((g) =>
    knownLayer.test(g.getAttribute('id') || ''),
  ).length;
  const boxText = root.getAttribute('viewBox'),
    widthText = root.getAttribute('width');
  if (boxText && widthText && /mm\s*$/i.test(widthText)) {
    const box = (boxText.match(numberPattern) || []).map(Number);
    const width = parseFloat(widthText);
    if (box.length === 4 && box[2] > 0 && width > 0) {
      const ratio = box[2] / width;
      denominator =
        circuitScales.find((n) => Math.abs(ratio / n - 1) < 1e-4) || 1;
      byLayers = circuitLayers >= 1 && denominator > 1;
    }
  }
  if (!byText && !byLayers) return null;
  const scale = /scale 1:(\d+)/i.exec(title + ' ' + desc)?.[1];
  const reduced = Number(scale) > 1 ? Number(scale) : denominator;
  return {
    transform: 'scale(1 -1)',
    circuit: true,
    circuitOptions: null,
    warning:
      'This Circuit drawing has lost its SlotForge metadata, probably after being saved in another editor.' +
      (reduced > 1
        ? ' Its page was reduced to 1:' + reduced + '; Foundry restored full size.'
        : '') +
      ' Check the imported dimensions, or export again from Circuit.',
  };
}

function numbers(input: string | null | undefined) {
  const value = input || '';
  if (value.replace(numberPattern, '').replace(/[\s,]/g, ''))
    throw Error('Invalid number list in SVG geometry.');
  return (value.match(numberPattern) || []).map(Number);
}

function lengthMm(value: string) {
  const match = value
    .trim()
    .match(
      /^([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)(px|mm|cm|in|pt|pc|q)?$/i,
    );
  if (!match)
    throw Error(
      'SVG lengths must be absolute. Set physical dimensions or convert the shape to paths.',
    );
  return Number(match[1]) * (unitMm[match[2]?.toLowerCase() as keyof typeof unitMm] || pxMm);
}

function viewport(root: XmlElement): Page {
  const metadata = root.getElementsByTagName('metadata')[0]?.textContent;
  // any: JSON from the file's <metadata>, checked below
  let meta: any;
  if (metadata?.trim().startsWith('{')) {
    try {
      meta = JSON.parse(metadata);
    } catch {
      /* Non-Circuit metadata has no effect on geometry. */
    }
  }
  if (meta?.format === 'slotforge.cad') {
    if (meta.version !== 1 || meta.units !== 'mm')
      throw Error('Unsupported Circuit CAD schema or drawing units.');
    if (
      meta.coordinates !== undefined &&
      meta.coordinates !== circuitCoordinates
    )
      throw Error(
        'Unsupported Circuit coordinate convention: ' +
          String(meta.coordinates).slice(0, 60) +
          '. Update Foundry or re-export from Circuit.',
      );
    // Circuit stores full-size world coordinates even when its SVG page is reduced.
    return {
      transform: 'scale(1 -1)',
      circuit: true,
      circuitOptions:
        meta.options && typeof meta.options === 'object' ? meta.options : null,
      circuitMeta: meta,
    };
  }
  const recovered = strippedCircuitPage(root);
  if (recovered) return recovered;
  const boxText = root.getAttribute('viewBox');
  if (!boxText)
    return { transform: 'scale(' + pxMm + ' ' + -pxMm + ')', circuit: false };
  const box = numbers(boxText);
  if (box.length !== 4 || !(box[2] > 0 && box[3] > 0))
    throw Error('Invalid SVG viewBox.');
  const dimension = (key: string) => {
    const value = root.getAttribute(key);
    if (!value) return undefined;
    if (value.trim().endsWith('%'))
      throw Error(
        'SVG page uses percentage dimensions. Set an absolute width and height before import.',
      );
    return lengthMm(value);
  };
  let width = dimension('width'),
    height = dimension('height');
  width ??= height ? (height * box[2]) / box[3] : box[2] * pxMm;
  height ??= (width * box[3]) / box[2];
  if (!(width > 0 && height > 0)) throw Error('SVG page has no physical size.');
  let sx = width / box[2],
    sy = height / box[3];
  const aspect = root.getAttribute('preserveAspectRatio') || 'xMidYMid meet';
  let dx = 0,
    dy = 0;
  if (!aspect.includes('none')) {
    sx = sy = aspect.includes('slice') ? Math.max(sx, sy) : Math.min(sx, sy);
    dx =
      (width - box[2] * sx) *
      (aspect.includes('xMin') ? 0 : aspect.includes('xMax') ? 1 : 0.5);
    dy =
      (height - box[3] * sy) *
      (aspect.includes('YMin') ? 0 : aspect.includes('YMax') ? 1 : 0.5);
  }
  return {
    transform:
      'matrix(' +
      [sx, 0, 0, -sy, dx - box[0] * sx, box[1] * sy - dy].join(' ') +
      ')',
    circuit: false,
  };
}

function shapePath(el: XmlElement) {
  const tag = el.localName;
  const n = (attr: string) =>
    el.hasAttribute(attr) ? lengthMm(el.getAttribute(attr)!) / pxMm : 0;
  if (tag === 'path') return el.getAttribute('d');
  if (tag === 'line')
    return 'M' + [n('x1'), n('y1')] + 'L' + [n('x2'), n('y2')];
  if (tag === 'polygon' || tag === 'polyline') {
    const xy = numbers(el.getAttribute('points'));
    if (xy.length % 2) throw Error('SVG polygon has an incomplete coordinate.');
    return xy.length >= 4
      ? 'M' + xy.join(' ') + (tag === 'polygon' ? 'Z' : '')
      : '';
  }
  if (tag === 'circle' || tag === 'ellipse') {
    const x = n('cx'),
      y = n('cy');
    const rx = n(tag === 'circle' ? 'r' : 'rx'),
      ry = n(tag === 'circle' ? 'r' : 'ry');
    if (!(rx > 0 && ry > 0)) return '';
    const arc = 'A' + [rx, ry, 0, 0, 1] + ' ';
    return 'M' + [x + rx, y] + arc + [x - rx, y] + arc + [x + rx, y] + 'Z';
  }
  if (tag === 'rect') {
    const x = n('x'),
      y = n('y'),
      w = n('width'),
      h = n('height');
    if (!(w > 0 && h > 0)) return '';
    const rx = Math.min(w / 2, n(el.hasAttribute('rx') ? 'rx' : 'ry'));
    const ry = Math.min(h / 2, n(el.hasAttribute('ry') ? 'ry' : 'rx'));
    if (!(rx > 0 && ry > 0))
      return 'M' + [x, y] + 'h' + w + 'v' + h + 'h' + -w + 'Z';
    const arc = 'a' + [rx, ry, 0, 0, 1] + ' ';
    return (
      'M' +
      [x + rx, y] +
      'h' +
      (w - 2 * rx) +
      arc +
      [rx, ry] +
      'v' +
      (h - 2 * ry) +
      arc +
      [-rx, ry] +
      'h' +
      (2 * rx - w) +
      arc +
      [-rx, -ry] +
      'v' +
      (2 * ry - h) +
      arc +
      [rx, -ry] +
      'Z'
    );
  }
  return undefined;
}

function checkTransform(value: string) {
  const pattern = /(matrix|translate|rotate|scale|skewX|skewY)\s*\(([^()]*)\)/g;
  const arities = {
    matrix: [6],
    translate: [1, 2],
    rotate: [1, 3],
    scale: [1, 2],
    skewX: [1],
    skewY: [1],
  };
  const rest = value.replace(pattern, (_: string, name: keyof typeof arities, args: string) => {
    if (!arities[name].includes(numbers(args).length))
      throw Error('Invalid SVG transform: ' + name);
    return '';
  });
  if (rest.replace(/[\s,]/g, ''))
    throw Error('Unsupported SVG transform: ' + value.slice(0, 60));
  return value;
}

function readPath(data: string, transforms: string, layer: string, store: SvgDrawing) {
  // svgpath sets err on a path it cannot read; its types leave it out.
  const path: ReturnType<typeof svgpath> & { err?: string } = svgpath(data);
  if (path.err) throw Error('Invalid SVG path: ' + path.err);
  path.abs().unshort().transform(transforms);
  let points: Vec2[] = [];
  function add(p: Vec2) {
    if (++store.pointCount > pointLimit)
      throw Error('Drawing exceeds the point limit. Import a smaller section.');
    points.push(p);
  }
  function finish(closed: boolean) {
    if (points.length > 1) store.paths.push({ layer, points, closed });
    points = [];
  }
  path.iterate((segment, _, x, y) => {
    const [cmd, a, b, c, d, e, f, g] = segment as [string, ...number[]];
    if (cmd === 'M') {
      finish(false);
      add([a, b]);
      return;
    }
    if (cmd.toUpperCase() === 'Z') {
      finish(true);
      return;
    }
    if (!points.length) add([x, y]);
    switch (cmd) {
      case 'L':
        add([a, b]);
        break;
      case 'H':
        add([a, y]);
        break;
      case 'V':
        add([x, a]);
        break;
      case 'Q':
        flattenBezier(
          [
            [x, y],
            [a, b],
            [c, d],
          ],
          add,
        );
        break;
      case 'C':
        flattenBezier(
          [
            [x, y],
            [a, b],
            [c, d],
            [e, f],
          ],
          add,
        );
        break;
      case 'A': {
        const arc = svgArc([x, y], a, b, c, Number(d), Number(e), [f, g]);
        for (let i = 1; i < arc.length; i++) add(arc[i]);
        break;
      }
      default:
        throw Error('Unsupported SVG path command: ' + cmd);
    }
  });
  finish(false);
}

export function readSvg(text: string): SvgDrawing {
  if (/<!ENTITY\b/i.test(text))
    throw Error(
      'SVG entity declarations are unsupported. Export plain SVG geometry.',
    );
  const doc = new DOMParser({
    onError(level, msg) {
      if (level !== 'warning') throw Error(msg);
    },
  }).parseFromString(text, 'image/svg+xml');
  const root = doc.documentElement;
  if (root?.localName !== 'svg')
    throw Error('File does not contain an SVG drawing.');
  const page = viewport(root);
  const store: SvgDrawing = {
    paths: [],
    pointCount: 0,
    warnings: new Set(page.warning ? [page.warning] : []),
    circuit: page.circuit,
    circuitOptions: page.circuitOptions || null,
    circuitMeta: page.circuitMeta || null,
  };
  function visit(el: XmlElement, transform: string, layer: string, depth = 0) {
    if (depth > 128) throw Error('SVG is too deeply nested.');
    if (ignored.has(el.localName!)) return; // an element always has a local name
    const style = el.getAttribute('style') || '';
    if (
      el.getAttribute('display') === 'none' ||
      el.getAttribute('visibility') === 'hidden' ||
      /(?:display:\s*none|visibility:\s*hidden)/i.test(style)
    )
      return;
    if (
      el.hasAttribute('clip-path') ||
      el.hasAttribute('mask') ||
      /(?:clip-path|mask|transform)\s*:/.test(style)
    ) {
      throw Error(
        'Flatten SVG clipping, masks, or CSS transforms to plain paths before import.',
      );
    }
    if (el.hasAttribute('transform'))
      transform += ' ' + checkTransform(el.getAttribute('transform')!);
    if (
      el.localName === 'g' &&
      (el.hasAttribute('id') || el.hasAttribute('inkscape:label'))
    ) {
      const id = el.getAttribute('id'),
        label = el.getAttribute('inkscape:label');
      // test(null) tests the text 'null', which is no layer name.
      const name = knownLayer.test(label as string) ? label : id || label;
      // An empty id with no inkscape:label names no layer: the group stays on its parent's.
      if (name && (knownLayer.test(name) || !knownLayer.test(layer))) layer = name;
    }
    if (el.localName === 'g' || el === root) {
      for (let child = el.firstChild; child; child = child.nextSibling) {
        if (child.nodeType === 1) visit(child as XmlElement, transform, layer, depth + 1);
      }
      return;
    }
    const data = shapePath(el);
    if (data === undefined) {
      store.warnings.add(
        'Skipped SVG element <' +
          el.localName +
          '>. Convert it to paths for import.',
      );
    } else if (data) readPath(data, transform, layer, store);
  }
  visit(root, page.transform, '0');
  return store;
}

// ---------------------------------------------------------------- layered artwork

/** The inheritable presentation properties the artwork import reads. */
type ArtStyle = Record<string, string>;
const ART_PROPS = ['fill', 'fill-rule', 'stroke', 'font-family', 'font-size', 'font-weight', 'font-style', 'text-anchor', 'display', 'visibility'];
/** Declarations "a: b; c: d" into props, keeping only the ones the import reads. */
function declarations(text: string, into: ArtStyle) {
  for (const decl of text.split(';')) {
    const i = decl.indexOf(':');
    if (i < 0) continue;
    const k = decl.slice(0, i).trim().toLowerCase();
    if (ART_PROPS.includes(k)) into[k] = decl.slice(i + 1).trim();
  }
  return into;
}
/** Class rules from the drawing's <style>s (".cls-1 { fill: none }", as Illustrator writes): class name to props. */
let classRules = new Map<string, ArtStyle>();
function readClassRules(root: XmlElement) {
  const rules = new Map<string, ArtStyle>();
  const styles = root.getElementsByTagName('style');
  for (let k = 0; k < styles.length; k++) {
    const css = (styles[k].textContent || '').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const m of css.matchAll(/([^{}]+)\{([^}]*)\}/g))
      for (const sel of m[1].split(',')) {
        const name = /^\s*\.([\w-]+)\s*$/.exec(sel)?.[1];
        if (name) rules.set(name, declarations(m[2], { ...(rules.get(name) ?? {}) }));
      }
  }
  return rules;
}
function styleOf(el: XmlElement, inherited: ArtStyle): ArtStyle {
  const s: ArtStyle = { ...inherited };
  for (const c of (el.getAttribute('class') || '').split(/\s+/)) Object.assign(s, classRules.get(c));
  for (const p of ART_PROPS) if (el.hasAttribute(p)) s[p] = el.getAttribute(p)!.trim(); // hasAttribute checked
  return declarations(el.getAttribute('style') || '', s);
}

/** Where a point lands after a transform string (svgpath applies it to a one-point path). */
function transformed(transform: string, x: number, y: number): Vec2 {
  const out: Vec2[] = [];
  svgpath('M' + x + ' ' + y)
    .transform(transform)
    .iterate((seg) => {
      out.push([seg[1] as number, seg[2] as number]);
    });
  return out[0];
}

const ART_LABELS: Record<string, string> = { path: 'Path', g: 'Group', rect: 'Rectangle', circle: 'Circle', ellipse: 'Ellipse', polygon: 'Polygon', polyline: 'Polyline', line: 'Line', text: 'Text' };

/**
 * Reads an SVG as layered artwork in mm (drawings/art.ts): top-level groups are its layers (Inkscape and
 * Illustrator both write them so), each element directly in a layer is an item, with its fill rule;
 * texts keep their font, to be outlined in the page.
 *
 * With `colours` each fill keeps the colour the drawing gives it, a shape left open is closed as a viewer
 * paints it, and lines are said to be left out.
 */
export function readSvgArt(text: string, colours = false): Art {
  if (/<!ENTITY\b/i.test(text)) throw Error('SVG entity declarations are unsupported. Export plain SVG geometry.');
  const doc = new DOMParser({
    onError(level, msg) {
      if (level !== 'warning') throw Error(msg);
    },
  }).parseFromString(text, 'image/svg+xml');
  const root = doc.documentElement;
  if (root?.localName !== 'svg') throw Error('File does not contain an SVG drawing.');
  const page = viewport(root);
  classRules = readClassRules(root);
  const warnings = new Set<string>(page.warning ? [page.warning] : []);
  const layers: string[] = [];
  const items: ArtItem[] = [];
  const store: SvgDrawing = { paths: [], pointCount: 0, warnings, circuit: false, circuitOptions: null, circuitMeta: null };
  let n = 0;
  const hidden = (s: ArtStyle) => s.display === 'none' || s.visibility === 'hidden';
  const nameOf = (el: XmlElement) => el.getAttribute('inkscape:label') || el.getAttribute('data-name') || el.getAttribute('id') || '';

  /** Adds an element's shapes (all of a group's) to an item; its texts become items of their own. */
  function collect(el: XmlElement, transform: string, inherited: ArtStyle, item: ArtItem, texts: ArtItem[], depth: number) {
    if (depth > 128) throw Error('SVG is too deeply nested.');
    if (ignored.has(el.localName!)) return; // an element always has a local name
    const style = styleOf(el, inherited);
    if (hidden(style)) return;
    if (el.hasAttribute('clip-path') || el.hasAttribute('mask')) warnings.add('Clipping paths and masks were ignored: the shapes are taken whole.');
    if (el.hasAttribute('transform')) transform += ' ' + checkTransform(el.getAttribute('transform')!); // hasAttribute checked
    const tag = el.localName;
    if (tag === 'g' || tag === 'a' || tag === 'switch') {
      for (let c = el.firstChild; c; c = c.nextSibling) if (c.nodeType === 1) collect(c as XmlElement, transform, style, item, texts, depth + 1);
      return;
    }
    if (tag === 'text') {
      readText(el, transform, style, item.layer, texts);
      return;
    }
    const data = shapePath(el);
    if (data === undefined) {
      warnings.add('Skipped SVG element <' + tag + '>. Convert it to paths for import.');
      return;
    }
    if (!data) return;
    store.paths = [];
    readPath(data, transform, item.layer, store);
    const fill = style.fill ?? 'black', painted = colours && fill !== 'none';
    if (colours && style.stroke && style.stroke !== 'none') warnings.add('Lines');
    const isClosed = (p: SvgPath) => p.closed || (painted && p.points.length > 2) || (p.points.length > 2 && Math.hypot(p.points[0][0] - p.points[p.points.length - 1][0], p.points[0][1] - p.points[p.points.length - 1][1]) < 1e-6);
    const closed = store.paths.filter(isClosed);
    item.open += store.paths.length - closed.length;
    const loops = closed.map((p) => cleanRing(p.points)).filter((r) => r.length > 2);
    if (!loops.length) return;
    if (fill === 'none') item.outlines.push(...loops);
    else item.fills.push({ loops, rule: style['fill-rule'] === 'evenodd' ? 'evenodd' : 'nonzero', ...(colours && { colour: fill }) });
  }

  function readText(el: XmlElement, transform: string, style: ArtStyle, layer: string, texts: ArtItem[]) {
    const first = (v: string | null) => numbers(v)[0] ?? 0;
    // A text with positioned tspans is one text per tspan; otherwise the whole text.
    const runs: { el: XmlElement; style: ArtStyle; x: number; y: number }[] = [];
    let x = first(el.getAttribute('x')),
      y = first(el.getAttribute('y'));
    const spans: XmlElement[] = [];
    for (let c = el.firstChild; c; c = c.nextSibling) if (c.nodeType === 1 && (c as XmlElement).localName === 'tspan') spans.push(c as XmlElement);
    if (spans.some((s) => s.hasAttribute('x') || s.hasAttribute('y')))
      for (const s of spans) {
        x = s.hasAttribute('x') ? first(s.getAttribute('x')) : x;
        y = s.hasAttribute('y') ? first(s.getAttribute('y')) : y;
        runs.push({ el: s, style: styleOf(s, style), x, y });
      }
    else runs.push({ el, style, x, y });
    for (const r of runs) {
      const content = (r.el.textContent || '').replace(/\s+/g, ' ').trim();
      if (!content || hidden(r.style)) continue;
      const size = lengthMm(r.style['font-size'] || '16') / pxMm;
      const o = transformed(transform, r.x, r.y),
        ux = transformed(transform, r.x + 1, r.y),
        up = transformed(transform, r.x, r.y - size);
      const weight = r.style['font-weight'] || '';
      texts.push({
        id: 'item-' + ++n,
        label: '"' + content.slice(0, 40) + '"',
        layer,
        fills: [],
        outlines: [],
        open: 0,
        text: {
          text: content,
          font: (r.style['font-family'] || '').split(',')[0].replace(/['"]/g, '').trim(),
          bold: weight === 'bold' || weight === 'bolder' || Number(weight) >= 600,
          italic: /italic|oblique/.test(r.style['font-style'] || ''),
          height: Math.hypot(up[0] - o[0], up[1] - o[1]),
          em: true,
          widthFactor: 1,
          x: o[0],
          y: o[1],
          rotation: Math.atan2(ux[1] - o[1], ux[0] - o[0]),
          align: r.style['text-anchor'] === 'middle' ? 'center' : r.style['text-anchor'] === 'end' ? 'right' : 'left',
          valign: 'baseline',
          lineSpacing: 1.2,
        },
      });
    }
  }

  function layerOf(el: XmlElement, transform: string, style: ArtStyle) {
    const name = nameOf(el) || 'Layer ' + (layers.length + 1);
    const layer = layers.includes(name) ? name + ' ' + (layers.length + 1) : name;
    layers.push(layer);
    if (el.hasAttribute('transform')) transform += ' ' + checkTransform(el.getAttribute('transform')!); // hasAttribute checked
    for (let c = el.firstChild; c; c = c.nextSibling) {
      if (c.nodeType !== 1) continue;
      const child = c as XmlElement;
      if (ignored.has(child.localName!)) continue; // an element always has a local name
      const item: ArtItem = { id: 'item-' + ++n, label: nameOf(child) || (ART_LABELS[child.localName!] ?? 'Shape'), layer, fills: [], outlines: [], open: 0 };
      const texts: ArtItem[] = [];
      collect(child, transform, style, item, texts, 1);
      if (item.fills.length || item.outlines.length || item.open) items.push(item);
      items.push(...texts);
    }
  }

  // Top-level groups are layers; anything else at the top goes on one "Drawing" layer.
  const rootStyle = styleOf(root, {});
  const loose: XmlElement[] = [];
  for (let c = root.firstChild; c; c = c.nextSibling) {
    if (c.nodeType !== 1) continue;
    const el = c as XmlElement;
    if (ignored.has(el.localName!) || hidden(styleOf(el, rootStyle))) continue; // an element always has a local name
    if (el.localName === 'g') layerOf(el, page.transform, styleOf(el, rootStyle));
    else loose.push(el);
  }
  if (loose.length) {
    const wrap = doc.createElementNS('http://www.w3.org/2000/svg', 'g');
    wrap.setAttribute('id', 'Drawing');
    for (const el of loose) wrap.appendChild(el.cloneNode(true));
    layerOf(wrap, page.transform, rootStyle);
  }
  if (items.some((i) => i.open)) warnings.add('Some lines are open; only closed shapes can be extruded.');
  if (!items.some(extrudable)) throw Error('This drawing has no closed shapes or text Foundry can extrude.');
  return { items, layers: layers.filter((l) => items.some((i) => i.layer === l)), warnings: [...warnings] };
}
