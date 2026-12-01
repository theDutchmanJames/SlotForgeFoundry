import { connectorWarning } from './connector-warning.ts';
import { resolveJointFit } from './joint-fit.ts';
import { clipSpec } from './clip-types.ts';
import { screwClipEnvelope } from './screw-clip.ts';
import type { ScrewPack } from './screw-clip.ts';
import type { JointFit, JointFitParams } from './joint-fit.ts';
import type { ConnectorType, CountedJoint } from './placements.ts';
import type { WarningError, WarningSetting } from './connector-warning.ts';

/** The room one connector needs: half its width, its depth on the root and socket sides. */
export interface ConnectorEnvelope {
  name: string;
  half: number;
  root: number;
  socket: number;
  checkOutline: boolean;
  screw?: boolean;
}
/** A connector in a row: its position and type, and whether the user placed it. */
export interface SpreadStation {
  value: number;
  type: ConnectorType;
  custom: boolean;
  index: number;
}
/** A connector of a planned row at its position. */
export interface RowStation {
  type: ConnectorType;
  value: number;
}
/** Why a connector cannot stand somewhere, or nothing when it can. */
export type Obstacle = string | false | null | undefined;
/** The joint a row of connectors is planned on, and the checks that place it. */
export interface RowOptions {
  domain: number[];
  length: number;
  halfAt(type: ConnectorType, value: number): number;
  blocked(type: ConnectorType, value: number): Obstacle;
  location: string;
  checkRow?: ((row: RowStation[]) => Obstacle) | undefined;
  settingFor?: (type: ConnectorType | undefined) => WarningSetting | undefined;
}
/** A warning from a row that does not fit, with the positions it would have used. */
export type RowError = WarningError & { proposedPositions?: Record<ConnectorType, number[]> };

export const usesTabs = (mode: string | undefined) => mode === 'tabs' || mode === 'both';
export const usesClips = (mode: string | undefined) => mode === 'clips' || mode === 'both';
export const spread = (numbers: readonly number[], type: ConnectorType, custom = false): SpreadStation[] =>
  numbers.map((value, index) => ({ value, type, custom, index }));
export const fixedFirst = (a: { custom: boolean }, b: { custom: boolean }) => Number(b.custom) - Number(a.custom);

function tabEnvelope(fit: JointFit): ConnectorEnvelope {
  return {
    name: 'tab',
    half: fit.tabSupportHalfWidth,
    root: fit.tabRootSupportDepth,
    socket: fit.tabSocketSupportDepth,
    checkOutline:
      fit.version === 2 && (fit.tabWidth !== 6 || fit.tabLength !== 6),
  };
}

// Reserve the keeper's turning space and the stock around each pocket.
export function connectorEnvelopes(p: JointFitParams & ScrewPack & { height: number }): Record<ConnectorType, ConnectorEnvelope> {
  const fit = resolveJointFit(p);
  const fork = clipSpec(p);
  if (fork?.screw) {
    // A Kevan Sideclip reaches in from a side face, not across the road.
    return {
      tab: tabEnvelope(fit),
      clip: screwClipEnvelope(p),
    };
  }
  const clipDepth = fork ? fork.reach + fit.clipClearance + 1 : 8;
  return {
    tab: tabEnvelope(fit),
    clip: {
      name: fork?.clipName ?? 'clip',
      half: fork ? fork.pocketHalfWidth + fit.clipClearance + 1 : 5,
      root: clipDepth,
      socket: clipDepth,
      checkOutline: Boolean(fork),
    },
  };
}

export function separated(occupied: readonly { position: number; half: number }[], position: number, half: number) {
  return occupied.every(
    (other) =>
      Math.abs(other.position - position) >= other.half + half + 0.2 - 1e-8,
  );
}

export function nearestOffset(suggested: number, maxRange: number, clear: (offset: number) => boolean, makeError: () => Error) {
  if (clear(suggested)) return suggested;
  for (let delta = 1; delta <= maxRange; delta++) {
    if (clear(suggested + delta)) return suggested + delta;
    if (clear(suggested - delta)) return suggested - delta;
  }
  throw makeError();
}

