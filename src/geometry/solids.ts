import type { CrossSection, Deletable, Manifold, Ring, Vec2, Wasm } from '../types.ts';

/** The settings of a road piece that the shared slot, braid and shell code reads. */
export interface RoadSettings {
  height: number;
  deck: number;
  wall: number;
  hollow: boolean;
  slotWidth: number;
  slotDepth: number;
  braidWidth: number;
  braidGap: number;
  braidDepth: number;
  braidRaise: number;
  braidStyle: string;
  reinforcement?: boolean;
}

/**
 * A printable part while it is built: its outline, the solids added to it
 * and cut from it. Builders add more of their own on the way.
 */
export interface WorkPart {
  id: string;
  name: string;
  role: string;
  section: CrossSection;
  additions: Manifold[];
  cuts: Manifold[];
  feedCuts: Manifold[];
  ribSleeves?: CrossSection[];
  ribKeepouts?: CrossSection[];
}

/** Own intermediate WASM handles while constructing a group of printable parts. */
export class SolidWorkshop {
  declare wasm: Wasm;
  declare handles: Set<Deletable>;
  constructor(wasm: Wasm) {
    this.wasm = wasm;
    this.handles = new Set();
  }
  own<T extends Deletable>(handle: T): T {
    this.handles.add(handle);
    return handle;
  }
  close() {
    for (const handle of this.handles) handle.delete();
    this.handles.clear();
  }
  section(paths: Ring[]) {
    return this.own(new this.wasm.CrossSection(paths, 'EvenOdd'));
  }
  prism(section: CrossSection, low: number, high: number) {
    const extrusion = this.own(section.extrude(high - low));
    return low ? this.own(extrusion.translate([0, 0, low])) : extrusion;
  }
  union(parts: Manifold[]) {
    return parts.length === 1
      ? parts[0]
      : this.own(this.wasm.Manifold.union(parts));
  }
  cut(base: Manifold, tools: Manifold[]) {
    return tools.length ? this.own(base.subtract(this.union(tools))) : base;
  }
  /** Solids, or cross-sections (both intersect). */
  and<T extends Manifold | CrossSection>(a: T, b: T): T {
    return this.own((a as Manifold).intersect(b as Manifold)) as T;
  }
  rim(section: CrossSection, thickness: number) {
    const inset = this.own(section.offset(-thickness, 'Miter'));
    return this.own(section.subtract(inset));
  }
}

export const length2 = (v: Vec2) => Math.hypot(v[0], v[1]);
export const minus = (a: Vec2, b: Vec2): Vec2 => [a[0] - b[0], a[1] - b[1]];
export const dot = (a: Vec2, b: Vec2) => a[0] * b[0] + a[1] * b[1];
export const unit = (v: Vec2): Vec2 => {
  const len = length2(v);
  return len ? [v[0] / len, v[1] / len] : [0, 0];
};
export const left = (v: Vec2): Vec2 => [-v[1], v[0]];
export const move = (p: Vec2, dir: Vec2, d: number): Vec2 => [p[0] + dir[0] * d, p[1] + dir[1] * d];

export function makePart(id: string, name: string, role: string, section: CrossSection): WorkPart {
  return { id, name, role, section, additions: [], cuts: [], feedCuts: [] };
}

export function shell(work: SolidWorkshop, part: WorkPart, p: Pick<RoadSettings, 'hollow' | 'height' | 'deck' | 'wall'>) {
  const { section } = part;
  if (!p.hollow) {
    part.additions.push(work.prism(section, 0, p.height));
    return;
  }
  part.additions.push(work.prism(section, p.height - p.deck, p.height));
  part.additions.push(work.prism(work.rim(section, p.wall), 0, p.height));
}

// Distance from the guide wall to the outside edge of one braid recess.
export function braidSpan({ braidWidth, braidGap }: Pick<RoadSettings, 'braidWidth' | 'braidGap'>) {
  if (!Number.isFinite(braidWidth) || !Number.isFinite(braidGap) || braidWidth < 0 || braidGap < 0)
    return NaN;
  return braidWidth === 0 ? 0 : braidGap + braidWidth;
}

// A strip lies in a recess below the road, or on a low land above it for
// adhesive copper tape. The recess depth plays no part on a raised land.
export const BRAID_STYLES = Object.freeze(['recessed', 'raised']);
export const braidRaised = (p: Pick<RoadSettings, 'braidStyle'>) => p.braidStyle === 'raised';
export const braidRecess = (p: Pick<RoadSettings, 'braidStyle' | 'braidDepth'>) => (braidRaised(p) ? 0 : p.braidDepth);
// Where the strip sits, measured up from the driving surface.
export const braidLevel = (p: Pick<RoadSettings, 'braidStyle' | 'braidDepth' | 'braidRaise'>) => (braidRaised(p) ? p.braidRaise : -p.braidDepth);
// The land starts this far below the surface, so it prints as part of the road.
const LAND_ROOT = 0.2;

export function validateBraidStyle(p: Pick<RoadSettings, 'braidStyle' | 'braidDepth' | 'hollow' | 'deck' | 'height' | 'slotDepth'>) {
  if (!(BRAID_STYLES as readonly string[]).includes(p.braidStyle))
    throw new Error('Choose a recessed or a raised braid.');
  if (
    !braidRaised(p) &&
    (p.braidDepth >= (p.hollow ? p.deck : p.height) || p.braidDepth > p.slotDepth)
  )
    throw new Error(
      'The braid recess must stay within the deck and above the slot floor.',
    );
}

// Keep the full lane footprint for spacing checks. Only the two braid-width
// bands are milled when there is a strip of road between the braid and guide.
export function braidSections(
  work: SolidWorkshop,
  p: Pick<RoadSettings, 'braidWidth' | 'braidGap' | 'slotWidth'>,
  band: (from: number, to: number) => CrossSection,
): [CrossSection, CrossSection] | [null, null] {
  if (!p.braidWidth) return [null, null];
  const inner = p.slotWidth / 2 + p.braidGap;
  const outer = inner + p.braidWidth;
  const envelope = band(-outer, outer);
  if (!p.braidGap) return [envelope, envelope];
  return [work.own(work.wasm.CrossSection.union([band(-outer, -inner), band(inner, outer)])), envelope];
}

export function addSlot(
  work: SolidWorkshop,
  part: WorkPart,
  p: RoadSettings,
  guide: CrossSection,
  sleeve: CrossSection,
  braidShelf: CrossSection | null | undefined,
) {
  if (p.hollow) {
    const clipped = work.own(sleeve.intersect(part.section));
    if (p.reinforcement && p.height - p.slotDepth - p.wall > 1e-7)
      (part.ribSleeves ??= []).push(clipped);
    part.additions.push(
      work.prism(clipped, p.height - p.slotDepth - p.wall, p.height),
    );
  }
  part.cuts.push(work.prism(guide, p.height - p.slotDepth, p.height + 1));
  if (braidRaised(p)) {
    // The cutters run a little past each seam; a land ends on its own road.
    // With no offset the band also spans the guide, whose cut opens it again.
    const land = braidShelf && work.own(braidShelf.intersect(part.section));
    if (land && !land.isEmpty())
      part.additions.push(
        work.prism(land, p.height - LAND_ROOT, p.height + p.braidRaise),
      );
  } else if (p.braidDepth > 0 && braidShelf)
    part.cuts.push(
      work.prism(braidShelf, p.height - p.braidDepth, p.height + 1),
    );
}
