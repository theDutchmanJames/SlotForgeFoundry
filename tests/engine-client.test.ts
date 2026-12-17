// The page's line to the desktop app's native geometry engine (src/native/engine-client.ts): it waits for its
// port, answers like the WebAssembly worker, and falls back to that worker with everything sent so far when the
// native engine cannot start. A fake window and desktop bridge stand in for the desktop app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MessageChannel, type MessagePort as NodePort } from 'node:worker_threads';

const page = new EventTarget();
const connects: number[] = [],
  stops: number[] = [];
Object.assign(globalThis, {
  window: page,
  document: { documentElement: { dataset: {} as Record<string, string> } },
  slotforgeDesktop: { desktop: true, platform: 'test', engineConnect: (token: number) => connects.push(token), engineStop: (token: number) => stops.push(token) },
});
const { NativeEngineWorker, nativeEngineOffered } = await import('../src/native/engine-client.ts');
const fromPreload = (data: unknown, ports: unknown[] = []) =>
  page.dispatchEvent(Object.assign(new Event('message'), { data, source: page, ports }));
/** A port as the page gets one (a browser MessagePort): onmessage, start, close. */
function pagePort(node: NodePort) {
  const port = {
    onmessage: null as ((e: { data: unknown }) => void) | null,
    onmessageerror: null,
    postMessage: (m: unknown) => node.postMessage(m),
    start: () => node.on('message', (data) => port.onmessage?.({ data })),
    close: () => node.close(),
  };
  return port;
}
/** A stand-in WebAssembly worker that answers every call with its own name. */
function fakeWasm() {
  const sent: unknown[] = [];
  const worker = {
    onmessage: null as ((e: { data: unknown }) => void) | null,
    onerror: null,
    onmessageerror: null,
    sent,
    postMessage(m: { id?: number }) {
      sent.push(m);
      if (m.id) queueMicrotask(() => worker.onmessage?.({ data: { id: m.id, value: 'wasm' } }));
    },
    terminate() {},
  };
  return worker;
}
const next = (worker: { onmessage: unknown }) =>
  new Promise<{ data: { id?: number; value?: unknown; ready?: boolean } }>((resolve) => (worker.onmessage = resolve));

test('it asks the desktop side for an engine, sends what waited once the port comes, and answers as the worker', async () => {
  assert.equal(nativeEngineOffered(), true);
  const worker = new NativeEngineWorker(fakeWasm);
  worker.postMessage({ type: 'viewport', webgl: true });
  worker.postMessage({ id: 1, method: 'parse' });
  const { port1, port2 } = new MessageChannel();
  const got: unknown[] = [];
  port1.on('message', (m) => {
    got.push(m);
    if (m.id) port1.postMessage({ id: m.id, value: 'native' });
  });
  const ready = next(worker);
  fromPreload({ foundryEnginePort: connects.at(-1) }, [pagePort(port2)]);
  port1.postMessage({ ready: true, native: true });
  assert.equal((await ready).data.ready, true);
  assert.equal(document.documentElement.dataset.engine, 'native');
  assert.deepEqual(await next(worker).then((e) => e.data), { id: 1, value: 'native' });
  assert.deepEqual(got, [{ type: 'viewport', webgl: true }, { id: 1, method: 'parse' }], 'what waited, in order');
  // A message about another engine is not this one's.
  fromPreload({ foundryEngineStopped: 9999, code: 1 });
  // Cancel ends the engine process itself, even mid-calculation.
  worker.terminate();
  assert.deepEqual(stops, [connects.at(-1)]);
  port1.close();
});

test('without the native engine it carries on with the WebAssembly worker, and the page uses that from then on', async () => {
  let wasm: ReturnType<typeof fakeWasm> | undefined;
  const worker = new NativeEngineWorker(() => (wasm = fakeWasm()));
  worker.postMessage({ type: 'viewport', webgl: false });
  worker.postMessage({ id: 2, method: 'build' });
  const answer = next(worker);
  fromPreload({ foundryEnginePort: connects.at(-1), unavailable: 'Not built.' });
  assert.deepEqual((await answer).data, { id: 2, value: 'wasm' });
  assert.deepEqual(wasm!.sent, [{ type: 'viewport', webgl: false }, { id: 2, method: 'build' }], 'everything sent so far, in order');
  assert.equal(document.documentElement.dataset.engine, 'webassembly');
  assert.equal(nativeEngineOffered(), false, 'not asked for again');
  worker.terminate();
});

test('an engine that cannot load its add-on hands everything sent to it over to the WebAssembly worker', async () => {
  let wasm: ReturnType<typeof fakeWasm> | undefined;
  const worker = new NativeEngineWorker(() => (wasm = fakeWasm()));
  const { port1, port2 } = new MessageChannel();
  fromPreload({ foundryEnginePort: connects.at(-1) }, [pagePort(port2)]);
  worker.postMessage({ id: 3, method: 'preview' });
  const answer = next(worker);
  port1.postMessage({ fatal: 'Foundry’s native engine could not start: no add-on.' });
  assert.deepEqual((await answer).data, { id: 3, value: 'wasm' });
  assert.deepEqual(wasm!.sent, [{ id: 3, method: 'preview' }]);
  worker.terminate();
  port1.close();
});
