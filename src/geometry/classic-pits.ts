// Two kits for the pit lane: a row of open pit boxes as circuits had them in
// the fifties and sixties, with a row of signs and flags or a viewing deck on
// top; and a pit wall in sections, with a timing platform, a flag marshal's
// cage, a half gantry and a round podium on a column. x along the lane, y away
// from it, z up. Nothing needs supports.
import { barRing } from './lattice.ts';
import { LETTERING, checkText } from './lettering.ts';
import { plainKind, type PlainPart, type Tools } from './plain-kind.ts';
import { FRONT, LEFT, O, REAR, RIGHT, X, Y, Z, board, rect, thick, words } from './plain-shapes.ts';
import { WALL_TEXTURES, WEAR_LIMITS, painted } from './building-texture.ts';
import { patternOf } from './textures/registry.ts';
import { boxFaces, dressWalls } from './wall-finish.ts';
import { RAILING_STYLES, type RailingStyle } from './railing-panel.ts';
import { detailScale } from './thickness.ts';
import type { Rect } from './container-crane.ts';
import type { Manifold, Ring, Vec2, Vec3 } from '../types.ts';

type OpenPits = { kind: string; bays: number; bayWidth: number; depth: number; height: number; top: string; railing: string; counter: boolean; flags: boolean; text: string; walls: string; wear: number };
export const openPits = plainKind<OpenPits>({
  kind: 'openpits',
  title: 'Classic open pits',
  hint: 'A row of open pit boxes, as many as you like: each has a workbench at the back and a counter to lean on. On top goes a row of name boards, or a viewing deck with a railing. Names go on the boards in turn: put a comma between them. Each box prints on its back; the rest lies flat.',
  defaults: { kind: 'openpits', bays: 4, bayWidth: 62, depth: 58, height: 54, top: 'signs', railing: 'lattice', counter: true, flags: true, text: 'OIL, TYRES, FUEL, PLUGS', walls: 'planks', wear: 0 },
  limits: { bays: [1, 12], bayWidth: [40, 150], depth: [30, 150], height: [36, 120], wear: WEAR_LIMITS },
  counts: ['bays'],
  fields: [
    ['bays', 'Boxes'], ['bayWidth', 'Width of a box'], ['depth', 'Depth'], ['height', 'Height'],
    ['walls', 'Walls', WALL_TEXTURES], ['wear', 'Wear'], ['top', 'On the roof', [['signs', 'Name boards'], ['deck', 'A viewing deck'], ['plain', 'Nothing']]], ['railing', 'Railing', RAILING_STYLES, ['top', 'deck']],
    ['text', 'Names, with commas'], ['counter', 'A counter in each box'], ['flags', 'Flags along the back'],
  ],
  check: (t) => { for (const w of words(t.text)) checkText(w, 'A name board'); },
  footprint: (t) => [0, -8 * detailScale() - thick(1.8) - LETTERING.depth - 0.2, t.bays * t.bayWidth, t.depth + 4 * detailScale()],
  parts(t) {
    const k = detailScale(), names = words(t.text), w = t.bayWidth, D = t.depth, H = t.height, s = thick(2.4), f = thick(3), out = 8 * k, last = t.bays - 1;
    const spec = { band: 1.8 * k, thick: thick(2.4, 1.4), height: 20 * k, post: 2.8 * k, tab: 1.2, style: t.railing as RailingStyle }, inset = Math.max(1.1, 1.2 * k), roof = Math.max(s, 2.6);
    // The railing's panels over box i: along the front and the back, and down the open ends.
    const rails = (T: Tools, i: number) => {
      const x0 = i * w, a = i ? x0 : x0 + inset, c = (i < last ? x0 + w - 0.2 : x0 + w - inset - 0.2), side = D + out - 2 * inset - 2 * spec.thick - 0.6;
      return {
        front: T.railing({ from: [c, -out], dir: [-1, 0], len: c - a, inward: [0, 1], z: H, inset, spec }), back: T.railing({ from: [a, D], dir: [1, 0], len: c - a, inward: [0, -1], z: H, inset, spec }),
        ...(i === 0 && { left: T.railing({ from: [x0, -out + inset + spec.thick + 0.3], dir: [0, 1], len: side, inward: [1, 0], z: H, inset, spec }) }),
        ...(i === last && { right: T.railing({ from: [x0 + w - 0.2, D - inset - spec.thick - 0.3], dir: [0, -1], len: side, inward: [-1, 0], z: H, inset, spec }) }),
      };
    };
    return Array.from({ length: t.bays }, (_, i): PlainPart[] => {
      const x0 = i * w, x1 = x0 + w - 0.2, n = ' ' + (i + 1), away = (i - last / 2) * 8;
      const list: PlainPart[] = [{
        id: 'box-' + (i + 1), name: 'Pit box' + n, role: 'wall', pose: FRONT, apart: [away, 0, 0],
        make: (T) => {
          const bare = T.minus(T.union(T.box(x0, 0, 0, x1, D, H), T.box(x0, -out, H - roof, x1, 0.01, H)), T.box(x0 + s, -1, f, x1 - s, D - s, H - roof));
          // Another texture than boards: on the open ends and on the back wall inside.
          const ends = boxFaces('pits', x0, 0, x1, D, [0, H - roof]);
          // A workbench along the back wall, a shelf over it with its uprights: all rise from the back as it prints, which stays whole behind them.
          const bench = f + (H - f) * 0.36, shelf = f + (H - f) * 0.68, deep = Math.min(12 * k, D * 0.3), b = thick(1.8, 1.2);
          const own = t.walls === 'planks' && !t.wear;
          const shell = own ? bare : dressWalls(T, bare, t.walls, { thick: s, wear: t.wear }, [...(i ? [] : [ends[3]]), ...(i === last ? [ends[1]] : []), { id: 'pits-inside', a: [x0 + s, D - s], dir: [1, 0], inward: [0, 1], length: x1 - x0 - 2 * s, z: [f, H - roof], keep: !patternOf('wall', t.walls) && !t.wear ? [] : [...[bench, shelf].map((z): [number, number, number, number] => [-2, z, x1 - x0, z + b]), [(x1 - x0 - b) / 2 - s, f - 1, (x1 - x0 + b) / 2 - s, bench]] }]);
          const wood = [T.box(x0 + s - 0.01, D - s - deep, bench, x1 - s + 0.01, D - s + 0.01, bench + b), T.box(x0 + s - 0.01, D - s - deep * 0.6, shelf, x1 - s + 0.01, D - s + 0.01, shelf + b), T.box((x0 + x1 - b) / 2, D - s - deep * 0.9, f - 0.01, (x0 + x1 + b) / 2, D - s + 0.01, bench + 0.01)];
          // The front edges of the walls and the roof in the trim's colour.
          const edges = painted(T.own, T.union(T.box(x0, -0.8 * k, 0, x0 + s, 0.01, H - roof + 0.01), T.box(x1 - s, -0.8 * k, 0, x1, 0.01, H - roof + 0.01)), 'trim');
          // Boards on the roof and down the open ends: their joints run up from the plate as it prints.
          const joint = 0.5, cut = 0.5, joints: Manifold[] = [];
          for (let x = x0 + 7 * k; x < x1 - 2 * k; x += 7 * k) joints.push(T.box(x - joint / 2, -out - 1, H - cut, x + joint / 2, D + 1, H + 1));
          for (let z = 7 * k; z < H - 2 * k; z += 7 * k) { if (own && !i) joints.push(T.box(x0 - 1, -1, z - joint / 2, x0 + cut, D + 1, z + joint / 2)); if (own && i === last) joints.push(T.box(x1 - cut, -1, z - joint / 2, x1 + 1, D + 1, z + joint / 2)); }
          const body = T.minus(T.union(shell, edges, painted(T.own, T.union(...wood), 'trim')), ...joints);
          return t.top === 'deck' ? T.minus(body, ...Object.values(rails(T, i)).flatMap((r) => r!.pockets)) : body;
        },
      }];
      const say = names.length ? names[i % names.length] : '';
      if (t.top === 'signs' || (t.top === 'deck' && say)) {
        // On the roof's front edge, or hanging from it under the railing of a deck.
        const high = t.top === 'signs' ? 17 * k : 10 * k, z1 = t.top === 'signs' ? H - roof + high : H, y = -out - thick(1.8);
        list.push({ id: 'sign-' + (i + 1), name: 'Name board' + n, role: 'wall', pose: FRONT, apart: [away, -18, 8], make: (T) => board(T, [x0, z1 - high, x1, z1], y, thick(1.8) - 0.1, say, i % 2 === 0) });
      }
      if (t.counter)
        list.push({
          id: 'counter-' + (i + 1), name: 'Counter' + n, role: 'door', pose: FRONT, apart: [away, -26, 0],
          make: (T) => {
            const a = x0 + s + 0.2, c = x1 - s - Math.min(16 * k, w * 0.28), h = 17 * k, y = 1.2 * k, e = 2.2 * k, d = thick(2);
            const plate = T.box(a, y, f, c, y + d, f + h), panes = Math.max(1, Math.round((c - a) / (20 * k))), p = (c - a - e) / panes;
            const sunk = Array.from({ length: panes }, (_, j) => T.box(a + e + j * p, y - 1, f + e, a + (j + 1) * p, y + 0.6 * k, f + h - 1.8 * e));
            return T.union(T.minus(plate, ...sunk), painted(T.own, T.box(a, y - 0.8 * k, f + h - 1.4 * k, c, y + d, f + h), 'trim'));
          },
        });
      if (t.top === 'deck') {
        const places: Record<string, [string, Vec3, Vec3]> = { front: ['front', FRONT, [away, -14, 14]], back: ['back', REAR, [away, 14, 14]], left: ['left', LEFT, [-14, 0, 14]], right: ['right', RIGHT, [14, 0, 14]] };
        for (const side of ['front', 'back', ...(i === 0 ? ['left'] : []), ...(i === last ? ['right'] : [])])
          list.push({ id: 'rail-' + side + '-' + (i + 1), name: 'Railing, ' + places[side][0] + n, role: 'frame', pose: places[side][1], apart: places[side][2], make: (T) => (rails(T, i) as Record<string, { panel: Manifold }>)[side].panel });
      }
      if (t.flags)
        list.push({
          id: 'flag-' + (i + 1), name: 'Flag' + n, role: 'door', pose: REAR, apart: [away, 20, 6],
          make: (T) => {
            // A pole up the outside of the back wall, a flag blowing from its top.
            const x = (x0 + x1) / 2, p = thick(2.2, 1.8), d = thick(1.6, 1.4), y = D + 0.1, z0 = H - 24 * k, z1 = H + 38 * k, fw = Math.min(20 * k, w * 0.42), fh = 12 * k;
            const wave = (z: number) => Array.from({ length: 13 }, (_, j): Vec2 => [x + p / 2 - 0.05 + (j * fw) / 12, z + Math.sin((j / 12) * Math.PI * 2) * 1.1 * k]);
            return T.union(T.box(x - p / 2, y, z0, x + p / 2, y + d, z1), painted(T.own, T.sweep([...wave(z1 - fh - 1.4 * k), ...wave(z1 - 1.4 * k).reverse()], X, Z, O, Y, y, y + d), i % 2 ? 'trim' : 'door'));
          },
        });
      return list;
    }).flat();
  },
  about: (t, fmt) => 'A row of ' + t.bays + ' open pit box' + (t.bays > 1 ? 'es' : '') + ', ' + fmt(t.bays * t.bayWidth) + ' mm long and ' + fmt(t.depth) + ' mm deep, ' + fmt(t.height) + ' mm to the roof.',
  printing: 'Every part prints without supports: the boxes on their backs, the boards, counters, railings and flags flat.',
  steps: (t) => [
    ...(t.bays > 1 ? ['Glue the pit boxes side by side, in order.'] : []),
    ...(t.counter ? ['Glue a counter into the front of each box against its left wall; the gap beside it is the way in.'] : []),
    ...(t.top === 'signs' ? ['Glue the name boards along the front edge of the roof.'] : t.top === 'deck' ? ['Push the railings into the pockets round the roof, then glue the name boards under the front railing.'] : []),
    ...(t.flags ? ['Glue a flag up the back of each box.'] : []),
  ],
});

