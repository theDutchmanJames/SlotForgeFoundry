// How long the Track Planner's heaviest pieces take to build: run once plainly (WebAssembly) and once with
// --import ./tests/native/register.mjs (native). Not a test: node tests/native/bench.ts.
import Module from 'manifold-3d';
import { createEngine } from '../../src/engine.ts';
import { starterPack } from '../../src/library-profile.ts';

const wasm = await Module();
wasm.setup();
const engine = createEngine(wasm);
const plate = { width: 200, depth: 200, margin: 0 };
// any: a pack piece as the library keeps it
const pack = starterPack() as { pieces: any[] };
let total = 0;
for (const name of ['Full straight', 'R1 corner', 'R3 corner', 'R6 corner']) {
  const piece = pack.pieces.find((p) => p.name === name);
  const t = performance.now();
  const def = engine.plannerSource({ track: piece.track, plate });
  engine.plannerPrint({ track: def.track, items: def.meshes.map((m) => ({ id: (m as unknown as { id: string }).id, mirror: false })) });
  const ms = performance.now() - t;
  total += ms;
  console.log(name.padEnd(14), ms.toFixed(0).padStart(6), 'ms');
}
console.log('total'.padEnd(14), total.toFixed(0).padStart(6), 'ms');
