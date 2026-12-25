// Help: the Buildings page.
import type { HelpArticle } from './start.ts';
export default [
  {
    id: 'buildings',
    title: 'Buildings',
    note: 'Pick a standard building, change what you like, and print it as a kit of flat parts.',
    words: 'garage pit building tower grandstand gantry marshal kit browse preset',
    tools: ['buildings'],
    related: ['building-space', 'building-draw', 'building-storeys', 'building-kit', 'planner-buildings'],
    body: `<ol class="help-howto">
      <li>Choose <b>Browse buildings</b> at the bottom left. Click a picture to see it larger, then <b>Open this building</b>.</li>
      <li>Set the <b>Scale</b> under the picture. The whole building grows or shrinks with it.</li>
      <li>Click a wall, the roof or a door in the picture, or a part in the list. Its settings open at the right.</li>
      <li>Or go by the buttons over the picture, from <b>Size and storeys</b> to <b>Printing</b>. Only those that suit the building are there.</li>
      <li><b>Save to Library</b> keeps it, so you can put it in a layout. <b>Export kit</b> gives the parts to print.</li>
    </ol>
    <p>What you change shows at once; <b>Undo</b> takes it back.</p>
    <p class="help-tip"><b>Tip:</b> <b>Apart</b> shows how the parts go together, and <b>Look inside</b> cuts the top away. The eye beside a part hides it.</p>`,
  },
  {
    id: 'building-space',
    title: 'A building for the space you have',
    note: 'Find the buildings that fit a piece of table, or open one in your own size.',
    words: 'space size fit length width table small low filter search my size browse resize',
    related: ['buildings', 'planner-buildings'],
    body: `<ol class="help-howto">
      <li>In <b>Browse buildings</b>, fill in <b>My space</b>: how long and how wide the piece of table is. It counts either way round, and one of the two is enough.</li>
      <li>What is left fits. <b>Can be made to fit</b> means it fits once it is made smaller.</li>
      <li>Click one, and under <b>Size to open it in</b> choose <b>My size</b> to set its width and depth.</li>
    </ol>
    <p>The walls get longer or shorter. Doors and windows keep their size and move along; what no longer fits is left out, and Foundry says what.</p>
    <p>Grandstands, bridges and other kits with a set shape open as designed. Change those with their own settings, or with the <b>Scale</b>.</p>`,
  },
  {
    id: 'building-draw',
    title: 'Windows, doors and drawing',
    note: 'Add windows and doors to a wall by number, or drag them in a drawing of the wall.',
    words: 'window door opening shutter sill lintel arch draw wall footprint',
    related: ['buildings', 'building-storeys'],
    body: `<ul class="help-list">
      <li><b>Doors and windows</b>: choose a wall at the top right, then add a window or a door. Click one in the small drawing to set its size and place.</li>
      <li><b>Draw</b> shows the wall flat. Drag an opening to move it, or its corners to size it.</li>
      <li>In the drawing, a chosen window or door can get another shape, and extras such as a sill or shutters.</li>
      <li>On an L-, U- or T-shaped building, <b>Draw</b> also changes the outline of the floor.</li>
    </ul>`,
  },
  {
    id: 'building-storeys',
    title: 'Storeys, roofs and rooms',
    note: 'Stack up to four storeys, choose the roof, and divide the ground floor into rooms.',
    words: 'storey floor roof pitch hip gable flat chimney rooms partition stairs stand texture brick detail simple cornice quoin sash awning felt shop front porch annex sign unit dome lantern crown',
    related: ['buildings', 'building-draw', 'building-kit'],
    body: `<ul class="help-list">
      <li><b>Add a storey</b>, at the top right: each has its own size and place, and can be open above a low wall.</li>
      <li><b>Roof</b>: flat, sloped, hip, arched and more.</li>
      <li><b>Rooms</b>, under <b>Size and storeys</b>, splits the ground floor, for a row of garages.</li>
      <li><b>How much detail</b>, under <b>Printing</b>, on a box, shaped or connected building: <b>Detailed</b> sets the windows back and finishes the corners, storeys and roof. On a pit building it adds finer glazing, lines, roofing felt, doors with windows, and doors, windows and cooling units to glue on. On a box building, a shop window or a door can have a striped <b>Awning over it</b>, under <b>Doors and windows</b>. <b>Simple</b> takes that off for a quicker print.</li>
      <li><b>Add-ons</b>, on a box building, has a front that rises over the roof, a porch, a side building, a set-back entrance, a balcony, a bay window, units or a giant shape on a flat roof, lettering on a sloped one and an upright sign.</li>
      <li>In <b>Roof</b>, <b>Make it low relief</b> turns a building into a shallow front with an open back, to stand against a wall.</li>
      <li><b>Pit buildings</b> also has open pits from the early days and a pit wall in sections: tick the timing platform, flag cage, half gantry and podium you want.</li>
      <li>On a shaped building, a dome can have ribs and a lantern, and a flat roof a stepped crown and a sign.</li>
      <li><b>Walls</b> has bricks, planks, stone and more, for <b>All walls</b> or for one wall. <b>Roof</b> has tiles, shingles and seams.</li>
      <li><b>Stand and stairs</b> raises the building off the table.</li>
    </ul>
    <p>Which of these you see depends on the kind of building.</p>`,
  },
  {
    id: 'building-kit',
    title: 'Printing a building kit',
    note: 'The parts print flat and go together with glue. Test the fit first, then export the kit.',
    words: 'export kit print glue joint clearance thickness fit test plate 3mf readme check thin narrow mid-air support overlap',
    related: ['buildings', 'plate', 'export'],
    body: `<ol class="help-howto">
      <li>In <b>Browse buildings</b>, open <b>Fit test</b> and print it. It shows which <b>Joint clearance</b> suits your printer.</li>
      <li>Look at <b>On the plate</b> to see how each part lies.</li>
      <li>Under <b>Printing</b>, choose <b>Check for printing</b>. It looks at each part in layers, as a slicer does, and lists bits narrower than the <b>Thinnest wall</b>, islands that start in mid-air, and parts that run into each other. Choose a finding to pick its part.</li>
      <li>Choose <b>Export kit</b>: a ZIP with the STLs, a 3MF with everything laid out, and a README with the steps.</li>
    </ol>
    <ul class="help-list">
      <li><b>Thickness</b> sets how thick each kind of part prints.</li>
      <li><b>Uneven faces</b> sets bricks, blocks and stones back by differing amounts. <b>Rounded edges</b> softens the rim of the base and of a flat roof.</li>
      <li>A wall, base or roof longer than your plate is cut into pieces that join like a puzzle.</li>
    </ul>`,
  },
] satisfies HelpArticle[];
