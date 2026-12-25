// Help: STL Edit, mending models.
import type { HelpArticle } from './start.ts';
export default [
  {
    id: 'inspect',
    title: 'Check and repair an STL',
    note: 'Finds holes and other faults in an STL and makes it one closed solid that prints.',
    words: 'repair broken manifold holes rebuild thicken scan gaps watertight fix',
    tools: ['repair'],
    related: ['brush', 'simplify', 'print-sizes'],
    body: `<ol class="help-howto">
      <li>A damaged STL opens here by itself. You can also choose <b>Repair</b> above the model, then <b>Check and repair</b>.</li>
      <li>Click an outlined opening to see a patch over it.</li>
      <li>Too much broken? Use <b>Make it again as one solid</b>. It is made again as one closed solid.</li>
      <li>Choose <b>Open as new model</b>.</li>
    </ol>
    <ul class="help-list">
      <li><b>Close gaps up to</b> closes cracks and slots narrower than that.</li>
      <li>A model that is only a skin, such as a scanned panel, has no inside to fill. Thicken gives it a wall.</li>
    </ul>
    <p>Rebuilding and thickening need the desktop app.</p>`,
  },
  {
    id: 'brush',
    title: 'Smooth or patch',
    note: 'Paint over a rough or ugly spot, then smooth it, round it or patch it over.',
    words: 'brush lasso smooth patch sculpt scan bumps round edges',
    tools: ['brush'],
    related: ['inspect', 'remove-feature', 'simplify'],
    body: `<ol class="help-howto">
      <li>Paint the spot, or draw round it. You can grow or shrink what is chosen.</li>
      <li>Choose <b>Smooth</b>, <b>Round edges</b> or <b>Remove and patch</b>.</li>
      <li>Compare before and after side by side, then apply it.</li>
    </ol>
    <p class="help-tip"><b>Tip:</b> <b>Protect sharp edges</b> keeps creases while you smooth round them.</p>`,
  },
  {
    id: 'simplify',
    title: 'Fewer triangles',
    note: 'Makes a heavy model lighter, so the tools and your slicer work faster.',
    words: 'simplify decimate reduce mesh triangles remesh even scan slow',
    tools: ['editor/simplify'],
    related: ['inspect', 'brush'],
    body: `<ul class="help-list">
      <li><b>May move at most</b> is how far the surface may move. A few hundredths of a millimetre is less than a print shows.</li>
      <li><b>Even triangles</b> makes the part again of triangles of one size, for scans that other tools struggle with. It needs the desktop app.</li>
      <li>Compare the number of triangles before and after.</li>
    </ul>`,
  },
  {
    id: 'print-sizes',
    title: 'Sizes that print well',
    note: 'Rules of thumb for walls, gaps, holes and slopes on a filament printer with a 0.4 mm nozzle.',
    words: 'design rules tolerance clearance minimum wall gap overhang nozzle layer fdm',
    related: ['inside', 'fit-samples', 'reshape', 'hollow'],
    body: `<ul class="help-list">
      <li>Walls: at least 0.8 mm, which is two lines of plastic. Thicker for anything you handle.</li>
      <li>Parts that slide into each other: start with 0.15 to 0.3 mm of room on each side.</li>
      <li>Holes often come out a little small: add about 0.2 to 0.4 mm.</li>
      <li>Slopes usually print without supports up to about 45° from upright.</li>
    </ul>
    <p>Printers differ. A small test print is worth more than any rule.</p>`,
  },
] satisfies HelpArticle[];
