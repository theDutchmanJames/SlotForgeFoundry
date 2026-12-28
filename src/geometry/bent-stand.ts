// A grandstand round a bend that is more than its rows: raised on frames,
// built of frames, with wooden benches, staircases, railings or an upper
// tier. All of those are straight, so the stand follows the bend in short
// straight sections set at an angle (facets.ts): each section's rows, frames,
// benches and railings are as straight and print as flat as a straight
// stand's, and the sections meet on a plane between them. An aisle begins a
// section, as on a straight stand, so its half steps stand on the plate.
import { tabInWall } from './section-tab.ts';
import { underSign } from './signs-stand.ts';
import {
  benchKeys, benchName, benchPieces, framedRows, framedSizes, frontWall, profile, seatStrip, stairEnds, staircase, standDepth, standHeight, standProfiles, standStair, STAND, tiers, upperPart, wallTop,
  type Grandstand, type GrandstandLayout, type WoodBench,
} from './grandstand.ts';
import { hasStandExtras } from './speedway-stand-settings.ts';
import { standReach } from './speedway-stand.ts';
import { facetCount, facets, nearest, type BendCurve, type Facets } from './facets.ts';
import { kitShapes } from './kit-shapes.ts';
import type { KitPart } from './building.ts';
import { boardSizes } from './trim-stand.ts';
import type { CrossSection, Deletable, Manifold, Own, Ring, Vec2, Vec3, Wasm } from '../types.ts';

/** Whether a curved stand is built in straight sections; a plain one follows the curve itself. */
export const isBent = (g: Grandstand): g is Grandstand & { curve: BendCurve } =>
  g.curve !== null && (g.build === 'frames' || g.raised > 0 || g.upperTier > 0 || g.stairs !== 'none' || g.railings || (g.seats && (g.benchStyle === 'wood' || g.benchStyle === 'blocks')) || hasStandExtras(g));

/** From its front to the back of all its rows. */
const depthOf = (g: Grandstand) => (g.build === 'frames' ? standDepth(g) - STAND.shell : g.upperTier ? standDepth(g) + standDepth(tiers(g).upper) : standDepth(g));
/** A tab between two sections, thinner than a straight stand's: it goes into the next one at an angle. */
const tabOf = () => [STAND.tab[0] * 0.78, STAND.tab[1], STAND.tab[2] * 0.75] as const;
/** A bent stand's sections. A curved stand stands round the middle of its curve, its right end at angle 0. */
export function standFacets(g: Grandstand & { curve: BendCurve }, back = 0): Facets {
  const longest = g.build === 'frames' ? STAND.framed.longest : g.sectionLength - tabOf()[2];
  const n = facetCount(g.curve, longest, depthOf(g), 12, g.aisles + 1);
  return facets(g.curve, n, { centre: [0, 0], mid: (g.curve.angle * Math.PI) / 360 }, back);
}
/** Where the front of a canopy post is, x along from its joint: with an awning, a name or benches on blocks clear of the wall behind it, as on a straight stand; one without stays as it was, unless a thick post would run into the wall. */
export function bentPostY(g: Grandstand, F: Facets, x: number) {
  const P = STAND.post, y = 1 - STAND.reach + F.dip(Math.abs(x));
  return hasStandExtras(g) || g.benchStyle === 'blocks' || 1 - STAND.reach + P > -0.3 ? Math.min(y, F.dip(Math.max(0, Math.abs(x) - P / 2)) - P - 0.3, F.dip(Math.abs(x) + P / 2) - P - 0.3) : y;
}
/** The sections that begin with an aisle, spread evenly. */
const aisleSections = (g: Grandstand, n: number) => new Set(Array.from({ length: g.aisles }, (_, k) => Math.round(((k + 1) * n) / (g.aisles + 1))));
/** Refuses a curve too tight for the stand's sections. */
export function checkBent(g: Grandstand & { curve: BendCurve }) {
  const F = standFacets(g),
    D = depthOf(g),
    room = F.least(0, D) - (g.aisles ? STAND.aisle : 0);
  const least = Math.round(STAND.aisle);
  if (F.reach + F.side * D < 20 || room < least) throw Error('This bend is too tight for a grandstand ' + Math.round(D) + ' mm deep' + (g.aisles ? ' with ' + g.aisles + (g.aisles > 1 ? ' aisles' : ' aisle') : '') + ': give it a larger radius' + (g.aisles ? ', fewer rows or fewer aisles.' : ' or fewer rows.'));
}

