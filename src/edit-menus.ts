// The menus of STL Edit: the sections over the model, the tools of each as
// picture buttons, the column with parts and steps, and the Add a part page.
import { button, esc, fmt, icon, sect } from './ui.ts';
import { editArt, type EditArt } from './edit-art.ts';
import { isHoleRim } from './hole-modify.ts';

interface EditTool {
  name: string;
  art: EditArt;
  /** The tool it opens, and which side of that tool. */
  tab?: string;
  view?: string;
  /** Or what it does at once. */
  action?: string;
  about: string;
}
const TOOLS = {
  push: { name: 'Push / pull', art: 'push', tab: 'move-face', about: 'Move the face in or out' },
  trim: { name: 'Trim', art: 'trim', tab: 'trim-face', about: 'Cut the whole part off at this face' },
  tilt: { name: 'Tilt', art: 'tilt', tab: 'tilt', about: 'Tilt the face around one of its edges' },
  hollow: { name: 'Hollow out', art: 'hollow', tab: 'hollow', about: 'Make the part hollow, open at this face' },
  hole: { name: 'Hole', art: 'hole', tab: 'hole', about: 'A plain, counterbored or countersunk hole' },
  text: { name: 'Text', art: 'text', tab: 'text', about: 'Raised or engraved letters' },
  shape: { name: 'Add shape', art: 'raise', tab: 'shape', about: 'A shape standing on this face' },
  cut: { name: 'Cut shape', art: 'cut', tab: 'cut-shape', about: 'A shape cut into this face' },
  edge: { name: 'Round or chamfer', art: 'edge', tab: 'edge-finish', about: 'Round or chamfer an edge, a corner or a rim' },
  walls: { name: 'Move walls', art: 'walls', tab: 'wall-modify', about: 'Move walls in or out, or lean them' },
  bump: { name: 'Remove bump or pocket', art: 'bump', tab: 'heal-feature', about: 'Take a bump or pocket away and close the face' },
  lay: { name: 'Lay on the plate', art: 'lay', action: 'lay-flat', about: 'Turn the part so this face lies flat on the print plate' },
  change: { name: 'Change hole', art: 'change', tab: 'hole-modify', about: 'Another size, a countersink, or filled' },
  move: { name: 'Move', art: 'move', tab: 'transform', view: 'move', about: 'Move the part' },
  turn: { name: 'Turn round', art: 'turn', tab: 'transform', view: 'turn', about: 'Turn the part' },
  size: { name: 'Size', art: 'size', tab: 'transform', view: 'size', about: 'Make the whole part larger or smaller' },
  stretch: { name: 'Stretch', art: 'stretch', tab: 'stretch-section', about: 'Make only the middle longer or shorter' },
  top: { name: 'Take off the top', art: 'trim', tab: 'trim-top', about: 'Cut the part off at a height' },
  split: { name: 'Split in two', art: 'split', tab: 'split', about: 'Cut the part in two and copy its end details onto both' },
  copy: { name: 'Copy', art: 'dup', tab: 'copies', view: 'copy', about: 'A second one beside this part' },
  mirror: { name: 'Mirror', art: 'mirror', tab: 'copies', view: 'mirror', about: 'The part the other way round' },
  row: { name: 'In a row', art: 'row', tab: 'copies', view: 'row', about: 'Several in a row' },
  ring: { name: 'In a circle', art: 'ring', tab: 'copies', view: 'ring', about: 'Several in a circle' },
  repeat: { name: 'Repeat a step', art: 'hole', tab: 'feature-pattern', about: 'Repeat one hole or shape of this part' },
  join: { name: 'Combine', art: 'join', tab: 'combine-parts', about: 'Join parts, or cut one out of the other' },
  align: { name: 'Line up', art: 'align', tab: 'align-parts', about: 'Put one part against another' },
  round: { name: 'Round all edges', art: 'round', tab: 'reshape', view: 'round', about: 'Round every edge of the part at once' },
  grow: { name: 'Bigger or smaller all round', art: 'grow', tab: 'reshape', view: 'grow', about: 'A little larger or smaller, so parts fit' },
  mould: { name: 'Make a mould', art: 'mould', tab: 'mould', about: 'Turn the part into a two-part mould to cast it in' },
  fix: { name: 'Check and repair', art: 'fix', action: 'inspect-stl', about: 'Choose an STL, see what is wrong with it and close its holes' },
  smooth: { name: 'Smooth or patch', art: 'smooth', action: 'surface-brush', about: 'Paint over rough places, or close an opening' },
  fewer: { name: 'Fewer triangles', art: 'fewer', tab: 'simplify', about: 'A lighter model of the same shape' },
  loose: { name: 'Split loose pieces', art: 'loose', action: 'separate-shells', about: 'Pieces that do not touch become parts of their own' },
  extrude: { name: 'Extrude', art: 'raise', tab: 'extrude', about: 'Give the sketch height' },
  revolve: { name: 'Turn', art: 'cyl', tab: 'revolve', about: 'Turn the sketch around a line' },
  sweep: { name: 'Follow a path', art: 'svg', tab: 'sweep', about: 'Run the sketch along a second sketch' },
  loft: { name: 'Blend two sketches', art: 'cone', tab: 'loft', about: 'Go from this sketch to another' },
  primitive: { name: 'Shape', art: 'box', tab: 'primitive', about: 'A box, cylinder, sphere, cone or tube' },
} satisfies Record<string, EditTool>;
export type ToolKey = keyof typeof TOOLS;
export const editTool = (key: ToolKey): EditTool => TOOLS[key];

