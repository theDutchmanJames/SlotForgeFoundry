// A building that fills a bend, in the Track Planner: the list of the bends and
// loops, and the settings in the right panel. What they do is in planner-infill.ts.
import { INFILL } from './geometry/bend-infill.ts';
import { WALL_TEXTURES } from './geometry/building-texture.ts';
import { SCALES, type ModelScale } from './geometry/model-scale.ts';
import type { TrackBend } from './planner-bends.ts';
import { INFILL_ROOFS, STOREY, targetText, type InfillLoop, type InfillSettings, type InfillTarget } from './planner-infill.ts';
import { btn, choose, flip, hint, num, sect } from './planner-panel.ts';
import { esc, icon } from './ui.ts';

export function infillList(bends: readonly TrackBend[], loops: readonly InfillLoop[], chosen: InfillTarget | null, any: boolean) {
  const thumb = (points: readonly (readonly number[])[]) => {
    const xs = points.map((p) => p[0]), ys = points.map((p) => -p[1]), x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x, d = Math.max(...ys) - y, pad = Math.max(w, d) * 0.08;
    return '<svg class="pl-home-thumb" aria-hidden="true" viewBox="' + [x - pad, y - pad, w + 2 * pad, d + 2 * pad].map((v) => v.toFixed(1)).join(' ') + '"><polygon class="pm-building-base" points="' + points.map((p) => p[0].toFixed(1) + ',' + (-p[1]).toFixed(1)).join(' ') + '"/></svg>';
  };
  const row = (key: string, picture: string, name: string, about: string, on: boolean) => '<button type="button" class="pack-piece' + (on ? ' active' : '') + '" data-infill="' + key + '" title="Make a building that fits here">' + picture + '<span><b>' + name + '</b><small>' + esc(about) + '</small></span>' + icon('plus') + '</button>';
  const arc = (b: TrackBend) => Array.from({ length: 25 }, (_, i) => { const t = b.from + ((b.to - b.from) * i) / 24; return [b.centre[0] + b.radius * Math.cos(t), b.centre[1] + b.radius * Math.sin(t)]; });
  const same = (t: InfillTarget) => !!chosen && JSON.stringify(chosen) === JSON.stringify(t);
  return '<div class="pack-group"><h3><span>Fit a building in a bend</span></h3>' +
    bends.map((bend, i) => row('bend-' + i, thumb(arc(bend)), 'Bend ' + (i + 1), targetText({ kind: 'bend', bend }), same({ kind: 'bend', bend }))).join('') +
    loops.map((loop, i) => row('loop-' + i, thumb(loop.ring), loops.length > 1 ? 'Inside loop ' + (i + 1) : 'Inside the loop', targetText({ kind: 'loop', loop }), same({ kind: 'loop', loop }))).join('') +
    (bends.length || loops.length ? '' : '<p class="pl-note">' + (any ? 'A bend that turns ' + INFILL.bend + '° or more, or a closed loop, appears here.' : 'Lay some track first: its bends appear here.') + '</p>') + '</div>';
}
/** What it says under the settings: its size, what is wrong, or that it is being worked out. */
export const fillingText = (now: { error?: string; size?: string } | null) => now?.error ?? (now ? now.size + ' on the table. It is drawn on the plan.' : 'Finding its outline…');
export function infillPanel(name: string, t: InfillTarget, s: InfillSettings, now: { error?: string; size?: string } | null) {
  const f = (key: string) => 'fill-' + key, shown = (v: number) => (Number.isFinite(v) ? v : ''), bend = t.kind === 'bend';
  return '<div class="pl-scope"><div class="pl-who"><h2>' + esc(name) + '</h2>' + btn('fill-cancel', 'Cancel', '', 'secondary') + '</div><p class="scope-state">' + esc(targetText(t)) + '</p></div><div class="property-scroll">' +
    sect('Its outline',
      num(f('gap'), 'Gap to the track', shown(s.gap), 'mm', { min: 0, max: 200 }) +
      (bend ? num(f('deep'), 'How far into the bend', shown(s.deep), 'mm', { min: 20, max: INFILL.most }) + num(f('width'), 'Width, at most', s.width || '', 'mm', { min: 20, max: INFILL.most, placeholder: 'All' }) : '') +
      num(f('walls'), 'Walls in a half turn', shown(s.walls), '', { min: 2, max: 32 }) +
      hint('The gap is from the track, or its border, to the base of the building. More walls make the curve rounder; every one is straight and prints flat.')) +
    sect('The building',
      choose(f('scale'), 'Scale', SCALES.map((v) => [String(v), '1:' + v]), String(s.scale)) +
      num(f('storeys'), 'Storeys', shown(s.storeys), '', { min: 1, max: 4 }) +
      num(f('height'), 'Height of a storey', shown(s.height), 'mm', { min: STOREY[0], max: STOREY[1] }) +
      choose(f('roof'), 'Roof', INFILL_ROOFS, s.roof) +
      (s.roof === 'hip' || s.roof === 'sawtooth' ? num(f('pitch'), 'Slope of the roof', shown(s.pitch), '°', { min: 10, max: 45 }) : '') +
      choose(f('texture'), 'Walls of', WALL_TEXTURES, s.texture) + flip(f('windows'), 'Windows all round', s.windows) + flip(f('door'), 'Door in the longest wall', s.door)) +
    '<p class="pl-note' + (now?.error ? ' warn' : '') + '" data-pl-infill>' + esc(fillingText(now)) + '</p>' +
    '<div class="pl-acts">' + btn('fill-make', 'Place it', 'check', 'primary') + btn('fill-edit', 'Place it and open in Buildings', 'pencil', 'secondary') + '</div>' +
    hint('Its walls, windows and roof can all be changed in Buildings afterwards. When the track changes, choose the bend again to make one that fits.') + '</div>';
}
/** The scale the Buildings page was last set to, remembered in this browser (buildings-page.ts). */
export function keptScale(): ModelScale {
  try {
    return SCALES.find((v) => v === Number(localStorage.getItem('foundry.buildings.scale'))) ?? 32;
  } catch {
    return 32;
  }
}