/** Its outline on the plan, staircases, end panel and railing and all, and how near its front comes to the middle of the curve. */
export function bentOutline(g: Grandstand & { curve: BendCurve }): { ring: Ring; near: number } {
  const F = standFacets(g),
    D = depthOf(g);
  const top = g.upperTier ? tiers(g).upper : g,
    behind = g.upperTier ? tiers(g).behind : 0;
  const ends = stairEnds(top);
  const stair = (end: string): Vec3 | null => (ends.includes(end) ? [STAND.stair.width, standStair(top).y0 + behind, D] : null);
  const [before, behindIt] = standReach(g),
    back = D + (g.railings ? STAND.rail.bar : 0) + behindIt;
  const ring = F.outline(Math.min(-before, g.roof === 'canopy' ? -STAND.reach - STAND.fascia[1] : 0), back, stair('left'), stair('right'), g.build === 'frames' ? 0 : STAND.shell);
  return { ring, near: nearest(ring, [0, 0], F.inward) };
}

interface Kit {
  wasm: Wasm;
  own: Own;
}
/** A part of a bent stand: what it is, and how it is made where it stands. */
interface Making {
  id: string;
  name: string;
  role: string;
  make: (kit: Kit) => Omit<KitPart, 'id' | 'name' | 'role'>;
}

/** The wooden benches or strips of seats: on each row of each section, between its cuts and beside its aisle. */
function benchesOf(g: Grandstand, F: Facets, W: { depth: number; behind: number; margin: number; longest: number; gap: number }) {
  const s = STAND.shell,
    aisles = aisleSections(g, F.n),
    out: (WoodBench & { k: number; nth: number })[] = [];
  for (let i = 0; i < g.rows; i++) {
    let nth = 0;
    const y1 = s + (i + 1) * g.rowDepth - W.behind,
      y0 = y1 - W.depth,
      z0 = g.raised + g.frontHeight + i * g.rowRise;
    for (let k = 0; k < F.n; k++) {
      const half = F.least(y0, y1) / 2;
      const a = -half + W.margin / 2 + (aisles.has(k) ? STAND.aisle : k === 0 && g.build !== 'frames' ? s : 0),
        c = half - W.margin / 2;
      const n = Math.max(1, Math.ceil((c - a + W.gap) / (W.longest + W.gap) - 1e-9)),
        len = (c - a - (n - 1) * W.gap) / n;
      for (let j = 0; j < n; j++) out.push({ row: i + 1, x0: a + j * (len + W.gap), x1: a + j * (len + W.gap) + len, y0, z0, k, nth: ++nth });
    }
  }
  return out;
}
function benchParts(g: Grandstand, F: Facets): Making[] {
  const W = STAND.wood;
  if (g.benchStyle === 'seats')
    return benchesOf(g, F, { ...STAND.chair, margin: 1.5, longest: W.longest, gap: 0.3 }).map((b) => ({
      id: 'seats-' + b.row + '-' + b.nth, name: 'Seats, row ' + b.row + ' ' + b.nth, role: 'frame',
      make: ({ wasm, own }) => F.sectionPart(own, { solid: seatStrip(wasm, own, g, b, along(wasm, own)), lie: [0, 0, 0], apart: [0, 0, 14] }, b.k),
    }));
  if ((g.benchStyle !== 'wood' && g.benchStyle !== 'blocks') || !g.seats) return [];
  return benchesOf(g, F, W).flatMap((b) =>
    benchKeys(g).map((key): Making => ({
      id: 'bench-' + b.row + '-' + b.nth + '-' + key, name: benchName(key, b.row, b.nth), role: key.startsWith('end') ? 'frame' : 'wall',
      make: ({ wasm, own }) => {
        const piece = benchPieces(wasm, own, g, b).find((p) => p.key === key)!; // each key is one of its pieces
        return F.sectionPart(own, { solid: piece.solid, ...piece.pose }, b.k);
      },
    })),
  );
}
/** A cross-section in (y, z), run along x. */
const along = (wasm: Wasm, own: Own) => {
  const { sweep } = kitShapes(wasm, own);
  return (section: CrossSection, x0: number, x1: number) => sweep(section, [0, 1, 0], [0, 0, 1], [0, 0, 0], [1, 0, 0], x0, x1);
};
const numbered = (what: string, k: number, n: number) => what + ' ' + (k + 1) + ' of ' + n;

