import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { buildTrack, defaultTrack, trackParameters, validateTrack, type TrackParams, type TrackResult } from '../src/track.ts';
import { specialAssemblyNotes, specialTrackParams, type SpecialPiece } from '../src/special-pieces.ts';
import { TURNOUT_MODES, turnoutLayout, type TurnoutLayout, type TurnoutPiece } from '../src/geometry/turnout-layout.ts';
import { ROCKER, rockerLayout } from '../src/geometry/turnout-rocker.ts';
import type { LooseHardware } from '../src/geometry/fork-clip.ts';
import type { Vec2 } from '../src/types.ts';

const wasm = await Module();
wasm.setup();
const { Manifold, CrossSection } = wasm;
type Solid = InstanceType<typeof Manifold>;
const rules = { width: 100, lanes: 1, laneSpacing: 100, r1InnerRadius: 250, angle: 30 };
const straight = { ...defaultTrack(), kind: 'straight', lanes: 1, width: 100, length: 300 };
function turnout(special = {}, changes = {}) {
  const p = specialTrackParams('turnout', { ...straight, ...changes }, rules) as SpecialPiece & TurnoutPiece;
  p.special = { ...p.special, turnoutMode: 'rocker', ...special };
  return p;
}
function assembly<T>(p: TrackParams, inspect: (parts: TrackResult[]) => T) {
  const parts = buildTrack(wasm, p);
  try {
    return inspect(parts);
  } finally {
    parts.forEach((part) => part.solid.delete());
  }
}
const near = (actual: number, expected: number, tolerance = 1e-3) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, 'expected ' + expected + ' ± ' + tolerance + '; measured ' + actual);
const overlap = (a: Solid, b: Solid) => {
  const both = Manifold.intersection(a, b);
  try {
    return both.volume();
  } finally {
    both.delete();
  }
};
// The open space of the main slot and of the branch slot between x0 and x1, from the floor up.
function slotSpaces(p: TurnoutPiece, layout: TurnoutLayout, x0: number, x1: number) {
  const half = p.slotWidth / 2,
    floor = p.height - p.slotDepth;
  const main = Manifold.cube([x1 - x0, 2 * half, p.slotDepth]).translate([x0, -half, floor]);
  const lane = layout.cutLanes[1].filter(([x]) => x > x0 - 1 && x < x1 + 1);
  const offset = (d: number) =>
    lane.map(([x, y], i) => {
      const [a, b] = [lane[Math.max(0, i - 1)], lane[Math.min(lane.length - 1, i + 1)]];
      const t = [b[0] - a[0], b[1] - a[1]],
        n = Math.hypot(...t);
      return [x - (t[1] / n) * d, y + (t[0] / n) * d] as Vec2;
    });
  const branch = new CrossSection([[...offset(-half), ...offset(half).reverse()]], 'NonZero').extrude(p.slotDepth).translate([0, 0, floor]);
  return { main, branch };
}

test('the Rocker insert is offered, one blade on its pivot, its heel standing into the slot the car takes', () => {
  assert.ok(TURNOUT_MODES.some(([id, name]) => id === 'rocker' && name === 'Rocker'));
  for (const side of ['left', 'right'])
    for (const turnoutPosition of ['main', 'pit']) {
      const p = turnout({ side, turnoutPosition });
      assert.doesNotThrow(() => validateTrack(trackParameters(p)));
      const layout = turnoutLayout(p);
      const rk = rockerLayout(p, layout);
      near(rk.heelLength * rk.theta, ROCKER.out, 1e-9);
      const pivot = layout.fork.heel[0];
      const label = side + ' ' + turnoutPosition;
      assembly(p, (parts) => {
        const blades = parts.filter((part) => part.role === 'turnout');
        assert.equal(blades.length, 1);
        const blade = blades[0].solid;
        assert.equal(blade.decompose().length, 1, 'one piece with its heel and finger');
        // No shuttle, no crank: one moving part on its pin.
        assert.ok(!parts.some((part) => ['turnoutShuttle', 'turnoutArm', 'turnoutSlider'].includes(part.role)));
        // Behind the pivot, the heel stands into the slot this car takes; the other is clear.
        const heel = slotSpaces(p, layout, pivot + 5, pivot + rk.heelLength);
        const [inMain, inBranch] = [overlap(blade, heel.main), overlap(blade, heel.branch)];
        if (turnoutPosition === 'main') {
          assert.ok(inMain > 5, label + ': heel in the main slot, ' + inMain);
          near(inBranch, 0, 0.05);
        } else {
          near(inMain, 0, 0.05);
          assert.ok(inBranch > 5, label + ': heel in the branch slot, ' + inBranch);
        }
        // In front of the pivot the toe leaves the car's slot clear and closes the other.
        const toe = slotSpaces(p, layout, layout.fork.mainToe[0] + 8, pivot - 8);
        if (turnoutPosition === 'main') near(overlap(blade, toe.main), 0, 0.05);
        else assert.ok(overlap(blade, toe.main) > 50, label + ': the toe closes the main slot');
        heel.main.delete(); heel.branch.delete(); toe.main.delete(); toe.branch.delete();
        // It prints as it lies in the road, on its underside.
        (blades[0] as TrackResult & Pick<LooseHardware, 'printPose'>).printPose((solid) => near(solid.boundingBox().min[2], 0, 1e-6), true);
      });
    }
});

