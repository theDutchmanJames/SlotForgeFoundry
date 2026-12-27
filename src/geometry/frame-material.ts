// What a building's open frames are made of: the lattice legs and girders of
// a gantry, the frame over a tyre bridge, the frames under a stand, a platform
// or a tower; and railings, ladders and the legs a building stands on. They
// show as steel or timber, not in the colour of the trim.
import { jointMarks, tagged } from './building-texture.ts';
import { isWooden } from './garden-fence.ts';
import type { Manifold } from '../types.ts';

export type FrameMaterial = 'steel' | 'timber';

/** What a part of a building is made of when it is an open frame, a railing, a ladder or a leg; null for any other part. */
export function frameMaterial(b: { kind?: string; type?: string; members?: string; standType?: string; standMaterial?: string; build?: string; railingStyle?: string; style?: string }, id: string): FrameMaterial | null {
  const made = b.standMaterial === 'timber' ? 'timber' : 'steel';
  switch (b.kind ?? 'garage') {
    case 'gantry':
      if (b.type === 'bridge') return /^(stair|stairrail|rail)-/.test(id) ? (b.members === 'timber' ? 'timber' : 'steel') : null;
      return b.members !== 'lattice' && b.members !== 'timber' ? null : /^(foot|leg|beam)-/.test(id) ? (b.members === 'timber' ? 'timber' : 'steel') : null;
    case 'flagpost':
      return b.build === 'frame' && /^(cheek-|front$)/.test(id) ? 'steel' : null;
    case 'tyrebridge':
      return /^(canopy|wall)-/.test(id) ? 'steel' : null;
    case 'grandstand':
      if (/^(upper-)?bench-/.test(id)) return /-(seat|back)$/.test(id) ? 'timber' : 'steel';
      return /^(upper-)?(frame|post|stair|rail|bigrib)-/.test(id) ? 'steel' : null;
    case 'platform':
      return /^(frame|rail|stair)-/.test(id) ? 'steel' : null;
    case 'switchback':
      return /^(rail|flight)-/.test(id) ? 'steel' : null;
    case 'pitmodule':
    case 'pitbays':
      return /^(rail|roofrail|roofback|roofleft|roofright)-/.test(id) ? 'steel' : null;
    case 'huntingtower':
      return /^(frame-|ladder$)/.test(id) ? 'timber' : null;
    case 'marshalpost':
      return id === 'ladder' ? 'steel' : null;
    case 'numberboard':
      return /^(scoreboard|digit-)/.test(id) ? null : 'timber';
    case 'gardenfence':
      return /^(fence|gate|leaf)/.test(id) ? fenceMaterial(b.style) : null;
    case 'garage':
      // A solid parapet is no railing: it is painted with the trim.
      if (/^(railing\d*|roofrail)-/.test(id)) return b.railingStyle === 'solid' || b.railingStyle === 'clay' ? null : ['hearts', 'diamonds', 'clovers', 'pines', 'balusters'].includes(b.railingStyle ?? '') ? 'timber' : 'steel';
      if (/^(access(-|$)|steel\d*-)/.test(id)) return 'steel';
      if (b.standType === 'legs') return /^leg-/.test(id) ? made : null;
      if (b.standType === 'column') return id === 'column' ? 'steel' : null;
      return (b.standType === 'tower' || b.standType === 'frames') && /^(tower|stand)-(front|back|left|right)$/.test(id) ? made : null;
    default:
      return null;
  }
}

// A picket fence is painted with the trim: white, to begin with.
const fenceMaterial = (style = 'picket') => (style === 'picket' ? null : isWooden(style) ? 'timber' : 'steel');

/** Marks the open frames among a building's parts by what they are made of. */
export function markFrames(b: Parameters<typeof frameMaterial>[0], parts: { id: string; solid: Manifold }[]) {
  for (const p of parts) {
    const kind = frameMaterial(b, p.id);
    if (!kind) continue;
    // A railing with panes of glass has its colours already.
    if (jointMarks(p.solid.getMesh())?.surface === 'frame') continue;
    const plain = p.solid;
    p.solid = tagged((s) => s, plain, kind, 0, 'frame');
    plain.delete();
  }
}
