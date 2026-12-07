// A fit test: before a big kit, a small print to find the joint clearance
// your printer needs. A block with three grooves like the base's, each a
// little wider than the last, the clearance of each raised under it, and a
// strip of wall to try in them. The groove it slides into snugly gives the
// clearance to set on your buildings.

import { KIT } from './building.ts';
import { raisedText } from './lettering.ts';
import type { KitLayout, KitPart, Rect } from './container-crane.ts';
import type { Deletable, Manifold, Own, Wasm } from '../types.ts';
import { kindThickness } from './thickness.ts';
// Nothing of it has a thickness to set: it is made whole.
kindThickness('fittest', {});

/** A fit test's settings, checked. */
export interface FitTest {
  kind: 'fittest';
  play: number;
}

export const FIT_DEFAULTS = Object.freeze({ kind: 'fittest', play: 0.2 });
export const FIT_LIMITS = Object.freeze({ play: [0.1, 0.5] });
// The block, the step between its grooves, and the label under each.
export const FIT = Object.freeze({ length: 66, depth: 24, height: 6, label: 6, step: 0.1, text: 4, strip: [20, 14] });

// any: saved project data, checked here
export function validateFitTest(input: any): FitTest {
  const b = { ...FIT_DEFAULTS, ...(input && typeof input === 'object' ? input : {}) };
  for (const key of Object.keys(b)) if (!Object.hasOwn(FIT_DEFAULTS, key)) throw Error('The fit test has an unknown setting: ' + key + '.');
  const [lo, hi] = FIT_LIMITS.play;
  if (!Number.isFinite(b.play) || b.play < lo || b.play > hi) throw Error('The joint clearance is ' + lo + ' to ' + hi + ' mm.');
  b.play = Math.round(b.play * 100) / 100;
  return b;
}
/** The three clearances tried: a step less than the one set, it, a step more. */
export const fitClearances = (b: FitTest) => [-FIT.step, 0, FIT.step].map((d) => Math.round(Math.max(0.05, b.play + d) * 100) / 100);
// The block and the strip of wall lying behind it, as the kit builds them.
export const fitFootprint = (): Rect => [0, 0, FIT.length, FIT.depth + 8 + KIT.wall];
// any: saved project data, checked by validateFitTest()
export function fitTestLayout(input: any): KitLayout<FitTest> {
  const b = validateFitTest(input);
  return { building: b, parts: [{ id: 'block', name: 'Groove block', role: 'buildingBase' }, { id: 'strip', name: 'Wall strip', role: 'wall' }] };
}
// any: saved project data, checked by validateFitTest()
export function buildFitTest(wasm: Wasm, input: any): KitPart[] {
  const b = validateFitTest(input);
  const { Manifold } = wasm;
  const temp: Deletable[] = [],
    own: Own = (s) => (temp.push(s), s);
  const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => own(Manifold.cube([x1 - x0, y1 - y0, z1 - z0]).translate([x0, y0, z0]));
  try {
    const { length: L, depth: D, height: H, label } = FIT;
    let block = box(0, 0, 0, L, D, H);
    const cuts: Manifold[] = [],
      labels: Manifold[] = [];
    fitClearances(b).forEach((c, i) => {
      const x = (L * (i + 0.5)) / 3,
        w = KIT.wall + 2 * c;
      // A groove as deep as the base's, open at the back, the label in front of it.
      cuts.push(box(x - w / 2, label, H - KIT.groove, x + w / 2, D + 1, H + 1));
      labels.push(own(raisedText(wasm, own, c.toFixed(2).replace(/0$/, ''), FIT.text, [x, label / 2], -0.01, 0.6).translate([0, 0, H])));
    });
    block = own(own(block.subtract(own(Manifold.union(cuts)))).add(own(Manifold.union(labels))));
    const [sl, sh] = FIT.strip;
    const strip = box(0, D + 8, 0, sl, D + 8 + KIT.wall, sh);
    const parts: KitPart[] = [
      { id: 'block', name: 'Groove block', role: 'buildingBase', solid: block, lie: [0, 0, 0], apart: [0, 0, 0] },
      // The strip stands as in a groove; it prints lying on its face.
      { id: 'strip', name: 'Wall strip', role: 'wall', solid: strip, outward: [0, -1, 0], apart: [0, 10, 0] },
    ];
    const keep = new Set<Deletable>(parts.map((p) => p.solid));
    for (const s of new Set(temp)) if (!keep.has(s)) s.delete();
    return parts;
  } catch (e) {
    for (const s of new Set(temp)) s.delete();
    throw e;
  }
}
