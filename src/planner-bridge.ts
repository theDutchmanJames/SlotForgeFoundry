// A long bridge in a layout: a row of straights that climbs, or runs high, as
// one line, with trusses and pillars under it (geometry/truss-bridge.ts). The
// road pieces stay as they are and still print flat.
import { choose, flip, hint, num, sect, btn, type Shown } from './planner-panel.ts';
import { fitPlate } from './geometry/plate.ts';
import { hasSlope } from './geometry/slope.ts';
import { canRamp, endKey, endsOf, pitch, setElevation, surfaces, type Defs, type Layout } from './planner-model.ts';
import { ARCH_KINDS, BRACE_KINDS, STONE_KINDS } from './geometry/stone-fascia.ts';
import { FACES, PILLAR_KINDS, pillarsFor, pillarsOf, settingsFor, TRUSS_DEFAULTS, TRUSS_KINDS, TRUSS_LIMITS, TRUSS_PLACES, trussNotes, validateTruss, type BridgeRun, type LayoutBridge, type TrussSettings } from './geometry/truss-bridge.ts';
import type { Vec2 } from './types.ts';

/** A row of straights in one line, from its lower end. */
export interface Chain { ids: string[]; /** Whether each is passed from its end B to its end A. */ back: boolean[]; length: number; a: number; b: number }
type Rows = ReturnType<typeof surfaces>;
const plain = Error;
/** The chosen sections as one straight row. Says in plain words why they are none. */
export function chainOf(layout: Pick<Layout, 'nodes'>, defs: Defs, ids: Iterable<string>): Chain {
  const own = new Set(ids), nodes = layout.nodes.filter((n) => own.has(n.id)), { joints } = endsOf(layout, defs), byId = new Map(nodes.map((n) => [n.id, n]));
  if (!nodes.length) throw plain('Choose the straights of the bridge.');
  if (nodes.some((n) => !canRamp(n, defs.get(n.source)!))) throw plain('Only plain straights go in a long bridge. Corners at its ends stay outside it.');
  const next = (id: string, end: number) => { const mate = joints.get(endKey(id, end)); return mate && byId.has(mate.id) ? mate : null; };
  const first = nodes.find((n) => !next(n.id, 0) || !next(n.id, 1));
  if (!first) throw plain('These sections do not lie in one row.');
  const order: string[] = [], back: boolean[] = [];
  let id = first.id, enter = next(first.id, 0) ? 1 : 0;
  for (;;) {
    order.push(id);
    back.push(enter === 1);
    const mate = next(id, 1 - enter);
    if (!mate) break;
    if (order.includes(mate.id)) throw plain('These sections do not lie in one row.');
    id = mate.id;
    enter = mate.i;
  }
  if (order.length !== nodes.length) throw plain('Choose straights that follow each other without a gap.');
  const places = order.map((q, i) => endsAt(byId.get(q)!, defs, back[i])), way = ([a, b]: readonly [Vec2, Vec2]) => Math.atan2(b[1] - a[1], b[0] - a[0]);
  if (places.some((p) => Math.abs(Math.sin(way(p) - way(places[0]))) > 0.005 || Math.cos(way(p) - way(places[0])) < 0)) throw plain('A long bridge is straight. These sections turn.');
  const h = (i: number, far: boolean) => byId.get(order[i])!.h[back[i] === far ? 0 : 1], length = places.reduce((sum, [a, b]) => sum + Math.hypot(b[0] - a[0], b[1] - a[1]), 0);
  const a = h(0, false), b = h(order.length - 1, true);
  if (b < a) return { ids: order.reverse(), back: back.reverse().map((q) => !q), length, a: b, b: a };
  return { ids: order, back, length, a, b };
}
/** Where a straight begins and ends on the table. */
function endsAt(n: Layout['nodes'][number], defs: Defs, back: boolean): readonly [Vec2, Vec2] {
  const { ports } = defs.get(n.source)!.sections[n.index], { pose } = n, c = Math.cos(pose.a), s = Math.sin(pose.a);
  const [a, b] = ports.map(({ xy: [x, y0] }): Vec2 => { const y = pose.flip ? -y0 : y0; return [pose.x + c * x - s * y, pose.y + s * x + c * y]; });
  return back ? [b, a] : [a, b];
}
/** Lays the row from one height to the other in one line, and what is joined to it along. */
export function liftChain(layout: Layout, defs: Defs, chain: Chain, a: number, b: number) {
  if (![a, b].every((v) => Number.isFinite(v) && v >= 0 && v <= 500)) throw plain('Enter heights from 0 to 500 mm.');
  const byId = new Map(layout.nodes.map((n) => [n.id, n])), at = (x: number) => Number((a + ((b - a) * x) / chain.length).toFixed(3));
  // What is joined to its two ends now, before they move: ends at another height are no joint.
  const { joints } = endsOf(layout, defs), last = chain.ids.length - 1;
  const beside = [joints.get(endKey(chain.ids[0], chain.back[0] ? 1 : 0)), joints.get(endKey(chain.ids[last], chain.back[last] ? 0 : 1))];
  let x = 0;
  chain.ids.forEach((id, i) => {
    const n = byId.get(id)!, [p, q] = endsAt(n, defs, chain.back[i]), from = at(x);
    x += Math.hypot(q[0] - p[0], q[1] - p[1]);
    n.h = chain.back[i] ? [at(x), from] : [from, at(x)];
    n.supports = 0;
  });
  beside.forEach((mate, k) => {
    if (!mate) return;
    // The two road surfaces meet, as setElevation has it. A straight only moves the end that touches; anything else goes up whole.
    const n = byId.get(mate.id)!, there = defs.get(n.source)!, own = defs.get(byId.get(chain.ids[k ? last : 0])!.source)!;
    const level = Math.max(0, Number(((k ? b : a) + own.track.params.height - there.track.params.height - (there.sections[n.index].ports[mate.i]?.baseZ ?? 0)).toFixed(3)));
    const h = canRamp(n, there) ? n.h.map((v, i) => (i === mate.i ? level : v)) : [level, level];
    setElevation(layout, defs, n.id, h[0], h[1], Math.max(...h) > 0 ? Math.max(1, n.supports) : 0);
  });
}
/** The road a bridge carries now. Throws with the reason when its row was broken up. */
export function runOf(layout: Layout, defs: Defs, rows: Rows, bridge: Pick<LayoutBridge, 'nodes' | 'settings'>): BridgeRun {
  const chain = chainOf(layout, defs, bridge.nodes), byRow = new Map(rows.map((r) => [r.n.id, r])), own = new Set(chain.ids), first = byRow.get(chain.ids[0])!;
  const [start, one] = endsAt(first.n, defs, chain.back[0]), angle = Math.atan2(one[1] - start[1], one[0] - start[0]), c = Math.cos(angle), s = Math.sin(angle), slope = (chain.b - chain.a) / chain.length, joints = [0];
  let high = 0, left = 0, right = 0;
  chain.ids.forEach((id, i) => {
    const row = byRow.get(id)!, [p, q] = endsAt(row.n, defs, chain.back[i]), x0 = joints.at(-1)!;
    joints.push(x0 + Math.hypot(q[0] - p[0], q[1] - p[1]));
    const now = Math.abs(pitch(row.n, row.def).slope) * (row.n.h[chain.back[i] ? 0 : 1] >= row.n.h[chain.back[i] ? 1 : 0] ? 1 : -1);
    if (Math.abs(now - slope) > 0.002 || Math.abs(row.n.h[chain.back[i] ? 1 : 0] - (chain.a + slope * x0)) > 0.1) throw plain('The road of this bridge no longer climbs in one line. Set its heights again.');
    high = Math.max(high, row.def.track.params.height);
    for (const ring of row.polys) for (const [x, y] of ring) { const v = (y - start[1]) * c - (x - start[0]) * s; left = Math.max(left, v); right = Math.max(right, -v); }
  });
  const run: BridgeRun = { joints, origin: start, angle, start: chain.a + high * (1 - Math.hypot(1, slope)), slope, left, right, high };
  // A foot needs room beside whatever road runs below.
  const reach = bridge.settings.size / 2 + 12, others = rows.filter((r) => !own.has(r.n.id));
  const taken = joints.map((x, i) => {
    const mid = i === 0 ? x + reach : i === joints.length - 1 ? x - reach : x, box: Vec2[] = [[mid - reach, -right - 5], [mid + reach, -right - 5], [mid + reach, left + 5], [mid - reach, left + 5]];
    const foot = box.map(([u, v]): Vec2 => [start[0] + c * u - s * v, start[1] + s * u + c * v]);
    // The road that runs on from the bridge touches its end: that is not below it.
    return others.some((r) => r.polys.some((ring) => ringsMeet(foot, ring as Vec2[]) && Math.min(...r.n.h) < chain.a + slope * x - 2));
  });
  run.blocked = taken.flatMap((no, i) => (no ? [i] : []));
  return run;
}
/** Whether two outlines lie over each other. */
export function ringsMeet(a: readonly Vec2[], b: readonly Vec2[]) {
  const inside = ([x, y]: Vec2, ring: readonly Vec2[]) => { let hit = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) if (ring[i][1] > y !== ring[j][1] > y && x < ((ring[j][0] - ring[i][0]) * (y - ring[i][1])) / (ring[j][1] - ring[i][1]) + ring[i][0]) hit = !hit; return hit; };
  if (inside(a[0], b) || inside(b[0], a)) return true;
  const side = (p: Vec2, q: Vec2, r: Vec2) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return a.some((p, i) => { const q = a[(i + 1) % a.length]; return b.some((r, j) => { const t = b[(j + 1) % b.length]; return side(p, q, r) * side(p, q, t) < 0 && side(r, t, p) * side(r, t, q) < 0; }); });
}
/** Bridges of which sections were taken away keep the rest, or go. */
export function tidyBridges(layout: Layout) {
  if (!layout.bridges) return;
  const live = new Set(layout.nodes.map((n) => n.id));
  layout.bridges = layout.bridges.map((b) => ({ ...b, nodes: b.nodes.filter((id) => live.has(id)) })).filter((b) => b.nodes.length);
  if (!layout.bridges.length) delete layout.bridges;
}
/** Where the road goes from one slope to another in a sharp bend: the guide lifts out there, or the car touches. */
function kinks(layout: Layout, defs: Defs, bridge: LayoutBridge, run: BridgeRun): string[] {
  const chain = chainOf(layout, defs, bridge.nodes), { joints } = endsOf(layout, defs), last = chain.ids.length - 1, deg = (v: number) => (Math.atan(v) * 180) / Math.PI;
  const at = [joints.get(endKey(chain.ids[0], chain.back[0] ? 1 : 0)), joints.get(endKey(chain.ids[last], chain.back[last] ? 0 : 1))].map((mate) => {
    if (!mate) return 0;
    const n = layout.nodes.find((q) => q.id === mate.id)!, def = defs.get(n.source)!;
    // A sloped straight bends by itself.
    if (hasSlope(def.track.params)) return 0;
    const own = canRamp(n, def) ? pitch(n, def).slope * (mate.i ? 1 : -1) : 0;
    return Math.abs(deg(run.slope) - deg(mate === at0(joints, chain) ? own : -own));
  });
  const sharp = at.map((v, k) => (v > 4 ? (k ? 'high' : 'low') : '')).filter(Boolean);
  return sharp.length ? [`At the ${sharp.join(' and the ')} end the road bends ${Math.max(...at).toFixed(0)}° in one sharp kink. Put a sloped straight from Track Set there, or make the climb gentler.`] : [];
}
const at0 = (joints: ReturnType<typeof endsOf>['joints'], chain: Chain) => joints.get(endKey(chain.ids[0], chain.back[0] ? 1 : 0));
/** Tilted, a straight prints longer than it is on the plan. */
function tooLong({ joints, slope, left, right }: BridgeRun, plate: { width: number; depth: number; margin?: number }): string[] {
  const longest = Math.max(...joints.slice(1).map((x, i) => x - joints[i])), fits = (long: number) => fitPlate([[0, 0], [long, 0], [long, left + right], [0, left + right]], plate.width, plate.depth, plate.margin).fits, now = longest * Math.hypot(1, slope);
  return fits(longest) && !fits(now) ? [`On this slope a straight of ${mm(longest)} mm prints ${mm(now)} mm long, and that is too long for your plate. Use shorter straights, or a gentler climb.`] : [];
}
export interface BridgeState { bridge: LayoutBridge; name: string; run?: BridgeRun; problem?: string; notes: string[] }
/** Every bridge as it stands, or why it cannot. */
export const bridgeStates = (layout: Layout, defs: Defs, rows: Rows, plate?: { width: number; depth: number; margin?: number }): BridgeState[] =>
  (layout.bridges ?? []).map((saved, i) => {
    // A layout from before a setting was there gets its standard.
    const bridge = { ...saved, settings: { ...TRUSS_DEFAULTS, ...saved.settings } };
    const name = 'Bridge ' + (i + 1);
    try { const run = runOf(layout, defs, rows, bridge); return { bridge, name, run, notes: [...trussNotes(run, bridge.settings), ...kinks(layout, defs, bridge, run), ...(plate ? tooLong(run, plate) : [])] }; } catch (e) { return { bridge, name, problem: (e as Error).message, notes: [] }; }
  });

