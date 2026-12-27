// What every building kit is held to: each part one whole body that fits the
// plate, no part inside another, and nothing but the base, floors and roofs
// printing over air (they print over the tops of their pockets).
import assert from 'node:assert/strict';
import { printPose, printSize, fitsPlate, type KitPart, type PosedPart } from '../src/geometry/building.ts';
import type { PlateSize } from '../src/geometry/drive-through.ts';

/** A part checkKit looks at: a part of a kit, or a prop's part. */
type CheckedPart = PosedPart & Pick<KitPart, 'id' | 'name'>;

/** The area of the faces of a part, laid for printing, that face down over air (mm²). */
export function overAir(part: PosedPart) {
  const printed = printPose(part),
    m = printed.getMesh();
  // A face that looks down from the very top of a part has nothing over it: a film without thickness that a floor's pattern can leave, not something to print.
  const top = printed.boundingBox().max[2] - 1e-4;
  let over = 0;
  for (let i = 0; i < m.triVerts.length; i += 3) {
    const v = [0, 1, 2].map((k) => Array.from(m.vertProperties.subarray(m.triVerts[i + k] * m.numProp, m.triVerts[i + k] * m.numProp + 3)));
    const a = v[1].map((x, j) => x - v[0][j]),
      c = v[2].map((x, j) => x - v[0][j]);
    const n = [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]],
      len = Math.hypot(...n);
    if (len && n[2] / len < -0.71 && Math.min(v[0][2], v[1][2], v[2][2]) > 0.05 && Math.min(v[0][2], v[1][2], v[2][2]) < top) over += len / 2;
  }
  printed.delete();
  return over;
}

// A garden fence bridges behind its boards and strips; how far, garden-fence.test.ts measures.
// `bridges(part)`: how much a part may bridge (mm²), where its kit is known to bridge the tops of sockets.
// The short bridges a part is known for, none longer than 14 mm: a cage's bars from hoop to hoop, a spiral's handrail,
// a fan's blades, the hoops of a tank, letters cut into both sides of an upright sign, the panes of a dome's lantern, the six pockets for a balcony's railings (3 mm wide), the tops of a bay window's panes, a half-millimetre step in its foot over a plinth.
// Of the kits made of settings: grooves 0.5 mm deep round a pier, a box or a hangar's curve, ring grooves 3 mm wide, hoops from bar to bar, the courses round a chimney stack.
// A tower: the joints of its bricks, 0.4 mm deep, and the flat tops of its windows and arches, a few mm wide (towers.test.ts holds a smooth one to far less); the tops of a roof lantern's panes, 4 mm at most.
const BRIDGED: readonly (readonly [RegExp, number])[] = [[/^Curved cloth/, 700], [/^Steel stairs( \d)?, ladder/, 2600], [/^Steel frame \d/, 2200], [/^Loading dock( \d)?, platform/, 1000], [/^(Fence \d+|Gate|Gate posts|Leaf( \d)? of the gate)$/, 4000], [/^Giant shape/, 40], [/^Pit box/, 60], [/^Podium, (deck|railing)/, 760], [/^Timing stand/, 60], [/^Bridge pier/, 2100], [/^Curved roof, length/, 1300], [/^Window frames, storey/, 760], [/^Round deck/, 2000], [/^Round railing/, 3200], [/railing round the lamp$/i, 3200], [/^Cable car platform( \d)?, cabin/, 24], [/^Slipway/, 4], [/^Lookout/, 240], [/^Carousel deck/, 240], [/^Caged ladder/, 2600], [/^Spiral stair/, 400], [/^Chimney stack/, 110], [/^(Cooling unit|Extractor|Vent pipes|Water tank|Air duct|Upright sign)/, 260], [/^(Porch, roof|Side building)/, 25], [/^Lantern/, 40], [/^Balcony( \d+)?$/, 125], [/^Bay window( \d+)?, foot/, 60], [/^Bay window( \d+)?$/, 600], [/^Factory chimney( \d+)?, /, 6000], [/^(Corner|Clock) tower( \d+)?, (foot|walls|belfry|battlements)/, 6000], [/^Lighthouse tower/, 12000], [/^Pavilion of the pier$/, 160], [/^Roof lantern( \d+)?, glazed sides$/, 420], [/^(Foot|Shaft|Silo|Tank|Shell|Drum)( \d+)?(, (section|ring)|$)/, 6000]];
export const known = (p: Pick<CheckedPart, 'name'>) => BRIDGED.find(([name]) => name.test(p.name))?.[1] ?? 0;
export function checkKit(parts: CheckedPart[], plate: PlateSize | null | undefined, label = '', bridges: (part: CheckedPart) => number = () => 0.5) {
  for (const p of parts) {
    const bodies = p.solid.decompose();
    assert.equal(bodies.length, 1, label + p.name + ' is in ' + bodies.length + ' bodies');
    bodies.forEach((s) => s.delete());
    if (plate) assert.ok(fitsPlate(printSize(p), plate), label + p.name + ': ' + printSize(p));
    if (!/^(base|roof|floor)/.test(p.id) && !/-roof-/.test(p.id)) assert.ok(overAir(p) <= Math.max(bridges(p), known(p)), label + p.name + ' prints ' + overAir(p).toFixed(1) + ' mm² over air');
  }
  for (let i = 0; i < parts.length; i++)
    for (let j = i + 1; j < parts.length; j++) {
      const both = parts[i].solid.intersect(parts[j].solid);
      assert.ok(both.volume() < 0.01, label + parts[i].name + ' and ' + parts[j].name + ' overlap by ' + both.volume());
      both.delete();
    }
}
