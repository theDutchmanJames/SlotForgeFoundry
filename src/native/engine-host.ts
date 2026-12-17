// The geometry engine on native Manifold, in the desktop app's engine process (an Electron utility process that
// desktop/main.cts starts for each geometry worker the page asks for). It answers the page's requests exactly as
// the Web Worker does (engine.worker.ts, src/engine-dispatch.ts), over the message port the desktop side hands
// it. The add-on's path comes as the first argument. When the page lets go of its port, the process ends.
import { createRequire } from 'node:module';
import { createEngine } from '../engine.ts';
import { dispatch, type DispatchState, type EngineMethods } from '../engine-dispatch.ts';
import { nativeToplevel } from './manifold.ts';
import type { Wasm } from '../types.ts';

/** The utility process's line to the desktop side, and a port as Electron gives it there. */
interface PortMain {
  on(event: 'message', listener: (e: { data: unknown }) => void): void;
  on(event: 'close', listener: () => void): void;
  postMessage(message: unknown): void;
  start(): void;
}
const parentPort = (process as unknown as { parentPort: { on(event: 'message', listener: (e: { ports: PortMain[] }) => void): void } }).parentPort;

const addonFile = process.argv[2];
let failed = '';
const engine: Promise<EngineMethods> = new Promise((resolve, reject) => {
  try {
    const addon = createRequire(addonFile)(addonFile);
    resolve(createEngine(nativeToplevel(addon) as unknown as Wasm) as unknown as EngineMethods);
  } catch (e) {
    failed = (e as Error).message;
    reject(e);
  }
});
engine.catch(() => {});
const state: DispatchState = { webgl: false };

parentPort.on('message', ({ ports }) => {
  const port = ports[0];
  if (!port) return;
  port.on('message', async ({ data }) => {
    const answer = await dispatch(engine, state, data);
    // Buffers are copied, not handed over: a utility process's port hands over ports only.
    if (answer) port.postMessage(answer.reply);
  });
  // The page stopped this engine (Cancel, a new worker, the window closing).
  port.on('close', () => process.exit(0));
  port.start();
  engine.then(
    () => port.postMessage({ ready: true, native: true }),
    () => port.postMessage({ fatal: 'Foundry’s native engine could not start: ' + failed }),
  );
});
