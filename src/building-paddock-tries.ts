// Where the Buildings page tries a new glass gallery, position board, fabric
// awning or tyre rack, the best first: the page keeps the first that fits.
// any: a building as the page has it.
type Any = any;
const WALLS = ['front', 'left', 'right', 'back'];

export function paddockTries(b: Any, type: string): Any[] {
  const k = 32 / (b.scale ?? 32), long = (wall: string) => (wall === 'front' || wall === 'back' ? b.width : b.depth), out: Any[] = [], stand = b.standType && b.standType !== 'none', base = (b.baseHeight ?? 10) + (stand ? b.standHeight ?? 0 : 0), upper: Any[] = b.upper ?? [];
  const tops = [base + b.height, ...upper.map((_, i) => base + b.height + upper.slice(0, i + 1).reduce((n: number, s: Any) => n + s.height, 0))];
  if (type === 'gallery')
    // Along the top storey first; nearly the whole wall, else a part of it.
    for (const wall of WALLS) for (let n = Math.min(4, upper.length + 1); n > 1; n--) for (const high of [0.78, 0.86, 0.7, 0.6, 0.5]) for (const held of ['brackets', 'posts']) for (const share of [0.99, 0.94, 0.7, 0.55, 0.45, 0.3]) for (const at of [0.5, 0.3, 0.7])
      if (share < 0.9 || at === 0.5) out.push({ type, wall, storey: String(n), held: stand ? 'brackets' : held, at: Math.round(long(wall) * at), width: Math.max(Math.ceil(24 * k), Math.floor((long(wall) - 6 * k) * share)), height: Math.max(Math.ceil(14 * k), Math.floor(upper[n - 2].height * high)) });
  if (type === 'positions')
    for (const rows of [8, 5, 3]) for (const wall of WALLS) for (const wide of [44, 32, 22]) for (const q of [0.5, 0.25, 0.75, 0.15, 0.85]) for (const top of [...tops].reverse()) {
      const high = (rows * 9 + 18) * k + 6;
      if (top - high > base) out.push({ type, wall, rows, width: Math.round(wide * k), at: Math.round(long(wall) * q), foot: Math.floor(top - high) });
    }
  if (type === 'fabricawning')
    for (const wall of WALLS) for (const held of stand ? ['brackets'] : ['posts', 'brackets']) for (const share of [0.94, 0.6, 0.4]) for (const at of [0.5, 0.3, 0.7]) for (const high of [0.97, 0.9, 0.8])
      if (share < 0.9 || at === 0.5) out.push({ type, wall, held, at: Math.round(long(wall) * at), width: Math.max(Math.ceil(20 * k), Math.floor((long(wall) - 2 * k) * share)), high: Math.floor(base + b.height * high), reach: Math.round((held === 'posts' ? 42 : 26) * k), fall: Math.round((held === 'posts' ? 10 : 7) * k) });
  if (type === 'tyrerack')
    for (const wall of ['back', 'left', 'right', 'front']) for (const [width, tiers] of [[48, '2'], [48, '1'], [30, '2'], [22, '1']] as const) for (const q of [0.5, 0.25, 0.75, 0.12, 0.88]) out.push({ type, wall, tiers, width: Math.round(width * k), at: Math.round(long(wall) * q) });
  return out;
}
