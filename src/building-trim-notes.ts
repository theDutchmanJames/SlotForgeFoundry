// What the assembly notes say of trim strips, windows in one frame, handles
// and the coloured edge of a roof: parts of the walls and the roof.
// any: a box, a shaped or a connected building, as checked by validateBuilding().
type Any = any;
export function trimPartNotes(b: Any): string[] {
  const storeys: Any[] = b.kind === 'sections' ? b.sections : [b, ...(b.upper ?? [])], openings = storeys.flatMap((s) => s.openings ?? []);
  const on = [
    storeys.some((s) => s.trims?.some((q: Any) => q.place !== 'panel')) && 'trim strips', storeys.some((s) => s.trims?.some((q: Any) => q.place === 'panel')) && 'raised panels',
    openings.some((o) => o.group > 1) && 'the posts between windows in one frame', openings.some((o) => o.handle && o.handle !== 'none') && 'the handles on the doors',
  ].filter(Boolean) as string[];
  const list = on.length > 1 ? on.slice(0, -1).join(', ') + ' and ' + on.at(-1) : on[0];
  return [
    ...(on.length ? [list.replace(/^./, (c) => c.toUpperCase()) + ' print with the walls, standing up from the outside face. Paint them before the walls go together, or print them in a colour of their own.'] : []),
    ...(b.roofEdge ? ['The coloured edge of the roof is part of it, with a fine groove to paint up to. Paint it with the trim, before the roof goes on.'] : []),
  ];
}
