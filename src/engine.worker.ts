// The geometry engine in a Web Worker, on Manifold's WebAssembly build: the page's engine outside the desktop
// app's native one (native/engine-host.ts), and its fallback when that cannot start.
import Module from 'manifold-3d';
import wasmURL from 'manifold-3d/manifold.wasm?url&inline';
import { createEngine } from './engine.ts';
import { dispatch, type DispatchState, type EngineMethods } from './engine-dispatch.ts';

// The worker's own postMessage: the DOM library types only the window's.
declare function postMessage(message: unknown, transfer?: Transferable[]): void;

const ready = (async () => {
  const wasmBinary = await (await fetch(wasmURL)).arrayBuffer();
  // The kernel's types leave out Emscripten's wasmBinary option.
  const wasm = await Module({ wasmBinary, locateFile: () => wasmURL } as Parameters<typeof Module>[0]);
  wasm.setup();
  postMessage({ ready: true });
  return createEngine(wasm) as unknown as EngineMethods;
})();
const state: DispatchState = { webgl: false };
// any: a message from the page (src/worker-client.ts)
onmessage = async ({ data }: MessageEvent<any>) => {
  const answer = await dispatch(ready, state, data);
  if (answer) postMessage(answer.reply, answer.transfers);
};
