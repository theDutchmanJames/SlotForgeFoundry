// Help: Track Set, its packs, its pieces and the seven sections of a piece.
import type { HelpArticle } from './start.ts';
export default [
  {
    id: 'track-set',
    title: 'Track Set',
    note: 'Set up one piece of track at a time: its shape, slot, borders, lines and joints.',
    words: 'piece road straight corner curve assembly parts apply create track',
    tools: ['new-piece'],
    related: ['packs', 'track-shape', 'planner', 'special-pieces'],
    body: `<ol class="help-howto">
      <li>Open a pack on Home. Its pieces are listed at the left.</li>
      <li>Click a piece. The row above the model has its seven sections, from <b>Shape</b> to <b>Print</b>.</li>
      <li>Change a setting. The model shows it at once, as a trial.</li>
      <li>Choose <b>Apply to this piece</b> to keep it here, or <b>Apply to Pack Rules</b> to give it to the whole pack.</li>
    </ol>
    <ul class="help-list">
      <li><b>Change settings for</b>, at the top right, switches between <b>This piece</b> and <b>Whole pack</b>. Whole pack shows every piece and the rules they share.</li>
      <li><b>Add pieces</b>, at the bottom left, opens a page with every piece you can add.</li>
      <li>A green dot marks a section with settings of its own that differ from the pack rules.</li>
      <li><b>Edit as STL</b> sends the chosen part to STL Edit, to change it freely.</li>
    </ul>`,
  },
  {
    id: 'packs',
    title: 'Track packs and pack rules',
    note: 'A pack is a set of pieces that fit together. Its rules hold what they all share.',
    words: 'collection new pack rules road width lanes spacing starter basic shared profile',
    tools: ['packs'],
    related: ['track-set', 'library', 'joints'],
    body: `<ul class="help-list">
      <li><b>New track pack</b>: only the first step, <b>Basics</b>, is needed: a name and what the pack starts with. The other steps are optional.</li>
      <li><b>Pack rules</b>, at the bottom left of Track Set, shows the rules of the open pack in the same seven sections as a piece. <b>Apply to all</b> gives the changes to every piece at once.</li>
      <li>Every piece is checked first. If one cannot take a setting, nothing changes and the message says which piece.</li>
      <li><b>Add pieces</b> has every straight, corner, drawn path and special piece, with a picture. It stays open, so you can add several.</li>
      <li>A dimmed card needs another number of lanes than your pack has. The card says which.</li>
    </ul>
    <p class="help-tip"><b>Tip:</b> decide on road width, lane spacing and braid before you print anything. Pieces printed with other sizes will not join.</p>`,
  },
  {
    id: 'track-shape',
    title: 'Shape of a piece',
    note: 'The path of the piece: its length or radius, its width and its lanes.',
    words: 'geometry length radius sweep angle width lanes slope hill end stop',
    tools: ['track/geometry'],
    related: ['slots', 'slopes', 'cross-section', 'drawn-paths'],
    body: `<ul class="help-list">
      <li>A straight has a <b>Road length</b>. A corner has a <b>Radius at the middle of the road</b> and an <b>Angle</b>.</li>
      <li><b>Road width</b> and <b>Lanes</b> should be the same on pieces that join.</li>
      <li><b>End stop</b> makes a straight whose slots end before the far end, for a pit bay.</li>
      <li>A special piece has its own settings here, such as where its pit lane lies.</li>
    </ul>
    <p>Every piece has an end A, where it starts, and an end B, where it finishes.</p>`,
  },
  {
    id: 'slots',
    title: 'Off-centre slots',
    note: 'Put a guide slot nearer one edge, or let it move across the road along a straight.',
    words: 'slot position offset edge lane off centre racing line squeeze spread',
    related: ['track-shape', 'planner'],
    body: `<ol class="help-howto">
      <li>Under <b>Lanes</b>, set <b>Slots on the road</b> to <b>Off-centre</b>.</li>
      <li>Under <b>Measure from</b>, pick a road edge, then type the distance from that edge to the middle of the slot.</li>
      <li>On a straight, the distances at end A and end B may differ. The slot then crosses the road in a smooth S.</li>
    </ol>
    <ul class="help-list">
      <li><b>Lanes move together</b> keeps the lane spacing. <b>Set each lane</b> gives every slot its own distance.</li>
      <li>The Track Planner joins two pieces only where their slots meet.</li>
    </ul>
    <p class="help-tip"><b>Tip:</b> a left-hand corner is a mirror print of the right-hand one, so an off-centre slot changes sides with it.</p>`,
  },
  {
    id: 'slopes',
    title: 'Sloped pieces and hills',
    note: 'A plain straight can bend up or down, so a road can climb over something.',
    words: 'slope hill climb descent ramp elevation height bridge',
    related: ['track-shape', 'bridges'],
    body: `<ul class="help-list">
      <li>Going up takes two pieces: <b>Level into a climb</b> at the foot and <b>Climb back to level</b> at the top.</li>
      <li>Going down: <b>Level into a descent</b>, then <b>Descent back to level</b>.</li>
      <li><b>How steep</b> goes from 1° to 30°. <b>Length of the bend</b> is how much of the piece the bend takes: 100 % is the gentlest.</li>
    </ul>
    <p class="help-tip"><b>Tip:</b> keep the bend at the top gentle. A sharp one can lift the guide out of the slot.</p>`,
  },
  {
    id: 'cross-section',
    title: 'Cross-section',
    note: 'What you would see if you sawed through the road: its height, the guide slot and the braid.',
    words: 'profile height deck slot depth width braid recess copper tape ribs hollow',
    tools: ['track/profile'],
    related: ['packs', 'track-shape', 'special-pieces'],
    body: `<ul class="help-list">
      <li><b>Road body</b>: the height, and whether the road is hollow. <b>Ribs for strength</b> adds ribs underneath.</li>
      <li><b>Guide slot</b>: wide and deep enough for your guides, with a floor left under it.</li>
      <li><b>Braid</b>: the strip each side of the slot. <b>Distance from the slot</b> is the wall between the two.</li>
      <li><b>Where the braid lies</b>: sunk into the road, or raised for copper tape.</li>
      <li><b>Openings for wires</b>: openings to feed braid or wires to the underside.</li>
    </ul>
    <p class="help-tip"><b>Tip:</b> these belong to the whole pack. <b>Apply to Pack Rules</b> keeps every joint in line.</p>`,
  },
  {
    id: 'borders',
    title: 'Borders',
    note: 'The strips beside the road where a car can slide, and how they end.',
    words: 'border apron shoulder apex width taper rounded ends side',
    tools: ['track/borders'],
    related: ['markings', 'joints', 'trackside'],
    body: `<ul class="help-list">
      <li>Choose the side: outside, inside, both or none.</li>
      <li>Drag the handles in the drawing, or type the numbers: the width at the start and the end, and the widest point in between.</li>
      <li><b>Ends</b> finish a border where the next piece has none. They can be rounded, tapered or an S-curve, or stop partway with a square cut.</li>
    </ul>
    <p class="help-tip"><b>Tip:</b> a sliding tail needs the most room on the outside of a corner and just after it. Carry the outside border on over part of the next straight, then end it there.</p>`,
  },
  {
    id: 'markings',
    title: 'Markings',
    note: 'White lines, kerbs, grid marks and road texture, with thin grooves so they are easy to paint.',
    words: 'white line centre dashed kerb kerbstones paint groove recess grid start cobbles texture setts bricks herringbone hexagons slabs concrete boards wood cracked tarmac asphalt',
    tools: ['track/markings'],
    related: ['borders', 'packs'],
    body: `<ul class="help-list">
      <li>White lines can lie on the road, on the border or over the edge between them. A <b>Centre line</b> is solid or dashed.</li>
      <li>Kerbstones lie at the edge of the road or on the border, in two colours.</li>
      <li><b>Starting grid</b> puts a mark at each slot of a straight.</li>
      <li><b>Road surface</b> cuts a pattern into the road: <b>Cobbles</b>, <b>Stone setts</b>, <b>Fan setts</b>, <b>Brick paving</b>, <b>Herringbone</b>, <b>Hexagons</b>, <b>Paving slabs</b>, <b>Concrete bays</b>, <b>Wooden boards</b> or <b>Cracked tarmac</b>.</li>
      <li>Cobbles have the most corners, so they build slowest and make the largest file. Paving slabs, Concrete bays and Cracked tarmac are the lightest.</li>
    </ul>
    <p>The colours on screen are a painting guide. An STL has no colour, so turn on the grooves to get a thin groove round each shape to paint up to.</p>
    <p class="help-tip"><b>Tip:</b> the same lines on every piece? Set them once under <b>Whole pack</b>, in <b>Markings</b>.</p>`,
  },
  {
    id: 'trackside',
    title: 'Trackside',
    note: 'Barriers, guard rails, advertising boards and catch fences that plug into the edge of the track.',
    words: 'barrier concrete guard rail armco w-beam advertising board fence catch',
    tools: ['track/trackside'],
    related: ['borders', 'planner-sections'],
    body: `<ul class="help-list">
      <li><b>Which side of the road</b> chooses where they stand: outside, inside or both.</li>
      <li><b>What it looks like</b> is a concrete barrier, an <b>Advertising board</b>, or a guard rail with one or two rails.</li>
      <li><b>Height above the road</b> is how high the top stands.</li>
      <li><b>Catch fence</b> adds a mesh fence.</li>
      <li>With both sides on, <b>Separate settings for the inside</b> lets them differ.</li>
    </ul>
    <p>They print as parts of their own.</p>`,
  },
  {
    id: 'offroad',
    title: 'Off-road',
    note: 'Dunes, rocks, snow, mud, crossings and obstacles on a piece of track, and what your car can manage.',
    words: 'rally raid desert dunes big rise hill sand rocks mud snow ice logs bridge water hill bump drop arm travel tracks pins test strip obstacle insert boulder tyre stage puddle resin',
    tools: ['track/offroad'],
    related: ['trackside', 'track-print'],
    body: `<ul class="help-list">
      <li>Choose a surface, then its kind. It comes with settings that suit it; change what you like.</li>
      <li>Any natural ground can have <b>One big rise</b> under it: a low hump, then one high top. Set the <b>Place of the top</b>, the hump and the ridges. The rise stays when you choose another ground.</li>
      <li>A surface is made of loose parts beside the slot. <b>Loose pins</b> hold them in holes in the road, or you glue or tape them. <b>One with the track</b> makes road and surface a single part, which is sturdier than a thin plate.</li>
      <li>On a <b>Rolling road</b>, a <b>Stone bridge</b> or a <b>Rally crest</b> the road itself rises. On a <b>Log deck</b> or <b>Plank bridge</b> you choose: <b>Stays level</b> or <b>Rises along</b>.</li>
      <li>Under <b>Twin logs</b> the slot stays level. The wheels go down the bank and over the logs, and the guide arm follows the slot.</li>
      <li><b>Place your own</b> puts loose obstacles on the bare road, one by one. <b>Add an obstacle</b> opens a window with all of them. Click the road in the drawing to put another one there, or drag one along.</li>
      <li><b>Ready-made stages</b> fill the piece in one click, and <b>Surprise me</b> makes one up. Undo brings back what was there.</li>
      <li><b>Pools and puddles</b> can be <b>Empty</b>: a closed hollow for clear resin, or to model yourself.</li>
      <li><b>Your car</b> shows a car driving over it and says in words what goes wrong. Choose the car that is most like yours, or fill in your own sizes under <b>Measure your car</b>.</li>
      <li>Under <b>Height</b>, set the <b>Travel of the drop arm</b>: how far the guide of your car can drop below its place on a flat road. A longer arm takes higher ground. <b>Room under the car</b> counts too: over a sharp top, the belly can touch first.</li>
      <li>Wheel tracks lie level on top, and the ground slopes down beside them. High ones print flat, because there is no room for the slope they need to stand on their side.</li>
      <li><b>Highest for my car</b> sets the height to the most that car should manage.</li>
      <li>A car on a high surface sits further from the track, so its magnet holds less. At speed, a steep crest can throw the guide out of the slot. Keep fast parts low.</li>
      <li><b>Lift</b>, below the 3D view, lifts the loose parts off the road so that you can look under them.</li>
      <li><b>On their side</b> stands the parts on their edge on the printer. The layers then follow the ground, so rock, bark and sand come out much finer. In a corner the loose parts lie flat. <b>Detail</b> sets how fine the shape itself is.</li>
      <li><b>For other tracks</b> saves the loose parts without pins, for track you already have.</li>
    </ul>
    <p class="help-tip"><b>Tip:</b> the check of your car is an estimate. Print the <b>Test strip</b> and drive over it first.</p>`,
  },
  {
    id: 'joints',
    title: 'Joints',
    note: 'How pieces and borders hold together: clips, keys or tabs, and how tight they fit.',
    words: 'connections clip key keeper tab socket dovetail carrera sideclip screw clearance gap loose tight',
    tools: ['track/joints', 'connector-map'],
    related: ['fit-samples', 'packs', 'track-print'],
    body: `<ul class="help-list">
      <li><b>Clip</b> is the one clip used for every joint of the piece. The double-dovetail key pulls the pieces together, and a keeper locks it.</li>
      <li>Click a joint in the drawing, such as <b>End A</b> or <b>Borders</b>, to choose how it joins and with how many clips or tabs. You can drag them to another place.</li>
      <li>The clearance is the gap between a clip and its pocket. Smaller is tighter.</li>
      <li>If a connector does not fit, <b>View warning</b> tells you why.</li>
    </ul>
    <p class="help-tip"><b>Tip:</b> do not guess the clearance. Print the fit samples first.</p>`,
  },
  {
    id: 'track-print',
    title: 'Print: cutting a piece into parts',
    note: 'Into how many parts the road and its borders are cut, so each fits your print plate.',
    words: 'segments cut plate split pieces size test joint',
    tools: ['track/print'],
    related: ['plate', 'joints', 'segmenting', 'export'],
    body: `<ul class="help-list">
      <li>Under <b>Parts</b>, set into how many parts the road and the borders are cut. The button under the model says whether the part fits.</li>
      <li><b>Suggest segments</b>, in the print plate window, finds a number that fits.</li>
      <li><b>Print a test joint</b> gives a short print of a joint, to try before the real thing.</li>
    </ul>
    <p class="help-tip"><b>Tip:</b> fewer, longer parts give a smoother road. For a whole layout, leave the pieces whole here and use <b>Cut them</b> in the Track Planner.</p>`,
  },
  {
    id: 'special-pieces',
    title: 'Special pieces',
    note: 'Crossings, hairpins, pit lanes, turnouts, chicanes and timing straights, made to match your pack.',
    words: 'hairpin r0 crossover lane swap changeover criss-cross diamond crossing pit lane turnout duel chicane bus stop timing sensor jumper',
    related: ['digital-pieces', 'track-shape', 'planner'],
    body: `<p>Open a pack in Track Set and choose one in the left column. It takes the road, slot and braid from the pack.</p>
    <ul class="help-list">
      <li>The <b>R0 Crossover</b> and the double-crossover hairpin turn the cars round and swap their lanes.</li>
      <li>The <b>Lane crossover</b>, on a straight or in a corner, changes the sides of two lanes, so every car drives both and both lanes become equally long. <b>Length of the crossing</b> sets how steeply they cross.</li>
      <li>A diamond crossing lets two roads cross on the flat.</li>
      <li>A single-lane pit has a flipper that sends a car into the pit lane.</li>
      <li>A turnout, for single-lane packs, splits one lane into two or joins two into one.</li>
      <li>A timing straight has room for sensors.</li>
    </ul>
    <p class="help-tip"><b>Tip:</b> where slots cross, the braid stops and is joined underneath with insulated wire. Print <b>Export crossing test STL</b> first and run your cars over it. The assembly notes in the kit explain the wiring.</p>`,
  },
  {
    id: 'digital-pieces',
    title: 'Digital pieces',
    note: 'Lane changes and pit lanes for digital racing, where each car has its own number.',
    words: 'digital lane change x overtaking flipper motor servo infrared receiver joker lap control unit',
    related: ['special-pieces', 'track-shape'],
    body: `<p>They are marked <b>Digital</b> and need a pack with two lanes or more.</p>
    <ul class="help-list">
      <li><b>Lane change</b> takes a car to the next lane, on a straight, in a curve or in a hairpin.</li>
      <li><b>Digital pit lane</b> has its motor drive, and seats for infrared receivers.</li>
      <li><b>Joker lap</b> is a longer way round, as in rallycross.</li>
      <li>The flipper is worked by a <b>Push-pull motor under the road</b>, by a pushrod, or by a point motor or servo under the baseboard.</li>
    </ul>
    <p>Do not use them for analog racing. There each lane has its own controller, so the lanes must not be joined.</p>`,
  },
  {
    id: 'drawn-paths',
    title: 'Drawing a path of your own',
    note: 'Draw a road of any shape, even a whole circuit, as one piece.',
    words: 'bezier freeform flowing curve draw path points handles circuit import slotforge json svg dxf',
    tools: ['custom-path'],
    related: ['track-shape', 'track-print', 'bridges'],
    body: `<ol class="help-howto">
      <li>Choose <b>Add pieces</b>, then <b>Bezier path</b>.</li>
      <li>Click the grid to add a point, and drag as you click to pull out its handles.</li>
      <li>Drag a point to move it, or a handle to turn the road there. You can also type the numbers.</li>
      <li>The arrow keys move a point 1 mm, or 10 mm with Shift. Delete removes it.</li>
    </ol>
    <p>A track from SlotForge Circuit comes in with <b>Import Circuit</b>. Choose the track file itself, <b>.slotforge</b> or <b>.slotforge.json</b>, or its SVG or DXF drawing.</p>
    <ul class="help-list">
      <li>A FreeForm circuit becomes one road. Set its width, then cut it to your printer with <b>Suggest segments</b> in the print plate window. <b>Edit as a path</b> gives you its points to drag.</li>
      <li>A track of straights and corners opens in the Track Planner.</li>
    </ul>`,
  },
  {
    id: 'scale-car',
    title: 'Scale car',
    note: 'Put a car on the track to judge widths and curves by eye.',
    words: 'car size 1:32 1:24 1:43 1:64 compare lane position',
    related: ['view', 'track-shape'],
    body: `<ul class="help-list">
      <li>Choose <b>Scale car</b> in the bar under the view, then click the road. The guide snaps to the nearest slot.</li>
      <li><b>Lane</b> and <b>Position</b> move it along the track.</li>
      <li>Compare 1:64, 1:43, 1:32 and 1:24.</li>
    </ul>
    <p>The car is only there to look at. It is never exported.</p>`,
  },
] satisfies HelpArticle[];