// ---- its menu ----
export const angleOf = (rise: number, length: number) => Number(((Math.atan(rise / length) * 180) / Math.PI).toFixed(1));
const EVERY = [['1', 'Every connection'], ['2', 'Every 2nd connection'], ['3', 'Every 3rd connection'], ['4', 'Every 4th connection'], ['5', 'Every 5th connection'], ['6', 'Every 6th connection'], ['7', 'Every 7th connection'], ['8', 'Every 8th connection']] as const;
const mm = (v: number) => String(Number(v.toFixed(1)));
/** For a row that is no bridge yet. */
export const newBridgePanel = (chain: Chain | null, why: string) =>
  sect('Long bridge', chain
    ? hint((chain.ids.length === 1 ? 'This straight' : 'These ' + chain.ids.length + ' straights in a row') + ', ' + mm(chain.length) + ' mm. Arches of stone, wood or steel, or trusses, and pillars under them.') + btn('bridge-new', 'Build a bridge', 'add', 'secondary wide')
    : hint(why + ' Ctrl-click straights that follow each other, and build one bridge from them.'));
export function bridgePanel(state: BridgeState, chain: Chain | null, v: Shown) {
  const { settings: t, id } = state.bridge, a = v('brA', chain?.a ?? 0), b = v('brB', chain?.b ?? 0), truss = v('brTruss', t.truss), pillar = v('brPillar', t.pillar), glued = Boolean(FACES[truss]), stone = truss === 'stone', limits = (key: keyof typeof TRUSS_LIMITS) => ({ min: TRUSS_LIMITS[key][0], max: TRUSS_LIMITS[key][1] });
  const part = (on: boolean, html: string) => '<div' + (on ? '' : ' hidden') + '>' + html + '</div>', set = state.run && pillarsOf(state.run, t);
  return (
    (state.problem ? '<p class="pl-note warn">' + state.problem + '</p>' : '') +
    sect(state.name, (chain ? hint(chain.ids.length + (chain.ids.length === 1 ? ' straight, ' : ' straights, ') + mm(chain.length) + ' mm long.') : '') +
      num('brA', 'Height at the low end', a, 'mm', { min: 0, max: 500 }) + num('brB', 'Height at the high end', b, 'mm', { min: 0, max: 500 }) + (chain ? num('brDeg', 'Climbs at', v('brDeg', angleOf(Number(b) - Number(a), chain.length)), '°', { min: 0, max: 40 }) : '') +
      hint('Set the height or the angle: the other follows. Where the road bends from level into a slope, use a sloped straight from Track Set.')) +
    sect('Sides', choose('brTruss', 'Kind', TRUSS_KINDS, truss) + part(glued, choose('brArch', 'Arches', ARCH_KINDS, v('brArch', t.arch)) + part(stone, choose('brStone', 'Stones', STONE_KINDS, v('brStone', t.stone))) + part(!stone, choose('brBrace', 'Braces', BRACE_KINDS, v('brBrace', t.brace))) + num('brStones', stone ? 'Size of the stones' : 'Size of the beams', v('brStones', t.stones), '%', limits('stones')) + num('brFace', 'Thickness of the plate', v('brFace', t.face), 'mm', limits('face')) + part(truss !== 'iron', num('brJoint', stone ? 'Depth of the joints' : 'Depth of the grain', v('brJoint', t.joint), 'mm', limits('joint'))) + num('brCrown', stone ? 'Stone above an arch' : 'From an arch to the road', v('brCrown', t.crown), 'mm', limits('crown')) + num('brParapet', stone ? 'Wall above the road' : 'Railing above the road', v('brParapet', t.parapet), 'mm', limits('parapet')) + hint('Flat plates that print ' + (stone ? 'with their stones up' : 'on their back') + '. Glue them to the side of the road and the pillars.')) + part(truss !== 'none' && !glued, choose('brPlace', 'Where', TRUSS_PLACES, v('brPlace', t.place)) + num('brDepth', 'Height of the truss', v('brDepth', t.depth), 'mm', limits('depth')) + num('brThick', 'Thickness', v('brThick', t.thick), 'mm', limits('thick')))) +
    sect('Pillars', choose('brPillar', 'Kind', PILLAR_KINDS.filter(([k]) => pillarsFor(truss).includes(k)), pillarsFor(truss).includes(pillar) ? pillar : settingsFor(truss).pillar) + part(pillar !== 'none', part(truss !== 'none', choose('brEvery', 'A pillar under', EVERY, v('brEvery', String(t.every)))) + num('brSize', glued ? 'Thickness, and width of the legs' : 'Thickness', v('brSize', t.size), 'mm', limits('size')) +
      num('brTall', 'Highest part for your printer', v('brTall', t.tall), 'mm', limits('tall')) + flip('brScrews', 'Screw holes in the feet', v('brScrews', t.screws)) + (set ? hint(set.stands.length + (set.stands.length === 1 ? ' pillar' : ' pillars') + (set.spans.length ? ', longest span ' + mm(Math.max(...set.spans)) + ' mm.' : '.') + (FACES[t.truss] && t.every > 1 && set.spans.length ? ' The faces carry the connections in between: ' + (t.every === 2 ? 'one' : 'up to ' + (t.every - 1)) + ' in each arch.' : '')) : ''))) +
    (state.notes.length ? '<div class="pl-bridge-notes">' + state.notes.map((x) => '<p class="pl-note warn">' + x + '</p>').join('') + '</div>' : '') +
    '<div data-bridge="' + id + '">' + (chain && chain.b > chain.a ? btn('bridge-turn', 'Climb the other way', 'reset', 'secondary wide') : '') + btn('bridge-off', 'Take this bridge away', 'trash', 'secondary wide') + hint('The road stays where it is.') + '</div>'
  );
}
/** The settings the menu asks for. */
export function readBridge(field: (key: string) => { value: string; valueAsNumber: number; checked?: boolean }): TrussSettings {
  const t: TrussSettings = {
    truss: field('brTruss').value, place: field('brPlace').value, depth: field('brDepth').valueAsNumber, thick: field('brThick').valueAsNumber, every: Number(field('brEvery').value),
    pillar: field('brPillar').value, size: field('brSize').valueAsNumber, tall: field('brTall').valueAsNumber, screws: Boolean(field('brScrews').checked),
    face: field('brFace').valueAsNumber, arch: field('brArch').value, crown: field('brCrown').valueAsNumber, parapet: field('brParapet').valueAsNumber, stone: field('brStone').value, stones: field('brStones').valueAsNumber, joint: field('brJoint').valueAsNumber, brace: field('brBrace').value,
  };
  validateTruss(t);
  return t;
}
/** Another kind of side brings the pillars that go with it, where they were still those of the last kind. */
export function bridgeKind(form: HTMLElement, input: HTMLElement & { value: string }, was: string): HTMLInputElement[] {
  if (input.dataset.plField !== 'brTruss') return [];
  const from = settingsFor(was), to = settingsFor(input.value), allowed = pillarsFor(input.value), out: HTMLInputElement[] = [];
  for (const [field, key] of [['brPillar', 'pillar'], ['brEvery', 'every'], ['brSize', 'size']] as const) {
    const el = form.querySelector<HTMLInputElement>('[data-pl-field="' + field + '"]');
    if (!el || (el.value !== String(from[key]) && (key !== 'pillar' || allowed.includes(el.value)))) continue;
    // A list that is drawn for the last kind does not have the new choice yet.
    if (el.value !== String(to[key])) { if (key === 'pillar') (el as unknown as Partial<HTMLSelectElement>).add?.(new Option('', String(to[key]))); el.value = String(to[key]); out.push(el); }
  }
  return out;
}
/** The angle and the height at the high end follow each other while one is typed. */
export function bridgeTyped(form: HTMLElement, input: HTMLInputElement, length: number) {
  const el = (key: string) => form.querySelector<HTMLInputElement>('[data-pl-field="' + key + '"]'), a = el('brA')?.valueAsNumber ?? 0, b = el('brB'), deg = el('brDeg');
  if (!b || !deg || !length) return;
  if (input === deg && Number.isFinite(deg.valueAsNumber)) { b.value = mm(a + length * Math.tan((deg.valueAsNumber * Math.PI) / 180)); b.dispatchEvent(new Event('input', { bubbles: true })); }
  else if ((input === b || input === el('brA')) && document.activeElement !== deg && Number.isFinite(b.valueAsNumber)) deg.value = String(angleOf(b.valueAsNumber - a, length));
}
/** How it goes together, for the print kit. */
export function bridgeSteps(state: BridgeState, parts: readonly { name: string }[]): string {
  const { settings: t } = state.bridge, set = pillarsOf(state.run!, t), lines = [state.name + ', ' + mm(state.run!.joints.at(-1)!) + ' mm long, climbing at ' + angleOf(state.run!.slope, 1) + ' degrees', ''];
  if (set.stands.length) lines.push('1. Stand the feet on the table and build up the pillars. Their numbers count from the low end. A tongue goes in the socket above it, with a drop of glue.', '2. Put the head with the same number on top. Its sloping side is up.');
  const stone = Boolean(FACES[t.truss]);
  if (stone) lines.push('3. Lay the cross beams, if there are any, under the joints that have no pillar. Glue them to the road; the faces will carry them, so glue their ends to those as well.');
  else if (t.truss !== 'none') lines.push('3. Lay the trusses out on each side, in order. Press the splice plates into the holes on their inside, over every cut.', '4. Put the ends of the heads and cross beams through the slots of both trusses. A piece of 1.75 mm filament through the small hole at each end keeps them there.');
  lines.push((stone ? '4' : t.truss !== 'none' ? '5' : '3') + '. Lay the road on top: every joint of the road lies on a head or a beam.', ...(stone ? ['5. Glue the faces to the side of the road and the pillars, from the low end up, their flat back inwards. The end of each strip rests on the leg of the next plate. A joining plate goes on the back, over a cut in a strip.'] : []), '', 'Parts:', ...parts.map((p) => '- ' + p.name), '', ...state.notes);
  return lines.join('\r\n');
}
/** Where one road crosses another: a truss below the upper one takes from the room between them. */
export function underTruss<H extends { a: string; b: string; clearance: number }>(hit: H, layout: Layout): H {
  const high = (id: string) => { const n = layout.nodes.find((x) => x.id === id); return n ? (n.h[0] + n.h[1]) / 2 : 0; }, upper = high(hit.a) >= high(hit.b) ? hit.a : hit.b;
  const over = layout.bridges?.find((b) => b.nodes.includes(upper))?.settings;
  return over && over.truss !== 'none' ? { ...hit, clearance: hit.clearance - (FACES[over.truss] ? (over.crown ?? TRUSS_DEFAULTS.crown) : over.place === 'below' ? over.depth : 10) } : hit;
}
