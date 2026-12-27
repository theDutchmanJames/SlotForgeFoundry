// Where the Buildings page tries a new carved eaves, timber balcony, bell
// gable, cable car platform, slipway or lamp room, the best first: the page
// keeps the first that fits.
// any: a building as the page has it.
type Any = any;
const WALLS = ['front', 'back', 'left', 'right'];

export function mountainTries(b: Any, type: string): Any[] {
  const k = 32 / (b.scale ?? 32), long = (wall: string) => (wall === 'front' || wall === 'back' ? b.width : b.depth), out: Any[] = [], upper: Any[] = b.upper ?? [], doors = (wall: string, list: Any[] = b.openings ?? []) => list.filter((o) => o.wall === wall && o.type === 'door').map((o) => o.at);
  const spots = (wall: string, list?: Any[], more: number[] = []) => [...new Set([...doors(wall, list), ...[0.5, 0.35, 0.65, 0.25, 0.75, ...more].map((q) => Math.round(long(wall) * q))])];
  // On the gable first: there its boards show.
  if (type === 'eaves') for (const wall of b.roof === 'gable' && b.ridge === 'width' ? ['left', 'right', 'front', 'back'] : WALLS) for (const deep of [10, 7, 5]) for (const timbers of ['braced', 'beams', 'none']) out.push({ type, wall, deep: Math.max(4 * k, deep * k), timbers });
  if (type === 'longbalcony') for (const wall of WALLS) for (let n = 2; n <= Math.max(2, upper.length + 1); n++) for (const share of [0.94, 0.75, 0.55, 0.4, 0.28]) for (const at of spots(wall, upper[n - 2]?.openings)) for (const [reach, high] of [[26, 22], [18, 16], [12, 12]]) for (const held of ['braced', 'beams']) if (share < 0.9 || at === Math.round(long(wall) / 2)) out.push({ type, wall, storey: String(n), at, width: Math.floor(long(wall) * share), reach: Math.round(reach * k), high: Math.round(high * k), held });
  if (type === 'bellgable') for (const wall of b.ridge === 'depth' ? WALLS : ['left', 'right', 'front', 'back']) for (const width of [40, 34, 26, 20]) for (const foot of [14, 8, 4]) for (const at of spots(wall)) out.push({ type, wall, at, width: Math.round(width * k), rise: Math.round(width * 1.1 * k), foot: Math.round(foot * k) });
  if (type === 'cabledock') for (let n = upper.length + 1; n > (upper.length ? 1 : 0); n--) for (const wall of ['right', 'left', 'back', 'front']) for (const width of [100, 78, 60]) for (const at of spots(wall, n > 1 ? upper[n - 2].openings : undefined, [0.42, 0.58])) for (const high of [58, 50, 45]) out.push({ type, wall, storey: String(n), at, width: Math.round(width * k), reach: Math.round(60 * k), high: Math.round(high * k) });
  if (type === 'slipway') for (const wall of WALLS) for (const width of [56, 44, 30]) for (const at of spots(wall)) for (const reach of [80, 50]) out.push({ type, wall, at, width: Math.round(width * k), reach: Math.round(reach * k), gauge: Math.round(width * 0.45 * k) });
  if (type === 'lightroom') { const top = upper.at(-1) ?? b; for (const size of [44, 34, 26, 20]) for (const walk of [12, 7, 0]) for (const y of [0.5, 0.35, 0.65]) for (const x of [0.5, 0.3, 0.7]) out.push({ type, x: Math.round((top.width ?? b.width) * x), y: Math.round((top.depth ?? b.depth) * y), width: Math.round(size * k), height: Math.round(size * 0.62 * k), walk: walk * k, high: Math.round(Math.min(18, size * 0.45) * k) }); }
  return out;
}
