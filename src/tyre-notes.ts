// What the Tyres page says about a mould: what to look out for, how much to
// mix, and the steps that go with the STL files.
import { castTyre, type TyreDesign } from './geometry/tyre-design.ts';
import { isSlick } from './geometry/tyre-tread.ts';
import { spares, type TyreLayout } from './geometry/tyre-mould.ts';

/** Whether the core slides out by itself: only one without a ridge does, and then the tyre can fold inwards. */
const coreFirst = (d: TyreDesign) => d.rim.kind === 'flat' && d.mould.middle === 'core';

export interface TyreNote {
  /** warn: change something. tell: good to know. */
  level: 'warn' | 'tell';
  text: string;
}
const n = (v: number, d = 1) => String(Number(v.toFixed(d)));

/** How much to mix, with a tenth and 2 ml for what stays in the cup. */
export function mixing(d: TyreDesign, L: TyreLayout) {
  const ml = L.all * 1.1 + 2, grams = ml * d.rubber.density, a = (grams * 100) / (100 + d.rubber.ratio);
  const silicone = L.silicone ? L.silicone * 1.05 + 5 : 0;
  return { ml, grams, a, b: grams - a, silicone };
}

/** The finest a groove or block may be before it is worth a word. */
export function tyreNotes(d: TyreDesign, L: TyreLayout, unfit: readonly string[] = []): TyreNote[] {
  const notes: TyreNote[] = [], warn = (text: string) => notes.push({ level: 'warn', text }), tell = (text: string) => notes.push({ level: 'tell', text });
  const m = d.mould, t = d.tread, printed = m.way === 'print', slick = isSlick(t), wall = (d.diameter - d.rim.diameter) / 2;
  if (unfit.length) warn((unfit.length === 1 ? unfit[0] + ' does' : unfit.slice(0, -1).join(', ') + ' and ' + unfit.at(-1) + ' do') + ' not fit your print plate. Make fewer tyres at once.');
  if (!slick) {
    const slope = Math.tan((t.slope * Math.PI) / 180), least = Math.min(...[...t.rings, ...t.cuts].map((g) => Math.max(0.2, g.width - 2 * (t.depth + m.truing) * slope)));
    if (printed && least < 2 * m.line - 0.01) warn('The narrowest groove is ' + n(least, 2) + ' mm at its floor. In the mould that is a rib of less than two printed lines (' + n(2 * m.line, 2) + ' mm): it may break off or not print. Make it wider, the slope smaller, or print with a finer nozzle.');
    if (!printed && least < m.line - 0.01) warn('The narrowest groove is ' + n(least, 2) + ' mm at its floor, narrower than a printed line. It may print closed. Make it wider or print with a finer nozzle.');
    if (L.smallest < Math.max(1, 2 * m.line)) warn('The smallest block of the tread is only ' + n(L.smallest) + ' mm wide. It can tear off in the mould. Take fewer blocks round the tyre, or narrower grooves.');
    else if (L.smallest < t.depth) warn('The smallest block is ' + n(L.smallest) + ' mm wide and ' + n(t.depth) + ' mm high. Blocks higher than they are wide fold over in a bend. Make the tread less deep.');
    if (wall - t.depth < 1) tell('Under the grooves is ' + n(wall - t.depth) + ' mm of rubber.');
  }
  if (printed) {
    const give = L.halves ? L.hooks.halves : L.hooks.straight;
    if (give > Math.min(2.2, (L.halves || coreFirst(d) ? 0.75 : 0.35) * wall)) warn('The tread holds on to the mould: the rubber has to give ' + n(give) + ' mm to come out. ' + (L.halves ? '' : 'Choose two halves, make ') + (L.halves ? 'Make ' : '') + 'the grooves less deep, or cast it in silicone.');
    else if (give > 0.25) tell((L.halves ? 'Next to the split' : 'On its way out') + ' the rubber has to give ' + n(give) + ' mm. ' + (coreFirst(d) ? 'Take the core out first; then the tyre can fold inwards, off the tread.' : L.halves ? 'Open the halves slowly and work it loose there first.' : 'Push slowly.'));
    if (L.halves && !L.screws.at.length) tell('This mould is too low for screws. Hold the halves together with rubber bands or a small clamp.');
    if (!slick) tell('Air stays behind in tread. Brush the first rubber into the pattern before you fill the mould.');
  } else if (d.rubber.kind === 'silicone') warn('Silicone sticks to silicone. Cast these tyres in urethane, or use a release spray made for silicone in silicone.');
  if (d.rim.kind !== 'flat' && d.rim.ridgeHeight > 1.6) tell('A ridge of ' + n(d.rim.ridgeHeight, 2) + ' mm is high: most are about 1.1 mm. Measure it over the ridge and beside it, and halve the difference.');
  if (d.rim.kind === 'air' && m.middle === 'core' && d.fill < 100) tell(d.fill < 1 ? 'Nothing fills the trough of this rim: a soft tyre sags into it, and its middle leaves the track.' : 'The rib fills ' + n(d.fill, 0) + ' % of the trough and does not stand on its floor. A soft tyre can still sag that far.');
  if (m.middle === 'core' && d.grip > 8) tell('An inside ' + n(d.grip) + ' % smaller is a hard fit, and the tyre gets thinner when it is stretched that far.');
  if (m.middle === 'core' && d.grip > 4 && d.rubber.hardness >= 60) tell('Rubber of ' + n(d.rubber.hardness, 0) + ' Shore stretches less easily. Try a grip of 2 or 3 %.');
  if (d.width - d.bulge - d.rim.width > 4) tell('The tyre is ' + n(d.width - d.bulge - d.rim.width) + ' mm wider than the rim. Its edges are not held and may fold.');
  return notes;
}

