import { zipSync, strToU8 } from 'fflate';
import { cleanName, isFlatCrossingProject, printsFaceUp } from './project.ts';
import { withPrintableSolid } from './geometry/joints.ts';
import { clipAttribution, clipSpec, clipSTLHeader } from './geometry/clip-types.ts';
import { currentJointSettings } from './geometry/joint-fit.ts';
import {
  fitRetainer,
  fitScrewClip,
  releaseRetainer,
  releaseScrewClip,
} from './clip-instructions.ts';
import { screwName } from './geometry/screw-clip.ts';
import { keeperToolSTL, KEEPER_TOOL_FILENAME } from './keeper-tool-stl.ts';
import { assemblyNotes, wiringDiagram } from './special-print.ts';
import { isFused, isHill } from './geometry/offroad.ts';
import { isOffroadHardware, offroadPartKind, printQuantity } from './offroad-list.ts';
import type { LooseHardware } from './geometry/fork-clip.ts';
import type { SpecialPiece } from './special-pieces.ts';
import type { TrackParams } from './track.ts';
import type { Manifold, Vec2, Wasm } from './types.ts';

type Box = ReturnType<Manifold['boundingBox']>;
/** Writes a solid as binary STL, with a header line. */
export type EncodeSTL = (solid: Manifold, header?: string) => Uint8Array;
/** A part as printableSTL() places it on the bed. */
export interface PrintPart {
  solid: Manifold;
  id?: string;
  role?: string;
  /** How many to print; one when left out. */
  quantity?: number;
  clipType?: string | null;
  printsUpright?: boolean;
  printPose?: LooseHardware['printPose'];
}
/** A built part as the kit lists, groups and maps it. */
export interface KitSourcePart extends PrintPart {
  id: string;
  name?: string;
  role: string;
  fabricationKey?: string;
  parentClipId?: string;
}
/** A crossing of a flat-crossing project, as the assembly map numbers it. */
interface KitCrossing {
  point: number[];
  upperPass?: string;
  firstSection: number;
  secondSection: number;
}
/** What the kit reads of the project it packs. */
export interface KitProject {
  name: string;
  mode?: string;
  track: { params: TrackParams; plan?: { flatCrossing?: { crossings: KitCrossing[] } | null } | null };
}
/** One printed design and every part that uses it. */
interface KitGroup {
  id: string;
  name: string;
  file: string;
  bytes: Uint8Array;
  instances: string[];
  supportHeight?: number;
}
/** Where a part sits on the assembly map. */
interface Placement {
  id: string;
  instance: string;
  parentClipId?: string;
  role: string;
  name?: string;
  bounds: Box;
  contours: Vec2[][];
}

const PREFIXES: Record<string, string> = {
  road: 'T',
  border: 'B',
  clip: 'C',
  retainer: 'R',
  support: 'S',
  turnout: 'V',
  turnoutArm: 'K',
  turnoutBearing: 'J',
  turnoutInsert: 'N',
  turnoutSlider: 'L',
  turnoutShuttle: 'H',
  motorMount: 'M',
  driveTemplate: 'T',
  barrier: 'W',
  fence: 'F',
  offroad: 'O',
  body: 'P',
  addition: 'A',
};
const COLORS: Record<string, string> = {
  road: '#66727d',
  border: '#88c9bc',
  clip: '#edbf75',
  retainer: '#669cc8',
  support: '#cfa5dc',
  turnout: '#db917b',
  turnoutArm: '#8b80bb',
  turnoutBearing: '#bf9653',
  turnoutInsert: '#c97a8e',
  turnoutSlider: '#d9a441',
  turnoutShuttle: '#7fb069',
  motorMount: '#56a0a6',
  driveTemplate: '#b8bec6',
  barrier: '#c9c4b8',
  fence: '#8d949c',
  offroad: '#c9a66b',
  body: '#a6b8c4',
  addition: '#80bda7',
};

