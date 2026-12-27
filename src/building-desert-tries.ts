// Where the Buildings page tries a new covered walkway, row of roof beams or
// glass front, the best first: the page keeps the first that fits.
// any: a building as the page has it.
type Any = any;
const WALLS = ['front', 'left', 'right', 'back'];

export function desertTries(b: Any, type: string): Any[] {
  const k = 32 / (b.scale ?? 32), long = (wall: string) => (wall === 'front' || wall === 'back' ? b.width : b.depth), out: Any[] = [], base = b.baseHeight ?? 10, H = b.height;
  // The storeys that stand flush with the ground floor, for a front past them.
  const full = H + (b.upper ?? []).reduce((n: number, s: Any) => n + s.height + 4 * k, 0);
  if (type === 'coveredwalk')
    for (const wall of WALLS) for (const share of [0.96, 0.6, 0.4]) for (const at of [0.5, 0.3, 0.7]) for (const high of [0.92, 0.84, 0.97, 0.76])
      if (share < 0.9 || at === 0.5) out.push({ type, wall, at: Math.round(long(wall) * at), width: Math.max(Math.ceil(24 * k), Math.floor((long(wall) - 4 * k) * share)), high: Math.floor(base + H * high) });
  if (type === 'roofbeams')
    for (const wall of WALLS) for (const share of [0.94, 0.5, 0.3]) for (const at of [0.5, 0.27, 0.73]) for (const above of [0.9, 0.82, 0.74, 0.6, 0.94])
      if (share < 0.9 || at === 0.5) out.push({ type, wall, at: Math.round(long(wall) * at), width: Math.floor(long(wall) * share), above: Math.floor(H * above) });
  if (type === 'glassfront')
    for (const wall of WALLS) for (const share of [0.94, 0.6, 0.45, 0.3, 0.2]) for (const at of [0.5, 0.27, 0.73, 0.15, 0.85]) for (const [foot, high] of [[4 * k, full], [4 * k, H], [H + 6 * k, full], [H * 0.45, H]]) for (const less of [8 * k, 16 * k])
      if ((share < 0.9 || at === 0.5) && high - foot - less > 12 * k) out.push({ type, wall, at: Math.round(long(wall) * at), width: Math.floor(long(wall) * share), foot: Math.round(foot), height: Math.floor(high - foot - less) });
  return out;
}
