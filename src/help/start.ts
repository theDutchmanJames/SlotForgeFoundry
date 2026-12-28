// Help: getting started, and what is the same everywhere in Foundry.
/** One help article: what the Help window lists, searches and shows. */
export interface HelpArticle {
  id: string;
  title: string;
  note: string; // one line in plain words
  words: string; // extra search words
  related?: string[]; // ids of the articles it leads to
  tools?: string[]; // the pages and tools this article explains (see helpHere in main.ts)
  body: string; // HTML; names on screen in <b>, checked against the source by tests/help.test.ts
}
export default [
  {
    id: 'first-track',
    title: 'Your first track',
    note: 'Set your print plate, pick a track pack, print the fit samples, lay out a track, then cut it to fit and export it.',
    words: 'start begin tutorial guide quick steps how',
    related: ['home', 'track-set', 'planner', 'segmenting'],
    body: `<ol class="help-howto">
      <li>Open <b>Settings</b> and choose your <b>Printer</b>, so Foundry knows how big a part may be.</li>
      <li>On <b>Home</b>, pick a track pack. You can change its road, slot and braid later.</li>
      <li>Choose <b>Download fit samples</b> on Home and print them. They tell you which clearance suits your printer and filament.</li>
      <li>In <b>Track Planner</b>, click pieces on the left to place them until the label says <b>Closed loop</b>.</li>
      <li>Choose <b>Cut them</b> under <b>Ready to print?</b> to cut what is too big for your plate, then <b>Export STLs</b>.</li>
    </ol>
    <p class="help-tip"><b>Tip:</b> print one short straight and a joint before a whole circuit. It costs little and shows whether your guide, braid and clips fit.</p>`,
  },
  {
    id: 'home',
    title: 'Home',
    note: 'Where you pick a track pack, or go on with something you made before.',
    words: 'start page recent pack new open file fit samples',
    tools: ['home'],
    related: ['first-track', 'library', 'packs', 'saving'],
    body: `<ul class="help-list">
      <li><b>Pick a pack</b> shows your track packs. Open one to work on its pieces in Track Set.</li>
      <li><b>Start a new pack</b> begins another one.</li>
      <li><b>Recent layouts</b>, <b>STL parts</b> and <b>Your buildings</b> take you back to what you saved in the Library.</li>
      <li><b>This printer</b> shows the print plate in use.</li>
      <li><b>Download fit samples</b> gives you small prints to test the clips with.</li>
    </ul>
    <p>Going to another page keeps your work: Track Set, the Track Planner, Buildings and STL Edit open again as you left them.</p>`,
  },
  {
    id: 'view',
    title: 'Moving round the model',
    note: 'Turn, move and zoom the view with the mouse, or jump straight to a side.',
    words: 'mouse orbit rotate pan zoom camera views top bottom left right front back isometric 3d',
    related: ['inside', 'measure', 'scale-car'],
    body: `<ul class="help-list">
      <li>Drag with the left mouse button to turn the view. The wheel zooms.</li>
      <li>Hold the wheel and drag to move the view. Right-drag and Ctrl-drag do the same.</li>
      <li><b>Top</b>, <b>Bottom</b>, <b>Left</b>, <b>Right</b>, <b>Front</b>, <b>Back</b> and <b>Isometric</b> jump to that view.</li>
      <li><b>Fit all</b> brings everything back into view.</li>
    </ul>
    <p class="help-tip"><b>Tip:</b> choose <b>Bottom</b> on a track piece to see its clip pockets, ribs and braid openings.</p>`,
  },
  {
    id: 'inside',
    title: 'Looking inside: section and wall thickness',
    note: 'Cut the view open to look inside a part, or colour it by how thick its walls are.',
    words: 'section cross cut thin wall gauge red amber green print check',
    related: ['view', 'hollow', 'print-sizes'],
    body: `<p>Both buttons are in the bar under the view.</p>
    <ul class="help-list">
      <li><b>Look inside</b> hides everything on one side of a plane. Pick X, Y or Z and drag the slider; <b>Flip side</b> shows the other half. Only the view is cut: saving and exporting use the whole model.</li>
      <li><b>Thin walls</b> colours every part: red is thinner than <b>Thinnest wall to print</b>, amber up to one and a half times that, green thicker. It needs the desktop app.</li>
    </ul>
    <p class="help-tip"><b>Tip:</b> a face is measured straight in from itself, so the top of a thin wall reads the wall’s height and shows green. Look at the sides of the wall.</p>`,
  },
  {
    id: 'measure',
    title: 'Measuring',
    note: 'Click two points on a part to read the distance between them.',
    words: 'ruler distance calibrate scale size mm',
    tools: ['editor/measure'],
    related: ['transform', 'inside'],
    body: `<ol class="help-howto">
      <li>Choose <b>Measure two points</b> in the bar under the view.</li>
      <li>Click the first point, then the second, on the same part.</li>
      <li>Read the distance in millimetres.</li>
    </ol>
    <p>In STL Edit you can also type what that distance should be and choose <b>Scale selected part</b>, for a scan that came in at the wrong size.</p>`,
  },
  {
    id: 'plate',
    title: 'The print plate',
    note: 'How big your printer’s bed is. Foundry checks every part against it.',
    words: 'bed size printer fits exceeds margin width depth suggest segments too big',
    related: ['settings', 'track-print', 'segmenting'],
    body: `<ul class="help-list">
      <li><b>Settings › Printer</b> holds the plate that new projects start with.</li>
      <li>Click the plate size at the top of the window to change it for the open project. You see the chosen part lying on it.</li>
      <li><b>Margin per edge</b> keeps parts away from the edge of the bed.</li>
      <li>When a track part is too big, <b>Suggest segments</b> finds how many pieces to print it in.</li>
    </ul>
    <p>Foundry turns a part on the plate to make it fit, so one a little longer than the bed may still lie on it at an angle.</p>`,
  },
  {
    id: 'saving',
    title: 'Opening, saving and undo',
    note: 'Save keeps a file you can go on editing. Foundry also keeps your last work on this computer.',
    words: 'open save project slotfab slotplan undo redo autosave history ctrl shortcut keys',
    related: ['export', 'library'],
    body: `<ul class="help-list">
      <li><b>Open</b> (Ctrl+O) takes a Foundry project or layout, an STL, or an SVG or DXF drawing.</li>
      <li><b>Save</b> (Ctrl+S) writes a .slotfab project, or a .slotplan layout in the Track Planner.</li>
      <li>The window for saving or exporting starts in the folder you used last, also after a restart.</li>
      <li><b>Undo</b> is Ctrl+Z. <b>Redo</b> is Ctrl+Y or Ctrl+Shift+Z.</li>
      <li>In STL Edit every step stays in the list at the left. Click one to change its numbers; what comes after it is made again.</li>
    </ul>
    <p class="help-tip"><b>Tip:</b> an STL only holds the shape. Keep the project file too if you may want to change the part later.</p>`,
  },
  {
    id: 'export',
    title: 'Exporting STLs to print',
    note: 'Export STLs gives you one part, or a ZIP with every part, how many to print and how they go together.',
    words: 'download stl zip kit print slicer parts list assembly',
    related: ['plate', 'saving', 'fit-samples', 'building-kit'],
    body: `<ul class="help-list">
      <li><b>Selected part</b> is the one you clicked.</li>
      <li><b>All printable parts · ZIP</b> has each part as an STL, how many to print, an assembly map and the project.</li>
      <li>From a track piece you can also take only its borders, its barriers or its bridge supports.</li>
      <li>In the Track Planner you get the print kit of the whole layout. A building has its own <b>Export kit</b> button.</li>
      <li>Foundry remembers the folder you save in: the next export starts there.</li>
    </ul>
    <p>Sizes in the STL are millimetres. Hiding a part only hides it in the view.</p>`,
  },
  {
    id: 'fit-samples',
    title: 'Fit samples',
    note: 'Small test prints that show which clearance your printer needs for the clips.',
    words: 'test print clearance tolerance clip key keeper rack loose tight',
    related: ['joints', 'export'],
    body: `<ol class="help-howto">
      <li>Choose <b>Download fit samples</b> on Home.</li>
      <li>Print them with the filament and settings you will use for the track.</li>
      <li>Try the clip in the racks, which have three clearances. Take the one where it goes in by hand and does not rattle.</li>
      <li>Set that clearance under <b>Joints</b>, or in <b>Pack rules</b> for the whole pack.</li>
    </ol>`,
  },
  {
    id: 'settings',
    title: 'Settings',
    note: 'Your printer, the look of the app, part colours and the prices for the shopping list.',
    words: 'theme light dark printer plate filament spool price colours updates',
    tools: ['settings'],
    related: ['plate', 'saving'],
    body: `<ul class="help-list">
      <li><b>Look</b>: a theme, or your own colours.</li>
      <li><b>Printer</b>: the print plate for new projects. <b>Use this plate in the open project</b> changes the one you have open too.</li>
      <li><b>Shopping list</b>: filament, fill, spool price and spare braid, for the estimates in a layout’s print kit.</li>
      <li><b>Part colours</b>: how roads, borders and other parts look on screen. The STLs stay the same.</li>
    </ul>
    <p>Changes are kept as soon as you make them, on this computer.</p>`,
  },
  {
    id: 'library',
    title: 'Library',
    note: 'Everything you saved: track packs, layouts, STL parts and buildings.',
    words: 'saved database backup restore shelf packs parts sqlite',
    tools: ['library'],
    related: ['packs', 'saving', 'home'],
    body: `<ul class="help-list">
      <li>The four shelves are <b>Track packs</b>, <b>Layouts</b>, <b>STL parts</b> and <b>Buildings</b>.</li>
      <li>Layouts, parts and buildings get here with <b>Save to Library</b>. The pieces of a pack are kept with the pack.</li>
      <li><b>Backup and restore…</b> saves the whole Library in one file, or brings one back.</li>
    </ul>
    <p class="help-tip"><b>Tip:</b> the Library lives on this computer only. Make a backup now and then, and before you move to another computer.</p>`,
  },
] satisfies HelpArticle[];