function xml(value: unknown) {
  const escaped: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&apos;',
  };
  return String(value)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/[&<>"']/g, (ch) => escaped[ch]);
}

function csv(value: unknown) {
  const text = String(value);
  // Part names can come from local files. Keep formula-like names as text in
  // spreadsheet programs that evaluate quoted CSV fields.
  return (
    '"' +
    (/^[\s]*[=+@-]/.test(text) ? "'" : '') +
    text.replaceAll('"', '""') +
    '"'
  );
}

function onPrintPlane<T>(solid: Manifold, faceDown: unknown, encode: (placed: Manifold) => T) {
  const oriented = faceDown ? solid.rotate([180, 0, 0]) : solid;
  let placed: Manifold | undefined;
  try {
    const { min, max } = oriented.boundingBox();
    placed = oriented.translate([
      -(min[0] + max[0]) / 2,
      -(min[1] + max[1]) / 2,
      -min[2],
    ]);
    return encode(placed);
  } finally {
    placed?.delete();
    if (faceDown) oriented.delete();
  }
}

function projectedOutline(part: { solid: Manifold }) {
  const section = part.solid.project();
  try {
    return section.toPolygons();
  } finally {
    section.delete();
  }
}

// Pick a point on the represented material. The bounding-box centre of a bend
// can be completely outside the part. Scan even-odd spans near the centre.
function labelPoint(contours: Vec2[][], bounds: Box) {
  const cx = (bounds.min[0] + bounds.max[0]) / 2;
  const cy = (bounds.min[1] + bounds.max[1]) / 2;
  const h = bounds.max[1] - bounds.min[1];
  for (const fraction of [0, -0.125, 0.125, -0.25, 0.25, -0.375, 0.375]) {
    const y = cy + h * fraction,
      crossings: number[] = [];
    for (const loop of contours)
      for (let i = 0; i < loop.length; i++) {
        const a = loop[i],
          b = loop[(i + 1) % loop.length];
        if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y))
          crossings.push(a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]));
      }
    crossings.sort((a, b) => a - b);
    let x: number | null = null,
      best = -1;
    for (let i = 0; i + 1 < crossings.length; i += 2) {
      const width = crossings[i + 1] - crossings[i];
      if (width > best) {
        x = (crossings[i + 1] + crossings[i]) / 2;
        best = width;
      }
    }
    if (x !== null) return [x, y];
  }
  return [cx, cy];
}