interface Section {
  id: string;
  name: string;
  glyph: string;
  tools: ToolKey[];
  /** The tool that opens with the section, where that changes nothing slow. */
  first?: ToolKey;
}
export const EDIT_SECTIONS: Section[] = [
  { id: 'faces', name: 'Faces and holes', glyph: 'select', tools: ['push', 'trim', 'tilt', 'hollow', 'hole', 'text', 'shape', 'cut', 'edge', 'walls', 'bump', 'change'] },
  { id: 'move', name: 'Move and size', glyph: 'move', tools: ['move', 'turn', 'size', 'stretch'], first: 'move' },
  { id: 'cut', name: 'Cut', glyph: 'split', tools: ['top', 'split'], first: 'top' },
  { id: 'copies', name: 'Copies', glyph: 'pattern', tools: ['copy', 'mirror', 'row', 'ring', 'repeat'], first: 'copy' },
  { id: 'join', name: 'Join parts', glyph: 'layers', tools: ['join', 'align'] },
  { id: 'whole', name: 'Whole part', glyph: 'box', tools: ['round', 'grow', 'mould'] },
  { id: 'repair', name: 'Repair', glyph: 'fit', tools: ['fix', 'smooth', 'fewer', 'loose'] },
];
/** The section a tool is in; the tools that make a new solid are in none. */
export const sectionOf = (tab: string) =>
  EDIT_SECTIONS.find((s) => s.tools.some((k) => editTool(k).tab === tab))?.id ?? '';
