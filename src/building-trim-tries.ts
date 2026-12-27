// Where the Buildings page tries a new link bridge, the best first: at a door
// upstairs, else where a wall has room. The page keeps the first that fits.
// any: a building as the page has it.
type Any = any;
export function trimTries(b: Any, type: string): Any[] {
  const k = 32 / (b.scale ?? 32), out: Any[] = [], upper: Any[] = b.upper ?? [], r = (v: number) => Math.round(v * k);
  if (type !== 'linkbridge') return out;
  const add = (wall: string, storey: number, at: number, width: number) => { for (const [top, head] of [['flat', 47], ['flat', 52], ['flat', 41], ['flat', 36], ['none', 47]] as const) for (const high of [18, 13]) out.push({ type, wall, storey: String(storey), at, width: r(width), long: r(80), far: 'wall', high: r(high), railing: 'bars', text: '', board: r(11), top, head: r(head), paint: 'trim' }); };
  const walls = ['right', 'left', 'back', 'front'], doors = (n: number, wall: string) => (upper[n - 2].openings ?? []).filter((o: Any) => o.wall === wall && o.type === 'door');
  for (let n = 2; n <= upper.length + 1; n++) for (const wall of walls) for (const o of doors(n, wall)) for (const more of [10, 6]) add(wall, n, o.at, o.width / k + more);
  for (let n = 2; n <= upper.length + 1; n++) for (const wall of walls) { const u = upper[n - 2], long = wall === 'front' || wall === 'back' ? u.width ?? b.width : u.depth ?? b.depth; for (const width of [30, 22, 16]) for (const share of [0.5, 0.35, 0.65, 0.22, 0.78]) add(wall, n, Math.round(long * share), width); }
  return out;
}
