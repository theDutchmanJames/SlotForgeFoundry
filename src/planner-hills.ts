// Painting hills on the plan of the Track Planner: the brush and its settings,
// the panel's section for it, and the map of heights.
import { HILL_LIMITS, ROCKS, isLevel, terrain } from './geometry/ground-hills.ts';
import { hillsBy, type Ground } from './geometry/ground.ts';
import { BRUSHES, CELL, HILL_RANGE, SHAPES, contours, dropShape, flatRelief, heat, isFlat, loadRelief, paint, type Brush, type HillShape, type Relief } from './geometry/relief.ts';
import type { Vec2 } from './types.ts';
import type { GroundPlan } from './planner-ground.ts';
import { esc } from './ui.ts';
import { btn, hint, more, num } from './planner-panel.ts';

/** What a press on the plan does, and with what: the same for every ground, until the app closes. */
export interface HillTool {
  tool: Brush | 'shape' | null;
  /** Across, mm. */
  size: number;
  /** How much each touch adds, mm; the brushes that blend take it as a share. */
  strength: number;
  level: number;
  shape: HillShape;
  shapeSize: number;
  shapeHeight: number;
  turn: number;
}
export const hillTool = (): HillTool => ({ tool: null, size: 120, strength: 3, level: 20, shape: 'hill', shapeSize: 200, shapeHeight: 40, turn: 0 });
const TOOL_LIMITS = {
  size: [16, 800, 'Brush size', 'mm'],
  strength: [0.5, 10, 'Strength', ''],
  level: [HILL_RANGE[0], HILL_RANGE[1], 'Level off to', 'mm'],
  shapeSize: [30, 1500, 'Shape width', 'mm'],
  shapeHeight: [2, HILL_RANGE[1], 'Shape height', 'mm'],
  turn: [-360, 360, 'Turn the shape', '°'],
} as const satisfies Partial<Record<keyof HillTool, readonly [number, number, string, string]>>;
const PREFIX = 'h-';
export const isHillField = (field: string | undefined) => !!field?.startsWith(PREFIX);
export function withTool(t: HillTool, field: string, value: string): HillTool {
  const key = field.slice(PREFIX.length);
  if (key === 'shape') return SHAPES.some(([id]) => id === value) ? { ...t, shape: value as HillShape } : t;
  const limits = TOOL_LIMITS[key as keyof typeof TOOL_LIMITS];
  if (!limits) return t;
  const [min, max, label, unit] = limits, n = Number(value);
  if (!value.trim() || !Number.isFinite(n) || n < min || n > max) throw Error(label + ' must be between ' + min + ' and ' + max + (unit && ' ' + unit) + '.');
  return { ...t, [key]: n };
}
/** The relief after a stroke, or a shape put down. */
export function touch(relief: Relief, t: HillTool, at: Vec2, back: boolean): Relief {
  if (!t.tool) return relief;
  if (t.tool === 'shape') return dropShape(relief, { shape: t.shape, at, size: t.shapeSize, height: t.shapeHeight, turn: t.turn });
  const other: Partial<Record<Brush, Brush>> = { raise: 'lower', lower: 'raise', rock: 'soil', soil: 'rock' }, brush = (back && other[t.tool]) || t.tool;
  return paint(relief, [{ brush, at, radius: t.size / 2, amount: brush === 'raise' || brush === 'lower' ? t.strength : Math.min(1, t.strength / 6), level: t.level }]);
}
export const radiusOf = (t: HillTool) => (t.tool === 'shape' ? t.shapeSize : t.size) / 2;

export interface HeatMap {
  href: string;
  box: [number, number, number, number]; // left, top (y down), width, height
  lines: string;
  lowest: number;
  highest: number;
}
const FINE = 4;
/** The heights of a ground as it will be: level beside the track, no lower than it can. */
export function heatMap(g: Ground, relief: Relief, plan: GroundPlan): HeatMap | null {
  g = hillsBy(g, plan.fence);
  const all = plan.outline.flat();
  if ((isFlat(relief) && isLevel(plan.lie)) || !all.length) return null;
  const xs = all.map(([x]) => x), ys = all.map(([, y]) => y), low = (l: number[]) => l.reduce((a, b) => Math.min(a, b), Infinity), high = (l: number[]) => l.reduce((a, b) => Math.max(a, b), -Infinity);
  const level = plan.lie, t = terrain(g, relief, [low(xs), low(ys), high(xs), high(ys)], level.lines, level.under, plan.lowest, level.fall, level.slopes);
  if (!t) return null;
  const { i0, j0, cols, rows, stone } = t.grid, h = new Float32Array(cols * rows);
  let lowest = 0, highest = 0;
  // Without the roughness of the rock: the colours are about the hills.
  const smooth = terrain({ ...g, rockRough: 0 }, relief, [low(xs), low(ys), high(xs), high(ys)], level.lines, level.under, plan.lowest, level.fall, level.slopes)!;
  for (let k = 0; k < h.length; k++) { h[k] = smooth.height(((k % cols) + i0) * FINE, (Math.floor(k / cols) + j0) * FINE); lowest = Math.min(lowest, h[k]); highest = Math.max(highest, h[k]); }
  const canvas = document.createElement('canvas');
  canvas.width = cols;
  canvas.height = rows;
  const ink = canvas.getContext('2d')!, image = ink.createImageData(cols, rows);
  for (let k = 0; k < h.length; k++) {
    const i = k % cols, j = Math.floor(k / cols), to = ((rows - 1 - j) * cols + i) * 4, s = Math.min(1, stone[k]);
    // Lit from the upper left, as maps are.
    const light = i && j < rows - 1 ? Math.max(-0.35, Math.min(0.35, (h[k] - h[k - 1] - (h[k + cols] - h[k])) * 0.05)) : 0;
    heat(h[k], Math.min(-10, lowest), Math.max(20, highest)).forEach((c, q) => (image.data[to + q] = Math.max(0, Math.min(255, (c * (1 - 0.88 * s) + ((i + j) % 4) * 9 * s + 92 * 0.88 * s) * (1 + light)))));
    image.data[to + 3] = Math.abs(h[k]) < 0.05 && s < 0.02 ? 0 : 235;
  }
  ink.putImageData(image, 0, 0);
  const n = (v: number) => Number(v.toFixed(1)), every = highest - lowest > 120 ? 20 : highest - lowest > 40 ? 10 : 5;
  const made: Relief = { i0: 0, j0: 0, cols: 0, rows: 0, high: new Float32Array(0), rock: new Float32Array(0) };
  // The lines at the heights as they will be, on the grid the hills are kept in.
  const step = CELL / FINE, a = Math.ceil(i0 / step), b = Math.ceil(j0 / step);
  Object.assign(made, { i0: a, j0: b, cols: Math.floor((cols - 1 - (a * step - i0)) / step) + 1, rows: Math.floor((rows - 1 - (b * step - j0)) / step) + 1 });
  made.high = Float32Array.from({ length: made.cols * made.rows }, (_, k) => h[((Math.floor(k / made.cols) + b) * step - j0) * cols + ((k % made.cols) + a) * step - i0]);
  made.rock = new Float32Array(made.high.length);
  return {
    href: canvas.toDataURL(),
    box: [n((i0 - 0.5) * FINE), n(-(j0 + rows - 0.5) * FINE), cols * FINE, rows * FINE],
    lines: contours(made, every).filter(([v]) => v).map(([, x0, y0, x1, y1]) => 'M' + n(x0) + ',' + n(-y0) + 'L' + n(x1) + ',' + n(-y1)).join(''),
    lowest,
    highest,
  };
}