/** The steps that go with the STL files. */
export function tyreReadme(name: string, d: TyreDesign, L: TyreLayout, files: readonly { name: string; quantity: number; file: string }[], notes: readonly TyreNote[]) {
  const m = d.mould, printed = m.way === 'print', own = printed && m.middle === 'rim', mix = mixing(d, L), c = L.cast, slick = isSlick(d.tread), rubber = d.rubber.kind;
  const steps: string[] = [], step = (s: string) => steps.push(steps.length + 1 + '. ' + s);
  if (printed) {
    step('Print every part as it lies in its file, without supports. The ' + (L.halves ? 'halves need' : 'block needs') + ' the finest layers you have (0.12 mm or less), because the road face of the tyre is made there. The other parts can be printed coarser.');
    step(rubber === 'urethane'
      ? 'Urethane sticks to a bare print. Give every face that touches rubber a sealing coat (a clear acrylic lacquer or a print coating) and let it dry. Then spray it with a release agent made for urethane, and let that dry too.'
      : 'Wipe a very thin film of petroleum jelly or a release spray over every face that touches rubber. Was the mould printed in resin? Wash it and cure it fully first: silicone does not set against uncured resin.');
    if (L.halves) step(L.screws.at.length ? 'Put the halves together and screw them with ' + L.screws.at.length + ' screws M3 × ' + L.screws.length + ' and nuts. Snug is enough.' : 'Put the halves together and hold them with rubber bands or a small clamp.');
    step('Set the ' + (L.halves ? 'halves' : 'block') + ' in the tray.' + (own ? ' Put an axle of ' + n(d.rim.axle, 2) + ' mm through each hole and slide a clean, roughened rim over it.' : ' Push a core down into each hole until it stands on the floor.'));
    if (own) step('Put a cap on every rim. It keeps the rubber off its face.');
    if (m.cut > 0) step('Put the filling collar on top.');
  } else {
    step('Print the pouring box, ' + L.places.length + ' tyres and the cores without supports. Print the tyres with the finest layers you have; every line shows in the rubber. Printed in resin? Wash and cure them fully first.');
    step('Slide the printed tyres over the pins, down to the floor of the box.');
    step('Mix about ' + n(mix.silicone, 0) + ' ml of mould silicone and pour it in slowly from one corner, in a thin stream, until it is level with the edge of the box.');
    step('When it has set, bend the box away and take the silicone out. Take the printed tyres out of it. Each leaves its shape, and a hole below that holds the core straight.');
    step('Turn the mould with the openings up and push a core into each hole.');
  }
  step('Mix the ' + rubber + ': ' + n(mix.grams) + ' g in all, that is ' + n(mix.a) + ' g of part A and ' + n(mix.b) + ' g of part B (' + n(mix.ml) + ' ml). Use a scale that shows 0.1 g or better, and follow the bottle if it says otherwise. Stir slowly and scrape the sides, so no air gets in. A drop of black pigment is plenty.');
  if (printed && rubber === 'urethane') step('Urethane is thin and finds every gap. Press a little modelling clay or petroleum jelly along the seams on the outside.');
  if (!slick) step('Brush some rubber into the tread first. That drives out the air. A pressure pot is best of all, if you have one.');
  step('Pour in a thin stream on one side of the ' + (own ? 'rim' : 'core') + ' and let it rise round it. Fill it ' + (m.cut > 0 ? 'until it stands ' + n(m.cut) + ' mm above the tyre' : 'to the top') + '. Tap the mould and wait a few minutes for bubbles.');
  step('Let it set as long as the bottle says, at room temperature. Most urethane takes 16 hours before it comes out and some days to reach its hardness.');
  if (m.cut > 0 && printed) step('Take the collar off and slice the rubber flush with the top of the ' + (L.halves ? 'halves' : 'block') + ' with a sharp blade. The mould is your guide.');
  if (m.cut > 0 && !printed) step('Slice the rubber flush with the silicone with a sharp blade.');
  if (coreFirst(d)) step('Take the core out first: ' + (printed ? 'push it up through the hole under the tray.' : 'pull it by its handle.') + ' Then the tyre can fold inwards and comes ' + (L.halves ? 'loose when you open the halves.' : 'out of the mould.'));
  else if (!own) {
    step(printed ? (L.halves ? 'Take the tray off and open the halves. The tyre comes out on its core.' : 'Push the core up through the hole under the tray. The tyre comes along on it.') : 'Bend the silicone open and lift the core out, with the tyre on it.');
    step('Work the tyre off the core as you take one off a rim: lift one side over the ridge and go round. A drop of soapy water helps.');
  }
  else step('Take off the caps' + (L.halves ? ', open the halves' : '') + ' and push the rims out on their axles.');
  step('Put the tyre on ' + (m.hub ? 'the sanding hub, in a drill at low speed,' : 'its rim') + ' and sand it round with fine paper (240, then 400) until it measures ' + n(d.diameter) + ' mm.' + (slick ? '' : ' Take off no more than ' + n(m.truing) + ' mm: the tread is made that much deeper.') + (rubber === 'silicone' ? ' Silicone sands badly: take off as little as you can.' : ''));
  const three = spares(d).length ? '\n\nTOO LOOSE OR TOO TIGHT?\nThe inside is made ' + n(d.grip) + ' % smaller than the rim. The kit has two spare cores, for ' + spares(d).map((g) => n(g)).join(' % and ') + ' %. Cast one tyre with each and keep the grip that holds.' : '';
  return [
    'SLOTFORGE FOUNDRY TYRE MOULD',
    name,
    '',
    'NOT YET CAST BY US. This mould comes from calculation and from what other builders report. Cast one tyre before you make a set.',
    '',
    'THE TYRE',
    'On the rim: ' + n(d.diameter) + ' mm across and ' + n(d.width) + ' mm wide, on a rim of ' + n(d.rim.diameter) + ' × ' + n(d.rim.width) + ' mm, ' + (d.rim.kind === 'flat' ? 'flat.' : 'with a ridge of ' + n(d.rim.ridgeWidth) + ' × ' + n(d.rim.ridgeHeight, 2) + ' mm ' + (d.rim.kind === 'edges' ? 'at both edges.' : d.rim.kind === 'ridge' ? 'round it.' : 'round it and a trough in that of ' + n(d.rim.airWidth) + ' × ' + n(d.rim.airDepth) + ' mm. A rib in the tyre fills ' + n(d.fill, 0) + ' % of the trough.')),
    'As it comes out of the mould: ' + n(2 * c.outside, 2) + ' mm across and ' + insideLine(d) + '.' + (c.stretch > 0.05 ? ' Stretched over the rim its wall gets a little thinner; that is allowed for, and so is ' + n(m.truing) + ' mm to sand off all round.' : ''),
    slick ? 'A slick.' : 'Tread ' + n(d.tread.depth) + ' mm deep, ' + d.tread.repeats + ' blocks round. ' + Math.round(L.touching * 100) + ' % of it touches the road.',
    '',
    'PARTS TO PRINT',
    ...files.map((f) => f.quantity + ' × ' + f.name + ' (' + f.file + ')'),
    '',
    'STEPS',
    ...steps,
    three ? three.trim() + '\n' : '',
    ...(notes.length ? ['LOOK OUT FOR', ...notes.map((x) => '- ' + x.text), ''] : []),
    'SAFETY',
    'Wear gloves (not latex: silicone does not set against it) and glasses, and work with a window open. Wear a dust mask when you sand. Read the safety sheet of your rubber. Keep children and pets away from it.',
    '',
  ].join('\n');
}
/** The inside of the cast tyre in words. */
export function insideLine(d: TyreDesign) {
  const c = castTyre(d), low = d.rim.kind === 'edges' ? Math.min(...c.inside.map((q) => q[0])) : c.bore, rib = d.rim.kind === 'air' && d.fill > 0;
  return n(2 * low, 2) + ' mm inside' + (d.rim.kind === 'flat' ? '' : d.rim.kind !== 'edges' ? ', with a channel of ' + n(2 * c.channel, 2) + ' mm for the ridge' + (rib ? ' and a rib in it' : '') : ', and ' + n(2 * c.channel, 2) + ' mm at both edges');
}
