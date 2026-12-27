// Where the Buildings page tries a new link bridge, the best first: at a door
// upstairs, else where a wall has room. The page keeps the first that fits.
// any: a building as the page has it.
type Any = any;
export function trimTries(b: Any, type: string): Any[] {
  const k = 32 / (b.scale ?? 32), out: Any[] = [], upper: Any[] = b.upper ?? [], r = (v: number) => Math.round(v * k);
  if (type !== 'linkbridge') return out;
  const add = (wall: string, storey: number, at: number, width: number) => { for (const [top, head] of [['flat', 47], ['flat', 52], ['flat', 41], ['flat', 36], ['none', 47]] as const) for (const high of [18, 13]) out.push({ type, wall, storey: String(storey), at, width: r(width), long: r(80), far: 'wall', high: r(high), railing: 'bars', text: '', board: r(11), top, head: r(head), paint: 'trim' }); };
  const walls = ['right', 'left', 'back', 'front'], doors = (n: number, wall: string) => (upper[n - 2].openings ?? []).filter((o: Any) => o.wall === wall && o.type === 'door');
  // Along a wall from the left end of the ground floor's: a storey that stands back starts further on.
  const start = (n: number, wall: string) => {
    let x = 0, y = 0, w = b.width, d = b.depth;
    for (const u of upper.slice(0, n - 1)) { x += u.x ?? 0; y += u.y ?? 0; w = u.width ?? w; d = u.depth ?? d; }
    return { at: { front: x, right: y, back: b.width - x - w, left: b.depth - y - d }[wall]!, long: wall === 'front' || wall === 'back' ? w : d };
  };
  for (let n = 2; n <= upper.length + 1; n++) for (const wall of walls) for (const o of doors(n, wall)) for (const more of [10, 6]) add(wall, n, start(n, wall).at + o.at, o.width / k + more);
  for (let n = 2; n <= upper.length + 1; n++) for (const wall of walls) { const s = start(n, wall); for (const width of [30, 22, 16]) for (const share of [0.5, 0.35, 0.65, 0.22, 0.78]) add(wall, n, Math.round(s.at + s.long * share), width); }
  return out;
}