const field = (t: HillTool, key: keyof typeof TOOL_LIMITS) => { const [min, max, label, unit] = TOOL_LIMITS[key]; return num(PREFIX + key, label, t[key], unit, { min, max }); };
const NAMES: Record<string, string> = Object.fromEntries([...BRUSHES, ['shape', 'Ready shape']]);
const css = (c: readonly number[]) => 'rgb(' + c.join(',') + ')';
/** The panel's section: the brushes, what the chosen one takes, and how the hills are made. */
export function hillFields(g: Ground, t: HillTool, made: GroundPlan | undefined, map: HeatMap | null, grounds: (key: keyof typeof HILL_LIMITS) => string) {
  const has = !!g.hills, on = t.tool, climbs = g.climb > 0 || g.outer === 'slope';
  const legend = map ? '<div class="pl-heat"><span>' + Math.round(map.lowest) + '</span><i style="background:linear-gradient(90deg,' + Array.from({ length: 9 }, (_, i) => { const lo = Math.min(-10, map.lowest), hi = Math.max(20, map.highest); return css(heat(map.lowest + ((map.highest - map.lowest) * i) / 8, lo, hi)); }).join(',') + ')"></i><span>' + Math.round(map.highest) + ' mm</span></div>' : '';
  return (
    hint('For cliffs, ledges, boulders and hills choose Draw a rock in the list on the left.') +
    more('Paint heights by hand', hint('For hollows, ponds and gentle slopes in the ground itself.') +
    '<div class="pl-brushes" role="group" aria-label="Paint with">' +
    Object.entries(NAMES).map(([id, name]) => '<button type="button" class="secondary" data-pl="hill-' + id + '" aria-pressed="' + (on === id) + '">' + esc(name) + '</button>').join('') +
    '</div>' +
    (on
      ? hint(on === 'shape' ? 'Click the plan to put it down.' : 'Drag over the plan to paint.' + (on === 'raise' || on === 'lower' || on === 'rock' || on === 'soil' ? ' Hold Shift for the opposite.' : '')) +
        (on === 'shape'
          ? '<label class="field"><span>Shape</span><select data-pl-field="' + PREFIX + 'shape">' + SHAPES.map(([id, name]) => '<option value="' + id + '"' + (id === t.shape ? ' selected' : '') + '>' + name + '</option>').join('') + '</select></label>' + field(t, 'shapeSize') + field(t, 'shapeHeight') + (t.shape === 'ridge' || t.shape === 'bank' ? field(t, 'turn') : '')
          : field(t, 'size') + field(t, 'strength') + (on === 'level' ? field(t, 'level') : '')) +
        hint('Drag with the right mouse button to move the plan.') +
        btn('hill-stop', 'Stop painting', 'check', 'secondary wide')
      : hint('Choose what to paint with, then drag over the plan. The colours show how high it is.'))) +
    legend +
    (made ? '<p class="pl-note">It can go down ' + Math.round(-made.lowest * 10) / 10 + ' mm here' + (made.lowest > -10 ? '. For deeper hollows make the ground higher.' : '.') + '</p>' : '') +
    (has || climbs
      ? grounds('hillFlat') + grounds('hillEase') + hint('Beside the track, a fence and a building the ground stays level, so that everything still fits.') +
        '<label class="field"><span>Kind of rock</span><select data-pl-field="g-rockKind">' + ROCKS.map(([id, name]) => '<option value="' + id + '"' + (id === g.rockKind ? ' selected' : '') + '>' + name + '</option>').join('') + '</select></label>' +
        grounds('rockFrom') + hint('90° leaves rock only where you paint it.') + grounds('rockRough') +
        (has ? btn('hill-flat', 'Make it all flat again', 'reset', 'secondary wide') : '')
      : '')
  );
}
export const reliefOf = (g: Ground | undefined): Relief => (g?.hills ? loadRelief(g.hills) : flatRelief());