function assemblyMap(entries: Placement[], groups: KitGroup[], project: KitProject) {
  const minX = Math.min(...entries.map((p) => p.bounds.min[0]));
  const minY = Math.min(...entries.map((p) => p.bounds.min[1]));
  const maxX = Math.max(...entries.map((p) => p.bounds.max[0]));
  const maxY = Math.max(...entries.map((p) => p.bounds.max[1]));
  const width = Math.max(1, maxX - minX),
    height = Math.max(1, maxY - minY);
  const scale = Math.min(952 / width, 526 / height);
  const mapPoint = ([x, y]: number[]) => [
    500 + (x - (maxX + minX) / 2) * scale,
    335 - (y - (maxY + minY) / 2) * scale,
  ];
  const f = (n: number) => n.toFixed(2);
  const crossings = isFlatCrossingProject(project)
    ? project.track.plan!.flatCrossing!.crossings
    : [];
  const listY = 640 + crossings.length * 26;
  const out = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 ${listY + 40 + groups.length * 26}" role="img" aria-labelledby="title">`,
    `<title id="title">${xml(project.name)} · assembly map</title>`,
    '<rect width="100%" height="100%" fill="white"/>',
    '<g font-family="system-ui, sans-serif" fill="#202831">',
    `<text x="26" y="35" font-size="25" font-weight="600">${xml(project.name)}</text>`,
    '<text x="26" y="58" font-size="14">Assembly map · top view · print quantities below</text>',
  ];
  // Show the locations of underside hardware on top of the deck outlines.
  const mapLayer: Record<string, number> = { support: 1, turnoutInsert: 0.5, turnoutSlider: 2, turnoutShuttle: 2, turnout: 1, turnoutBearing: 1, motorMount: 1, driveTemplate: 0.5, offroad: 1, turnoutArm: 2, clip: 2, retainer: 3 };
  const mapOrder = entries
    .slice()
    .sort((a, b) => (mapLayer[a.role] ?? 0) - (mapLayer[b.role] ?? 0));
  for (const item of mapOrder) {
    const path = item.contours
      .map(
        (loop) =>
          loop
            .map((p, i) => (i === 0 ? 'M' : 'L') + mapPoint(p).map(f).join(','))
            .join('') + 'Z',
      )
      .join('');
    out.push(
      `<path d="${path}" fill="${COLORS[item.role] ?? COLORS.body}" fill-rule="evenodd" stroke="#36424b" stroke-width="1.2"><title>${xml(item.id + ' · ' + item.name)}</title></path>`,
    );
  }
  // A centred dovetail keeper shares its label with the key. Carrera keepers
  // have separate seats on opposite sides of the seam, each with its own label.
  const centredKeepers = new Map(mapOrder
    .filter((item) => item.role === 'retainer' && item.instance === item.parentClipId + '-retainer')
    .map((item) => [item.parentClipId, item]));
  for (const item of mapOrder) {
    const keeper = centredKeepers.get(item.instance);
    if (item.role === 'retainer' && centredKeepers.get(item.parentClipId) === item) continue;
    const [x, y] = mapPoint(labelPoint(item.contours, item.bounds));
    const label =
      item.role === 'clip' && keeper ? item.id + ' + ' + keeper.id : item.id;
    out.push(
      `<text x="${f(x)}" y="${f(y)}" text-anchor="middle" dominant-baseline="middle" font-size="12" font-weight="700" paint-order="stroke" stroke="white" stroke-width="3">${xml(label)}</text>`,
    );
  }
  crossings.forEach((crossing, i) => {
    const [x, y] = mapPoint(crossing.point);
    const upperFirst = crossing.upperPass === 'first';
    const upper = upperFirst ? crossing.firstSection : crossing.secondSection;
    const lower = upperFirst ? crossing.secondSection : crossing.firstSection;
    out.push(
      `<circle cx="${f(x)}" cy="${f(y)}" r="10" fill="#394653" stroke="white" stroke-width="2"/>`,
      `<text x="${f(x)}" y="${f(y + 4)}" text-anchor="middle" font-size="11" fill="white">${i + 1}</text>`,
      `<text x="26" y="${628 + i * 26}" font-size="15">Crossing ${i + 1} · Section ${upper + 1} over section ${lower + 1}</text>`,
    );
  });
  out.push(
    `<text x="26" y="${listY}" font-size="18" font-weight="600">Parts to print</text>`,
  );
  groups.forEach((g, i) => {
    out.push(
      `<text x="26" y="${listY + 29 + i * 26}" font-size="15">${xml(g.id)} · ${xml(g.name)} · print ×${g.instances.length}</text>`,
    );
  });
  out.push('</g></svg>');
  return out.join('\n');
}

