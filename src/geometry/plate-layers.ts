// A flat plate whose face stands up in steps: outlines, each up to a height of
// its own from the same back. They are put together as outlines first, a level
// at a time, which is many times faster than melting whole solids together.
import type { CrossSection, Manifold, Own, Wasm } from '../types.ts';

export type Layer = readonly [area: CrossSection, up: number];

export function plateOf(wasm: Wasm, own: Own, layers: readonly Layer[]): Manifold {
  // Heights that hardly differ are one.
  const at = (up: number) => Math.round(up * 50) / 50, list = layers.filter(([s, up]) => up > 0.02 && !s.isEmpty()), levels = [...new Set(list.map(([, up]) => at(up)))].sort((a, b) => b - a), slabs: Manifold[] = [];
  let above: CrossSection | null = null;
  levels.forEach((up, i) => {
    const here = list.filter((l) => at(l[1]) === up).map(([s]) => s);
    if (above) here.push(above);
    above = here.length === 1 ? here[0] : own(wasm.CrossSection.union(here));
    const low = levels[i + 1] ?? 0, slab = own(above.extrude(up - low));
    slabs.push(low ? own(slab.translate([0, 0, low])) : slab);
  });
  const whole = own(wasm.Manifold.union(slabs)), bits = whole.decompose().map((s) => own(s)), real = bits.filter((s) => s.volume() > 0.5);
  // Specks without any body, where two outlines only touch, are left out.
  return bits.length > 1 && real.length ? own(wasm.Manifold.union(real)) : whole;
}
