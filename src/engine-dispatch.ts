// One request from the page (src/worker-client.ts) answered by the geometry engine. Shared by the two places the
// engine runs: the Web Worker on WebAssembly (engine.worker.ts) and the desktop app's native engine process
// (native/engine-host.ts). It answers { id, value } or { id, error }, with the buffers that can be handed over.
import { creaseLineIndices, isTrackSurface } from './surface-features.ts';
import { prepareSoftwareTrack } from './track-preview.ts';

/** A section view's mesh, as sectionView answers. */
interface SectionMesh {
  positions: ArrayBufferView;
  indices: ArrayBufferView;
  capIndices?: ArrayBufferView;
}
/** The engine as the page calls it: a method by name. */
// any: an engine method's arguments come from the page, and its answer goes back there
export type EngineMethods = Record<string, (args: any) => any>;
/** What the page told the engine about its view. */
export interface DispatchState {
  webgl: boolean;
}

/** A message from the page: the view's kind (no answer), or a call. */
// any: a message from the page; each engine method checks its arguments
export async function dispatch(engine: Promise<EngineMethods>, state: DispatchState, data: any): Promise<{ reply: unknown; transfers: ArrayBuffer[] } | null> {
  if (data.type === 'viewport') {
    state.webgl = data.webgl;
    return null;
  }
  const { id, method, args } = data;
  try {
    const value = (await engine)[method](args);
    let transfers: ArrayBuffer[] = [];
    if (method === 'build' || method === 'preview' || method === 'historySource') {
      if (!state.webgl && args?.mode === 'track') await prepareSoftwareTrack(value);
      for (const part of value) {
        transfers.push(part.positions.buffer, part.indices.buffer);
        if (state.webgl && isTrackSurface(part)) {
          part.creaseLines = creaseLineIndices(part);
          transfers.push(part.creaseLines.buffer);
        }
        if (part.previewIndices) transfers.push(part.previewIndices.buffer, part.previewMarks.buffer);
      }
    } else if (method === 'sectionView' && value) {
      transfers = value.flatMap((p: SectionMesh) =>
        [p.positions, p.indices, p.capIndices].filter(Boolean).map((a) => a!.buffer as ArrayBuffer), // filtered
      );
    } else if (value instanceof Uint8Array) transfers.push(value.buffer as ArrayBuffer);
    return { reply: { id, value }, transfers };
  } catch (e: any) { // any: whatever was thrown
    // A fault inside the WebAssembly kernel leaves its memory in a mess: whatever it is asked next fails too.
    const broken = e instanceof WebAssembly.RuntimeError;
    return { reply: { id, error: e?.message ?? String(e), warning: e?.warning, ...(broken && { broken }) }, transfers: [] };
  }
}
