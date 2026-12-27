// Where the Buildings page tries a new notice board, row of signs, picture
// sign, loudspeakers, or a sign on a roof, the best first: the page keeps the
// first that fits.
// any: a building as the page has it.
type Any = any;
const WALLS = ['front', 'left', 'right', 'back'], ALONG = [0.5, 0.25, 0.75, 0.15, 0.85, 0.35, 0.65];

export function signTries(b: Any, type: string): Any[] {
  const k = 32 / (b.scale ?? 32), long = (wall: string) => (wall === 'front' || wall === 'back' ? b.width : b.depth), out: Any[] = [], base = (b.baseHeight ?? 10) + (b.standType && b.standType !== 'none' ? b.standHeight ?? 0 : 0), upper: Any[] = b.upper ?? [], top = { width: b.width, depth: b.depth, ...upper.at(-1) };
  const floors = [base, ...upper.map((_, i) => base + b.height + 4 * k + upper.slice(0, i).reduce((n: number, s: Any) => n + s.height + 4 * k, 0))], highs = [b.height, ...upper.map((s) => s.height)], eave = floors.at(-1)! + highs.at(-1)!;
  // Letters have a least size, whatever the scale: a small board is larger there in proportion.
  const least = (v: number, mm: number) => Math.max(Math.round(v * k), mm), feet = (high: number) => floors.flatMap((f, i) => [0.62, 0.45, 0.8, 0.3, 0.12].map((q) => Math.round(f + highs[i] * q - high / 2)).filter((z) => z > f + k && z + high < f + highs[i]));
  if (type === 'noticeboard') for (const [rows, wide, row] of [[5, 66, 9], [5, 56, 7.5], [3, 56, 8], [3, 46, 7]]) for (const wall of WALLS) for (const q of ALONG) {
    const width = least(wide, 44 - (wide < 60 ? 6 : 0)), high = Math.max(row * k, 4.1), all = (rows + 1.25) * high + 4 * k + 2;
    for (const foot of feet(all)) out.push({ type, wall, at: Math.round(long(wall) * q), foot, width, row: Math.round(high * 10) / 10, rows });
  }
  if (type === 'signs') {
    const width = least(56, 34), height = least(16, 7);
    // On a railing first, where there is one: there it shows best.
    if (b.roofRailing || upper.some((s) => s.railing) || b.extras?.some((e: Any) => e.type === 'balcony')) for (const wall of WALLS) for (const q of [...ALONG, ...(b.extras ?? []).filter((e: Any) => e.type === 'balcony' && e.wall === wall).map((e: Any) => e.at / long(wall))]) for (const foot of floors.slice(1).concat(eave)) out.push({ type, wall, place: 'rail', at: Math.round(long(wall) * q), foot: Math.round(foot), width, height });
    for (const wall of WALLS) for (const [w, h] of [[width, height], [least(40, 30), least(20, 10)], [least(30, 24), least(18, 10)]]) for (const q of ALONG) for (const foot of feet(h).reverse()) out.push({ type, wall, at: Math.round(long(wall) * q), foot, width: w, height: h });
  }
  if (type === 'picturesign') for (const size of [40, 30, 20, 14]) for (const wall of WALLS) for (const q of ALONG) for (const foot of feet(size * k).reverse()) out.push({ type, wall, at: Math.round(long(wall) * q), foot, width: Math.max(12 * k, Math.round(size * k)), height: Math.max(10 * k, Math.round(size * k)) });
  if (type === 'speakers') for (const wall of WALLS) for (const size of [12, 9]) for (const [count, share] of [[2, 0.8], [2, 0.6], [2, 0.4], [1, 0]]) for (const q of count > 1 ? [0.5] : ALONG) for (const up of [eave - 12 * k, ...feet(2 * size * k).map((z) => z + size * k)]) out.push({ type, wall, size: size * k, count, spacing: Math.max(9 * k, Math.round(long(wall) * share)), at: Math.round(long(wall) * q), foot: Math.round(up) });
  if (type === 'framesign') for (const [wide, high, clear] of [[0.8, 36, 16], [0.6, 30, 14], [0.45, 24, 10]]) for (const faces of top.width >= top.depth * 0.5 ? ['front', 'side'] : ['side', 'front']) for (const y of [0.5, 0.3, 0.7]) for (const x of [0.5, 0.35, 0.65]) {
    const width = Math.round(Math.min(150 * k, Math.max(30 * k, (faces === 'front' ? top.width : top.depth) * wide)));
    out.push({ type, faces, x: Math.round(top.width * x), y: Math.round(top.depth * y), width, height: Math.max(9, Math.round(Math.min(high * k, width * 0.4))), clear: Math.round(clear * k) });
  }
  if (type === 'roofspeakers') for (const size of [12, 9, 7]) for (const corners of ['front', 'back', 'left', 'right', 'frontleft', 'frontright', 'backleft', 'backright']) for (const inset of [5, 2]) out.push({ type, size: size * k, corners, inset: inset * k });
  return out;
}
