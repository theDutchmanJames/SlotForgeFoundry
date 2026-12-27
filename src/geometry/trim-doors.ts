// Doors with more to them: a leaf with panels and a small window in a
// moulding, a knob or a long handle, and up to three steps in front. Shared
// by every kind of building (opening-shapes.ts draws a door's leaf). The leaf
// prints with its front up, so all of it stands straight up from there.
import type { CrossSection, Own, Wasm } from '../types.ts';
import type { DoorLeaf } from './opening-shapes.ts';
import { detailScale } from './thickness.ts';

export const HANDLES = Object.freeze([
  ['none', 'None'],
  ['knob', 'A knob'],
  ['bar', 'A long handle'],
] as const);
/** At most so many steps in front of a door. */
export const MOST_STEPS = 3;

/** Checks what opens a door; kept only when there is one and a door to put it on. */
// any: an opening as saved, checked here.
export function checkHandle(o: any, name: string) {
  if (o.handle === undefined) return;
  if (!HANDLES.some(([id]) => id === o.handle)) throw Error(name + ': choose a handle from the list.');
  if (o.handle === 'none' || o.type !== 'door' || (o.leaf ?? 'open') === 'open') delete o.handle;
}

interface Draw {
  own: Own;
  wasm: Wasm;
  /** A rectangle, u from the middle of the opening, z from its foot. */
  rect: (a0: number, b0: number, a1: number, b1: number) => CrossSection;
}
const proud = (at32: number) => Math.max(0.4, at32 * detailScale());

/** Where the small window of a door is: half its width with its moulding, how wide that is, its sill and its top. */
export const smallPane = (w: number, h: number, inset: number) => { const moulding = Math.max(0.8, inset * 0.35), sill = h * 0.6; return { half: w / 2 - inset, moulding, sill, top: Math.max(sill, h - inset - moulding) }; };
/** Two rows of panels, a small window over them in a raised moulding. `inset`: how wide the wood round them is; `deep`: how far a panel is sunk. */
export function smallWindow({ own, rect }: Draw, leaf: DoorLeaf, w: number, h: number, inset: number, deep: number) {
  const { half, moulding, sill, top } = smallPane(w, h, inset);
  if (half - moulding > 0.8 && top - sill > 1.6) {
    const pane = rect(-half + moulding, sill, half - moulding, top), bar = Math.max(0.8, inset * 0.35), wide = 2 * (half - moulding);
    // Two panes where each is wide enough to look through.
    leaf.glass = wide - bar >= 5 * bar ? own(pane.subtract(rect(-bar / 2, sill - 1, bar / 2, top + 1))) : pane;
    (leaf.adds ??= []).push({ section: own(rect(-half, sill - moulding, half, top + moulding).subtract(pane)), to: leaf.to + proud(0.5), paint: 'trim' });
  }
  const pw = (2 * half - inset) / 2, room = sill - moulding - 3 * inset;
  let b = inset;
  // The lower pair the taller; each a raised field in a sunk border where there is room for one.
  for (const share of [0.56, 0.44]) {
    const ph = room * share;
    if (pw > 1.6 && ph > 1.6)
      for (const a of [-half, half - pw]) {
        const full = rect(a, b, a + pw, b + ph);
        leaf.cuts.push(pw > 4 && ph > 4 && deep >= 0.25 ? own(full.subtract(rect(a + 0.8, b + 0.8, a + pw - 0.8, b + ph - 0.8))) : full);
      }
    b += ph + inset;
  }
}
/** A knob on a plate, or a long upright handle, at the side the door opens. */
export function handleOn({ own, rect, wasm }: Draw, leaf: DoorLeaf, kind: string, w: number, h: number, inset: number) {
  const k = detailScale(), r = Math.min(Math.max(0.8, 1.1 * k), w / 6), u = w / 2 - Math.max(r + 0.8, Math.min(inset * 0.6, r + 1.4)), z = Math.min(h * 0.45, 32 * k), adds = (leaf.adds ??= []);
  // Where the leaf has a window there, the handle stands clear of it: below its sill.
  const { min } = rect(u - 0.01, z, u + 0.01, z + 0.01).bounds(), at: [number, number] = [min[0] + 0.01, min[1]];
  // Under it the leaf is whole, without a groove or a pane, so all of it stands on something as it prints.
  const put = (section: CrossSection, to: number) => {
    leaf.cuts = leaf.cuts.map((c) => own(c.subtract(section)));
    if (leaf.glass) leaf.glass = own(leaf.glass.subtract(section));
    adds.push({ section, to: leaf.to + proud(to), paint: 'trim' });
  };
  if (kind === 'knob') {
    put(own(own(wasm.CrossSection.circle(r, 24)).translate(at)), 1.2);
    if (h > 12 * r) put(rect(u - r * 0.8, z - r * 2.4, u + r * 0.8, z + r * 1.6), 0.4);
    return;
  }
  const half = Math.min(h * 0.16, 9 * k), wide = Math.max(0.8, 1.2 * k) / 2;
  put(rect(u - wide, z - half, u + wide, z + half), 1);
}
