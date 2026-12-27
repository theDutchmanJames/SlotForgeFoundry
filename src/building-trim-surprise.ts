// Surprise me, for the trim: strips in one colour, windows in one frame,
// handles on doors, a coloured edge round the roof and a roof on every step.
// Each is tried by itself by building-surprise.ts and left out where it cannot be.
// any: a building of any kind as the page has it.
type Loose = any;
interface Drawer { at: (...what: (string | number)[]) => number; pick: <T>(list: readonly T[], ...of: (string | number)[]) => T; maybe: (share: number, ...of: (string | number)[]) => boolean }
interface Ways { attempt: (b: Loose, change: (next: Loose) => void) => Loose; partsOf: (b: Loose) => Loose[]; forOpenings: (b: Loose, which: (o: Loose) => boolean, change: (o: Loose) => void) => Loose }
const tenth = (v: number) => Math.round(v * 10) / 10;

export function trimWalls(b: Loose, d: Drawer, { attempt, partsOf }: Ways): Loose {
  const ds = 32 / (b.scale ?? 32), had = partsOf(b).some((s) => s.trims?.some((q: Loose) => q.place !== 'panel'));
  if (!d.maybe(had ? 0.5 : 0.3, 'trims?')) return b;
  const place = d.pick(['top', 'under', 'floor', 'row'], 'trimplace'), high = Math.max(1, tenth((1.8 + 1.8 * d.at('trimhigh')) * ds));
  let next = b;
  // The same strip on every storey, or on those that can have it; panels stay where they are.
  partsOf(b).forEach((s, i) => { if (!had || s.trims?.length) next = attempt(next, (q) => { const t = partsOf(q)[i]; t.trims = [...(t.trims ?? []).filter((x: Loose) => x.place === 'panel'), { place, high, colour: 'trim' }]; }); });
  return next;
}
export function trimRoof(b: Loose, d: Drawer, { attempt }: Ways): Loose {
  let next = b;
  if (!['thatch', 'glass', 'rustysheets'].includes(b.roofTexture) && d.maybe(b.roofEdge ? 0.3 : 0.35, 'edge?')) next = attempt(next, (q) => (q.roofEdge = b.roofEdge && d.at('edge') < 0.5 ? 'none' : 'trim'));
  if ((!b.kind || b.kind === 'garage') && b.upper?.length && d.maybe(0.45, 'steproofs?')) next = attempt(next, (q) => { q.stepRoof = d.pick(b.roof === 'flat' ? ['flat', 'flat', 'slope'] : ['slope', 'slope', 'flat'], 'steproof'); q.stepOver = tenth((2 + 5 * d.at('stepover')) * (32 / (b.scale ?? 32))); if (q.stepRoof === 'slope') q.stepPitch = Math.round(16 + 16 * d.at('steppitch')); });
  return next;
}
export function trimOpenings(b: Loose, d: Drawer, { forOpenings }: Ways): Loose {
  const ds = 32 / (b.scale ?? 32);
  let next = b;
  if (d.maybe(0.6, 'handle?')) { const handle = d.pick(['knob', 'knob', 'bar'], 'handle'); next = forOpenings(next, (o) => o.type === 'door' && !o.state && !o.swing && o.leaf && o.leaf !== 'open' && o.width <= 38 * ds, (o) => (o.handle = handle)); }
  // Wide windows as a row of narrow ones in one frame.
  if (d.maybe(0.3, 'group?')) next = forOpenings(next, (o) => o.type === 'window' && !o.state && !o.counter && !o.flap && !o.awning && !(o.group > 1) && (o.shape ?? 'square') === 'square' && o.sash !== 'shop' && o.width >= 36 * ds, (o) => Object.assign(o, { group: o.width >= 48 * ds ? 4 : 3, across: 1, frame: true, shutters: false, shut: false }));
  return next;
}
