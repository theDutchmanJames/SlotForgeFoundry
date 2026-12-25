// Help: the Track Planner.
import type { HelpArticle } from './start.ts';
export default [
  {
    id: 'planner',
    title: 'Track Planner',
    note: 'Lay pieces end to end into a whole track, then get a print kit for all of it.',
    words: 'layout circuit place join snap loop plan 3d left right corner open slotforge json',
    tools: ['planner'],
    related: ['planner-sections', 'fit-straight', 'segmenting', 'bridges'],
    body: `<ol class="help-howto">
      <li>Choose a pack at the top left, then click a piece to place it.</li>
      <li>The next piece joins the open end under <b>Build from</b>. Click another open end in the plan to build there.</li>
      <li>Choose <b>Left</b> or <b>Right</b> before you place a corner.</li>
      <li>Go on until the label beside the name says <b>Closed loop</b>.</li>
    </ol>
    <ul class="help-list">
      <li><b>Check the joints</b> means there are joints that do not line up.</li>
      <li><b>Plan</b> is the drawing from above. <b>3D</b> shows the real parts.</li>
      <li>Delete removes the chosen section. Ctrl+Z takes a step back.</li>
      <li><b>Open</b> also takes a track file from SlotForge Circuit, <b>.slotforge</b> or <b>.slotforge.json</b>. Its straights and corners are laid where you had them, cut to your print plate. The message says which pieces were left out.</li>
    </ul>`,
  },
  {
    id: 'planner-sections',
    title: 'Changing placed sections',
    note: 'Click a section to change its height, borders, barriers, lines or road surface in this layout only.',
    words: 'select section border borders runoff barriers lines kerbs several ctrl click',
    related: ['planner', 'trackside', 'bridges'],
    body: `<ul class="help-list">
      <li>Click a section in the plan. Ctrl-click or Shift-click adds more, so one change goes to all of them.</li>
      <li><b>Borders</b> puts them left, right or on both sides, and keeps them on that side through every corner. <b>Apply to the whole layout</b> does all sections at once.</li>
      <li><b>Lines and kerbs</b> switches them on or off.</li>
      <li><b>Barriers</b> gives each side its own type, height and fence. Choose <b>None</b> to take them off.</li>
      <li><b>Bridge and approaches</b> lifts the section.</li>
    </ul>
    <p>The piece in the pack stays as it was.</p>`,
  },
  {
    id: 'fit-straight',
    title: 'Closing a gap',
    note: 'Fit a straight makes one straight of exactly the length that is missing.',
    words: 'gap close loop length exact fill snap runs',
    related: ['planner', 'pit-ladder'],
    body: `<ol class="help-howto">
      <li>Under <b>Build from</b>, choose an open end.</li>
      <li>If another open end faces it in a straight line, choose <b>Fit a straight</b>.</li>
    </ol>
    <p>If the two ends do not face each other, change a corner or a straight first. <b>Snap disconnected runs</b> moves a loose run of track to another open end.</p>`,
  },
  {
    id: 'bridges',
    title: 'Bridges and supports',
    note: 'Lift part of the track so it passes over another part, with blocks or pegs under it.',
    words: 'bridge lift height support block peg crossing over figure eight clearance',
    related: ['slopes', 'planner-sections'],
    body: `<ol class="help-howto">
      <li>Select the road that goes over and open <b>Bridge and approaches</b>.</li>
      <li>Set the lift at each end. Two ends that join share their height.</li>
      <li>Choose how many supports, and <b>Full-width block</b> or <b>Two pegs</b>.</li>
    </ol>
    <p class="help-tip"><b>Tip:</b> measure your tallest car and leave some room above it. The space counts from the lower road, not from the table.</p>`,
  },
  {
    id: 'segmenting',
    title: 'Segment for printing',
    note: 'Cuts every piece that is too big for your print bed into the fewest parts that fit.',
    words: 'cut split bed plate parts layout kit',
    related: ['plate', 'planner', 'export'],
    body: `<ol class="help-howto">
      <li>Finish the layout first. Nothing is cut while you build.</li>
      <li>Choose <b>Segment for printing</b> and check the width, depth and margin of your bed.</li>
      <li>Choose <b>Segment layout</b>, then <b>Export STLs</b>.</li>
    </ol>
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
    words: 'building place drag turn along track gantry headroom bend curve corner wall grandstand hoarding bench platform rock fit',
    related: ['buildings', 'planner'],
    body: `<ul class="help-list">
      <li>Save a building to the Library on the Buildings page. It is then listed under <b>Buildings</b> at the bottom left.</li>
      <li>Click it to place it, then drag it where you want it. Dropped near the track, it turns its front to the road.</li>
      <li><b>Turn 90°</b> and <b>Stand along the track</b> are in the panel at the right.</li>
      <li><b>Fit to this bend</b>, in the same panel, curves a wall, a grandstand, a hoarding, benches, a viewing platform or a rock cutting round the corner beside it.</li>
    </ul>
    <p>The print kit of the layout holds the buildings too, each in its own folder.</p>`,
  },
] satisfies HelpArticle[];