/** A stand of a stepped shell, on the table or on frames. */
function shellParts(g: Grandstand, F: Facets): Making[] {
  const n = F.n,
    s = STAND.shell,
    D = standDepth(g),
    H = wallTop(g),
    fw = frontWall(g),
    aisles = aisleSections(g, n),
    [tt, th, longTab] = tabOf(),
    // It goes in at a slant: shorter behind lapped boards, or its pocket comes out in the groove between two of them.
    tl = g.backWall === 'boards' ? Math.min(longTab, Math.max(1.2, 0.15 / Math.tan(F.half))) : longTab,
    pl = STAND.tabPlay;
  const parts: Making[] = [];
  const add = (id: string, name: string, role: string, make: Making['make']) => parts.push({ id, name, role, make });
  const lift = (own: Own, m: Manifold) => (g.raised ? own(m.translate([0, 0, g.raised])) : m);
  // Where they are across the wall and up it, front and back: [y0, z0, y1, z1].
  const tabBoxes = (grow: number) => {
    const fth = Math.min(th, fw - 3), slant = (tl + 0.2) * Math.tan(F.half), boards = g.backWall === 'boards' ? boardSizes() : null;
    // At a slant to the wall: over its length its slot comes nearer to the outer face.
    const [f0, f1] = tabInWall(s, tt, pl, grow, slant), [b0, b1] = tabInWall(s, tt, pl, grow, slant + (boards?.cut ?? 0), boards ? boards.bevel + 0.05 : 0);
    return [
      ...(fth >= 3 ? [[f0, fw / 2 - fth / 2 - grow, f1, fw / 2 + fth / 2 + grow]] : []),
      [D - b1, H / 2 - th / 2 - grow, D - b0, H / 2 + th / 2 + grow],
    ];
  };
  // The tabs from joint j into the section after it, in the front and the back wall.
  const tabs = ({ wasm, own }: Kit, j: number, grow: number, from: number, to: number) => {
    const { box } = kitShapes(wasm, own), bits = tabBoxes(grow).map(([y0, z0, y1, z1]) => box(from, y0, z0, to, y1, z1));
    return F.onJoint(own, own(wasm.Manifold.union(bits)), j);
  };
  for (let k = 0; k < n; k++)
    add('stand-' + (k + 1), 'Grandstand section ' + (k + 1) + ' of ' + n, 'wall', (kit) => {
      const { wasm, own } = kit,
        { Manifold } = wasm,
        { cs, plain, bare, halfSteps, closedFor } = standProfiles(wasm, own, g),
        run = along(wasm, own),
        M = F.beyond(0, D);
      const from = (m: Manifold, t: number) => own(m.trimByPlane(...F.leftPlane(t))),
        upTo = (m: Manifold, t: number) => {
          const [v, at] = F.leftPlane(t);
          return own(m.trimByPlane([-v[0], -v[1], 0], -at));
        };
      let body: Manifold;
      if (aisles.has(k)) {
        const A = STAND.aisle;
        const bits = [run(bare, -M, M), ...halfSteps.map((r) => upTo(run(cs([r]), -M, M), A))];
        const tops = profile(g, false).top;
        // Benches beginning after the aisle: with backs, on a slope of 45°, so they do not stand out over it as they print.
        const [v, at] = F.leftPlane(A);
        for (const r of tops) {
          const bench = run(cs([r]), -M, M);
          bits.push(g.backrests ? own(bench.trimByPlane([v[0], v[1], -1], (at - r[1]) / Math.SQRT2)) : from(bench, A));
        }
        body = own(Manifold.union(bits));
      } else body = run(plain, -M, M);
      // Panels sunk in the outside of the front and the back wall between piers, their far side sloping as it prints.
      const { sunk: deep, edge, pier, wide, high } = STAND.panel,
        cuts: Manifold[] = [];
      for (const [front, top] of [[true, fw], [false, H]] as const) {
        const W = F.width(front ? 0 : D),
          across = Math.max(1, Math.round(W / wide)),
          step = W / across,
          rows = Math.max(1, Math.round((top - edge) / high)),
          up = (top - edge) / rows;
        if (s - deep < 0.8 || top - 2 * edge < 4 || step - pier < 6 || (!front && g.backWall === 'boards')) continue;
        for (let c = 0; c < across; c++)
          for (let r = 0; r < rows; r++) {
            const z0 = edge + r * up,
              far = -W / 2 + (c + 1) * step - pier / 2,
              into = front ? 1 : -1,
              len = Math.hypot(0.5, 1),
              v: Vec3 = [-0.5 / len, -into / len, 0];
            if (underSign(g, front, k, [-W / 2 + c * step + pier / 2, far], [z0, z0 + up - edge])) continue;
            const cut = run(cs([front ? [-1, z0, deep, z0 + up - edge] : [D - deep, z0, D + 1, z0 + up - edge]]), -W / 2 + c * step + pier / 2, far + 1);
            cuts.push(own(cut.trimByPlane(v, v[0] * far + (front ? 0 : v[1] * D))));
          }
      }
      if (cuts.length) body = own(body.subtract(own(Manifold.union(cuts))));
      // The first section is closed at the end it prints on.
      if (k === 0) body = own(body.add(upTo(run(closedFor('left'), -M, M), s)));
      let solid = F.onSection(own, F.mitred(own, body), k);
      if (k < n - 1) solid = own(solid.add(tabs(kit, k + 1, 0, -0.1, tl)));
      if (k > 0) solid = own(solid.subtract(tabs(kit, k, pl, -1, tl + 0.2)));
      // Where cuts meet they can leave a speck of nothing: only the section is kept.
      const bodies = solid.decompose().map(own),
        kept = bodies.filter((m) => m.volume() > 1);
      if (bodies.length > 1) solid = kept.length === 1 ? kept[0] : own(Manifold.union(kept));
      return { solid: lift(own, solid), ...F.standing(k), apart: [0, 0, 0] };
    });
  add('end', 'End panel', 'wall', ({ wasm, own }) => F.jointPart(own, { solid: lift(own, along(wasm, own)(standProfiles(wasm, own, g).closedFor('right'), 0, s)), outward: [1, 0, 0], apart: [16, 0, 0] }, n));
  if (g.roof === 'canopy') {
    const zTop = standHeight(g),
      front = -STAND.reach;
    for (let k = 0; k < n; k++)
      add('canopy-' + (k + 1), numbered('Canopy', k, n), 'roof', ({ wasm, own }) => {
        const { box } = kitShapes(wasm, own),
          M = F.beyond(front, D),
          bits = [box(-M, front, zTop, M, D, zTop + STAND.roof)];
        if (g.seams) {
          const W = F.least(front, D),
            m = Math.max(1, Math.round(W / 14));
          for (let i = 0; i <= m; i++) {
            const u = -W / 2 + ((W - 1.6) * i) / m;
            bits.push(box(u, front, zTop + STAND.roof - 0.2, u + 1.6, D, zTop + STAND.roof + 0.9));
          }
        }
        return F.sectionPart(own, { solid: F.mitred(own, own(wasm.Manifold.union(bits))), lie: [0, 0, 0], apart: [0, 0, 30] }, k);
      });
    for (let k = 0; k < n; k++)
      add('fascia-' + (k + 1), numbered('Canopy board', k, n), 'frame', ({ wasm, own }) => {
        const { box } = kitShapes(wasm, own),
          [fh, ft] = STAND.fascia,
          half = F.least(front - ft, front) / 2 - 0.1,
          z = zTop + STAND.roof + (g.seams ? 0.9 : 0) - fh;
        const lines = [1.6, fh - 2.4].map((up) => box(-half - 1, front - ft - 1, z + up, half + 1, front - ft + 0.5, z + up + 0.8));
        return F.sectionPart(own, { solid: own(box(-half, front - ft, z, half, front, z + fh).subtract(own(wasm.Manifold.union(lines)))), outward: [0, -1, 0], apart: [0, -12, 30] }, k);
      });
    for (let j = 0; j <= n; j++)
      add('post-' + (j + 1), 'Canopy post ' + (j + 1), 'frame', ({ wasm, own }) => {
        const { box } = kitShapes(wasm, own),
          P = STAND.post,
          x = j === 0 ? P : j === n ? -P : 0,
          y = bentPostY(g, F, x);
        return F.jointPart(own, { solid: box(x - P / 2, y, 0, x + P / 2, y + P, zTop), outward: [0, -1, 0], apart: [0, -20, 15] }, j);
      });
  }
  if (g.raised > 0) {
    const { member, brace, bay, play } = STAND.frame;
    for (let k = 0; k < n; k++)
      for (const [side, y0, out] of [['front', 0, -1], ['back', D - s, 1]] as const)
        add('frame-' + side + '-' + (k + 1), 'Frame, ' + side + ' ' + (k + 1), 'frame', ({ wasm, own }) => {
          const { sweep, truss } = kitShapes(wasm, own),
            half = F.least(y0, y0 + s) / 2 - 0.1,
            // Outside a bend the last reach under the end panel too; inside one they would stand in its way.
            len = 2 * half + (k === n - 1 && F.inward ? s : 0);
          return F.sectionPart(own, { solid: sweep(truss(len, g.raised, { member, brace, bay, tab: [2, 0] }).shape, [1, 0, 0], [0, 0, 1], [-half, y0, 0], [0, 1, 0], 0, s), outward: [0, out, 0], apart: [0, 15 * out, 0] }, k);
        });
    // Across: just inside each end, and astride each joint, its top in the hollow of the shell.
    for (let j = 0; j <= n; j++)
      add('frame-' + (j + 1), 'Cross frame ' + (j + 1), 'frame', ({ wasm, own }) => {
        const { sweep, truss } = kitShapes(wasm, own),
          { cs } = standProfiles(wasm, own, g),
          lean = Math.abs(F.dip(s / 2)) + 0.05,
          x = j === 0 ? s + play : j === n ? -s - play : -s / 2,
          y = j === 0 || j === n ? F.dip(Math.abs(x + s / 2)) : 0;
        const plug = own(
          own(cs(profile(g, false).hollow.map(([y0, z0, y1, z1]) => [y0, Math.max(z0, -1) + g.raised, y1, z1 + g.raised])).offset(-play - lean, 'Miter'))
            // Notched where a tab stands in past a thin wall, which it does at a slant.
            .subtract(cs(tabBoxes(pl + lean).map(([y0, z0, y1, z1]) => [y0, z0 + g.raised, y1, z1 + g.raised]))),
        );
        const frame = own(truss(D - 2 * (s + lean), g.raised, { member, brace, bay, tab: [2, 0] }).shape.translate([s + lean, 0]));
        return F.jointPart(own, { solid: sweep(own(wasm.CrossSection.union([frame, plug])), [0, 1, 0], [0, 0, 1], [0, y, 0], [1, 0, 0], x, x + s), outward: [-1, 0, 0], apart: [0, 0, -10] }, j);
      });
  }
  for (const end of stairEnds(g))
    add('stair-' + end, 'Staircase, ' + end, 'wall', ({ wasm, own }) => {
      const left = staircase(wasm, own, g),
        right = end === 'right';
      return F.jointPart(own, { solid: right ? own(own(left.mirror([1, 0, 0])).translate([s, 0, 0])) : left, outward: [right ? -1 : 1, 0, 0], apart: [right ? 20 : -20, 0, 0] }, right ? n : 0);
    });
  if (g.railings)
    for (let k = 0; k < n; k++)
      add('rail-back-' + (k + 1), 'Back railing ' + (k + 1), 'wall', ({ wasm, own }) => {
        const { height, bar, glue } = STAND.rail,
          half = F.least(D, D + bar) / 2 - 0.1;
        const { panel } = kitShapes(wasm, own).railing({ from: [-half, D + bar], dir: [1, 0], len: 2 * half + (k === n - 1 && F.inward ? s : 0), inward: [0, -1], z: standHeight(g) - glue, inset: 0, spec: { thick: bar, band: glue, post: 3, height: glue + height, tab: 0.01 } });
        return F.sectionPart(own, { solid: panel, outward: [0, 1, 0], apart: [0, 15, 10] }, k);
      });
  return [...parts, ...benchParts(g, F)];
}

