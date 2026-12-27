// Checks of a building kit before it prints, the way a slicer sees each
// part: in layers, as it lies on the plate. Where a layer has bits narrower
// than the printer can lay down, the printer may leave them out; where a
// layer has an island with nothing under it, it starts in mid-air. Overhangs
// and bridges held at an edge print, as every kit here relies on, so they
// are not counted. Last, which parts run into each other when the kit is put
// together. All of it works on either engine.
import { fitsPlate, printPose, printSize, type PosedPart } from './building.ts';
import type { PlateSize } from './drive-through.ts';

/** A part of a kit as the check takes it: put together, with its print pose. */
export type CheckedPart = PosedPart & { id: string; name: string };

/** What the check found in one part. */
export interface PartCheck {
  id: string;
  name: string;
  /** Narrower than the limit: how much (mm³) and from where to where up the part as it prints (mm). */
  thin?: { volume: number; from: number; to: number };
  /** Islands that start in mid-air: their area (mm²) and the lowest one's height (mm). */
  air?: { area: number; at: number };
  /** The other parts it runs into, by id. */
  hits?: string[];
}

export const CHECK = Object.freeze({
  /** The thinnest wall a 0.4 mm nozzle prints well: two lines. */
  thinnest: 0.8,
  /** Layers this far apart (mm), and no more of them than this. */
  layer: 0.2,
  layers: 160,
  /** Narrow material this many limits away from thicker material, or more, is a wall of its own. */
  reach: 2,
  /** Narrow material over thick material this far below (mm) is the skin of a surface. */
  skin: 1,
  /** Less than this narrow material (mm³) is a speck: a sharp corner. */
  thinVolume: 0.5,
  /** In one layer, less than this (mm²) narrow is a speck. */
  thinArea: 0.05,
  /** An island in mid-air smaller than this (mm²) is a speck. */
  airArea: 0.2,
  /** Parts that share more than this (mm³) run into each other. */
  overlap: 0.05,
});

/** Whether a kit prints and goes together as it is: every part on the plate, nothing that starts in mid-air, no two parts in one place. What a drawn building is held to. */
export function isSound(parts: readonly CheckedPart[], plate: PlateSize): boolean {
  return parts.every((p) => fitsPlate(printSize(p), plate)) && !checkKit(parts, null).some((f) => f.hits || f.air);
}

/** An outline's box and what it adds to the area: less than nothing for a hole. */
function outlineOf(line: readonly (readonly number[])[]) {
  const min = [Infinity, Infinity], max = [-Infinity, -Infinity];
  let area = 0;
  for (const [i, [x, y]] of line.entries()) {
    const [px, py] = line[i ? i - 1 : line.length - 1];
    area += (px * y - x * py) / 2;
    min[0] = Math.min(min[0], x); min[1] = Math.min(min[1], y);
    max[0] = Math.max(max[0], x); max[1] = Math.max(max[1], y);
  }
  return { box: { min, max }, area };
}

const round = (v: number, to = 10) => Math.round(v * to) / to;

/**
 * Checks the parts of a kit as buildGarage made them: put together, each with
 * its print pose. thinnest: the thinnest wall to print, mm; null: thin walls are not looked for, which
 * takes most of the time.
 */