test('the Rocker insert clicks: halfway through its swing the nub sits on the ridge, at either end it is clear', () => {
  const p = turnout();
  const layout = turnoutLayout(p);
  const turn = (solid: Solid, a: number) => solid.translate([-layout.fork.heel[0], -layout.fork.heel[1], 0]).rotate([0, 0, (a * 180) / Math.PI]).translate([...layout.fork.heel, 0]);
  assembly(p, (parts) => {
    const blade = parts.find((part) => part.role === 'turnout')!.solid;
    const insert = parts.find((part) => part.role === 'turnoutInsert')!.solid;
    near(overlap(blade, insert), 0, 1e-3);
    const halfway = turn(blade, layout.fork.swing / 2);
    const across = turn(blade, layout.fork.swing);
    assert.ok(overlap(halfway, insert) > 0.01, 'the nub has to ride over the ridge');
    near(overlap(across, insert), 0, 1e-3);
    halfway.delete();
    across.delete();
  });
});

test('the Rocker insert keeps the road, and the blade, pin and bearing of the Hand-set point', () => {
  const volume = (mode: string, role: string) =>
    assembly(turnout({ turnoutMode: mode }), (parts) => parts.filter((part) => part.role === role).reduce((v, part) => v + part.solid.volume(), 0));
  near(volume('rocker', 'road'), volume('manual', 'road'), 1e-3);
  near(volume('rocker', 'turnoutBearing'), volume('manual', 'turnoutBearing'), 1e-3);
  // Its heel and finger add to the blade.
  assert.ok(volume('rocker', 'turnout') > volume('manual', 'turnout') + 20);
});

test('the Rocker insert says when the turnout leaves it no room', () => {
  const p = turnout();
  const layout = turnoutLayout(p);
  // A blade that hardly swings gives the nub too little travel over the ridge.
  assert.throws(() => rockerLayout(p, { ...layout, fork: { ...layout.fork, swing: 0.02 } }), /swings too little for its detent/);
  // A branch slot drawn close to the main slot leaves no island for the finger.
  const squeezed = layout.cutLanes.map((lane, i) => (i ? lane.map(([x, y]): Vec2 => [x, y * 0.45]) : lane));
  assert.throws(() => rockerLayout(p, { ...layout, cutLanes: squeezed }), /Rocker insert/);
  // Too little height under the road's fixed roof.
  assert.throws(() => rockerLayout({ ...p, slotDepth: 2.5 }, layout), /too low for the Rocker insert/);
});

test('the kit notes of the Rocker insert say how to fit it and what guide it takes', () => {
  const p = turnout();
  const notes = specialAssemblyNotes(p).join('\n');
  const rk = rockerLayout(p, turnoutLayout(p));
  const mm = (n: number) => String(Number(n.toFixed(1)));
  assert.match(notes, /This one is Rocker/);
  assert.match(notes, /one blade that the cars rock over/);
  assert.match(notes, /Print the rocker blade as it lies in the road/);
  assert.match(notes, /the nub at its tip rests on one side of the low ridge/);
  assert.match(notes, /slide the pivot pin through the bearing/);
  assert.doesNotMatch(notes, /crank/);
  assert.ok(notes.includes('The heel stands 0.9 mm into the slot at its tip, up to ' + mm(p.height - rk.z.heelTop) +
    ' mm below the road surface: a car’s guide must reach deeper than that and be no thicker than ' + mm(p.slotWidth - 1) + ' mm'));
});
