// The desktop app's native engine process (src/native/engine-host.ts), run in this Node process with a stand-in
// for Electron's parent port: it says it is ready, answers requests as the worker does, says what fails, and
// ends when the page lets go of its port. Needs the add-on: run by npm run test:native, skipped otherwise.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MessageChannel } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { addonPath } from '../src/native/load.ts';

let addon = '';
try {
  addon = fileURLToPath(addonPath());
} catch {}

test('the engine process answers the page over its port, and ends when the port closes', { skip: !addon && 'the native add-on is not built' }, async () => {
  let connect: ((e: { ports: unknown[] }) => void) | undefined;
  Object.assign(process, { parentPort: { on: (_: string, listener: typeof connect) => (connect = listener) } });
  process.argv[2] = addon;
  const exit = process.exit;
  let exited: unknown;
  const ended = new Promise((resolve) => {
    process.exit = ((code?: number) => resolve((exited = code))) as typeof process.exit;
  });
  try {
    await import('../src/native/engine-host.ts');
    const { port1, port2 } = new MessageChannel();
    // The host's side, as Electron's MessagePortMain: on('message'|'close'), postMessage, start.
    connect!({
      ports: [{
        on: (event: string, listener: (e?: { data: unknown }) => void) =>
          event === 'message' ? port2.on('message', (data) => listener({ data })) : port2.on('close', () => listener()),
        postMessage: (m: unknown) => port2.postMessage(m),
        start: () => {},
      }],
    });
    const answers: { id?: number; value?: unknown; error?: string; ready?: boolean; native?: boolean }[] = [];
    const arrived = (n: number) =>
      new Promise<void>((resolve) => {
        const check = () => (answers.length >= n ? resolve() : setTimeout(check, 10));
        check();
      });
    port1.on('message', (m) => answers.push(m));
    await arrived(1);
    assert.deepEqual(answers[0], { ready: true, native: true });
    port1.postMessage({ id: 1, method: 'keeperToolSTL' });
    port1.postMessage({ id: 2, method: 'parse', args: { text: 'not a drawing', ext: 'dxf' } });
    await arrived(3);
    assert.equal(answers[1].id, 1);
    assert.ok(answers[1].value instanceof Uint8Array && answers[1].value.byteLength > 1000, 'an STL');
    assert.equal(answers[2].id, 2);
    assert.ok(answers[2].error, 'a failure is answered in words');
    port1.close();
    await ended;
    assert.equal(exited, 0);
  } finally {
    process.exit = exit;
  }
});
