// Help: the Tyres page.
import type { HelpArticle } from './start.ts';
export default [
  {
    id: 'tyres',
    title: 'Tyres',
    note: 'Design a slot car tyre and print the mould to cast it in.',
    words: 'tyre tire mould mold cast casting urethane silicone rubber slick rim hub grip diameter ridge rib channel inside flange',
    tools: ['tyres'],
    related: ['tyre-tread', 'tyre-casting', 'library'],
    body: `<ol class="help-howto">
      <li>Choose a tyre under <b>Ready-made tyres</b> that comes near yours.</li>
      <li>Under <b>Tyre</b>, set the diameter and width as you measure them on the car, with the tyre on its rim.</li>
      <li>Under <b>Rim</b>, take the shape that looks like your rim, then set its sizes. Most rims have a raised ridge round the middle. The tyre gets a channel inside that drops over it. <b>Cut open</b> shows how it sits.</li>
      <li>Under <b>Mould</b>, choose how many you make at once and how you make them. <b>Apart</b> shows how the parts go together.</li>
      <li><b>Export mould</b> gives the STL files, one 3MF with everything on plates, and the steps for this mould in README.txt.</li>
    </ol>
    <p>Measure a rim over the ridge and beside it: half the difference is the height of the ridge. Do not go by the name of a rim; shops round it off.</p>
    <p>An <b>Air rim</b> has two rings with a trough between them. An ordinary tyre sags into it. Set the trough under <b>Its trough</b>: the tyre then gets a rib inside that fills it and holds the middle up.</p>
    <p>The wall of a tyre gets thinner when it is stretched over its rim. Foundry works out the size to cast, so it comes to your size on the rim. The line under the picture shows it.</p>
    <p class="help-tip"><b>Tip:</b> nobody can say beforehand how tight a tyre has to sit: it depends on the rubber. Leave the two spare cores on, cast one tyre with each, and keep the one that holds.</p>`,
  },
  {
    id: 'tyre-tread',
    title: 'Tread for tyres',
    note: 'Take a ready-made tread, or draw your own.',
    words: 'tread thread pattern groove block rally gravel mud snow chevron ribbed slick draw builder',
    related: ['tyres', 'tyre-casting'],
    body: `<p>On a smooth track a slick grips best: every groove takes rubber off the road. Tread is for the look, for a rally car that may slide a little, and for off-road track.</p>
    <ol class="help-howto">
      <li>Choose a tread under <b>Tread</b>, or <b>Draw your own</b>. You see the tyre rolled out flat, with one block of the pattern outlined.</li>
      <li><b>Draw a groove</b>: click for each point, and double-click to finish. Start or end past the edge to let it run out of the side.</li>
      <li><b>Add one all round</b> puts in a groove that runs round the whole tyre.</li>
      <li>With <b>Choose and move</b>, drag a groove or one of its points. Set its width at the right.</li>
    </ol>
    <ul class="help-list">
      <li><b>Left and right</b> mirrors what you draw, or shifts the mirror image half a block.</li>
      <li><b>Blocks round the tyre</b> sets how often the pattern comes back.</li>
      <li>Below left Foundry says when a groove is too fine to print, a block too small, or the tread too deep to come out of the mould.</li>
    </ul>
    <p class="help-tip"><b>Tip:</b> do not copy a real tyre to scale. A groove of 8 mm is only 0.25 mm at 1:32, finer than a printer can make. Draw it coarser.</p>`,
  },
  {
    id: 'tyre-casting',
    title: 'Casting the tyres',
    note: 'From the printed parts to a tyre on the rim.',
    words: 'cast pour mix urethane silicone release sealing coat bubbles pressure pot sand true core tray collar shore hardness',
    related: ['tyres', 'tyre-tread'],
    body: `<p>Nobody has cast these moulds yet. They come from calculation and from what other builders report, so make one tyre before a set.</p>
    <ul class="help-list">
      <li><b>Urethane</b> of about 40 Shore is what most builders use. It sticks to a bare print: give the mould a sealing coat, and then a release spray made for urethane.</li>
      <li><b>Silicone</b> comes out of a print easily, but it picks up dust and is hard to sand. In a mould printed in resin it only sets when the resin is fully cured.</li>
      <li><b>Your own rim</b> in the middle casts the rubber onto the rim, where it stays.</li>
      <li>Under <b>Cast in</b>, choose silicone to print the tyre itself and make a mould round it. It takes one step more, but it bends off any tread.</li>
    </ul>
    <ol class="help-howto">
      <li>Put the block in its tray, a core in every hole and the collar on top.</li>
      <li>Mix what it says under <b>To mix</b>. Pour a thin stream on one side of each core.</li>
      <li>Let it set, take the collar off and slice the rubber flush with the block.</li>
      <li>Open the halves, or push the core up from below. The tyre comes out on its core. Work it off over the ridge, as you take a tyre off a rim.</li>
      <li>Sand it round on the sanding hub, in a drill at low speed.</li>
    </ol>
    <p>Air in the tread is the hardest part. Brush some rubber into the pattern before you fill the mould. Builders with a pressure pot get the best tread.</p>
    <p class="help-tip"><b>Tip:</b> wear gloves, but not latex: silicone does not set against it. Open a window, and wear a dust mask when you sand.</p>`,
  },
] satisfies HelpArticle[];