const GAP = 3; // between the copies of a part in one file, mm
/** The same print so many times over, spread out in a block about as deep as it is wide. */
export function repeatSTL(bytes: Uint8Array, count: number) {
  if (count < 2) return bytes;
  const from = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength),
    triangles = from.getUint32(80, true),
    corner = (t: number, c: number, axis: number) => 84 + t * 50 + 12 + c * 12 + axis * 4;
  const size = [0, 1].map((axis) => {
    let low = Infinity, high = -Infinity;
    for (let t = 0; t < triangles; t++)
      for (let c = 0; c < 3; c++) {
        const v = from.getFloat32(corner(t, c, axis), true);
        low = Math.min(low, v);
        high = Math.max(high, v);
      }
    return high - low + GAP;
  });
  const columns = Math.max(1, Math.min(count, Math.round(Math.sqrt((count * size[1]) / size[0])))),
    rows = Math.ceil(count / columns),
    out = new Uint8Array(84 + count * triangles * 50),
    to = new DataView(out.buffer);
  out.set(bytes.subarray(0, 80));
  to.setUint32(80, count * triangles, true);
  for (let i = 0; i < count; i++) {
    const move = [((i % columns) - (columns - 1) / 2) * size[0], (Math.floor(i / columns) - (rows - 1) / 2) * size[1]],
      start = i * triangles;
    out.set(bytes.subarray(84, 84 + triangles * 50), 84 + start * 50);
    for (let t = 0; t < triangles; t++)
      for (let c = 0; c < 3; c++)
        for (const axis of [0, 1]) to.setFloat32(corner(start + t, c, axis), from.getFloat32(corner(t, c, axis), true) + move[axis], true);
  }
  return out;
}
// Turns a loose pin or a cap onto its best side: a pin lies down, on its flat
// side if it has one, and a cap on the larger of its two faces.
function onItsBestSide<T>(part: { solid: Manifold; id: string; role?: string }, use: (solid: Manifold) => T): T {
  const { min, max } = part.solid.boundingBox(),
    [x, y, z] = [0, 1, 2].map((i) => max[i] - min[i]),
    standing = z > Math.max(x, y),
    turns: [number, number, number][] =
      offroadPartKind(part) === 'cap'
        ? [[0, 0, 0], [180, 0, 0]]
        : [0, 90, 180, 270].map((roll) => (standing ? [0, 90, roll] : x >= y ? [roll, 0, 0] : [0, roll, 0]));
  let best: Manifold | undefined,
    most = -1;
  try {
    for (const [i, turn] of turns.entries()) {
      // A standing pin is rolled about its own axis before it is laid down.
      const rolled = standing && turn[2] ? part.solid.rotate([0, 0, turn[2]]) : part.solid,
        turned = rolled.rotate(standing && turns.length === 4 ? [0, 90, 0] : turn);
      if (rolled !== part.solid) rolled.delete();
      const foot = turned.slice(turned.boundingBox().min[2] + 0.02),
        area = foot.area();
      foot.delete();
      // Equal but for rounding: the pose it was made in stays.
      if (i === 0 || area > most * 1.01 + 0.01) {
        best?.delete();
        best = turned;
        most = area;
      } else turned.delete();
    }
    return use(best!);
  } finally {
    best?.delete();
  }
}
// The off-road parts are made as they print: a pad with its flat underside
// down. Pins and caps come as many together as the piece needs.
function offroadSTL(part: PrintPart & { id: string }, encodeSTL: EncodeSTL, clipType: PrintPart['clipType']) {
  const flat = (solid: Manifold) => onPrintPlane(solid, false, (placed) => encodeSTL(placed, clipSTLHeader(clipType)));
  return repeatSTL(
    isOffroadHardware(part) && !part.printPose
      ? onItsBestSide(part, flat)
      : withPrintableSolid<Uint8Array>(part, flat, { sideDown: true }),
    printQuantity(part),
  );
}

export function printableSTL(
  part: PrintPart,
  encodeSTL: EncodeSTL,
  clipType = part.clipType,
  project?: KitProject,
  printRoadFaceDown = false,
) {
  const roadFaceDown = (part.role === 'road' || part.role === 'border') &&
    !printsFaceUp(project) &&
    (printRoadFaceDown || isFlatCrossingProject(project) || (project?.mode === 'track' && project.track.params.special)) &&
    // A raised road stands on its side, or lies on its flat base: never on its top.
    !(project?.mode === 'track' && (isHill(project.track.params) || isFused(project.track.params)));
  if (part.role === 'offroad' && part.id) return offroadSTL(part as PrintPart & { id: string }, encodeSTL, clipType);
  // A pivot pin is listed with the bearings but prints flange down, as drawn.
  const faceDown = (part.role === 'turnoutBearing' && !part.printsUpright) || roadFaceDown;
  return withPrintableSolid<Uint8Array>(
    part,
    (solid) =>
      onPrintPlane(solid, faceDown, (placed) =>
        encodeSTL(placed, clipSTLHeader(clipType)),
      ),
    { sideDown: true },
  );
}

