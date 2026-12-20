// Help: STL Edit, tools for a picked face, edge or hole.
import type { HelpArticle } from './start.ts';
export default [
  {
    id: 'push-pull',
    title: 'Push / pull',
    note: 'Move a face in or out, to make that bit of the part shorter or taller.',
    words: 'push pull face offset height level posts extend',
    tools: ['editor/move-face'],
    related: ['trim-face', 'move-walls', 'tilt'],
    body: `<ul class="help-list">
      <li>Drag the arrow on the face, or type a distance. Less than zero goes inward.</li>
      <li>Shift-click more faces, such as the tops of four posts, to move them together.</li>
      <li><b>Move each by</b> moves them all the same amount. <b>Set common height</b> makes them level.</li>
      <li><b>Keep addition as a separate part</b> makes the new bit a part of its own.</li>
    </ul>`,
  },
  {
    id: 'trim-face',
    title: 'Trim',
    note: 'Saw straight through the whole part, parallel to the face you clicked.',
    words: 'trim cut saw plane angled remove',
    tools: ['editor/trim-face'],
    related: ['trim-top', 'push-pull', 'split'],
    body: `<ul class="help-list">
      <li><b>Remove amount</b> is how far in from the face the cut lies.</li>
      <li>Everything beyond the cut goes, not only what is under the face.</li>
      <li>To change only what is under the face, use <b>Push / pull</b>.</li>
    </ul>`,
  },
  {
    id: 'tilt',
    title: 'Tilt',
    note: 'Lean a flat face over, as if it had a hinge along one edge.',
    words: 'tilt angle wedge slope hinge ramp',
    tools: ['editor/tilt'],
    related: ['push-pull', 'move-walls'],
    body: `<ul class="help-list">
      <li>Drag the arrow on the edge that lifts, or type the <b>Face angle</b>.</li>
      <li><b>Starting edge</b> chooses which edge is the hinge.</li>
      <li><b>Hinge offset</b> moves the hinge into the face. One side then rises and the other sinks.</li>
    </ul>`,
  },
  {
    id: 'hollow',
    title: 'Hollow out',
    note: 'Take the inside out of a part and leave walls of the thickness you set.',
    words: 'shell hollow wall drain lattice gyroid infill open lighter resin',
    tools: ['editor/hollow'],
    related: ['inside', 'push-pull', 'print-sizes'],
    body: `<ol class="help-howto">
      <li>Click the flat face that should be open. Shift-click for more openings.</li>
      <li>Set the wall thickness, or drag the arrow.</li>
      <li>Choose whether the walls lie <b>Inside the part</b>, <b>Outside the part</b> or <b>Half each way</b>.</li>
    </ol>
    <ul class="help-list">
      <li><b>Drain holes</b> let resin run out of a closed hollow.</li>
      <li>A lattice inside holds up the walls and stays light.</li>
    </ul>
    <p class="help-tip"><b>Tip:</b> with a 0.4 mm nozzle, make walls at least 0.8 mm. Check the result with <b>Section view</b>.</p>`,
  },
  {
    id: 'hole',
    title: 'Hole',
    note: 'Make a hole, plain or with room for a screw head.',
    words: 'drill bore screw counterbore countersink diameter magnet',
    tools: ['editor/hole'],
    related: ['hole-modify', 'pattern', 'cut-shape'],
    body: `<ol class="help-howto">
      <li>Click the flat face and choose <b>Hole</b>.</li>
      <li>Choose a plain hole, one with a straight recess for a screw head or nut (counterbored), or one with a cone for a tapered head (countersunk).</li>
      <li>Set its place from the middle of the face or from its edges.</li>
    </ol>
    <p class="help-tip"><b>Tip:</b> printed holes often come out a little small. Add about 0.2 to 0.4 mm for a screw that should slide through.</p>`,
  },
  {
    id: 'hole-modify',
    title: 'Change hole',
    note: 'Give a hole in an STL another size or a screw seat, or fill it in.',
    words: 'resize bore fill plug countersink existing rim',
    tools: ['editor/hole-modify'],
    related: ['hole', 'remove-feature'],
    body: `<ol class="help-howto">
      <li>Click the rim of the hole, where it meets a flat face. Shift-click more rims to do them together.</li>
      <li>Choose <b>Change hole</b>.</li>
      <li>Choose <b>Countersink</b>, <b>Counterbore</b>, <b>Resize bore</b> or <b>Fill hole</b>.</li>
    </ol>
    <p>The middle of each hole stays where it was.</p>`,
  },
  {
    id: 'edge-finish',
    title: 'Round or chamfer',
    note: 'Take a sharp edge off: round, or cut at a slant.',
    words: 'fillet bevel chamfer radius edge corner perimeter finish',
    tools: ['editor/edge-finish'],
    related: ['reshape', 'hole-modify'],
    body: `<ol class="help-howto">
      <li>Click an edge, a corner or the rim of a hole. Shift-click adds more.</li>
      <li>Choose how far it runs: one bit, the whole bend, or all round the face.</li>
      <li>Type the radius of the round, or the size of the chamfer.</li>
    </ol>
    <p class="help-tip"><b>Tip:</b> on edges that lie on the print bed, use a chamfer. A round there starts as an overhang. To round every edge at once, use <b>Round & resize</b>.</p>`,
  },
  {
    id: 'move-walls',
    title: 'Move walls',
    note: 'Move walls out or in, or lean them a little so a part comes out of a mould.',
    words: 'wall offset draft angle taper sides',
    tools: ['editor/wall-modify'],
    related: ['push-pull', 'tilt', 'mould'],
    body: `<ul class="help-list">
      <li>Click a wall and Shift-click the others.</li>
      <li><b>Offset per wall</b> moves each by that distance.</li>
      <li><b>Draft angle</b> leans them, from a plane that stays where it is.</li>
    </ul>`,
  },
  {
    id: 'remove-feature',
    title: 'Remove bump or pocket',
    note: 'Make a post, rib or pocket disappear, as if it was never there.',
    words: 'heal remove delete boss rib pocket fill feature',
    tools: ['editor/heal-feature'],
    related: ['hole-modify', 'push-pull', 'brush'],
    body: `<ol class="help-howto">
      <li>Click the flat top of the bump, or the flat floor of the pocket.</li>
      <li>Choose <b>Remove bump or pocket</b> and check the highlighted area.</li>
      <li>Apply it.</li>
    </ol>
    <p>It works on shapes with straight sides. For anything rougher, use <b>Smooth or patch</b>.</p>`,
  },
  {
    id: 'text',
    title: 'Text',
    note: 'Put raised or sunken letters on a face, flat or curved.',
    words: 'letters label name engrave emboss font number',
    tools: ['editor/text'],
    related: ['layered', 'add-shape'],
    body: `<ol class="help-howto">
      <li>Click the surface and choose <b>Text</b>.</li>
      <li>Type the text and set its <b>Capital height</b> and <b>Relief depth</b>.</li>
      <li>Drag it into place.</li>
    </ol>
    <p class="help-tip"><b>Tip:</b> small letters are the first thing a printer loses. With a 0.4 mm nozzle start at about 5 mm high. Keep them as a separate part to print them in a second colour.</p>`,
  },
  {
    id: 'add-shape',
    title: 'Add shape',
    note: 'Grow a block, peg, rounded bar or drawing out of a face.',
    words: 'add profile boss peg rectangle circle slot svg',
    tools: ['editor/shape'],
    related: ['cut-shape', 'text', 'pattern'],
    body: `<ul class="help-list">
      <li>Choose a <b>Rectangle</b>, a <b>Circle</b>, a <b>Round-ended slot</b>, the outline of the face, or an imported drawing.</li>
      <li><b>Depth</b> is how far it stands out.</li>
      <li><b>Angle and placement</b> turns it, leans it and moves it over the face.</li>
    </ul>`,
  },
  {
    id: 'cut-shape',
    title: 'Cut shape',
    note: 'Cut a pocket or an opening of any outline into a face.',
    words: 'cut profile pocket opening slot window through',
    tools: ['editor/cut-shape'],
    related: ['add-shape', 'hole', 'extrude'],
    body: `<ul class="help-list">
      <li>Choose the outline as for <b>Add shape</b>.</li>
      <li><b>Cut extent</b>: <b>Fixed distance</b> for a pocket, <b>Through part</b> for an opening.</li>
      <li>For a round hole with a screw seat, use <b>Hole</b>.</li>
    </ul>`,
  },
] satisfies HelpArticle[];
