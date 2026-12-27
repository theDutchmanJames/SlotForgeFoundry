// The user's own SVG on a sign: what is read of it, what is refused and why.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { nearestPaint, readSignPicture, repaint, svgColour, SVG_MOST } from '../src/drawings/sign-picture.ts';
import { PICTURE, checkPicture, pictureColours, readPicture } from '../src/geometry/signs-picture.ts';
import { buildGarage, validateBuilding, type KitPart } from '../src/geometry/building.ts';
import { SCALES, atScale, sound } from './industry-checks.ts';

const wasm = await Module();
wasm.setup();
const svg = (inner: string, more = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" ${more}>${inner}</svg>`;
const SHIELD = svg('<path fill="#c01818" d="M10 10 H90 V60 L50 95 L10 60 Z"/><path style="fill:white" d="M20 20 H80 V55 L50 82 L20 55 Z"/><circle cx="50" cy="45" r="16" fill="rgb(20,60,140)"/><path fill="#101010" d="M42 40 H58 V50 H42 Z"/>');
const BASE = { width: 150, depth: 110, height: 80, door: 'none', roof: 'flat', overhangFront: 0, overhangBack: 0, overhangLeft: 0, overhangRight: 0 };

test('a drawing in four colours is read, kept as text and printed at every scale', () => {
  const p = readSignPicture(SHIELD);
  assert.equal(p.colours.length, 4);
  assert.equal(readPicture(p.picture).shapes.length, 4);
  // The top of the drawing is the top of the sign.
  const ys = readPicture(p.picture).shapes[0].loops[0].map((q) => q[1]), wide = readPicture(p.picture).shapes[0].loops[0].filter((q) => q[1] === Math.max(...ys));
  assert.equal(wide.length, 2);
  for (const shape of ['rect', 'round', 'oval', 'diamond', 'banner']) for (const s of SCALES) sound(atScale({ ...BASE, extras: ['front', 'back'].map((wall) => ({ type: 'picturesign', wall, at: 75, foot: 14, width: 64, height: 60, shape, picture: p.picture })) }, s), shape + ' 1:' + s, /^extra-/);
  for (const s of SCALES) sound(atScale({ ...BASE, height: 60, extras: [{ type: 'framesign', x: 75, y: 55, width: 110, height: 40, text: 'WELCOME', picture: p.picture }] }, s), 'roof 1:' + s, /^extra-/);
  // Opened again without the file it is the same building.
  const b = validateBuilding({ ...BASE, extras: [{ type: 'picturesign', wall: 'front', at: 75, foot: 14, width: 60, height: 60, picture: p.picture }] } as never);
  assert.deepEqual(validateBuilding(JSON.parse(JSON.stringify(b))), b);
  assert.equal(((b as unknown as { extras: object[] }).extras[0] as unknown as { picture: string }).picture, p.picture);
});
test('the fill rule of the drawing holds: a hole stays open, what is filled twice stays filled', () => {
  const area = (picture: string) => {
    const parts = buildGarage(wasm, validateBuilding({ ...BASE, extras: [{ type: 'picturesign', wall: 'front', at: 75, foot: 14, width: 60, height: 60, rim: 'none', text: '', board: 'white', picture }] } as never), { width: 200, depth: 200, margin: 5 }) as KitPart[], v = parts.find((p) => /-sign$/.test(p.id))!.solid.volume();
    parts.forEach((p) => p.solid.delete());
    return v;
  };
  const same = 'M0 0H100V100H0ZM30 30H70V70H30Z', turned = 'M0 0H100V100H0ZM30 30V70H70V30Z', shape = (d: string, rule = '') => readSignPicture(svg(`<path fill="red" ${rule} d="${d}"/>`)).picture;
  const full = area(shape(same)), holed = area(shape(turned)), odd = area(shape(same, 'fill-rule="evenodd"'));
  assert.ok(full > holed * 1.02);
  assert.ok(Math.abs(odd - holed) < 0.5);
});
test('what a drawing may not have is refused, with what to do', () => {
  const no = (text: string, why: RegExp) => assert.throws(() => readSignPicture(text), why);
  const box = '<rect width="50" height="50" fill="red"/>';
  no(svg(box + '<script>alert(1)</script>'), /script/);
  no(svg('<rect width="50" height="50" onload="x()"/>'), /script/);
  no(svg(box + '<foreignObject><p/></foreignObject>'), /web page/);
  no(svg(box + '<image href="data:image/png;base64,AAAA"/>'), /photo/);
  no(svg(box + '<use href="http://example.com/a.svg#b"/>'), /outside/);
  no(svg('<style>@import "x.css";</style>' + box), /outside/);
  no(svg('<rect width="50" height="50" fill="url(http://example.com/a#b)"/>'), /outside/);
  no(svg('<defs><linearGradient id="g"/></defs><rect width="50" height="50" fill="url(#g)"/>'), /fades/);
  no('<!DOCTYPE svg [<!ENTITY a "b">]>' + svg(box), /plain SVG/);
  no(svg('<text x="10" y="40">HELLO</text>'), /outlines/);
  no(svg('<path fill="none" stroke="black" d="M0 0L50 50"/>'), /lines only/);
  no(svg(''), /no filled shapes/);
  no(svg('<rect width="50" height="50" fill="bluish"/>'), /does not know/);
  no(svg('<rect width="100" height="0.5"/>'), /thin line/);
  no(' '.repeat(SVG_MOST + 1), /too large/);
  no(svg('<rect width="3" height="3"/>'.repeat(PICTURE.shapes + 1)), /at most/);
  no('nonsense', /./);
});
test('more colours than there are become the nearest, and a very detailed line is made simpler', () => {
  const many = readSignPicture(svg(['red', 'white', 'blue', 'black', 'yellow', 'green', 'orange'].map((c, i) => `<rect x="${i * 14}" width="12" height="${90 - i * 8}" fill="${c}"/>`).join('')));
  assert.equal(pictureColours(many.picture).length, PICTURE.colours);
  assert.match(many.notes.join(), /more colours/);
  const wave = 'M' + Array.from({ length: 20000 }, (_, i) => { const g = (i * Math.PI) / 10000; return (50 + 40 * Math.cos(g) + 3 * Math.cos(g * 40)).toFixed(3) + ' ' + (50 + 40 * Math.sin(g) + 3 * Math.sin(g * 40)).toFixed(3); }).join('L') + 'Z';
  const p = readSignPicture(svg(`<path d="${wave}"/>`));
  assert.ok(readPicture(p.picture).shapes[0].loops[0].length <= PICTURE.points);
  assert.match(readSignPicture(svg('<path fill="red" stroke="black" d="M0 0H50V50Z"/>')).notes.join(), /Lines are left out/);
});
test('colours as a drawing writes them, and a paint changed for another', () => {
  assert.deepEqual(['#f00', '#ff0000', 'RED', 'rgb(255, 0, 0)', 'rgb(100% 0% 0%)', '#ff0000ff'].map(svgColour), Array(6).fill(0xff0000));
  assert.deepEqual(['transparent', '#ff000000', 'rgba(1,2,3,0)'].map(svgColour), [null, null, null]);
  assert.equal(nearestPaint(0xffffff), 'white');
  assert.equal(nearestPaint(0x000000), 'black');
  const p = readSignPicture(svg('<rect width="50" height="50" fill="white"/><rect width="20" height="20" fill="black"/>')).picture;
  assert.deepEqual(pictureColours(repaint(p, 'black', 'yellow')).sort(), ['white', 'yellow']);
});
test('a picture in a building file is checked like the file it came from', () => {
  for (const bad of ['x', '10 10|white:0,0 5,5', '10 10|nopaint:0,0 5,0 5,5', '10 10|white:0,0 9999,0 5,5', '100 100|white:' + 'a'.repeat(PICTURE.length), '100 100|__proto__:0,0 50,0 50,50'])
    assert.throws(() => checkPicture(bad, 'Picture sign'), bad.slice(0, 40));
});
test('a file made to keep the app busy is answered at once', () => {
  const at = Date.now();
  for (const text of [svg(`<rect width="5" height="5" style="fill:url(${' '.repeat(400000)}"/>`), svg(`<rect width="5" height="5" fill="red${' '.repeat(400000)}x"/>`), svg(`<a href${' '.repeat(400000)}/>`), svg('<g>'.repeat(5000) + '</g>'.repeat(5000)), 'M'.repeat(1000000)]) try { readSignPicture(text); } catch (e) { assert.ok((e as Error).message.length < 400); }
  assert.ok(Date.now() - at < 20000, 'in ' + (Date.now() - at) + ' ms');
});
