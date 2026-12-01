import Module from 'manifold-3d';
import wasmURL from 'manifold-3d/manifold.wasm?url&inline';
import { createEngine } from './engine.ts';
import { creaseLineIndices, isTrackSurface } from './surface-features.ts';
import { prepareSoftwareTrack } from './track-preview.ts';

// The worker's own postMessage: the DOM library types only the window's.
declare function postMessage(message: unknown, transfer?: Transferable[]): void;
/** A section view's mesh, as sectionView answers. */
interface SectionMesh {
  positions: ArrayBufferView;
  indices: ArrayBufferView;
  capIndices?: ArrayBufferView;
}

const ready = (async () => {
  const wasmBinary = await (await fetch(wasmURL)).arrayBuffer();
  // The kernel's types leave out Emscripten's wasmBinary option.
  const wasm = await Module({ wasmBinary, locateFile: () => wasmURL } as Parameters<typeof Module>[0]);
  wasm.setup();
  postMessage({ ready: true });
  return createEngine(wasm);
})();
let webgl = false;
// any: a message from the page (src/worker-client.ts); each engine method checks its arguments
onmessage = async ({ data }: MessageEvent<any>) => {
  if (data.type === 'viewport') {
    webgl = data.webgl;
    return;
  }
  const { id, method, args } = data;
  try {
    // any: an engine method's arguments come from the page, and its answer goes back there
    const engine: Record<string, (args: any) => any> = await ready;
    const value = engine[method](args);
    let transfers: Transferable[] = [];
    if (method === 'build' || method === 'preview' || method === 'historySource') {
      if (!webgl && args?.mode === 'track') await prepareSoftwareTrack(value);
      for (const part of value) {
        transfers.push(part.positions.buffer, part.indices.buffer);
        if (webgl && isTrackSurface(part)) {
          part.creaseLines = creaseLineIndices(part);
          transfers.push(part.creaseLines.buffer);
        }
        if (part.previewIndices)
          transfers.push(part.previewIndices.buffer, part.previewMarks.buffer);
      }
    } else if (method === 'sectionView' && value) {
      transfers = value.flatMap((p: SectionMesh) =>
        [p.positions, p.indices, p.capIndices].filter(Boolean).map((a) => a!.buffer as ArrayBuffer), // filtered
      );
    } else if (value instanceof Uint8Array) transfers.push(value.buffer);
    postMessage({ id, value }, transfers);
  } catch (e: any) { // any: whatever was thrown
    postMessage({ id, error: e?.message ?? String(e), warning: e?.warning });
  }
};
