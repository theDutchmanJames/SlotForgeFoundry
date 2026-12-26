// A works yard: factory chimneys, silos, storage tanks, water towers, a cooling tower, gasholders, and
// brick works with a chimney of their own.
type Opening = Record<string, unknown>;
const FLAT = { overhangFront: 0, overhangBack: 0, overhangLeft: 0, overhangRight: 0 };
/** Steel windows with small panes under a brick arch or a lintel. */
const pane = (wall: string, at: number, width: number, height: number, sill: number, across = 3, up = 4): Opening => ({ wall, type: 'window', at, width, height, sill, frame: false, across, up, sash: 'industrial', ledge: true, lintel: true });

export const INDUSTRY_PRESETS = [
  {
    id: 'mill-chimney', name: 'Mill with a chimney', note: 'A brick mill of two storeys with rows of steel windows and wide plank doors; at its side a tall round chimney with iron bands and a ladder, lettered down its front',
    building: {
      width: 226, depth: 136, height: 78, baseHeight: 6, door: 'none', wallTexture: 'brick', plinth: 5, bands: true, roof: 'gable', pitch: 28, roofTexture: 'slates', gutters: true,
      openings: [{ wall: 'front', type: 'door', at: 113, width: 56, height: 62, leaf: 'planks', frame: false, lintel: true }, ...[26, 60, 166, 200].map((at) => pane('front', at, 24, 40, 26)), ...[34, 102].map((at) => pane('left', at, 26, 40, 26)), pane('right', 25, 22, 40, 26), pane('right', 111, 22, 40, 26), ...[30, 76, 150, 196].map((at) => pane('back', at, 26, 40, 26))],
      upper: [{ height: 62, wallTexture: 'brick', openings: [...[26, 60, 94, 132, 166, 200].map((at) => pane('front', at, 24, 36, 14)), ...[34, 102].map((at) => pane('left', at, 26, 36, 14)), pane('right', 25, 22, 36, 14), pane('right', 111, 22, 36, 14), ...[30, 76, 150, 196].map((at) => pane('back', at, 26, 36, 14))] }],
      extras: [{ type: 'factorychimney', wall: 'right', at: 68, height: 340, foot: 46, mouth: 26, plinthHeight: 44, crown: 'arcade', bands: '6', text: 'MILL' }],
    },
  },
  {
    id: 'boiler-house', name: 'Boiler house', note: 'A low brick boiler house with tall steel windows, a roller door and vents on its flat roof; an eight-sided chimney on steps beside it, an iron ladder in a cage up it',
    building: {
      width: 176, depth: 128, height: 88, baseHeight: 6, door: 'roller', doorWidth: 78, doorHeight: 62, wallTexture: 'oldbrick', wear: 25, plinth: 5, roof: 'flat', felt: true, cornice: 5, corniceStyle: 'moulded', ...FLAT,
      openings: [...[32, 64, 96].map((at) => pane('left', at, 22, 56, 20, 3, 5)), pane('right', 104, 22, 56, 20, 3, 5), ...[34, 88, 142].map((at) => pane('back', at, 34, 56, 20, 4, 5))],
      extras: [{ type: 'factorychimney', wall: 'right', at: 46, shape: 'eight', height: 260, foot: 42, mouth: 27, plinth: 'steps', crown: 'corbel', bands: '6', ladder: 'cage' }, { type: 'unit', kind: 'pipes', x: 50, y: 70 }, { type: 'unit', kind: 'fan', x: 120, y: 74 }],
    },
  },
  { id: 'factory-chimney', name: 'Factory chimney', note: 'A tall round chimney of brick on a square block with an iron door, bands bolted round it, a stepped crown and a caged ladder', building: { kind: 'factorychimney', height: 330, foot: 50, mouth: 28, plinthHeight: 42, bands: 7 } },
  { id: 'factory-chimney-square', name: 'Square chimney', note: 'An older square chimney: a panelled block, a row of arches round its top, letters down the front', building: { kind: 'factorychimney', shape: 'square', height: 250, foot: 44, mouth: 28, plinth: 'panels', plinthHeight: 44, crown: 'arcade', bands: 4, ladder: 'none', text: 'WORKS' } },
  { id: 'factory-chimney-tall', name: 'Power station chimney', note: 'A smooth concrete chimney almost half a metre high, a flared top with warning stripes and a caged ladder all the way up', building: { kind: 'factorychimney', height: 470, foot: 66, mouth: 40, plinth: 'steps', crown: 'flare', bands: 8, walls: 'plain', paint: 'stripes' } },
  { id: 'factory-chimney-ruin', name: 'Broken chimney', note: 'What is left of an old eight-sided chimney: its top fallen, its bricks worn, two bands still round it', building: { kind: 'factorychimney', shape: 'eight', height: 150, foot: 50, mouth: 36, plinthHeight: 34, crown: 'broken', bands: 3, ladder: 'none', walls: 'oldbrick', wear: 60 } },
  { id: 'silos', name: 'Row of silos', note: 'Three steel silos with hoops on braced legs, a hopper under each with room for a truck, a railed walkway over their roofs and a caged ladder', building: { kind: 'silos' } },
  { id: 'silos-farm', name: 'Grain silos', note: 'Two tall silos of ribbed metal with domed roofs, standing on the ground, a walkway from one to the other', building: { kind: 'silos', count: 2, width: 66, height: 165, gap: 16, base: 'flat', roof: 'dome', bands: 6, walls: 'boxprofile', text: '' } },
  { id: 'storage-tank', name: 'Storage tank', note: 'A tank of steel plates in a low wall, a stair winding round it up to the railed roof, a valve at its foot', building: { kind: 'storagetank' } },
  { id: 'tank-farm', name: 'Tank farm', note: 'Three numbered tanks in a row with bridges from roof to roof and one long steel stair up to them, all inside a low wall', building: { kind: 'storagetank', count: 3, width: 70, height: 84, gap: 26, stair: 'straight', railing: 'bars', roof: 'dome', text: '1, 2, 3' } },
  { id: 'tanks-lying', name: 'Fuel tanks on saddles', note: 'Two long tanks with domed ends lying on saddles, a walkway and a manhole on each and a ladder up to the first', building: { kind: 'storagetank', shape: 'lying', count: 2, width: 58, height: 190, gap: 20, bands: 5, stair: 'plain', text: 'FUEL' } },
  { id: 'water-tower', name: 'Water tower', note: 'A round tank with a pointed roof on four crossed lattice legs, a bowl under it with its pipe, a railed walkway and a caged ladder', building: { kind: 'watertower', text: 'WORKS' } },
  { id: 'water-tower-old', name: 'Old wooden water tower', note: 'A tank of planks with iron hoops on short legs, weathered and rusty, a cone roof and a plain ladder', building: { kind: 'watertower', height: 96, width: 66, tank: 54, legsWider: 20, frames: 'zigzag', bottom: 'none', bands: 6, railing: 'none', ladder: 'plain', walls: 'boards', wear: 55 } },
  { id: 'cooling-tower', name: 'Cooling tower', note: 'The great round tower of a power station: a ribbed concrete shell that narrows to a waist, on a ring of crossed legs over a basin', building: { kind: 'coolingtower' } },
  { id: 'gasholder', name: 'Gasholder', note: 'Twelve iron columns with lattice girders between them, and a drum of riveted plates that has risen a little over half way', building: { kind: 'gasholder' } },
  { id: 'gasholder-old', name: 'Old gasholder', note: 'A tall narrow gasholder, its drum down and rust all over: eight columns with crossed ties between three rows of girders', building: { kind: 'gasholder', width: 116, height: 176, columns: 8, frames: 'cross', lifts: 3, risen: 12, wear: 65 } },
];
/** Walls, trim, roof and doors; the steel keeps its own colours. */
export const INDUSTRY_COLOURS: Record<string, [number, number, number, number]> = {
  'mill-chimney': [0x9a4f3b, 0xd9cfb8, 0x4b5058, 0x2f4d46], 'boiler-house': [0x8f5140, 0xcfc4ae, 0x4b5058, 0x35414a],
  'factory-chimney': [0x9a4f3b, 0xd3c4a6, 0x4b5058, 0x35414a], 'factory-chimney-square': [0xa65f45, 0xd9cfb8, 0x4b5058, 0x35414a], 'factory-chimney-tall': [0xc4c1b7, 0xb8352c, 0x4b5058, 0x5a5f66], 'factory-chimney-ruin': [0x8c4b3a, 0xb7a68c, 0x4b5058, 0x4a3a32],
  silos: [0xd4d6d2, 0x2f5868, 0x8a9298, 0x9aa1a6], 'silos-farm': [0xb8c0c0, 0x4d6b4f, 0x7f8a8c, 0x8c9698],
  'storage-tank': [0xe6e4dc, 0x2f5868, 0xb9bdbd, 0x7a838a], 'tank-farm': [0xdcdfdc, 0xa8472f, 0xb4b9b9, 0x7a838a], 'tanks-lying': [0xe2ded0, 0xefe9d6, 0xb4b9b9, 0x8f3a2c],
  'water-tower': [0xcfd6d4, 0x2f4f6b, 0x6d7f86, 0x8a9499], 'water-tower-old': [0x8f6a45, 0xd9cfb8, 0x5c5148, 0x4f4a46],
  'cooling-tower': [0xcbc8be, 0xb4b1a7, 0x8a8f94, 0x7a7f84], gasholder: [0x6f8a86, 0xe2dfd2, 0x64807c, 0x4f6a68], 'gasholder-old': [0x7d5a48, 0xd9cfb8, 0x6e5447, 0x5c4438],
};
export const INDUSTRY_GROUP = ['Industry', INDUSTRY_PRESETS.map((p) => p.id)] as const;
