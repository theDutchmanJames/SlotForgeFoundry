// A wall cut along its bricks beside a window: what the seam cuts loose goes to the piece next to it.
import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'manifold-3d';
import { BUILDING_PRESETS } from '../src/building-presets.ts';
import { buildGarage, validateBuilding, type KitPart } from '../src/geometry/building.ts';
import { checkKit } from '../src/geometry/kit-check.ts';
import { scaleBuilding } from '../src/geometry/model-scale.ts';

const wasm = await Module();
wasm.setup();
const PLATE = { width: 200, depth: 200, margin: 5 };

for (const [id, walls, scale = 32] of [['market-hall-glass', /^roof-front-\d/, 24], ['old-brewery', /^front-\d/], ['mill-chimney', /^front2-\d/], ['village-station', /^back-\d/], ['motor-court', /^front-\d/]] as [string, RegExp, (24 | 32)?][])
  test(id + ': no loose crumbs of wall, and none of the wall lost', () => {
    const building = validateBuilding(scaleBuilding(validateBuilding(BUILDING_PRESETS.find((p) => p.id === id)!.building), scale));
    const cut = buildGarage(wasm, building, PLATE) as KitPart[], whole = buildGarage(wasm, building, null) as KitPart[];
    try {
      const pieces = cut.filter((p) => walls.test(p.id)), one = whole.find((p) => p.id === pieces[0].id.replace(/-\d+$/, ''))!;
      assert.ok(pieces.length >= 2);
      for (const p of pieces) {
        assert.ok(p.solid.volume() > 200, `${p.name}: ${p.solid.volume().toFixed(1)} mm³`);
        assert.equal(p.solid.decompose().map((q) => q.delete()).length, 1, p.name + ' in one piece');
        assert.match(p.name, new RegExp(` of ${pieces.length}$`));
      }
      const lost = one.solid.volume() - pieces.reduce((n, p) => n + p.solid.volume(), 0);
      assert.ok(lost > -0.01 && lost < one.solid.volume() * 0.01, 'only the play of the seams: ' + lost.toFixed(1));
      assert.deepEqual(checkKit(pieces, null).filter((p) => p.hits), []);
    } finally {
      [...cut, ...whole].forEach((p) => p.solid.delete());
    }
  });