/** The button that stands for an open tool. */
export const toolKeyOf = (tab: string, view = ''): ToolKey | undefined => {
  const keys = (Object.keys(TOOLS) as ToolKey[]).filter((k) => editTool(k).tab === tab);
  return keys.find((k) => editTool(k).view === view) ?? keys[0];
};
/** Which side of a tool a saved step belongs to. */
// any: a saved step
export function viewOfStep(op: any): string {
  if (op?.type === 'copies') return op.kind;
  if (op?.type === 'reshape') return op.mode === 'offset' ? 'grow' : 'round';
  if (op?.type !== 'transform') return '';
  return op.scale !== 1 ? 'size' : op.rotate?.some(Boolean) || op.mirror ? 'turn' : 'move';
}
const STEP_ART: Record<string, EditArt> = {
  add: 'raise', cut: 'cut', moveFaces: 'push', hollow: 'hollow', simplify: 'fewer', mould: 'mould', tiltFace: 'tilt', trimFace: 'trim',
  surfaceEdit: 'smooth', split: 'split', radialSplit: 'radial', duplicate: 'dup', separate: 'loose', addModel: 'file', alignParts: 'align',
  sketch: 'sketch', hole: 'hole', edgeFinish: 'edge', edgeGroup: 'edge', modifyHoles: 'change', wallModify: 'walls', healFeature: 'bump',
  stretchSection: 'stretch', featurePattern: 'row',
};
const SHAPE_ART: Record<string, EditArt> = { box: 'box', cylinder: 'cyl', sphere: 'ball', cone: 'cone', tube: 'tube' };
const KIND_ART: Record<string, EditArt> = { copy: 'dup', mirror: 'mirror', row: 'row', ring: 'ring', extrude: 'raise', revolve: 'cyl', sweep: 'svg', loft: 'cone' };
// any: a saved step
export function stepArt(op: any): string {
  if (op.tool === 'text') return editArt('text');
  if (op.tool === 'move-face') return editArt('push');
  if (op.type === 'createSolid') return editArt(SHAPE_ART[op.shape] ?? KIND_ART[op.kind] ?? 'box');
  if (op.type === 'combineParts') return editArt(op.method === 'subtract' ? 'minus' : op.method === 'intersect' ? 'common' : 'join');
  if (op.type === 'copies') return editArt(KIND_ART[op.kind] ?? 'dup');
  if (op.type === 'reshape' || op.type === 'transform') return editArt(editTool(toolKeyOf(op.type, viewOfStep(op))!).art);
  return editArt(STEP_ART[op.type] ?? 'box');
}

/** The seven sections over the model. */
export function sectionNav(shown: string, hasParts = true) {
  return (
    '<nav class="component-nav" aria-label="What to change">' +
    EDIT_SECTIONS.map(
      (s) =>
        '<button type="button" ' + (s.id === 'faces' ? 'data-tab="select" ' : '') + 'data-section="' + s.id + '"' +
        (s.id === shown ? ' class="active" aria-current="page"' : '') + (hasParts || s.id === 'repair' ? '' : ' disabled') + '>' +
        icon(s.glyph) + '<span>' + s.name + '</span></button>',
    ).join('') +
    '</nav>'
  );
}
export function toolButton(key: ToolKey, current?: ToolKey, disabled = false) {
  const t = editTool(key);
  return (
    '<button type="button" data-tool="' + key + '" ' + (t.action ? 'data-action="' + t.action + '"' : 'data-tab="' + t.tab + '"') +
    (t.view ? ' data-view="' + t.view + '"' : '') + ' title="' + esc(t.about) + '"' + (t.action ? '' : ' aria-pressed="' + (key === current) + '"') +
    (disabled ? ' disabled' : '') + '>' + editArt(t.art) + '<span>' + esc(t.name) + '</span></button>'
  );
}
export const toolGrid = (keys: ToolKey[], current?: ToolKey, off: ToolKey[] = []) =>
  '<div class="pick pick-pictures" style="--across:' + (keys.length === 3 ? 3 : 2) + '">' + keys.map((k) => toolButton(k, current, off.includes(k))).join('') + '</div>';

