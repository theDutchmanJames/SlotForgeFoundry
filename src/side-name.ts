const SIDES = [['Left', 'Right'], ['Front', 'Back'], ['Bottom', 'Top']];
/** The side of the part that the low or high end of a direction points to. */
export function sideName(direction: readonly number[] | undefined, high: boolean) {
  if (!direction) return high ? 'High edge' : 'Low edge';
  const i = direction.reduce((best, v, n) => (Math.abs(v) > Math.abs(direction[best]) + 1e-6 ? n : best), 0);
  return SIDES[i][direction[i] > 0 === high ? 1 : 0];
}
