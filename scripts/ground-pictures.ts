// The pictures of the ground's and the rocks' settings in the Track Planner:
// every fence, gate, cap, wall, ready-made look and rock face, made with the
// same code as what is printed, saved small as WebP in src/assets/ground/.
// Run whenever one of them changes: node scripts/ground-pictures.ts [name ...]
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import Module from 'manifold-3d';
import { chromium } from 'playwright-core';
import { build } from 'vite';
import { FLOOR_MATERIALS } from '../src/building-colours.ts';
import { FENCE_CAPS, FENCE_GATES, FENCE_LINES, FENCE_STYLES, FENCE_TOPS, fenceDepth, fenceGate, fenceSection, hungLeaf, isWooden, type FenceLook } from '../src/geometry/garden-fence.ts';
import { EDGE_FACES, FACE_COLOURS } from '../src/geometry/ground-edge.ts';
import { standFence } from '../src/geometry/ground-fence.ts';
import { GROUND_DEFAULTS, buildGround, checkGround, planGround, type Ground } from '../src/geometry/ground.ts';
import { dropShape, flatRelief, saveRelief } from '../src/geometry/relief.ts';
import { ROCK_FACES } from '../src/geometry/rock-shapes.ts';
import { LEVEL_DEFAULTS, ROCK_DEFAULTS, buildRock, checkRock, type RockLevel } from '../src/geometry/rocks.ts';
import { GROUND_LOOKS, withLook } from '../src/ground-looks.ts';
import { fenceTint } from '../src/planner-ground.ts';
import { ROCK_LOOKS } from '../src/planner-rocks.ts';
import type { Manifold, Vec2, Wasm } from '../src/types.ts';

const SIZE: [number, number] = [176, 116]; // twice the size it shows at
const only = process.argv.slice(2), wasm = (await Module()) as unknown as Wasm;
(wasm as unknown as { setup(): void }).setup();
type Paint = (at: readonly number[], up: number) => number;
interface Shown { solid: Manifold; paint: number | Paint }
const WOOD = 0x9c7d5b, STEEL = 0xa9b0b6, ROCK = 0x97938c, GRASS = FLOOR_MATERIALS.lawn.face;

const pictures: [name: string, from: [number, number, number], make: () => Shown[]][] = [];
const shot = (name: string, from: [number, number, number], make: () => Shown[]) => pictures.push([name, from, make]);
const keep = <T>(solid: T): T => solid; // the script ends after this

/* Fences, and what they can have on them. */
const look = (style: FenceLook['style'], set: Partial<FenceLook> = {}): FenceLook => ({ style, height: 30, post: 3.2, postEvery: 26, board: 0, gap: 0, top: 'pointed', line: 'level', cap: 'none', trellis: false, concrete: false, peg: 2.4, pegLong: 0.5, ...set });
const colour = (style: string) => (style === 'picket' ? 0xe8e5dc : isWooden(style) ? WOOD : style === 'iron' || style === 'railing' ? 0x8d949c : style === 'chain' || style === 'mesh' ? 0x7f9a86 : STEEL);
const section = (l: FenceLook, len: number) => fenceSection(wasm, keep, l, len, { end: true });
const FRONT: [number, number, number] = [-0.42, -1, 0.3];
for (const [style] of FENCE_STYLES) shot('fence-' + style, FRONT, () => [{ solid: section(look(style), 54), paint: colour(style) }]);
for (const [cap] of FENCE_CAPS) shot('cap-' + cap, [-0.5, -1, 0.45], () => { const s = section(look('rails', { cap, post: 7, postEvery: 90 }), 80); return [{ solid: s.trimByPlane([0, 0, 1], 15).trimByPlane([-1, 0, 0], -19), paint: WOOD }]; });
for (const [top] of FENCE_TOPS) shot('top-' + top, FRONT, () => [{ solid: section(look('picket', { top, board: 5, gap: 2.2, postEvery: 60 }), 38).trimByPlane([0, 0, 1], 13), paint: 0xe8e5dc }]);
for (const [line] of FENCE_LINES) shot('line-' + line, FRONT, () => [{ solid: section(look('picket', { line, postEvery: 60 }), 52), paint: 0xe8e5dc }]);
for (const [gate] of FENCE_GATES) shot('gate-' + gate, FRONT, () => {
  const l = look('picket', { height: 28 }), wide = 52, { frame, leaves } = fenceGate(wasm, keep, l, wide, gate, false), out: Shown[] = [{ solid: frame, paint: 0xe8e5dc }];
  // Ajar, so that you see how each one opens.
  leaves.forEach((leaf, i) => out.push({ solid: hungLeaf(keep, leaf, i > 0, gate, 'ajar', fenceDepth(l)), paint: 0xd8d3c6 }));
  return out;
});