/** A stand of planked decks on braced frames. */
function framedParts(g: Grandstand, F: Facets): Making[] {
  const n = F.n,
    f = framedSizes(g),
    D = standDepth(g) - STAND.shell,
    rows = framedRows(g),
    aisles = [...aisleSections(g, n)];
  const parts: Making[] = [];
  const add = (id: string, name: string, role: string, make: Making['make']) => parts.push({ id, name, role, make });
  const frame = ({ wasm, own }: Kit, len: number, high: number) => {
    const { truss, poly } = kitShapes(wasm, own);
    return high >= f.truss ? truss(len, high, { member: f.member, brace: f.brace, bay: f.bay, tab: [2, 0] }).shape : poly([[0, 0], [len, 0], [len, high], [0, high]]);
  };
  for (let k = 0; k < n; k++)
    add('base-' + (k + 1), numbered('Base board', k, n), 'buildingBase', ({ wasm, own }) => {
      const M = F.beyond(0, D);
      return F.sectionPart(own, { solid: F.mitred(own, kitShapes(wasm, own).box(-M, 0, 0, M, D, f.base)), lie: [0, 0, 0], apart: [0, 0, -10] }, k);
    });
  for (const r of rows) {
    const under = r.z - f.deck,
      high = under - f.base,
      row = r.i + 1;
    for (let k = 0; k < n; k++)
      add('deck-' + row + '-' + (k + 1), numbered('Deck, row ' + row, k, n), 'floor', ({ wasm, own }) => {
        const { box } = kitShapes(wasm, own),
          M = F.beyond(r.y0, r.y1),
          [pw, gw, gd] = STAND.wood.plank,
          grooves: Manifold[] = [];
        let deck = box(-M, r.y0, under, M, r.y1, r.z);
        for (let y = r.y0 + pw; y < r.y1 - 1; y += pw) grooves.push(box(-M - 1, y - gw / 2, r.z - gd, M + 1, y + gw / 2, r.z + 1));
        if (grooves.length) deck = own(deck.subtract(own(wasm.Manifold.union(grooves))));
        return F.sectionPart(own, { solid: F.mitred(own, deck), lie: [0, 0, 0], apart: [0, 0, 12 + r.i * 6] }, k);
      });
    for (const [side, y0, out] of [['front', r.y0, -1], ['back', r.y1 - f.frame, 1]] as const)
      for (let k = 0; k < n; k++)
        add('frame-' + row + '-' + side + '-' + (k + 1), numbered('Frame, row ' + row + ', ' + side, k, n), 'frame', (kit) => {
          const half = F.least(y0, y0 + f.frame) / 2 - 0.1,
            // Inside the frames across its ends, which stand at a slant to it.
            end = f.frame + Math.abs(F.dip(f.frame)) + 0.1,
            a = -half + (k === 0 ? end : 0),
            c = half - (k === n - 1 ? end : 0);
          return F.sectionPart(kit.own, { solid: kitShapes(kit.wasm, kit.own).sweep(frame(kit, c - a, high), [1, 0, 0], [0, 0, 1], [a, y0, f.base], [0, 1, 0], 0, f.frame), outward: [0, out, 0], apart: [0, 6 * out, 0] }, k);
        });
    // Square to the cut, clear of the decks in front of and behind them, which run at a slant to it.
    const lean = F.dip(f.frame),
      from = r.y0 + (r.i ? Math.max(0, lean) : 0),
      to = r.y1 + Math.min(0, lean);
    for (const [end, x0, out] of [['left', 0, -1], ['right', -f.frame, 1]] as const)
      add('frame-' + row + '-' + end, 'Frame, row ' + row + ', ' + end, 'frame', (kit) =>
        F.jointPart(kit.own, { solid: kitShapes(kit.wasm, kit.own).sweep(frame(kit, to - from, high), [0, 1, 0], [0, 0, 1], [x0, from, f.base], [1, 0, 0], 0, f.frame), outward: [out, 0, 0], apart: [6 * out, 0, 0] }, end === 'left' ? 0 : n),
      );
  }
  const [rise, tread] = f.step;
  aisles.forEach((k, a) => {
    for (let i = 0; i + 1 < rows.length; i++) {
      const lo = rows[i],
        hi = rows[i + 1],
        m = Math.max(1, Math.ceil((hi.z - lo.z) / rise - 1e-9)),
        h = (hi.z - lo.z) / m,
        yb = hi.y0;
      if (m < 2) continue;
      add('steps-' + (a + 1) + '-' + (i + 1), 'Steps, aisle ' + (a + 1) + ', row ' + (i + 1) + ' to ' + (i + 2), 'wall', ({ wasm, own }) => {
        const outline: Ring = [[yb - (m - 1) * tread, lo.z]];
        for (let j = 1; j < m; j++) outline.push([yb - (m - j) * tread, lo.z + j * h], [yb - (m - j - 1) * tread, lo.z + j * h]);
        outline.push([yb, lo.z]);
        const x = -F.least(lo.y0, yb) / 2 + 0.5;
        return F.sectionPart(own, { solid: kitShapes(wasm, own).sweep(outline, [0, 1, 0], [0, 0, 1], [0, 0, 0], [1, 0, 0], x, x + STAND.aisle - 2), outward: [-1, 0, 0], apart: [0, -6, 6] }, k);
      });
    }
  });
  return [...parts, ...benchParts(g, F)];
}