type PitWall = { kind: string; count: number; length: number; height: number; fence: boolean; platform: boolean; cage: boolean; gantry: boolean; reach: number; podium: boolean; text: string; fenceStyle: string; railing: string };
type Section = 'plain' | 'platform' | 'cage' | 'gantry' | 'podium';
const sectionsOf = (t: PitWall): Section[] => [...Array.from({ length: t.count }, (): Section => 'plain'), ...(['platform', 'cage', 'gantry', 'podium'] as const).filter((s) => t[s])];
const LABEL: Record<Section, string> = { plain: 'Wall', platform: 'Timing platform', cage: 'Flag marshal’s cage', gantry: 'Half gantry', podium: 'Podium' };
/** Sizes at 1:32: the wall's foot and top, the deck behind it, its height; a cage; the podium's column and deck. */
const WALL = { foot: 15, crest: 7, deck: 34, step: 9, cage: 34, column: 9, disc: 30, up: 52, over: 48 };
/** Under the half gantry's beam, mm at 1:32. */
const BEAM = 88;
const pitWallFoot = (t: PitWall): Rect => { const k = detailScale(); return [0, 0, sectionsOf(t).length * t.length, Math.max(WALL.foot, ...(t.platform || t.cage ? [WALL.foot + WALL.deck + 9] : []), ...(t.podium ? [WALL.foot + 2 * WALL.disc + 2] : []), ...(t.gantry ? [WALL.foot + 15] : [])) * k]; };
export const pitWall = plainKind<PitWall>({
  kind: 'pitwall',
  title: 'Pit wall',
  hint: 'A pit wall in sections that stand end to end: plain ones, as many as you like, and the special ones you tick. The timing platform and the cage stand on a deck behind the wall, the half gantry reaches out over the track, the podium stands on a column. Walls print standing, all the rest flat or as it stands.',
  defaults: { kind: 'pitwall', count: 2, length: 110, height: 22, fence: true, platform: true, cage: true, gantry: true, reach: 130, podium: true, text: 'PIT LANE', fenceStyle: 'mesh', railing: 'bars' },
  limits: { count: [0, 12], length: [80, 180], height: [14, 50], reach: [50, 175] },
  counts: ['count'],
  fields: [['count', 'Plain sections'], ['length', 'Length of a section'], ['height', 'Height of the wall'], ['fence', 'A fence on the wall'], ['fenceStyle', 'Fence', RAILING_STYLES], ['platform', 'Timing platform'], ['railing', 'Railing of the platform', RAILING_STYLES], ['cage', 'Flag marshal’s cage'], ['gantry', 'Half gantry'], ['reach', 'Half gantry reaches out'], ['podium', 'Podium on a column'], ['text', 'Lettering']],
  check: (t) => { checkText(t.text, 'The lettering'); if (!sectionsOf(t).length) throw Error('Pit wall: choose at least one section.'); },
  footprint: (t) => { const [x0, , x1, y1] = pitWallFoot(t); return [x0, t.gantry ? -t.reach : 0, x1, y1]; },
  feet: (t) => { const [x0, y0, x1, y1] = pitWallFoot(t); return t.gantry ? [rect(x0, y0, x1, y1)] : null; },
  over: (t) => (t.gantry ? BEAM * detailScale() : null),
  parts(t) {
    const k = detailScale(), L = t.length, H = t.height, foot = WALL.foot * k, spec = { band: 1.6 * k, thick: thick(2.2, 1.4), height: 24 * k, post: 2.6 * k, tab: 1.2, style: t.fenceStyle as RailingStyle };
    return sectionsOf(t).flatMap((type, i): PlainPart[] => {
      const x0 = i * L + 0.1, x1 = (i + 1) * L - 0.1, mid = (x0 + x1) / 2, n = ' ' + (i + 1), id = '-' + (i + 1), away = i * 10;
      const fenced = t.fence && type !== 'podium', topY = (foot - WALL.crest * k) / 2;
      const fence = (T: Tools) => T.railing({ from: [x1 - 1, topY], dir: [-1, 0], len: L - 2.2, inward: [0, 1], z: H, inset: (WALL.crest * k - spec.thick) / 2, spec });
      const list: PlainPart[] = [{
        id: 'wall' + id, name: LABEL.plain + n, role: 'wall', pose: 'up', apart: [away, 0, 0],
        make: (T) => {
          // Sloped as a concrete barrier: steep at the top, wide at its foot.
          const c = (WALL.crest * k) / 2, m = foot / 2, z1 = Math.min(3 * k, H * 0.2), z2 = Math.min(9 * k, H * 0.5);
          const body = T.sweep([[0, 0], [foot, 0], [foot, z1], [m + c * 1.25, z2], [m + c, H], [m - c, H], [m - c * 1.25, z2], [0, z1]], Y, Z, O, X, x0, x1);
          const band = painted(T.own, T.own(body.intersect(T.box(x0, -1, H - 4 * k, x1, foot + 1, H + 1))), 'door');
          return fenced ? T.minus(T.union(body, band), ...fence(T).pockets) : T.union(body, band);
        },
      }];
      if (fenced) list.push({ id: 'fence' + id, name: 'Fence' + n, role: 'frame', pose: FRONT, apart: [away, 0, 16], make: (T) => fence(T).panel });
      if (type === 'platform' || type === 'cage') {
        const y0 = foot + 0.2, y1 = y0 + WALL.deck * k, dz = WALL.step * k, a = type === 'platform' ? x0 + 8 * k : mid - (WALL.cage * k) / 2, c = type === 'platform' ? x1 - 8 * k : mid + (WALL.cage * k) / 2;
        const rail = { ...spec, height: 22 * k, style: t.railing as RailingStyle }, gap = 20 * k;
        const back = (T: Tools) => T.railing({ from: [a, y1], dir: [1, 0], len: Math.max(12 * k, c - a - gap), inward: [0, -1], z: dz, inset: 1.2, spec: rail });
        list.push({
          id: 'deck' + id, name: LABEL[type] + ', deck', role: 'buildingBase', pose: 'up', apart: [away, 20, 0],
          make: (T) => {
            const steps = T.union(T.box(a, y0, 0, c, y1, dz), T.box(c - gap + 1 * k, y1 - 0.01, 0, c, y1 + 8 * k, dz / 2));
            const treads = Array.from({ length: Math.floor((c - a) / (8 * k)) }, (_, j) => T.box(a + (j + 1) * 8 * k - 0.3, y0 - 1, dz - 0.4, a + (j + 1) * 8 * k + 0.3, y1 + 1, dz + 1));
            return T.minus(steps, ...treads, ...(type === 'platform' ? back(T).pockets : []));
          },
        });
        if (type === 'platform') {
          list.push({ id: 'rail' + id, name: LABEL[type] + ', railing', role: 'frame', pose: REAR, apart: [away, 40, 6], make: (T) => back(T).panel });
          // The timing stand: a desk with a row of screens under a hood, one outline as wide as the stand; it prints on its end.
          const p = Math.min(c - a - 12 * k, 90 * k), xa = mid - p / 2, xb = mid + p / 2;
          list.push({
            id: 'stand' + id, name: 'Timing stand', role: 'wall', pose: LEFT, apart: [away, 14, 26],
            make: (T) => {
              const g = (u: number, v: number): Vec2 => [y0 + 1 * k + u * k, dz + v * k], ring: Ring = [g(0, 0), g(4, 0), g(4, 15), g(16, 15), g(16, 17.5), g(5.5, 19), g(3.5, 33), g(17, 37), g(17, 39.5), g(0, 36)];
              const body = painted(T.own, T.sweep(ring, Y, Z, O, X, xa, xb), 'door'), m = Math.max(2, Math.round(p / (18 * k))), u = p / m;
              // The screens sunk in the sloped face over the desk.
              const dir: Vec3 = [0, -2 / Math.hypot(2, 14), 14 / Math.hypot(2, 14)], into: Vec3 = [0, -dir[2], dir[1]], at: Vec3 = [0, y0 + 6.5 * k, dz + 19 * k];
              const screens = Array.from({ length: m }, (_, j) => T.sweep(rect(xa + j * u + 1.6 * k, 2.5 * k, xa + (j + 1) * u - 1.6 * k, 11.5 * k), X, dir, at, into, -1, 0.6 * k));
              return T.minus(body, painted(T.own, T.union(...screens), 'trim'));
            },
          });
        } else {
          // The cage: a front, a back and two sides of mesh between posts, a roof on them.
          const high = 58 * k, m = thick(2.4), w = c - a, d = y1 - y0 - 2 * k, bar = thick(1.2, 1);
          const panel = (T: Tools, wide: number, door: boolean) => {
            const frame = [rect(0, 0, m, high), rect(wide - m, 0, wide, high), rect(0, high - m, wide, high), ...(door ? [] : [rect(0, 0, wide, m)]), rect(0, high * 0.42, wide, high * 0.42 + m)];
            const lines: Ring[] = [], from = high * 0.42 + m, step = 6 * k;
            if (!door) for (let u = m + step; u < wide - m - 1; u += step) lines.push(rect(u - bar / 2, m - 0.1, u + bar / 2, high - m + 0.1));
            for (let v = door ? from + step : m + step; v < high - m - 1; v += step) lines.push(rect(m - 0.1, v - bar / 2, wide - m + 0.1, v + bar / 2));
            return T.own(T.wasm.CrossSection.union([...(door ? frame.slice(0, 3) : frame), ...lines].map((r) => T.poly(r))));
          };
          const flat = (key: string, name: string, pose: Vec3, apart: Vec3, wide: number, door: boolean, place: (T: Tools, cs: ReturnType<typeof panel>) => Manifold): PlainPart => ({ id: key + id, name: LABEL.cage + ', ' + name, role: 'frame', pose, apart: [away + apart[0], apart[1], apart[2]], make: (T) => place(T, panel(T, wide, door)) });
          const side = d - 2 * m - 0.4, y = y0 + 1 * k;
          list.push(
            flat('cage-front', 'front', FRONT, [0, 14, 20], w, false, (T, cs) => T.sweep(cs, X, Z, [a, 0, dz], Y, y, y + m)),
            flat('cage-back', 'back', REAR, [0, 34, 20], w, true, (T, cs) => T.sweep(cs, X, Z, [a, 0, dz], Y, y + d - m, y + d)),
            flat('cage-left', 'left side', LEFT, [-14, 24, 20], side, false, (T, cs) => T.sweep(cs, Y, Z, [0, y + m + 0.2, dz], X, a, a + m)),
            flat('cage-right', 'right side', RIGHT, [14, 24, 20], side, false, (T, cs) => T.sweep(cs, Y, Z, [0, y + m + 0.2, dz], X, c - m, c)),
            { id: 'cage-roof' + id, name: LABEL.cage + ', roof', role: 'roof', pose: 'up', apart: [away, 24, 44], make: (T) => { const o = 3 * k, z = dz + high + 0.05, q = (v: number, e: number): Vec3[] => [[a - e, y - e, v], [c + e, y - e, v], [c + e, y + d + e, v], [a - e, y + d + e, v]]; return T.own(T.wasm.Manifold.hull([...q(z, o), ...q(z + 1.6 * k, o), ...q(z + 6 * k, -8 * k)])); } },
          );
        }
      }
      if (type === 'gantry') {
        // One flat frame across the track: a braced leg behind the wall and a braced beam out over the lane.
        const m = thick(3.2, 2), b = thick(1.8, 1.4), d = 12 * k, high = 104 * k, y0 = foot + 0.2, y1 = y0 + d, tip = -t.reach, deep = thick(6, 3), z0 = high - 16 * k;
        // Longer than the plate, the beam and the signs are cut: the beam in its middle, each sign off it, so that they hold each other.
        const PLATE = 185, halves = (from: number, to: number, at: number): Vec2[] => (to - from > PLATE ? [[from, at], [at, to]] : [[from, to]]);
        const pieces = halves(tip, y1, tip + (y1 - tip) * 0.5);
        list.push(
          ...pieces.map(([from, to], q): PlainPart => ({
            id: 'gantry' + (pieces.length > 1 ? '-' + 'ab'[q] : '') + id, name: 'Half gantry, frame' + (pieces.length > 1 ? ' ' + (q + 1) + ' of 2' : ''), role: 'frame', pose: LEFT, apart: [away, q ? 0 : pieces.length > 1 ? -10 : 0, 30],
            make: (T) => {
              const rings: Ring[] = [rect(y0, 0, y0 + m, high), rect(y1 - m, 0, y1, high), rect(tip, high - m, y1, high), rect(tip, z0, y1, z0 + m), rect(tip, z0, tip + m, high), rect(y0, 0, y1, m)];
              const cell = (p: Vec2, q: Vec2) => rings.push(barRing(p, q, b));
              const legs = Math.max(2, Math.round(z0 / (15 * k))), lz = (z0 - m) / legs, beams = Math.max(2, Math.round((y0 - tip) / (16 * k))), by = (y0 - tip - m) / beams;
              for (let j = 0; j < legs; j++) cell([j % 2 ? y1 - m / 2 : y0 + m / 2, m / 2 + j * lz], [j % 2 ? y0 + m / 2 : y1 - m / 2, m / 2 + (j + 1) * lz]);
              for (let j = 0; j < beams; j++) cell([tip + m / 2 + j * by, j % 2 ? high - m / 2 : z0 + m / 2], [tip + m / 2 + (j + 1) * by, j % 2 ? z0 + m / 2 : high - m / 2]);
              const whole = T.own(T.wasm.CrossSection.union(rings.map((r) => T.poly(r))));
              return T.sweep(T.own(whole.intersect(T.poly(rect(from, -1, to, high + 1)))), Y, Z, O, X, mid - deep / 2, mid + deep / 2);
            },
          })),
          {
            id: 'gantryfoot' + id, name: 'Half gantry, foot', role: 'buildingBase', pose: 'up', apart: [away, 24, 0],
            // Two cheeks hold the leg upright.
            make: (T) => T.union(...[-1, 1].map((q) => T.box(mid + q * (deep / 2 + 4.1 * k) - 4 * k, y0, 0, mid + q * (deep / 2 + 4.1 * k) + 4 * k, y1, 9 * k)), T.box(mid - deep / 2 - 8 * k, y1 + 0.2, 0, mid + deep / 2 + 8 * k, y1 + 2 * k, 9 * k), ...[-1, 1].map((q) => T.box(mid + q * (deep / 2 + 4.1 * k) - 4 * k, y1 - 0.01, 0, mid + q * (deep / 2 + 4.1 * k) + 4 * k, y1 + 0.21, 9 * k))),
          },
          ...[-1, 1].flatMap((q) => {
            const wide = t.reach - 6 * k, y = tip + 2 * k, cuts = halves(y, y + wide, y + wide * 0.4), side = q < 0 ? 'a' : 'b';
            return cuts.map(([from, to], c): PlainPart => ({
              id: 'gantrysign-' + side + (cuts.length > 1 ? c + 1 : '') + id, name: 'Half gantry, sign' + (q < 0 ? ' one side' : ' other side') + (cuts.length > 1 ? ' ' + (c + 1) + ' of 2' : ''), role: 'wall', pose: q < 0 ? LEFT : RIGHT, apart: [away + q * 16, 0, 30],
              make: (T) => {
                const s = thick(1.6), flat = board(T, [-wide / 2, 0, wide / 2, 20 * k], 0, s, t.text, true);
                // Its face away from the frame, readable from its own side.
                const placed = T.own(T.own(flat.rotate([0, 0, q < 0 ? -90 : 90])).translate([mid + q * (deep / 2 + 0.1 + s), y + wide / 2, high - 18 * k]));
                return cuts.length > 1 ? T.own(placed.intersect(T.box(mid - 50, from, -1, mid + 50, to, high + 20))) : placed;
              },
            }));
          }),
        );
      }
      if (type === 'podium') {
        const r = WALL.disc * k, cy = foot + r + 0.5 * k, up = WALL.up * k, over = WALL.over * k, cr = WALL.column * k, plate = thick(3), edge = Math.max(1.3, 1 * k), disc = (T: Tools, r0: number, r1: number, z0: number, z1: number) => T.own(T.wasm.Manifold.cylinder(z1 - z0, r0, r1, 72).translate([mid, cy, z0]));
        list.push(
          { id: 'column' + id, name: 'Podium, column', role: 'buildingBase', pose: 'up', apart: [away, 0, 0], make: (T) => T.union(disc(T, cr * 1.9, cr * 1.9, 0, 3 * k), disc(T, cr * 1.9, cr, 3 * k - 0.01, 9 * k), disc(T, cr, cr, 0, up)) },
          {
            id: 'disc' + id, name: 'Podium, deck', role: 'wall', pose: 'down', apart: [away, 0, 14],
            make: (T) => T.minus(T.union(disc(T, r, r, up - plate, up), disc(T, cr * 1.5, r * 0.92, up - plate - 10 * k, up - plate + 0.01)), disc(T, cr + 0.15, cr + 0.15, up - plate - 11 * k, up + 1), T.minus(disc(T, r - edge + 0.15, r - edge + 0.15, up - 1, up + 1), disc(T, r - edge - thick(2) - 0.15, r - edge - thick(2) - 0.15, up - 1.1, up + 1.1))),
          },
          {
            id: 'ring' + id, name: 'Podium, railing', role: 'frame', pose: 'up', apart: [away, 0, 26],
            make: (T) => {
              const ro = r - edge, ri = ro - thick(2), z0 = up - 0.9, h = 20 * k, hoop = (a: number, b: number) => T.minus(disc(T, ro, ro, a, b), disc(T, ri, ri, a - 1, b + 1)), count = Math.max(16, Math.round((2 * Math.PI * ro) / (7.5 * k)));
              const posts = Array.from({ length: count }, (_, j) => T.own(T.own(T.wasm.Manifold.cube([ro - ri - 0.1, thick(1.8, 1.4), h - 1]).translate([ri + 0.05, -thick(1.8, 1.4) / 2, 0.5])).rotate([0, 0, (j * 360) / count])).translate([mid, cy, z0]));
              return T.union(hoop(z0, z0 + 3 * k + 0.9), painted(T.own, hoop(z0 + h - 2.6 * k, z0 + h), 'door'), ...posts.map((p) => T.own(p)));
            },
          },
          {
            id: 'board' + id, name: 'Podium, back board', role: 'wall', pose: FRONT, apart: [away, 14, 40],
            make: (T) => {
              // As wide as fits inside the railing at the board's back.
              const inside = r - edge - thick(2) - 0.4, wide = Math.min(r * 0.62, Math.sqrt(Math.max(1, inside ** 2 - (r * 0.45 + thick(2.4)) ** 2)));
              return board(T, [mid - wide, up + 0.05, mid + wide, up + over - 0.05], cy + r * 0.45, thick(2.4), t.text, true);
            },
          },
          { id: 'cover' + id, name: 'Podium, roof', role: 'roof', pose: 'down', apart: [away, 0, 60], make: (T) => T.union(disc(T, r * 0.9, r, up + over, up + over + 3 * k), disc(T, r, r, up + over + 3 * k - 0.01, up + over + 5 * k)) },
          { id: 'steps' + id, name: 'Podium, steps', role: 'door', pose: 'up', apart: [away, -10, 30], make: (T) => { const w = 11 * k, y = cy - 4 * k; return T.union(T.box(mid - 1.5 * w, y, up + 0.05, mid - w / 2 + 0.01, y + 9 * k, up + 5 * k), T.box(mid - w / 2, y, up + 0.05, mid + w / 2, y + 9 * k, up + 8 * k), T.box(mid + w / 2 - 0.01, y, up + 0.05, mid + 1.5 * w, y + 9 * k, up + 3.5 * k)); } },
        );
      }
      return list;
    });
  },
  about: (t, fmt) => 'A pit wall ' + fmt(sectionsOf(t).length * t.length) + ' mm long in ' + sectionsOf(t).length + ' sections, ' + fmt(t.height) + ' mm high without its fence.',
  printing: 'Every part prints without supports: the walls, decks and column standing, the podium’s deck and roof upside down, the timing stand on its end, the rest flat.',
  steps: (t) => [
    'Stand the walls end to end, in order.', ...(t.fence ? ['Push the fences into the pockets along their tops.'] : []),
    ...(t.platform || t.cage ? ['Stand the decks behind the wall.' + (t.platform ? ' Push the railing into the back of the timing platform and glue the timing stand along its front, its screens to the deck.' : '') + (t.cage ? ' Glue the sides of the cage between its front and back, set it on its deck and glue the roof on.' : '')] : []),
    ...(t.gantry ? ['Glue the leg of the half gantry between the cheeks of its foot, behind the wall, and a sign on either side of the beam.'] : []),
    ...(t.podium ? ['Glue the podium’s deck onto its column and the railing into the groove round it; then the steps, the back board and the roof on top of the board.'] : []),
  ],
});
