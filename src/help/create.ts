// Help: STL Edit, making something new.
import type { HelpArticle } from './start.ts';
export default [
  {
    id: 'stl-edit',
    title: 'STL Edit',
    note: 'Change any STL, or make a part from nothing. Click a face and choose what to do with it.',
    words: 'editor model part face select click new design open',
    tools: ['editor/select'],
    related: ['add-part', 'push-pull', 'transform', 'inspect'],
    body: `<ol class="help-howto">
      <li>Choose <b>Open</b> and pick an STL, or <b>New design</b> to start empty.</li>
      <li>Click a face, an edge or a hole. What you can do with it appears at the right.</li>
      <li>Set the numbers. The model shows the result before you apply it.</li>
      <li>Apply it. Every step stays in the list at the left, so you can change it later.</li>
    </ol>
    <ul class="help-list">
      <li>Shift-click adds more faces or edges.</li>
      <li>The buttons above the model are for the whole part: <b>Move and size</b>, <b>Cut</b>, <b>Copies</b>, <b>Join parts</b>, <b>Whole part</b> and <b>Repair</b>.</li>
      <li>To choose more of a face at once, open <b>Choose more</b>.</li>
      <li>Esc closes the tool, then lets go of the face.</li>
    </ul>`,
  },
  {
    id: 'add-part',
    title: 'Add a part',
    note: 'One page with every way to put something new in your design.',
    words: 'add new part shape sketch drawing file stl import box',
    tools: ['editor/add'],
    related: ['primitive', 'sketch', 'layered', 'parts'],
    body: `<ol class="help-howto">
      <li>Choose <b>Add a part</b> under the list at the left.</li>
      <li>Click a card: a basic shape, something you draw, or a file. Its sizes or its next step show at the right.</li>
      <li>Put it in. A shape stands beside the model, ready to move and change.</li>
    </ol>
    <p>Everything stays loose until you apply it, so you can look first.</p>`,
  },
  {
    id: 'primitive',
    title: 'Shape: box, cylinder and more',
    note: 'Start from a box, cylinder, cone, sphere or tube with the sizes you type.',
    words: 'solid primitive box cylinder cone sphere tube basic',
    tools: ['editor/primitive'],
    related: ['sketch', 'transform', 'combine'],
    body: `<ol class="help-howto">
      <li>Choose the shape and type its sizes.</li>
      <li>Choose whether it becomes its <b>Own part</b>, <b>Joins on</b> to the part you have, or <b>Cuts out</b> of it.</li>
      <li>Drag it into place in the view, or type its <b>Place</b>.</li>
    </ol>`,
  },
  {
    id: 'sketch',
    title: 'Sketch',
    note: 'Draw a flat outline on a workplane or on a face, then make it solid.',
    words: 'draw line arc rectangle circle slot profile workplane grid snap svg dxf import',
    tools: ['sketch'],
    related: ['extrude', 'revolve', 'sweep', 'loft', 'layered'],
    body: `<ol class="help-howto">
      <li>Pick a flat face first to draw on the part. Without one you draw on the top, front or side plane.</li>
      <li>Choose <b>Add a part</b>, then <b>Sketch</b>, and draw with the mouse, or type sizes and points.</li>
      <li>Close the outline, so its last point lies on its first.</li>
      <li>Choose <b>Finish</b>, then <b>Extrude</b> or another tool.</li>
    </ol>
    <ul class="help-list">
      <li>Middle-drag moves the view and the wheel zooms. Esc ends a line.</li>
      <li><b>Drawing from a file</b> brings in a drawing to use as the outline.</li>
    </ul>`,
  },
  {
    id: 'extrude',
    title: 'Extrude',
    note: 'Pull a sketch up into a solid, or push it down to cut.',
    words: 'extrude pull height join cut arrow',
    tools: ['editor/extrude'],
    related: ['sketch', 'layered', 'cut-shape'],
    body: `<ul class="help-list">
      <li>Drag the arrow on the sketch, or type the distance. The up and down keys move it 1 mm, or 0.1 mm with Shift.</li>
      <li>On a face, up adds material (<b>Joins on</b>). Drag down through the face and it <b>Cuts out</b>.</li>
      <li><b>Own part</b> keeps it apart from what is there.</li>
    </ul>`,
  },
  {
    id: 'revolve',
    title: 'Turn',
    note: 'Spin a sketch round a line, as on a lathe: wheels, knobs, cones.',
    words: 'revolve lathe spin round axis wheel',
    tools: ['editor/revolve'],
    related: ['sketch', 'extrude'],
    body: `<ol class="help-howto">
      <li>Draw half of the shape’s cross-section, on one side of the line it turns round.</li>
      <li>Choose the axis and where it lies.</li>
      <li>Set the <b>Angle</b>: 360° for a whole turn, less for a slice.</li>
    </ol>`,
  },
  {
    id: 'sweep',
    title: 'Follow a path',
    note: 'Move an outline along a line you drew: pipes, rails, handles.',
    words: 'sweep path pipe rail tube along',
    tools: ['editor/sweep'],
    related: ['sketch', 'loft'],
    body: `<ol class="help-howto">
      <li>Make one sketch with the outline, closed.</li>
      <li>Make a second sketch with the path: one open line, all connected.</li>
      <li>Choose both here.</li>
    </ol>
    <p class="help-tip"><b>Tip:</b> keep the bends of the path wider than the outline, or the shape runs into itself.</p>`,
  },
  {
    id: 'loft',
    title: 'Blend two sketches',
    note: 'Make a solid that changes from one outline into another, such as a square into a circle.',
    words: 'loft blend adapter transition section',
    tools: ['editor/loft'],
    related: ['sketch', 'sweep'],
    body: `<ol class="help-howto">
      <li>Draw the first outline.</li>
      <li>Draw the second on a plane some way from it, with a plane offset.</li>
      <li>Choose both here.</li>
    </ol>
    <p>For a hollow adapter, draw the same number of openings in each.</p>`,
  },
  {
    id: 'layered',
    title: 'Layered drawing to 3D',
    note: 'Turn a flat drawing into a print: signs, logos, name strips, small brackets.',
    words: 'svg dxf illustrator ai pdf logo sign letters raise plate cut hole chamfer recess',
    tools: ['layered'],
    related: ['sketch', 'extrude', 'text'],
    body: `<ol class="help-howto">
      <li>Open an SVG, DXF, Illustrator or PDF file.</li>
      <li>Click a shape in the view. Shift-click adds more, and a layer’s name takes the whole layer.</li>
      <li>Choose what it becomes: <b>Plate</b>, <b>Raise</b>, <b>Cut in</b> or <b>Flat</b>. Or drag its arrow up or down.</li>
      <li>Type the height, then choose <b>Finish</b>.</li>
    </ol>
    <ul class="help-list">
      <li>A cut as deep as the plate is a hole. A small deep circle inside a wider shallow one gives a hole with a recess for a screw head.</li>
      <li>A shape can have a <b>Chamfer</b> or <b>Round</b> edge, sloped sides, or be cut from below.</li>
    </ul>
    <p class="help-tip"><b>Tip:</b> in Illustrator, turn text into outlines first. Open lines are left out, so close every shape.</p>`,
  },
] satisfies HelpArticle[];