/* Grounds: a corner of one, with its texture and its fence. */
const box = (w: number, d: number): Vec2[] => [[0, 0], [w, 0], [w, d], [0, d]];
function ground(set: Partial<Ground>, w: number, d: number, change: (g: Ground) => Ground = (g) => g): Shown[] {
  const g = change(checkGround({ ...GROUND_DEFAULTS, id: 'g-1', name: 'Ground', kind: 'area', at: [w / 2, d / 2], points: box(w, d), curved: false, corner: 0, levelWithRoad: false, height: 8, hollow: false, numbers: false, ...set }));
  const site = { track: [] }, plan = planGround(wasm, g, site, null), of = (id: string) => FLOOR_MATERIALS[id] ?? { face: 0xaeaaa1, joint: 0x77756f }, m = of(g.texture), side = FACE_COLOURS[g.face] ?? m.face, hills = !!g.hills;
  const paint: Paint = ([, , z], up) => (up < 0.3 ? (z < plan.top - 0.05 && !hills ? side : ROCK) : hills ? (up < 0.8 ? ROCK : m.face) : z < plan.top - 0.12 && g.texture !== 'plain' ? (m.joint ?? m.face) : m.face);
  return [...buildGround(wasm, g, site, null).map((p) => ({ solid: p.solid, paint })), ...(g.fence === 'none' ? [] : standFence(wasm, g, plan.fence).map((p) => ({ solid: p.solid, paint: fenceTint(g).face as number })))];
}
const CORNER: [number, number, number] = [-0.55, -1, 0.85];
for (const l of GROUND_LOOKS) shot('look-' + l.id, CORNER, () =>
  l.id === 'hillside'
    ? ground({}, 190, 130, (g) => checkGround({ ...withLook({ ...g, hills: null }, l.id), hillFlat: 0, hills: saveRelief(([['hill', [70, 72], 120, 46], ['hill', [128, 50], 90, 26]] as const).reduce((r, [shape, at, size, height]) => dropShape(r, { shape, at: [...at], size, height, turn: 0 }), flatRelief())) }))
    : ground({}, 92, 62, (g) => checkGround({ ...withLook(g, l.id), ...(l.set.fence ? { fenceOn: 'outer', fenceInset: 4, fenceHeight: 14, fencePost: 2, fenceSection: 40 } : {}) })));
for (const [face] of EDGE_FACES) shot('wall-' + face, [-0.5, -1, 0.42], () => ground({ face, height: 30, texture: 'plain', faceScale: 110 }, 52, 22));

/* Rocks. */
const outline: Vec2[] = Array.from({ length: 11 }, (_, i) => { const t = (i / 11) * 2 * Math.PI, w = 1 + 0.16 * Math.sin(3 * t + 1); return [62 * w * Math.cos(t), 42 * w * Math.sin(t)]; });
function rock(set: Partial<RockLevel>): Shown[] {
  const { pieces, grass } = buildRock(wasm, checkRock({ ...ROCK_DEFAULTS, id: 'r-1', name: 'Rock', numbers: false, levels: [{ ...LEVEL_DEFAULTS, seed: 11, points: outline, ...set }] }), [], null, { view: true });
  return [...pieces.map((p) => ({ solid: p.solid, paint: set.face === 'smooth' ? GRASS : ROCK })), ...(grass ? [{ solid: grass, paint: GRASS }] : [])];
}
for (const l of ROCK_LOOKS) shot('rock-' + l.id, [-0.35, -1, 0.5], () => rock(l.set));
for (const [face] of ROCK_FACES) shot('stone-' + face, [-0.35, -1, 0.42], () => rock({ face, flat: false, height: 46, steep: face === 'smooth' ? 42 : face === 'stones' ? 60 : 80, block: 26, loose: 0 }));

const wanted = pictures.filter(([name]) => !only.length || only.some((o) => name.startsWith(o)));
const made = await build({ configFile: false, logLevel: 'error', build: { write: false, minify: false, lib: { entry: fileURLToPath(new URL('picture-page.ts', import.meta.url)), formats: ['iife'], name: 'Pictures' } } });
const code = ((Array.isArray(made) ? made[0] : made) as { output: { code: string }[] }).output[0].code;
const executablePath = process.env.SLOT_FORGE_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/chromium'].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const out = new URL('../src/assets/ground/', import.meta.url);
await mkdir(out, { recursive: true });
try {
  const page = await browser.newPage();
  await page.addScriptTag({ content: code });
  for (const [name, from, make] of wanted) {
    const points: number[] = [], colours: number[] = [];
    for (const { solid, paint } of make()) {
      const mesh = solid.getMesh(), at = (i: number) => [0, 1, 2].map((k) => mesh.vertProperties[mesh.triVerts[i] * mesh.numProp + k]);
      for (let i = 0; i < mesh.triVerts.length; i += 3) {
        const [a, b, c] = [at(i), at(i + 1), at(i + 2)], u = b.map((v, k) => v - a[k]), v = c.map((w, k) => w - a[k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], long = Math.hypot(...n) || 1;
        const of = typeof paint === 'number' ? paint : paint(a.map((q, k) => (q + b[k] + c[k]) / 3), n[2] / long), light = [of >> 16, (of >> 8) & 255, of & 255].map((q) => (q / 255) ** 2.2);
        points.push(...a, ...b, ...c);
        colours.push(...light, ...light, ...light);
      }
    }
    const pack = (list: number[]) => Buffer.from(new Float32Array(list).buffer).toString('base64');
    const webp = await page.evaluate((job) => (window as unknown as { Pictures: typeof import('./picture-page.ts') }).Pictures.draw(job), { points: pack(points), colours: pack(colours), from, size: SIZE });
    await writeFile(new URL(name + '.webp', out), Buffer.from(webp.split(',')[1], 'base64'));
    console.log(name);
  }
} finally {
  await browser.close();
}
