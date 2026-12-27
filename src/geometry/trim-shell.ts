// Trim strips and raised panels (trim-strips.ts) on the walls of shaped and
// connected buildings: the same strips, their ends mitred with the next
// wall's at whatever angle the outline turns there.
import type { Manifold, Own, Vec3, Wasm } from '../types.ts';
import { sinkOf, type Finish, type TextureSettings } from './building-texture.ts';
import { DETAIL } from './detail-sizes.ts';
import { onShellWall, type ShellOpening, type ShellWall, type Sweep } from './shell-details.ts';
import { taken } from './shell-trim.ts';
import { checkTrims, trimStrips, type TrimStrip } from './trim-strips.ts';

type Named = ShellWall & { name?: string };
const windowsOn = (openings: readonly ShellOpening[], wall: string) => openings.filter((o) => o.wall === wall && o.type === 'window').map(taken);
const nameOf = (w: Named) => (w.name ?? w.id).toLowerCase().replace(/ wall$/, '') + ' wall';

/** Checks the strips of a storey or a section. `blocked`: where another section stands against a wall. */
export const checkShellTrims = (list: unknown, walls: readonly Named[], openings: readonly ShellOpening[], height: number, where: string, blocked: (wall: string) => readonly (readonly number[])[] = () => []): TrimStrip[] | undefined =>
  checkTrims(list, () => walls.map((w) => ({
    wall: w.id, name: nameOf(w), length: w.length, height, windows: windowsOn(openings, w.id),
    taken: [...openings.filter((o) => o.wall === w.id).map((o) => ({ name: 'a ' + o.type, box: taken(o) })), ...blocked(w.id).map((box) => ({ name: 'the part of the building joined to it', box }))],
  })), where);

export interface ShellTrimmed {
  floor: number;
  height: number;
  /** How thick the wall is. */
  wall: number;
  openings: readonly ShellOpening[];
  trims: readonly TrimStrip[] | undefined;
  /** How much the outline turns at the wall's start and end, degrees; null where it does not go on round a corner. */
  turns: readonly (number | null)[];
  /** Whether corner stones go up its ends. */
  quoins: boolean;
  /** How far under the top of the wall the eaves or a cornice come down. */
  drop: number;
  blocked?: readonly (readonly number[])[];
}
export function shellTrims(wasm: Wasm, own: Own, solid: Manifold, w: ShellWall, { floor, height, wall, openings, trims, turns, quoins, drop, blocked = [] }: ShellTrimmed, settings: TextureSettings, finish: Finish, sweep: Sweep): Manifold {
  if (!trims?.length) return solid;
  const lean = turns.map((t) => (t === null ? 0 : Math.tan((t * Math.PI) / 360))), L = w.length;
  const stones = (end: number) => (quoins && turns[end] !== null && turns[end]! >= 35 ? Math.min(DETAIL.quoinLong, L / 3) + 0.4 : 0);
  // The plane through each corner half-way round it: what is on the wall's own side of it stays.
  const planes = [0, 1].map((end): [Vec3, number] => {
    const s = end ? -1 : 1, n: Vec3 = [s * w.dir[0] - lean[end] * w.inward[0], s * w.dir[1] - lean[end] * w.inward[1], 0], long = Math.hypot(n[0], n[1]);
    const at = [w.a[0] + (end ? w.dir[0] * L : 0), w.a[1] + (end ? w.dir[1] * L : 0)];
    return [n, (n[0] * at[0] + n[1] * at[1]) / long];
  });
  return trimStrips(wasm, own, solid, trims, {
    wall: w.id, length: L, height, windows: windowsOn(openings, w.id),
    clear: [...openings.map(taken), ...blocked.map(([a, b, c, d]) => [a - 1.6, b, c + 1.6, d])], foot: 0, head: height - drop, ends: [stones(0), stones(1)], floor, sink: sinkOf(settings, finish, wall, 0.05),
    place: (section, n0, n1) => onShellWall(w, sweep, section, n0, n1),
    mitre: (q) => planes.reduce((p, [n, off]) => own(p.trimByPlane(n, off)), q),
  });
}