function makings(g: Grandstand & { curve: BendCurve }): Making[] {
  const F = standFacets(g);
  if (g.build === 'frames') return framedParts(g, F);
  if (!g.upperTier) return shellParts(g, F);
  // The upper tier behind the lower one, in the same sections further back.
  const { lower, upper, behind } = tiers(g);
  const G = facets(g.curve, F.n, { centre: [0, 0], mid: (g.curve.angle * Math.PI) / 360 }, behind);
  return [
    ...shellParts(lower, F),
    ...shellParts(upper, G).map((p): Making => ({
      ...upperPart(p),
      make: (kit) => {
        const made = p.make(kit);
        return { ...made, apart: [made.apart[0], made.apart[1], made.apart[2] + 30] };
      },
    })),
  ];
}

/** The parts of a bent stand, without geometry. */
export function bentLayout(g: Grandstand & { curve: BendCurve }): GrandstandLayout {
  const F = standFacets(g);
  return {
    building: g,
    parts: makings(g).map(({ id, name, role }) => ({ id, name, role })),
    sections: Array.from({ length: F.n }, (_, k): Vec2 => [(k * g.length) / F.n, ((k + 1) * g.length) / F.n]),
  };
}
/** A bent stand, built: round the middle of its curve. */
export function buildBent(wasm: Wasm, g: Grandstand & { curve: BendCurve }): KitPart[] {
  const temp: Deletable[] = [];
  const own: Own = (m) => (temp.push(m), m);
  let kept: Set<Deletable> = new Set();
  try {
    const parts = makings(g).map(({ make, ...info }): KitPart => ({ ...info, ...make({ wasm, own }) }));
    kept = new Set(parts.map((p) => p.solid));
    return parts;
  } finally {
    for (const m of new Set(temp)) if (!kept.has(m)) m.delete();
  }
}
