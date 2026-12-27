// The tab that joins a section or a bay to the next, inside a wall as thin as
// 3 mm: against its inner face, in a slot open to the inside. A slot in the
// middle of the wall would leave less than a line and a half either side of it.

/** The least wall left outside a slot, mm: two lines, and what the flat faces of a curved wall lose. */
const LEAST = 0.9;
/** The least thickness of a tab, mm: two lines of a 0.4 mm nozzle. */
const STOUT = 0.9;
/**
 * Where it lies in the thickness of the wall, from the outer face inward:
 * grow 0 is the tab, grow the play its slot. sunk: how deep the outer face
 * is cut there; raised: how far its inner face stands in there, which the slot goes through.
 */
export function tabInWall(wall: number, tab: number, play: number, grow: number, sunk = 0, raised = 0): [number, number] {
  // In a wall thinner than that it stands in past the inner face, where a stand or a bay is hollow: held by at
  // least 0.4 mm of the wall, and no further in than keeps clear of what is inside.
  const from = Math.min(Math.max(wall - tab, LEAST + sunk + play), wall - 0.4);
  return [from - grow, Math.max(wall, Math.min(from + Math.min(tab, STOUT), wall + 0.5)) + grow + (grow ? raised : 0)];
}