// Keep the more numerous type on the outside for a mixed odd row. At equal
// counts the first clip consistently sits on the low-coordinate side.
function sequence(tab: number, clip: number): ConnectorType[] {
  const first: ConnectorType = clip >= tab ? 'clip' : 'tab';
  const second: ConnectorType = first === 'clip' ? 'tab' : 'clip';
  const total = tab + clip;
  const a = Math.max(tab, clip);
  const b = Math.min(tab, clip);
  if (!b) return Array(total).fill(first);
  const result = Array(total).fill(first);
  for (let i = 0; i < b; i++) {
    const index = a === b ? 2 * i + 1 : Math.round(((i + 1) * (total - 1)) / (b + 1));
    result[index] = second;
  }
  return result;
}

function groupedStations(stations: RowStation[]) {
  const positions: Record<ConnectorType, number[]> = { tab: [], clip: [] };
  for (const { type, value } of stations) positions[type].push(value);
  return positions;
}

// Search a row's spread as a unit. Individually nudging blocked stations
// would put a three-clip row off-centre and move the mating pockets apart.
export function planConnectorRow(request: CountedJoint, { domain, length, halfAt, blocked, location, checkRow, settingFor }: RowOptions) {
  const order = sequence(request.tab.count, request.clip.count);
  const span = domain[1] - domain[0];
  const middle = (domain[0] + domain[1]) / 2;
  const mm = length / span;
  const fixed = {
    tab: request.tab.fixed?.slice().sort((a,b) => a - b),
    clip: request.clip.fixed?.slice().sort((a,b) => a - b),
  };
  function stations(reach: number) {
    const used = { tab: 0, clip: 0 };
    return order.map((type, i): RowStation => {
      const fraction = order.length === 1 ? 0 : 2 * i / (order.length - 1) - 1;
      const value = fixed[type]?.[used[type]] ?? middle + reach * fraction;
      used[type]++;
      return { type, value };
    });
  }
  const reasons = new Map<string, Obstacle>();
  function reason(type: ConnectorType, value: number) {
    const key = type + '/' + value;
    if (!reasons.has(key)) reasons.set(key, blocked(type, value));
    return reasons.get(key);
  }
  function problem(row: RowStation[]) {
    const occupied: { value: number; half: number }[] = [];
    for (const {type, value} of row) {
      const obstacle = reason(type, value);
      if (obstacle) return obstacle;
      const half = halfAt(type, value);
      if (occupied.some(other => Math.abs(value - other.value) * mm < half + other.half + 0.2 - 1e-8))
        return 'The connector supports would overlap.';
      occupied.push({value, half});
    }
    return checkRow?.(row);
  }
  const preferred = 0.36;
  const initial = stations(preferred * span);
  function fail(detail: string, centred: boolean, type: ConnectorType | undefined) {
    const error: RowError = connectorWarning(
      location,
      (centred ? 'The centre position is blocked. ' : 'The requested connector layout does not fit. ') + detail,
      centred ? 'Choose two outside positions or adjust the joint dimensions.' :
        'Reduce the clip or tab count, adjust the joint dimensions, or place the connectors manually.',
      settingFor?.(type) ?? {tab: 'joints', field: 'joint', label: 'Edit connections'},
    );
    error.proposedPositions = groupedStations(initial);
    return error;
  }
  if (order.length % 2) {
    const centre = initial[(order.length - 1) / 2];
    const detail = reason(centre.type, centre.value);
    if (detail && !fixed[centre.type]) throw fail(detail, true, centre.type);
  }
  const firstProblem = problem(initial);
  if (!firstProblem) return groupedStations(initial);
  if (order.length > 1) {
    // Move the outer pair together, testing spreads nearest to the preferred one first.
    const steps = Math.min(600, Math.max(80, Math.ceil(length)));
    const targets = Array.from({length: steps}, (_, i) => (i + 1) / (2 * steps));
    targets.sort((a, b) => Math.abs(a - preferred) - Math.abs(b - preferred));
    for (const fraction of targets) {
      const row = stations(fraction * span);
      if (!problem(row)) return groupedStations(row);
    }
  }
  const editable = order.filter(type => !fixed[type]);
  throw fail(firstProblem, false, editable.sort((a,b) => request[b].count - request[a].count)[0]);
}
