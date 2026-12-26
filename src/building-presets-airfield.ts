// A circuit on an old airfield: the control tower, huts of curved sheet and
// of brick, a large hangar and the concrete of the runway.
export const AIRFIELD_PRESETS = [
  { id: 'control-tower', name: 'Airfield control tower', note: 'A rendered block of two storeys with large metal windows, a balcony all round, an outside stair, a glazed lookout and a mast on the roof', building: { kind: 'controltower', wear: 20 } },
  { id: 'watch-office', name: 'Small watch office', note: 'One storey of worn concrete with a ladder up to a glazed lookout on a railed roof', building: { kind: 'controltower', width: 104, depth: 82, height: 54, storeys: 1, walls: 'boardmarked', wear: 25, railing: 'bars', text: 'WATCH OFFICE' } },
  { id: 'curved-hut', name: 'Curved corrugated hut', note: 'A half-round hut of corrugated sheet on a concrete floor, its ends of brick, with dormer windows and a stove pipe', building: { kind: 'curvedhut' } },
  { id: 'curved-store', name: 'Curved store hut', note: 'A wider half-round hut with ends of boards and double doors, without windows in its sides', building: { kind: 'curvedhut', width: 140, bays: 2, bayLength: 80, doors: 'double', dormers: false, chimney: false, walls: 'weathered', text: 'STORES' } },
  { id: 'brick-hut', name: 'Brick airfield hut', note: 'A long low brick hut of five bays: piers, metal windows, a shallow roof of sheets with gutters and a stove chimney', building: { kind: 'brickhut' } },
  { id: 'airfield-hangar', name: 'Large aircraft hangar', note: 'A curved hangar 420 mm wide with six sliding door leaves, two of them seen in the opening, that run in rails into a pocket at each side', building: { kind: 'hangar', width: 420, height: 130, bays: 2, bayLength: 120, doors: 'ajar', count: 6, pockets: true, text: 'HANGAR 2', wear: 0 } },
  { id: 'runway-27', name: 'Runway concrete, 27', note: 'Worn slabs with cracks, grass in the joints, threshold stripes and the number 27, cut along the joints into plates', building: { kind: 'groundplates' } },
  { id: 'apron-concrete', name: 'Apron concrete', note: 'Plain worn slabs without paint, to lay round the buildings', building: { kind: 'groundplates', width: 360, length: 180, text: '', marks: 'none', wear: 30 } },
];
/** Walls, trim, roof and doors. */
export const AIRFIELD_COLOURS: Record<string, [number, number, number, number]> = {
  'control-tower': [0xd9d3bf, 0xf3f0e6, 0x5c6266, 0x3f5a46], 'watch-office': [0xb9b4a6, 0xefece2, 0x54595d, 0x3f5a46], 'curved-hut': [0xa4533c, 0xe9e4d6, 0x6d7862, 0x3f5a46], 'curved-store': [0x6b6f5a, 0xd9d3bf, 0x7d868a, 0x394a3c],
  'brick-hut': [0xa4533c, 0xe9e4d6, 0x8b9196, 0x3f5a46], 'airfield-hangar': [0x7f8b80, 0xe4e2d8, 0x66735f, 0x4f6152], 'runway-27': [0xaba79c, 0xf1efe6, 0x5b5f63, 0x6d7f42], 'apron-concrete': [0xaba79c, 0xf1efe6, 0x5b5f63, 0x6d7f42],
};
export const AIRFIELD_GROUP = ['Old airfield', AIRFIELD_PRESETS.map((p) => p.id)] as const;
