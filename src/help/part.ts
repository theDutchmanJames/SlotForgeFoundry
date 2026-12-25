// Help: STL Edit, tools for the whole part.
import type { HelpArticle } from './start.ts';
export default [
  {
    id: 'transform',
    title: 'Move, turn and size',
    note: 'Put a part somewhere else, turn it, or make all of it larger or smaller.',
    words: 'move rotate scale size mirror position percent dimension',
    tools: ['editor/transform'],
    related: ['reshape', 'stretch', 'align'],
    body: `<ul class="help-list">
      <li>Drag the part, or one of its arrows to move along one line only.</li>
      <li><b>Size</b>: choose width, length or height and type what it should be. The other two follow.</li>
      <li><b>Turn round</b> has buttons for a quarter turn.</li>
      <li>To make a left-hand part from a right-hand one, use <b>Mirror</b> under <b>Copies</b>.</li>
    </ul>
    <p>To make a part longer but keep its holes and walls as they are, use <b>Stretch</b>.</p>`,
  },
  {
    id: 'trim-top',
    title: 'Take off the top',
    note: 'Saw the top off a part at the height you want.',
    words: 'cut off top trim shorten height lower',
    tools: ['editor/trim-top'],
    related: ['split', 'trim-face', 'push-pull'],
    body: `<ul class="help-list">
      <li>Type how much comes off, or how high the part should be afterwards.</li>
      <li>The cut goes through the whole part. To lower one face only, use <b>Push / pull</b>.</li>
      <li>For a cut at an angle, click a face that lies at that angle and choose <b>Trim</b>.</li>
    </ul>`,
  },
  {
    id: 'split',
    title: 'Split in two',
    note: 'Cut a part in two and give both new ends the joints the old ends had.',
    words: 'split divide pieces plane radial angle track rebuild ends connector',
    tools: ['editor/split'],
    related: ['trim-top', 'combine'],
    body: `<ul class="help-list">
      <li>A straight cut goes across the part. A curved piece can be cut along its radius.</li>
      <li>Copying the ends puts the old end details onto the new ends, so one long track STL becomes two that clip together.</li>
      <li>The copied length must be long enough to hold the whole connector.</li>
    </ul>
    <p class="help-tip"><b>Tip:</b> turn the copying off for a plain flat cut, to glue.</p>`,
  },
  {
    id: 'stretch',
    title: 'Stretch',
    note: 'Make the middle of a part longer or shorter and leave its ends as they are.',
    words: 'lengthen shorten section planes wheelbase',
    tools: ['editor/stretch-section'],
    related: ['transform', 'split'],
    body: `<ol class="help-howto">
      <li>Place two planes round the bit that may stretch, clear of holes and details.</li>
      <li>Choose which end stays where it is.</li>
      <li>Type the change in length. Less than zero makes it shorter.</li>
    </ol>
    <p class="help-tip"><b>Tip:</b> click a flat face first to stretch square to it.</p>`,
  },
  {
    id: 'pattern',
    title: 'Repeat a step',
    note: 'Make a hole or shape once, then repeat it on the same part.',
    words: 'pattern copy array mirror circular linear row',
    tools: ['editor/feature-pattern'],
    related: ['copies', 'hole', 'add-shape'],
    body: `<ol class="help-howto">
      <li>Make the first hole or shape and apply it.</li>
      <li>Choose it here, then mirror it, repeat it in a row, or repeat it round an axis.</li>
      <li><b>How many, with the first</b> counts the first one too.</li>
    </ol>`,
  },
  {
    id: 'copies',
    title: 'Copies of a part',
    note: 'Make a second part, its mirror image, a row of them or a ring of them.',
    words: 'copy duplicate mirror row circle ring left right hand array',
    tools: ['editor/copies'],
    related: ['pattern', 'parts', 'combine'],
    body: `<ul class="help-list">
      <li><b>Copy</b> puts a second one beside the part.</li>
      <li><b>Mirror</b> makes a left-hand part from a right-hand one. You can keep the first one too, or not.</li>
      <li><b>In a row</b> and <b>In a circle</b> make several. The number counts the one you have.</li>
    </ul>
    <p>Each copy is a part of its own. To make them one, use <b>Join parts</b>.</p>`,
  },
  {
    id: 'reshape',
    title: 'Round all edges, bigger or smaller',
    note: 'Round every edge of a part at once, or make it a hair smaller so it fits.',
    words: 'round edges fillet offset clearance tolerance grow shrink fit all',
    tools: ['editor/reshape'],
    related: ['edge-finish', 'transform', 'print-sizes'],
    body: `<ul class="help-list">
      <li><b>Round all edges</b> takes the sharp edges off, fills the <b>Inside corners</b>, or does both.</li>
      <li><b>Bigger or smaller all round</b> moves every face out (+) or in (−). At −0.15 mm a peg slides into its hole.</li>
    </ul>
    <p>To round one edge only, click it and choose <b>Round or chamfer</b>.</p>`,
  },
  {
    id: 'mould',
    title: 'Make a mould',
    note: 'Turns a part into a block in two halves with its shape inside, to cast copies in.',
    words: 'mold cast resin silicone plaster wax pour keys halves tyre',
    tools: ['editor/mould'],
    related: ['parts', 'inside'],
    body: `<ol class="help-howto">
      <li>Make a <b>Copy</b> first if you want to keep the part: it becomes the mould itself.</li>
      <li>Leave <b>Halves meet at</b> as it is to divide it where the part is widest.</li>
      <li><b>Pour hole</b> runs from the highest point out through the top. Keys make the halves fit one way only.</li>
    </ol>
    <p class="help-tip"><b>Tip:</b> a hard casting will not come out past an undercut. Look at the inside with <b>Look inside</b> before you print.</p>`,
  },
  {
    id: 'parts',
    title: 'Parts: add, copy and take apart',
    note: 'A design can hold several parts. Add another STL, copy one, or pull one apart.',
    words: 'add model duplicate copy second part separate shells loose bodies visible hide',
    related: ['add-part', 'copies', 'align', 'combine'],
    body: `<ul class="help-list">
      <li><b>Add a part</b> brings in a shape, a drawing or another STL.</li>
      <li><b>Copies</b> makes a second one to change or keep.</li>
      <li><b>Split loose pieces</b>, under <b>Repair</b>, makes a part of each piece that does not touch the rest.</li>
      <li>Click a part in the list to work on it. The eye hides it.</li>
    </ul>`,
  },
  {
    id: 'align',
    title: 'Line up parts',
    note: 'Put one part neatly on, in or against another.',
    words: 'align centre snap faces together stack mate gap',
    tools: ['editor/align-parts'],
    related: ['combine', 'transform', 'parts'],
    body: `<ol class="help-howto">
      <li>Choose two parts in the list: click one, then Shift-click the other.</li>
      <li>Centre one on top of the other, match their middles, or snap two flat faces together.</li>
      <li>Set the <b>Gap</b>. Less than zero lets them overlap, which helps when you join them.</li>
    </ol>`,
  },
  {
    id: 'combine',
    title: 'Combine parts',
    note: 'Join parts into one, cut one out of another, or keep only where they overlap.',
    words: 'boolean union join subtract difference intersect merge',
    tools: ['editor/combine-parts'],
    related: ['align', 'parts', 'split'],
    body: `<ul class="help-list">
      <li>Choose <b>Join parts</b> and tick the parts in the list.</li>
      <li>To join them, let them overlap a little.</li>
      <li>To cut, choose the part that stays as the target. The others are the cutters.</li>
    </ul>`,
  },
] satisfies HelpArticle[];