export function checkKit(parts: readonly CheckedPart[], thinnest: number | null = CHECK.thinnest): PartCheck[] {
  if (thinnest !== null && !(thinnest > 0)) throw Error('The thinnest wall to print must be more than 0 mm.');
  const out: PartCheck[] = parts.map((p) => ({ id: p.id, name: p.name }));
  // Just under half: material exactly as wide as the limit prints.
  const r = (thinnest ?? 0) / 2 - 0.005;
  parts.forEach((part, i) => {
    const printed = printPose(part);
    const temp: { delete(): void }[] = [];
    const own = <T extends { delete(): void }>(s: T) => (temp.push(s), s);
    try {
      const top = printed.boundingBox().max[2];
      const step = Math.max(CHECK.layer, top / CHECK.layers);
      let volume = 0, from = Infinity, to = -Infinity, airArea = 0, airAt = Infinity;
      let below: ReturnType<typeof printed.slice> | null = null;
      // The thick material of the layers up to CHECK.skin below, by height.
      let fatBelow: [number, ReturnType<typeof printed.slice>][] = [];
      for (let z = step / 2; z < top; z += step) {
        const layer = own(printed.slice(z));
        if (layer.isEmpty()) {
          // A gap right across the part: what comes next starts in mid-air.
          if (below) below = layer;
          fatBelow = [];
          continue;
        }
        // Narrow: what an opening by the nozzle's half width takes away, and
        // reaches further than CHECK.reach from what stays. Closer, it is a
        // sliver along thicker material: a mitred or sloped edge. Over thick
        // material up to CHECK.skin below, it is the top of a sloped, ribbed
        // or textured surface, which prints as its skin.
        // The rest of the narrow bits is looked for only where this leaves some:
        // on a finely textured face that saves nearly all of the time.
        if (thinnest !== null) {
          const opened = own(own(layer.offset(-r, 'Miter', 2)).offset(r, 'Miter', 2));
          let narrow = opened.isEmpty() ? layer : own(layer.subtract(opened));
          fatBelow = fatBelow.filter(([h]) => h >= z - CHECK.skin - 1e-6);
          for (const [, fat] of fatBelow) if (narrow.area() > CHECK.thinArea) narrow = own(narrow.subtract(fat));
          if (!opened.isEmpty() && narrow.area() > CHECK.thinArea) narrow = own(narrow.subtract(own(opened.offset(CHECK.reach * thinnest, 'Round'))));
          const lost = narrow.area();
          if (!opened.isEmpty()) fatBelow.push([z, opened]);
          if (lost > CHECK.thinArea) {
            volume += lost * step;
            from = Math.min(from, z - step / 2);
            to = Math.max(to, z + step / 2);
          }
        }
        // In mid-air: an island that shares nothing with the layer under it.
        // All of such an island is new, so only those that are nearly all new are looked at one by one.
        if (below) {
          const fresh = own(layer.subtract(below)),
            // Read as outlines, a hole as an area less: taken apart, many thousands of them, as on a rough wall, crash the web engine.
            pieces = fresh.area() > CHECK.airArea ? fresh.toPolygons().map(outlineOf) : [];
          if (pieces.length) {
            const shared = own(layer.intersect(below));
            const aloneIn = ({ min, max }: { min: readonly number[]; max: readonly number[] }) => pieces.reduce((t, q) => (q.box.min[0] > min[0] - 1e-4 && q.box.min[1] > min[1] - 1e-4 && q.box.max[0] < max[0] + 1e-4 && q.box.max[1] < max[1] + 1e-4 ? t + q.area : t), 0);
            const lines = layer.toPolygons(), many = lines.length > 4000;
            if (many)
              for (const { box, area } of lines.map(outlineOf)) if (area > CHECK.airArea && aloneIn(box) >= area - 0.01) (airArea += area), (airAt = Math.min(airAt, z - step / 2));
            for (const island of many ? [] : layer.decompose()) {
              own(island);
              const area = island.area();
              if (area <= CHECK.airArea) continue;
              if (aloneIn(island.bounds()) < area - 0.01 || own(island.intersect(shared)).area() >= 1e-3) continue;
              airArea += area;
              airAt = Math.min(airAt, z - step / 2);
            }
          }
        }
        below = layer;
      }
      if (volume >= CHECK.thinVolume) out[i].thin = { volume: round(volume), from: round(from), to: round(to) };
      if (airArea > 0) out[i].air = { area: round(airArea), at: round(airAt) };
    } finally {
      for (const s of temp) s.delete();
      printed.delete();
    }
  });
  // Parts that run into each other, put together: their boxes first, then what they share.
  const boxes = parts.map((p) => p.solid.boundingBox());
  for (let i = 0; i < parts.length; i++)
    for (let j = i + 1; j < parts.length; j++) {
      const a = boxes[i], b = boxes[j];
      if ([0, 1, 2].some((k) => a.min[k] >= b.max[k] - 1e-6 || b.min[k] >= a.max[k] - 1e-6)) continue;
      const both = parts[i].solid.intersect(parts[j].solid);
      try {
        if (both.volume() > CHECK.overlap) {
          (out[i].hits ??= []).push(parts[j].id);
          (out[j].hits ??= []).push(parts[i].id);
        }
      } finally {
        both.delete();
      }
    }
  return out.filter((p) => p.thin || p.air || p.hits);
}
