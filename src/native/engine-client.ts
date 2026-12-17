// The page's line to the desktop app's native geometry engine: an object that behaves as the WebAssembly Web
// Worker does (postMessage, onmessage, onerror, terminate), so src/worker-client.ts uses either. It asks the
// desktop side for an engine process (desktop/main.cts), takes the message port that comes back, and keeps what
// the page sends until then. Where the native engine cannot start, it carries on with the WebAssembly worker
// instead, and the page uses that from then on.

type Listener<T> = ((event: T) => void) | null;
/** What src/worker-client.ts uses of a worker. */
export interface EngineWorkerLike {
  onmessage: Listener<{ data: any }>; // any: the engine's answer, as worker-client.ts reads it
  onerror: Listener<{ message: string }>;
  onmessageerror: Listener<unknown>;
  postMessage(message: unknown): void;
  terminate(): void;
}

let serial = 0;
/** Which engine answers the page now, for the About box and the tests: set once one has started. */
export let engineKind: 'native' | 'webassembly' | '' = '';
// The native engine could not start once: the WebAssembly worker serves from then on.
let unavailable = false;
/** Whether to ask for the native engine: in the desktop app, unless it could not start before. */
export const nativeEngineOffered = () => !unavailable && typeof globalThis.slotforgeDesktop?.engineConnect === 'function';

export class NativeEngineWorker implements EngineWorkerLike {
  onmessage: EngineWorkerLike['onmessage'] = null;
  onerror: EngineWorkerLike['onerror'] = null;
  onmessageerror: EngineWorkerLike['onmessageerror'] = null;
  private port: MessagePort | null = null;
  private fallback: EngineWorkerLike | null = null;
  // Sent and not yet known to reach a running engine: kept until it says it is ready, for the fallback.
  private waiting: unknown[] = [];
  private ready = false;
  private stopped = false;
  private readonly token = ++serial;
  private readonly listen = (event: MessageEvent) => this.fromDesktop(event);

  private readonly wasmWorker: () => EngineWorkerLike;

  constructor(wasmWorker: () => EngineWorkerLike) {
    this.wasmWorker = wasmWorker;
    window.addEventListener('message', this.listen);
    globalThis.slotforgeDesktop!.engineConnect!(this.token); // offered: see nativeEngineOffered
  }

  postMessage(message: unknown) {
    if (this.fallback) this.fallback.postMessage(message);
    else {
      if (this.port) this.port.postMessage(message);
      if (!this.ready) this.waiting.push(message);
    }
  }

  terminate() {
    this.stopped = true;
    window.removeEventListener('message', this.listen);
    this.port?.close();
    // A native engine busy in a calculation would only see its port close when done: it is ended now (Cancel).
    globalThis.slotforgeDesktop?.engineStop?.(this.token);
    this.fallback?.terminate();
  }

  private fromDesktop(event: MessageEvent) {
    // Only the preload's messages to this page, about this engine.
    if (event.source !== window || this.stopped) return;
    const data = event.data;
    if (data?.foundryEnginePort === this.token) {
      const port = event.ports[0];
      if (data.unavailable || !port) return this.useWasm(data.unavailable ?? 'No port came back.');
      this.port = port;
      port.onmessage = ({ data: answer }) => {
        if (answer?.fatal) return this.useWasm(answer.fatal);
        if (answer?.ready) {
          engineKind = 'native';
          document.documentElement.dataset.engine = engineKind;
          this.ready = true;
          this.waiting = [];
        }
        this.onmessage?.({ data: answer });
      };
      port.onmessageerror = (e) => this.onmessageerror?.(e);
      port.start();
      for (const message of this.waiting) port.postMessage(message);
    } else if (data?.foundryEngineStopped === this.token) {
      this.onerror?.({ message: 'The native geometry engine stopped (exit code ' + data.code + '). Retry the operation.' });
    }
  }

  // The native engine cannot run here: the WebAssembly worker takes over, with everything sent so far.
  private useWasm(why: string) {
    if (this.fallback) return;
    unavailable = true;
    engineKind = 'webassembly';
    document.documentElement.dataset.engine = engineKind;
    console.warn(why + ' Foundry uses its WebAssembly engine instead.');
    this.port?.close();
    this.port = null;
    const worker = this.wasmWorker();
    worker.onmessage = (e) => this.onmessage?.(e);
    worker.onerror = (e) => this.onerror?.(e);
    worker.onmessageerror = (e) => this.onmessageerror?.(e);
    this.fallback = worker;
    for (const message of this.waiting) worker.postMessage(message);
    this.waiting = [];
  }
}