function packRoleSTLs(selected: KitSourcePart[], encodeSTL: EncodeSTL, project: KitProject) {
  const files: Record<string, Uint8Array> = {};
  for (const part of selected)
    files[cleanName(part.id) + '.stl'] = printableSTL(
      part,
      encodeSTL,
      part.clipType,
      project,
    );
  return zipSync(files, { level: 3 });
}

export function packBorderSTLs(parts: KitSourcePart[], encodeSTL: EncodeSTL, project: KitProject) {
  const borders = parts.filter((part) => part.role === 'border');
  if (!borders.length)
    throw Error('Add a border before exporting border STLs.');
  return packRoleSTLs(borders, encodeSTL, project);
}

export function packBarrierSTLs(parts: KitSourcePart[], encodeSTL: EncodeSTL, project: KitProject) {
  const barriers = parts.filter((part) => part.role === 'barrier' || part.role === 'fence');
  if (!barriers.length)
    throw Error('Switch on a barrier under Trackside before exporting barrier STLs.');
  return packRoleSTLs(barriers, encodeSTL, project);
}

/** The loose off-road parts of a piece, each in its own file; the pins and the caps all together in theirs. */
export function packOffroadSTLs(parts: KitSourcePart[], encodeSTL: EncodeSTL, project: KitProject) {
  const loose = parts.filter((part) => part.role === 'offroad');
  if (!loose.length)
    throw Error('This piece has no loose off-road parts to export.');
  return packRoleSTLs(loose, encodeSTL, project);
}

export function packSupportSTLs(parts: KitSourcePart[], encodeSTL: EncodeSTL, project: KitProject) {
  const supports = parts.filter((part) => part.role === 'support');
  if (!supports.length)
    throw Error('Enable bridge supports before exporting support STLs.');
  return packRoleSTLs(supports, encodeSTL, project);
}

