// Help: the Track Planner.
import type { HelpArticle } from './start.ts';
export default [
  {
    id: 'planner',
    title: 'Track Planner',
    note: 'Lay pieces end to end into a whole track, then get a print kit for all of it.',
    words: 'layout circuit place join snap loop plan 3d left right corner open slotforge json borders crossover',
    tools: ['planner'],
    related: ['planner-sections', 'fit-straight', 'segmenting', 'bridges'],
    body: `<ol class="help-howto">
      <li>Choose a pack at the top left, then click a piece to place it.</li>
      <li>The next piece joins the open end named under <b>Building from</b>, at the bottom of the map. Choose <b>Other end</b>, or click an open end, to build there.</li>
      <li>Choose <b>Left</b> or <b>Right</b> beside <b>Corners</b> before you place a corner.</li>
      <li>Go on until the label beside the name says <b>Closed loop</b>.</li>
    </ol>
    <ul class="help-list">
      <li>With nothing chosen, the panel at the right is about the whole layout: whether it is ready to print, and what to print.</li>
      <li><b>Check the joints</b> means there are joints that do not line up.</li>
      <li><b>Plan</b> is the drawing from above. <b>3D</b> shows the real parts.</li>
      <li>Delete removes the chosen section. Ctrl+Z takes a step back.</li>
      <li><b>Open</b> also takes a track file from SlotForge Circuit, <b>.slotforge</b> or <b>.slotforge.json</b>. Its straights, corners, crossovers and flat crossings are laid where you had them, cut to your print plate. Borders come in on the pieces they lie along, only where you had them. The message says what was left out.</li>
    </ul>`,
  },
  {
    id: 'planner-sections',
    title: 'Changing placed sections',
    note: 'Click a section to change its height, borders, barriers, lines or road surface in this layout only.',
    words: 'select section border borders runoff barriers lines kerbs offroad dunes several ctrl click',
    related: ['planner', 'planner-link', 'trackside', 'bridges'],
    body: `<ol class="help-howto">
      <li>Click a section on the map.</li>
      <li>Choose which sections to change: <b>This one</b>, <b>All alike</b> (the same piece) or <b>All</b>. Ctrl-click or Shift-click adds sections yourself. The blue ones will change.</li>
      <li>Choose what to change above the map: <b>Height</b>, <b>Borders</b>, <b>Barriers</b>, <b>Lines and kerbs</b>, <b>Road surface</b>, <b>Off-road</b> or <b>Over the track</b>.</li>
      <li>The map shows the change. Choose <b>Apply</b> to keep it, or the arrow beside it to drop it.</li>
    </ol>
    <ul class="help-list">
      <li><b>Borders</b> stay on the same side of the road through every corner.</li>
      <li><b>Changed here</b> means a section has settings of its own. <b>Follow the pack</b> takes them off again.</li>
      <li><b>Done</b>, Escape or a click beside the track goes back to the whole layout.</li>
    </ul>`,
  },
  {
    id: 'planner-link',
    title: 'Pieces in a layout and in their pack',
    note: 'A placed piece follows its pack. Change it everywhere, or in this layout only.',
    words: 'track set link update follow pack copy edit piece everywhere only this layout back',
    related: ['planner-sections', 'planner'],
    body: `<ol class="help-howto">
      <li>Click the section, and choose <b>Section</b> above the map.</li>
      <li>Under <b>The piece itself</b>, choose <b>Everywhere</b> to change the piece in its pack, or <b>Only in this layout</b> to change a copy.</li>
      <li>Choose <b>Edit in Track Set</b> and make your change.</li>
      <li>Choose <b>Back to layout</b> at the top. The change is on the track.</li>
    </ol>
    <p>A change to a pack reaches every layout that uses it, also when you make it without coming from a layout. What you set in the layout itself, such as borders or barriers, stays.</p>`,
  },
  {
    id: 'fit-straight',
    title: 'Closing a gap',
    note: 'Fit a straight makes one straight of exactly the length that is missing.',
    words: 'gap close loop length exact fill snap runs',
    related: ['planner', 'pit-ladder'],
    body: `<ol class="help-howto">
      <li>Under <b>Building from</b>, choose an open end.</li>
      <li>If another open end faces it in a straight line, choose <b>Fit a straight</b>.</li>
    </ol>
    <p>If the two ends do not face each other, change a corner or a straight first. <b>Snap them together</b> moves a loose run of track to another open end.</p>`,
  },
  {
    id: 'bridges',
    title: 'Bridges and supports',
    note: 'Lift part of the track so it passes over another part, with blocks or pegs under it.',
    words: 'bridge lift height support block peg crossing over figure eight clearance truss girder pillar column incline climb angle long railing stone wood wooden timber trestle steel riveted arch arches viaduct fascia face masonry',
    related: ['slopes', 'planner-sections'],
    body: `<ol class="help-howto">
      <li>Click the road that goes over and choose <b>Height</b>.</li>
      <li>Set the lift at each end. Two ends that join share their height.</li>
      <li>Choose how many supports, and <b>Full-width block</b> or <b>Two pegs</b>.</li>
    </ol>
    <p>For a <b>Long bridge</b>, level or climbing:</p>
    <ul class="help-list">
      <li>Ctrl-click straights that follow each other, choose <b>Height</b> and then <b>Build a bridge</b>.</li>
      <li>Set the height at both ends, or the angle it <b>Climbs at</b>.</li>
      <li>Under <b>Sides</b>, choose <b>Stone arches</b>, <b>Wooden arches</b> or <b>Riveted steel arches</b>. These are flat plates with a leg over each pillar and an arch to the next. They print on their back. Glue them to the side of the road and the pillars.</li>
      <li>Choose the <b>Arches</b>, the <b>Stones</b> or the <b>Braces</b>, and the height of the wall or railing above the road.</li>
      <li>These plates and the trusses carry the road where two pieces meet. So you need fewer pillars: choose what comes under <b>A pillar under</b>. With <b>Every 2nd connection</b>, each arch carries one. Foundry warns you when a long arch may sag. Where a road passes below, a pillar is left out by itself.</li>
      <li>Pillars come in parts no higher than your printer. The print kit has a text with the steps.</li>
    </ul>
    <p class="help-tip"><b>Tip:</b> measure your tallest car and leave some room above it. The space counts from the lower road, not from the table.</p>`,
  },
  {
    id: 'segmenting',
    title: 'Cutting a layout for your plate',
    note: 'Cuts every piece that is too big for your print bed into the fewest parts that fit.',
    words: 'whole track one piece single stl segment printing cut split bed plate parts layout kit',
    related: ['plate', 'planner', 'export'],
    body: `<ol class="help-howto">
      <li>Finish the layout first. Nothing is cut while you build.</li>
      <li>With nothing chosen on the map, choose <b>Cut them</b> under <b>Ready to print?</b> and check the width, depth and margin of your bed.</li>
      <li>Choose <b>Cut the layout</b>, then <b>Export STLs</b> and <b>Export print kit</b>.</li>
    </ol>
    <p>For the road and borders as one part, without joints, choose <b>Export one STL</b> there. That needs no cutting.</p>
    <p>The line under the plan says how many parts are over the plate.</p>`,
  },
  {
    id: 'pit-ladder',
    title: 'Pit ladder',
    note: 'Builds a row of pit bays in one step: a turnout, a bay and an end stop for each.',
    words: 'pit bays garage turnout return curve row',
    related: ['fit-straight', 'special-pieces', 'planner-buildings'],
    body: `<ol class="help-howto">
      <li>With a single-lane pack, choose the end to build from, then <b>Pit ladder</b>.</li>
      <li>Set the number of <b>Bays</b>, their <b>Spacing</b> and the <b>Bay length</b>.</li>
      <li>Choose a <b>Garage over each bay</b> if you saved one in the Library.</li>
      <li>Choose <b>Build ladder</b>. One Undo takes it all away again.</li>
    </ol>`,
  },
  {
    id: 'planner-buildings',
    title: 'Buildings in a layout',
    note: 'Put the buildings you saved beside the track or over it.',
    words: 'building place drag turn along track gantry headroom bend curve corner wall grandstand hoarding bench platform rock fit hairpin loop infield inside clearance',
    related: ['buildings', 'planner'],
    body: `<ul class="help-list">
      <li>Save a building to the Library on the Buildings page. It is then listed at the left, under <b>Buildings</b>.</li>
      <li>Click it to place it, then drag it where you want it. Dropped near the track, it turns its front to the road.</li>
      <li><b>Turn 90°</b> and <b>Along the track</b> are in the panel at the right.</li>
      <li><b>Fit to this bend</b>, in the same panel, curves a wall, a grandstand, a hoarding, benches, a viewing platform or a rock cutting round the corner beside it.</li>
      <li><b>Fit a building in a bend</b>, at the top of <b>Buildings</b> on the left, lists the bends and loops of your track. Choose one and set the <b>Gap to the track</b>, <b>How far into the bend</b> it goes, the <b>Walls in a half turn</b>, the storeys and the roof: the outline shows on the plan. <b>Place it</b> puts it there. A corner piece has the same under <b>Fit a building in this bend</b>.</li>
      <li>A building over the track says whether the cars fit through its passage, and how wide and high it must be if they do not.</li>
      <li><b>Edit in Buildings</b> opens it to change for this layout only. <b>Back to layout</b> brings it back.</li>
      <li>For a start gantry or a footbridge over the road, click a straight and choose <b>Over the track</b>.</li>
    </ul>
    <p>The print kit of the layout holds the buildings too, each in its own folder.</p>`,
  },
  {
    id: 'planner-rocks',
    title: 'Rocks and hills',
    note: 'Draw a cliff, a terrace, boulders or a hill in levels, and glue it on the infield or beside the track.',
    words: 'rock rocks stone cliff crag boulder boulders ledge terrace hill mountain level levels flatten top grass scenery rally landscape height steepness slope scree loose stones outline',
    related: ['planner-ground', 'planner'],
    body: `<ol class="help-howto">
      <li>Choose <b>Ground</b> at the top of the list on the left, then <b>Draw a rock</b>.</li>
      <li>Click its corners on the plan. Double-click, press Enter or click the first corner to close it. It may run over the track: the rock keeps clear of it.</li>
      <li>Choose one of the <b>Ready-made faces</b>, such as a grass terrace or a crag, or set <b>Height</b>, <b>Steepness</b> and <b>Kind of rock</b> yourself. <b>3D</b> shows it.</li>
      <li>Choose <b>Draw the next level</b> and draw a smaller outline on top, or <b>Add a smaller one on top</b>.</li>
    </ol>
    <ul class="help-list">
      <li>Every level has its own settings. Choose the level at the top of the panel, then a group: <b>Face</b>, <b>Shape</b>, <b>Top</b> or <b>Print</b>. Its corners show on the plan, to drag.</li>
      <li><b>Flatten the top</b> makes a level plate for your own grass, a building or the next level. <b>Wider rock edge</b> keeps a wider band of rock round it.</li>
      <li><b>Scale</b> makes the whole rock larger or smaller, its stones too. <b>Size of the stones</b> changes the stones of one level alone.</li>
      <li><b>Steps</b> lets one level go up in ledges. <b>Another pattern</b> breaks the stone in another way.</li>
      <li>A level that runs past the one below it goes down to the ground there.</li>
      <li>Drag the chosen rock on the plan to move it. It stands on the ground under it, or on the table.</li>
      <li>A rock is a piece of its own. It prints without supports, and a large one is cut to fit your plate. 8 to 12 % infill is enough. The print kit has a map and notes for it.</li>
    </ul>`,
  },
  {
    id: 'planner-ground',
    title: 'Ground round the track',
    note: 'Fill the infield level with the road, with gravel, grass, paving or any floor texture.',
    words: 'fence gate picket railing palisade chain link hill hills mountain rock pond bank elevation height paint brush infield outfield infill look looks ready-made filament weight l-shaped table corner oval prop lamp barrier scenery terrain fill gravel grass cobbles paving slabs table strip area gap plug holes texture landscape',
    related: ['planner-rocks', 'planner', 'planner-buildings', 'building-pegs', 'segmenting'],
    body: `<ol class="help-howto">
      <li>Close the track, then choose <b>Ground</b> at the top of the list on the left.</li>
      <li>Choose <b>Fill the infield</b>. It follows the edge of the track, cut into pieces for your print plate.</li>
      <li>Choose one of the <b>Ready-made looks</b>, such as grass with a white fence, or set the <b>Texture</b> yourself. <b>3D</b> shows it.</li>
      <li>Under <b>Print</b>, set <b>Gap to the track</b> and choose <b>Save a test piece</b> to try it on your sharpest bend first.</li>
    </ol>
    <ul class="help-list">
      <li>The panel at the right has five groups. <b>Look</b>: surface and kerb. <b>Shape</b>: height, edges and hills. <b>Fence</b>: fence and gates. <b>Props</b>: plug holes and lamps, barriers or signs. <b>Print</b>: gap, pieces, inside and name.</li>
      <li><b>Around the outside</b> makes a strip along the track. <b>Out to the edge of the table</b> fills your whole table: a rectangle, an oval, or L-, U- or T-shaped. <b>A shape of your own</b> starts as the shape you have, with corners to drag.</li>
      <li><b>Draw an area</b> puts a corner where you click. Double-click or press Enter to close it. It may run over the track: the ground keeps clear of it. Drag the corners later to change it.</li>
      <li><b>Draw a rock</b> makes cliffs, ledges, boulders and hills of their own, to glue on. See the article Rocks and hills.</li>
      <li><b>Hills and rock</b>: open <b>Paint heights by hand</b>, choose <b>Raise</b> and drag over the plan. The colours show the height. <b>Ready shape</b> puts down a hill, a bank or a pond with one click. Beside the track it stays level.</li>
      <li><b>Rock</b> paints rock. Steep slopes turn to rock by themselves. Paving stops where a slope gets steeper than <b>Paving on slopes up to</b>; grass or another loose texture goes on from there.</li>
      <li><b>Edges</b> lets the outer edge slope down or puts a lower step in front, rounds or bevels the top, and builds the sides of stone, blocks, brick or sleepers. Draw an area, switch off <b>Level with the road</b> and make it higher for a terrace.</li>
      <li><b>Climbs with the road, at most</b> lets the ground go up along a road that climbs. <b>Runs on under bridges</b> keeps it whole under a raised road.</li>
      <li><b>Fence</b> runs a fence with gates along the edge. Click its picture. Sizes of posts, boards and pegs are under <b>Fine-tuning</b>. The ground gets a hole for every peg. <b>Goes up and down with the hills</b> makes it follow what you painted.</li>
      <li><b>Plug holes</b> makes a row of holes for posts, lamps and trees on a pin. They can go right through, with a channel for the wires underneath. Railings, barriers, lamps and signs can have pegs for them: see the article Pegs under props.</li>
      <li><b>Props</b>: choose a lamp, a barrier or a sign and <b>Click them on</b>, then click a plug hole, or anywhere else on the ground. Click a prop to take it off. <b>Put them along the whole row</b> fills every hole there is room at.</li>
      <li>The panel shows about how much filament the ground takes: at the <b>Fill</b> you set in Settings, or at 15 % while that is still 100 %.</li>
      <li>Every piece has a number underneath. The print kit has a map that shows where each one goes.</li>
      <li><b>Start new ground like this</b> keeps your settings for the next ground.</li>
    </ul>`,
  },
] satisfies HelpArticle[];
