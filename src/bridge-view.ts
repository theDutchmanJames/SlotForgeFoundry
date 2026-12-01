import { fmt } from './ui.ts';

/** Along the road (0 to 1) and height, in mm. */
type ProfilePoint = [number, number];
/** The side view of a bridge, as geometry/bridge-build.ts draws it. */
interface BridgeDiagram {
  crossing: number;
  at: number;
  clearance: number;
  height: number;
  rise: number;
  path: ProfilePoint[];
  grade: number;
  blocks: ProfilePoint[];
}

export function renderBridgeProfiles(host: HTMLElement | null | undefined, parts: { bridgeDiagram?: BridgeDiagram }[]) {
  if (!host) return;
  host.innerHTML = parts
    .flatMap((part) => {
      const d = part.bridgeDiagram;
      if (!d) return [];
      const x = (t: number) => (8 + t * 232).toFixed(2);
      const y = (z: number) => (72 - (59 * z) / (d.rise + d.height)).toFixed(2);
      const road = [
        ...d.path.map(([t, z]): ProfilePoint => [t, z + d.height]),
        ...d.path.slice().reverse(),
      ]
        .map(([t, z]) => x(t) + ',' + y(z))
        .join(' ');
      const supports = d.blocks
        .map(
          ([t, z]) =>
            '<path stroke="var(--d-support)" stroke-width="3" d="M' +
            x(t) +
            ' 72V' +
            y(z) +
            '"/>',
        )
        .join('');
      return [
        '<figure class="bridge-profile"><figcaption>Crossing ' +
          d.crossing +
          ' · Side view</figcaption><svg viewBox="0 0 248 82" role="img" aria-label="Upper road, lower road and support positions">' +
          '<path stroke="var(--d-guide)" d="M3 72H245"/>' +
          supports +
          '<rect fill="var(--d-track)" x="' +
          (Number(x(d.at)) - 7) +
          '" y="' +
          y(d.height) +
          '" width="14" height="' +
          (72 - Number(y(d.height))) +
          '"/>' +
          '<polygon fill="var(--d-support)" points="' +
          road +
          '"/></svg><small>' +
          fmt(d.clearance) +
          ' mm clear · ' +
          d.blocks.length +
          ' blocks' +
          (d.grade ? ' · steepest grade ' + fmt(d.grade * 100) + '%' : '') +
          '</small></figure>',
      ];
    })
    .join('');
}