interface Face {
  planar?: boolean;
  wallGroup?: boolean;
  faceCount?: number;
  members?: { feature?: string }[];
}
/** What can be done with the faces, edges or rims chosen on the model. */
export function faceTools(region?: Face | null, edges: Parameters<typeof isHoleRim>[0][] = []) {
  const group = (label: string, keys: ToolKey[], off: ToolKey[] = []) => sect(label, toolGrid(keys, undefined, off));
  const rims = edges.length > 0 && edges.every(isHoleRim);
  if (edges.length)
    return group(rims ? (edges.length > 1 ? 'These holes' : 'This hole') : edges.length > 1 ? 'These edges' : 'This edge', rims ? ['change', 'edge'] : ['edge']) +
      (region ? sect('The face beside it', button('use-adjacent-face', 'Choose that face', 'select', 'secondary full')) : '');
  if (!region) return '';
  if (region.wallGroup) return group('These walls', ['walls']);
  if (region.faceCount! > 1)
    return group('These faces', region.members?.every((m) => !m.feature) ? ['push', 'walls'] : ['push'], region.planar ? [] : ['push']);
  const flat = region.planar;
  return (
    group('Shape this face', ['push', 'trim', 'tilt', 'hollow'], flat ? [] : ['push', 'trim', 'tilt', 'hollow']) +
    group('Add or cut', ['hole', 'text', 'shape', 'cut'], flat ? [] : ['hole']) +
    group('Tidy up', ['edge', 'walls', 'bump', 'lay'], flat ? [] : ['walls', 'bump', 'lay']) +
    (flat ? '' : '<p class="hint">This face is curved. The tools for flat faces are switched off.</p>')
  );
}
/** Shown while nothing is chosen on the model. */
export const pickAdvice = () =>
  sect(
    'Click on the model',
    '<div class="edit-advice">' +
      ([
        ['push', 'A face', 'Push, trim, tilt or hollow it. Put a hole, text or a shape on it.'],
        ['edge', 'An edge', 'Round it or chamfer it.'],
        ['change', 'A hole', 'Give it another size, or a countersink.'],
      ] as [EditArt, string, string][])
        .map(([art, name, note]) => '<div>' + editArt(art) + '<span><b>' + name + '</b><small>' + note + '</small></span></div>')
        .join('') +
      '</div><p class="hint">Hold Shift to choose more than one at once.</p>',
  );

/* ---- The left column ---- */
interface RailPart {
  id: string;
  name: string;
  size: string;
  picture?: string;
}
interface RailState {
  parts: RailPart[];
  selected: Set<string>;
  hidden: Set<string>;
  /** Parts are being chosen to join: each has a tick. */
  joining: boolean;
}
export const partRows = ({ parts, selected, hidden, joining }: RailState) =>
  parts
    .map((p) => {
      const off = hidden.has(p.id),
        on = selected.has(p.id);
      return (
        '<div class="part-row' + (on ? ' selected' : '') + (off ? ' off' : '') + '"><button type="button" data-part="' + esc(p.id) + '">' +
        '<span class="edit-thumb" data-part-picture="' + esc(p.id) + '">' + (p.picture ? '<img src="' + p.picture + '" alt="">' : icon('part')) + '</span>' +
        '<span class="edit-row-text"><strong>' + esc(p.name) + '</strong><small>' + esc(p.size) + '</small></span></button>' +
        (joining && parts.length > 1
          ? '<button type="button" class="part-check" data-include-part="' + esc(p.id) + '" aria-label="Choose ' + esc(p.name) + ' to join" aria-pressed="' + on + '">' + (on ? '✓' : '') + '</button>'
          : '') +
        '<button type="button" class="icon-button" data-visible="' + esc(p.id) + '" title="' + (off ? 'Show ' : 'Hide ') + esc(p.name) + '" aria-label="' + (off ? 'Show ' : 'Hide ') + esc(p.name) + '">' +
        icon(off ? 'eyeoff' : 'eye') + '</button></div>'
      );
    })
    .join('');
