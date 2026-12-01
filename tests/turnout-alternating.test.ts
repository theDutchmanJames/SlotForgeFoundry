import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { buildTrack, defaultTrack, trackParameters, validateTrack, type TrackParams, type TrackResult } from '../src/track.ts';
import { specialAssemblyNotes, specialTrackParams, type SpecialPiece } from '../src/special-pieces.ts';
import { TURNOUT_MODES, turnoutLayout, type TurnoutPiece } from '../src/geometry/turnout-layout.ts';
import type { LooseHardware } from '../src/geometry/fork-clip.ts';
import type { Vec2 } from '../src/types.ts';
import { ALTERNATING, alternatingLayout } from '../src/geometry/turnout-alternating.ts';

const wasm = await Module();
wasm.setup();
const { Manifold, CrossSection } = wasm;
type Solid = InstanceType<typeof Manifold>;
const rules = { width: 100, lanes: 1, laneSpacing: 100, r1InnerRadius: 250, angle: 30 };
const straight = { ...defaultTrack(), kind: 'straight', lanes: 1, width: 100, length: 300 };
function turnout(special = {}, changes = {}) {
  const p = specialTrackParams('turnout', { ...straight, ...changes }, rules) as SpecialPiece & TurnoutPiece;
  p.special = { ...p.special, turnoutMode: 'alternating', ...special };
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

test('the Alternating insert is offered, and its crank moves the shuttle exactly its travel as the blade turns over', () => {
  assert.ok(TURNOUT_MODES.some(([id, name]) => id === 'alternating' && name === 'Alternating'));
  for (const side of ['left', 'right']) {
    const p = turnout({ side });
    assert.doesNotThrow(() => validateTrack(trackParameters(p)));
    const layout = turnoutLayout(p);
    const alt = alternatingLayout(p, layout);
    // The pin moves TRAVEL square to the main slot, towards the branch.
    near(Math.abs(alt.branchPin[1] - alt.mainPin[1]), ALTERNATING.travel, 1e-9);
    near(alt.shift[1], layout.sign * ALTERNATING.travel, 1e-9);
    assert.ok(alt.radius > ALTERNATING.minCrank && alt.radius < ALTERNATING.maxCrank);
    // The main trip stands its 0.9 mm out; the branch trip a little less, the
    // branch slot meeting the shuttle at an angle.
    near(alt.out[0], 0.9, 1e-9);
    assert.ok(alt.out[1] > 0.75 && alt.out[1] < 0.9, String(alt.out[1]));
    // Far past the blade's tip: a whole guide has left it before it moves.
    assert.ok(alt.pastToe > 60, String(alt.pastToe));
  }
  const [left, right] = ['left', 'right'].map((side) => alternatingLayout(turnout({ side }), turnoutLayout(turnout({ side }))));
  // A right-hand turnout is the left-hand one mirrored.
  left.shuttle.forEach(([x, y], i) => {
    near(right.shuttle[i][0], x, 1e-9);
    near(right.shuttle[i][1], -y, 1e-9);
  });
});

test('the Alternating insert: a trip stands into the slot the blade sends the next car to, and the other is flush', () => {
  for (const side of ['left', 'right'])
    for (const turnoutPosition of ['main', 'pit']) {
      const p = turnout({ side, turnoutPosition });
      const layout = turnoutLayout(p);
      const alt = alternatingLayout(p, layout);
      const half = p.slotWidth / 2;
      // The open space of each slot at the trips, in the guide's band.
      const x = alt.mainPin[0];
      const mainSlot = Manifold.cube([12, 2 * half, alt.z.top - alt.z.nose]).translate([x - 6, -half, alt.z.nose]);
      const lane = layout.cutLanes[1].filter(([lx]) => lx > x - 7 && lx < x + 7);
      const n = lane.length;
      const offset = (d: number) => lane.map(([lx, ly], i) => {
        const [a, b] = [lane[Math.max(0, i - 1)], lane[Math.min(n - 1, i + 1)]];
        const t = [b[0] - a[0], b[1] - a[1]], len = Math.hypot(...t);
        return [lx - (t[1] / len) * d, ly + (t[0] / len) * d] as Vec2;
      });
      const branchSlot = new CrossSection([[...offset(-half), ...offset(half).reverse()]], 'NonZero')
        .extrude(alt.z.top - alt.z.nose).translate([0, 0, alt.z.nose]);
      assembly(p, (parts) => {
        const shuttle = parts.find((part) => part.id === 'turnout-shuttle') as (TrackResult & Pick<LooseHardware, 'printPose'>) | undefined;
        assert.ok(shuttle, 'a shuttle');
        assert.equal(shuttle.role, 'turnoutShuttle');
        const inMain = overlap(shuttle.solid, mainSlot),
          inBranch = overlap(shuttle.solid, branchSlot);
        const label = side + ' ' + turnoutPosition;
        if (turnoutPosition === 'main') {
          assert.ok(inMain > 1, label + ': main trip out, ' + inMain);
          near(inBranch, 0, 1e-6);
        } else {
          near(inMain, 0, 1e-6);
          assert.ok(inBranch > 1, label + ': branch trip out, ' + inBranch);
        }
        // Prints upside down, its flat top on the bed.
        assert.equal(typeof shuttle.printPose, 'function');
        shuttle.printPose((solid) => near(solid.boundingBox().min[2], 0, 1e-6), true);
        // A crank on the pivot, its pin standing in the shuttle.
        const crank = parts.find((part) => part.role === 'turnoutArm');
        assert.ok(crank);
        assert.ok(crank.solid.boundingBox().max[2] > alt.z.armTop);
      });
      mainSlot.delete();
      branchSlot.delete();
    }
});

test('the Alternating insert keeps the Hand-set detent and the same road, and the shuttle and blade move together', () => {
  const volume = (mode: string, role: string) =>
    assembly(turnout({ turnoutMode: mode }), (parts) => parts.find((part) => part.role === role)!.solid.volume());
  near(volume('alternating', 'road'), volume('manual', 'road'), 1e-3);
  near(volume('alternating', 'turnout'), volume('manual', 'turnout'), 1e-3);
  // Set the other way, the shuttle sits its travel across, and the blade turned.
  const at = (turnoutPosition: string) =>
    assembly(turnout({ turnoutPosition }), (parts) => ({
      shuttle: parts.find((part) => part.id === 'turnout-shuttle')!.solid.boundingBox(),
      blade: parts.find((part) => part.role === 'turnout')!.solid.boundingBox(),
    }));
  const main = at('main'),
    pit = at('pit');
  near(pit.shuttle.min[1] - main.shuttle.min[1], ALTERNATING.travel, 1e-6);
  near(pit.shuttle.min[0], main.shuttle.min[0], 1e-6);
  assert.ok(Math.abs(pit.blade.min[1] - main.blade.min[1]) > 1);
});

test('the Alternating insert says when the turnout leaves it no room', () => {
  const p = turnout();
  const layout = turnoutLayout(p);
  // A blade that turns much further needs a crank shorter than the bearing allows.
  assert.throws(() => alternatingLayout(p, { ...layout, fork: { ...layout.fork, swing: 0.3 } }), /turns too far for the Alternating insert’s crank/);
  // A branch slot drawn close to the main slot leaves no island for the shuttle.
  const squeezed = layout.cutLanes.map((lane, i) => (i ? lane.map(([x, y]): Vec2 => [x, y * 0.45]) : lane));
  assert.throws(() => alternatingLayout(p, { ...layout, cutLanes: squeezed }), /island between the slots is too narrow there for the Alternating insert’s shuttle/);
  // Too little height between the slot floor and the roof for the trips.
  assert.throws(() => alternatingLayout({ ...p, slotDepth: 4 }, layout), /too low for the Alternating insert’s trips\. Set Track height to at least/);
});

test('the kit notes of the Alternating insert say how to fit it and what guide it takes', () => {
  const p = turnout();
  const notes = specialAssemblyNotes(p).join('\n');
  const { z } = alternatingLayout(p, turnoutLayout(p));
  const mm = (n: number) => String(Number(n.toFixed(1)));
  assert.match(notes, /This one is Alternating/);
  assert.match(notes, /turned over by the cars/);
  assert.match(notes, /Print the shuttle upside down/);
  assert.match(notes, /lay the shuttle in its bay between the two slots/);
  assert.match(notes, /Its other pin goes up into the slot of the shuttle/);
  // The depths and the thickest guide, from the trips themselves.
  assert.ok(notes.includes('stand about 0.9 mm into the slot, from ' + mm(p.height - z.top) + ' to ' + mm(p.height - z.nose) +
    ' mm below the road surface: a car’s guide must reach deeper than ' + mm(p.height - z.top) +
    ' mm and be no thicker than ' + mm(p.slotWidth - 1) + ' mm'));
  // The other inserts' notes are as they were.
  assert.match(specialAssemblyNotes(turnout({ turnoutMode: 'digital' })).join('\n'), /slot of the slider/);
  assert.doesNotMatch(specialAssemblyNotes(turnout({ turnoutMode: 'manual' })).join('\n'), /shuttle/);
});
