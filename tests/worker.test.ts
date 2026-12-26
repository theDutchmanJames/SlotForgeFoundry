import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorkerClient } from '../src/worker-client.ts';
import { dispatch } from '../src/engine-dispatch.ts';

interface Request {
  id: number;
  method: string;
  args: unknown;
}
interface FakeWorker {
  terminated?: boolean;
  onmessage(event: { data: unknown }): void;
  onerror(event: { message: string }): void;
  terminate(): void;
  postMessage(m: Request): void;
}

test('a cancelled operation cannot overwrite the committed model, and the next export restores it', async () => {
  const workers: FakeWorker[] = [],
    requests: [FakeWorker, Request][] = [];
  const factory = () => {
    const w = {
      terminate() {
        this.terminated = true;
      },
      postMessage(m: Request) {
        requests.push([this, m]);
      },
    } as FakeWorker;
    workers.push(w);
    queueMicrotask(() => w.onmessage({ data: { ready: true } }));
    return w;
  };
  const saved = { name: 'saved' };
  const client = createWorkerClient(factory as unknown as () => Worker, () => saved);
  const pending = client.call('build', { name: 'unapplied' });
  const rejection = assert.rejects(pending, /cancelled/);
  client.stop();
  await rejection;
  assert.ok(workers[0].terminated);
  const result = client.call('export', { id: 'road-1' });
  const [second, restore] = requests.at(-1)!;
  assert.equal(restore.method, 'build');
  assert.equal(restore.args, saved);
  workers[0].onerror({ message: 'Delayed error from the terminated worker' });
  assert.ok(!second.terminated);
  second.onmessage({ data: { id: restore.id, value: [] } });
  await new Promise((resolve) => setImmediate(resolve));
  const [, request] = requests.at(-1)!;
  assert.equal(request.method, 'export');
  second.onmessage({ data: { id: request.id, value: 123 } });
  assert.equal(await result, 123);
  client.stop();
});

test('after a fault inside the kernel the worker is replaced, not asked again', async () => {
  const workers: (FakeWorker & { asked: Request[] })[] = [];
  const client = createWorkerClient((() => {
    const w = { asked: [] as Request[], terminate() { (this as unknown as FakeWorker).terminated = true; }, postMessage(m: Request) { (this as unknown as { asked: Request[] }).asked.push(m); } } as unknown as FakeWorker & { asked: Request[] };
    workers.push(w);
    return w;
  }) as unknown as () => Worker, () => null);
  const first = client.call('buildingCheck', {}),
    beside = client.call('buildingParts', {});
  const refused = [assert.rejects(first, /started again.*out of bounds/), assert.rejects(beside, /started again/)];
  // As dispatch() answers it.
  const { reply } = (await dispatch(Promise.resolve({ buildingCheck: () => { throw new WebAssembly.RuntimeError('memory access out of bounds'); } }), { webgl: false }, { id: workers[0].asked[0].id, method: 'buildingCheck' }))!;
  workers[0].onmessage({ data: reply });
  await Promise.all(refused);
  assert.ok(workers[0].terminated);
  const again = client.call('buildingParts', {});
  assert.equal(workers.length, 2);
  workers[1].onmessage({ data: { id: workers[1].asked[0].id, value: 7 } });
  assert.equal(await again, 7);
  client.stop();
  // An ordinary refusal keeps it.
  const plain = (await dispatch(Promise.resolve({ build: () => { throw Error('Too small.'); } }), { webgl: false }, { id: 1, method: 'build' }))!.reply;
  assert.ok(!('broken' in (plain as object)));
});