// any: the saved steps
export function stepRows(ops: any[], off: readonly string[] = [], nameOf: (id: string) => string | undefined = () => undefined, open: string | null = null) {
  const rows = ops
    .map((op, i) => {
      const out = off.includes(op.id);
      const on = op.type === 'addModel' ? op.name : op.type === 'sketch' ? op.planeLabel : nameOf(op.target);
      return (
        '<div class="op-line' + (out ? ' off' : '') + (op.id === open ? ' selected' : '') + '"><button type="button" class="op-row" data-op="' + esc(op.id) + '" title="Change this step">' +
        '<span class="edit-thumb">' + stepArt(op) + '</span><span class="edit-row-text"><strong>' + esc(i + 1 + '. ' + (op.label ?? op.name ?? '')) + '</strong>' +
        (on ? '<small>' + esc(on) + '</small>' : '') + '</span></button>' +
        '<button type="button" class="op-tool" data-op-toggle="' + esc(op.id) + '" title="' + (out ? 'Use this step again' : 'Leave this step out') + '" aria-label="' + (out ? 'Use step ' + (i + 1) + ' again' : 'Leave step ' + (i + 1) + ' out') + '">' + icon(out ? 'eyeoff' : 'eye') + '</button>' +
        '<button type="button" class="op-tool" data-op-delete="' + esc(op.id) + '" title="Remove this step" aria-label="Remove step ' + (i + 1) + '">' + icon('trash') + '</button></div>'
      );
    })
    .join('');
  return '<h3 class="edit-heading">Steps<span>' + ops.length + '</span></h3>' + (rows || '<p class="hint edit-empty">Everything you change is kept here. Click a step to change it again.</p>');
}
export const railHead = (name: string, parts: number, picture = '') =>
  '<button type="button" class="pack-head" data-action="design-menu" aria-haspopup="true" aria-expanded="false" title="This design">' +
  '<span class="edit-thumb" data-part-picture="">' + (picture ? '<img src="' + picture + '" alt="">' : icon('part')) + '</span>' +
  '<span class="pack-head-text"><b>' + esc(name) + '</b><small>Design · ' + parts + (parts === 1 ? ' part' : ' parts') + '</small></span>' + icon('down') + '</button>';
export const designMenu = () => {
  const row = (action: string, glyph: string, name: string, note = '') =>
    '<button type="button" data-action="' + action + '">' + icon(glyph) + '<span class="pack-head-text"><b>' + name + '</b>' + (note ? '<small>' + note + '</small>' : '') + '</span></button>';
  return (
    row('new-design', 'plus', 'New design', 'Starts with nothing on the plate.') +
    row('import-context', 'open', 'Open an STL', 'Opens it as a new design.') +
    row('rename', 'pencil', 'Rename') +
    row('save-stl-part', 'library', 'Save to Library')
  );
};
export const railFoot = (tooBig: number, plate: { width: number; depth: number }, parts: number) =>
  '<button type="button" class="edit-plate' + (tooBig ? ' warn' : '') + '" data-action="plate"' + (parts ? '' : ' hidden') + '>' + icon(tooBig ? 'warning' : 'check') +
  '<span><b>' + (tooBig ? (tooBig === 1 ? '1 part is too big' : tooBig + ' parts are too big') : 'Fits your plate') + '</b><small>' + fmt(plate.width) + ' × ' + fmt(plate.depth) + ' mm</small></span></button>' +
  button('add-part', 'Add a part', 'plus', 'pack-add');