/** Print files are located on Z=0. Assembly locations are preserved in the map and project. */
export function packKit(
  wasm: Wasm,
  parts: KitSourcePart[],
  project: KitProject,
  encodeSTL: EncodeSTL,
  projectFilename = 'project.slotfab',
) {
  if (!parts?.length) throw new Error('The project has no printable parts.');
  const byDesign = new Map<string, KitGroup>(),
    bySize = new Map<string, KitGroup[]>(),
    counts = new Map<string, number>();
  const groups: KitGroup[] = [],
    placements: Placement[] = [],
    files: Record<string, Uint8Array> = {};
  for (const part of parts) {
    // This geometry key is assigned by our track generator, not imported from
    // a file. Identical clips may sit at entirely different angles on a curve.
    const design =
      project.mode === 'track' &&
      (part.role === 'clip' || part.role === 'retainer') &&
      part.fabricationKey;
    const bounds = part.solid.boundingBox(),
      many = printQuantity(part);
    let group = design ? byDesign.get(design) : undefined;
    if (!group) {
      const bytes = printableSTL(part, encodeSTL, part.clipType, project);
      const key = part.role + '/' + bytes.byteLength;
      const candidates = bySize.get(key) ?? [];
      // Size alone cannot distinguish a mirrored or keyed connector. Only
      // share its STL if the full local-space file is identical.
      group = candidates.find((candidate) =>
        candidate.bytes.every((v, i) => v === bytes[i]),
      );
      if (!group) {
        const prefix = PREFIXES[part.role] ?? 'P';
        const seq = (counts.get(prefix) ?? 0) + 1;
        counts.set(prefix, seq);
        const id = prefix + seq;
        const name =
          design && part.role === 'clip' && !part.clipType
            ? 'Spring clip'
            : String(part.name) + (many > 1 ? ' · ' + many + ' in one file' : '');
        const file = 'parts/' + id + '-' + cleanName(many > 1 ? part.name + ' x' + many : name) + '.stl';
        group = { id, name, file, bytes, instances: [] };
        if (part.role === 'support')
          group.supportHeight = Number(
            (bounds.max[2] - bounds.min[2]).toFixed(3),
          );
        groups.push(group);
        files[file] = bytes;
        candidates.push(group);
        bySize.set(key, candidates);
      }
      if (design) byDesign.set(design, group);
    }
    group.instances.push(part.id);
    // Pins and caps fit in any of the holes: they have no place on the map.
    if (isOffroadHardware(part)) continue;
    placements.push({
      id: group.id,
      instance: part.id,
      parentClipId: part.parentClipId,
      role: part.role,
      name: part.name,
      bounds,
      contours: projectedOutline(part),
    });
  }
  const hasSupports = groups.some((g) => g.supportHeight);
  const rows = [
    [
      'ID',
      'Part',
      'File',
      'Quantity',
      'Instances',
      ...(hasSupports ? ['Support height (mm)'] : []),
    ],
    ...groups.map((g) => [
      g.id,
      g.name,
      g.file,
      g.instances.length,
      g.instances.join(' | '),
      ...(hasSupports ? [g.supportHeight ?? ''] : []),
    ]),
  ];
  files['parts.csv'] = strToU8(
    rows.map((row) => row.map(csv).join(',')).join('\r\n') + '\r\n',
  );
  files['assembly.svg'] = strToU8(assemblyMap(placements, groups, project));
  if (projectFilename === 'project.slotfab' && project.mode === 'track' && project.track.params.special) {
    files['Assembly notes.txt'] = strToU8(assemblyNotes(project.track.params as SpecialPiece));
    files['Conductor map.svg'] = strToU8(wiringDiagram(project.track.params as SpecialPiece));
  }
  const clipTypes = [
    ...new Set(parts.map((part) => part.clipType).filter(Boolean)),
  ];
  const credits = clipTypes
    .map((clipType) => clipAttribution({ clipType }))
    .filter(Boolean);
  if (credits.length)
    files['Clip attribution.txt'] = strToU8([...new Set(credits)].join('\n\n'));
  const screwClips = parts.filter((part) => part.role === 'clip' && part.clipType === 'side-screw').length;
  if (screwClips) {
    const params = project.track.params;
    files['Fitting the clips.txt'] = strToU8(
      'You need ' + 2 * screwClips + ' × ' + screwName(params) + ' for ' +
        (screwClips === 1 ? 'this Kevan Sideclip' : 'these ' + screwClips + ' Kevan Sideclips') +
        ': two per clip.\n\n' +
        fitScrewClip(params) + '\n\n' + releaseScrewClip + '\n',
    );
  }
  if (parts.some((part) => part.role === 'retainer')) {
    const toolFile = 'tools/' + KEEPER_TOOL_FILENAME;
    files[toolFile] = keeperToolSTL(wasm);
    // A spec: currentJointSettings() always gives a clip type and fit version 2, and
    // clipSpec() throws, not returns null, for a type it does not know.
    files['Fitting the clips.txt'] = strToU8(
      'Print one reusable key from ' + toolFile + ' at 100% in the supplied orientation.\n\n' +
        fitRetainer(clipSpec(currentJointSettings(project.track.params))!) +
        '\n\n' + releaseRetainer + '\n',
    );
  }
  files[projectFilename] = strToU8(JSON.stringify(project));
  return zipSync(files, { level: 3 });
}