/* ---- Add a part ---- */
export interface AddCard {
  id: string;
  name: string;
  note: string;
  art: EditArt;
  /** What it does; a basic shape opens with its sizes instead. */
  action?: string;
  next?: string;
}
export const ADD_GROUPS: { id: string; name: string; cards: AddCard[] }[] = [
  {
    id: 'shapes',
    name: 'Basic shapes',
    cards: [
      { id: 'box', name: 'Box', note: 'Width, length and height', art: 'box' },
      { id: 'cylinder', name: 'Cylinder', note: 'Round, standing up', art: 'cyl' },
      { id: 'sphere', name: 'Sphere', note: 'A ball', art: 'ball' },
      { id: 'cone', name: 'Cone', note: 'Pointed, or flat on top', art: 'cone' },
      { id: 'tube', name: 'Tube', note: 'Round, with a hole through it', art: 'tube' },
    ],
  },
  {
    id: 'draw',
    name: 'Draw it yourself',
    cards: [
      { id: 'sketch', name: 'Sketch', note: 'Draw lines on squared paper, then give it height', art: 'sketch', action: 'new-sketch', next: 'Opens the drawing board. After that you choose how the sketch becomes solid: straight up, turned round a line, along a path, or blended into another sketch.' },
      { id: 'outline', name: 'Drawing from a file', note: 'An SVG or DXF, opened as a sketch', art: 'svg', action: 'import-outline', next: 'Choose an SVG or DXF. Its lines open on the drawing board, where you can still change them.' },
      { id: 'layered', name: 'Layered drawing to 3D', note: 'A sign, label or logo with its own heights', art: 'layer', action: 'import-art', next: 'Choose an SVG, DXF, Illustrator or PDF file. You then say which shapes stand up, which are cut out, and how high each is.' },
    ],
  },
  {
    id: 'file',
    name: 'From a file',
    cards: [
      { id: 'stl', name: 'Another STL', note: 'Comes in as a part of this design', art: 'file', action: 'add-model', next: 'Choose an STL. It comes in beside your other parts, as a part of its own.' },
      { id: 'library', name: 'From your Library', note: 'Opens a part you saved', art: 'lib', action: 'mode-library', next: 'Opens the Library, where your saved parts are. A part from there opens as a design of its own.' },
    ],
  },
];
const ALL = ADD_GROUPS.flatMap((g) => g.cards);
export const addCard = (id: string) => ALL.find((c) => c.id === id);
export const isShapeCard = (id: string) => ADD_GROUPS[0].cards.some((c) => c.id === id);

/** The page as it opens; `detail` draws the chosen card's own side. */
export function addPageMarkup() {
  return (
    '<header><button type="button" class="secondary" data-ap-close>← Back to the model</button><h2>Add a part</h2>' +
    '<label class="pc-search">' + icon('search') + '<input type="search" data-ap-search placeholder="Search" aria-label="Search"></label></header>' +
    '<nav class="pc-cats" aria-label="Kinds of part">' +
    [{ id: 'all', name: 'Everything', cards: ALL }, ...ADD_GROUPS]
      .map((g) => '<button type="button" data-ap-group="' + g.id + '" aria-pressed="' + (g.id === 'all') + '">' + g.name + '<span>' + g.cards.length + '</span></button>')
      .join('') +
    '</nav><div class="pc-cards" role="group" aria-label="Parts">' +
    ADD_GROUPS.map(
      (g) =>
        '<section data-ap-section="' + g.id + '" style="--cards:5"><h3>' + g.name + '</h3><div class="pc-grid">' +
        g.cards
          .map((c) => '<button type="button" class="pc-card" data-ap-card="' + c.id + '" aria-pressed="false"><span class="pc-art">' + editArt(c.art) + '</span><b>' + c.name + '</b><small>' + c.note + '</small></button>')
          .join('') +
        '</div></section>',
    ).join('') +
    '<p class="hint" data-ap-none hidden>Nothing found.</p></div><div class="pc-detail"><div class="pc-body"></div><footer></footer></div>'
  );
}
export function addDetail(id: string, sizes: string) {
  const card = addCard(id)!;
  return {
    body:
      '<div class="edit-add-art">' + editArt(card.art) + '</div><h2>' + card.name + '</h2><p class="hint">' + card.note + '.</p>' +
      '<form class="property-form"><div class="property-scroll">' + (card.action ? sect('What happens next', '<p class="hint">' + card.next + '</p>') : sizes) + '</div></form>',
    foot: '<button type="button" class="primary" data-ap-put' + (card.action ? ' data-action="' + card.action + '"' : '') + '>' + (card.action ? 'Go on' : 'Put it on the model') + '</button>',
  };
}
