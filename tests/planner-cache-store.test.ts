// storePiece says whether a piece was stored: a write that is aborted (the
// browser stopping mid-write, a full disk) is not reported as kept. Runs on a
// small stand-in for IndexedDB, set up before the cache module opens it.
import test from 'node:test';
import assert from 'node:assert/strict';

type Handler = (() => void) | null;
interface FakeRequest<T> {
  result: T;
  error: null;
  onsuccess: Handler;
  onerror: Handler;
}
const request = <T>(result: T): FakeRequest<T> => {
  const r: FakeRequest<T> = { result, error: null, onsuccess: null, onerror: null };
  queueMicrotask(() => r.onsuccess?.());
  return r;
};

// The next write transaction ends this way.
let ending: 'complete' | 'abort' = 'complete';
const rows = new Map<string, Map<IDBValidKey, unknown>>([
  ['pieces', new Map()],
  ['index', new Map()],
]);
const db = {
  onversionchange: null as Handler,
  transaction() {
    const staged: (() => void)[] = [];
    const tx = {
      oncomplete: null as Handler,
      onabort: null as Handler,
      onerror: null as Handler,
      objectStore(name: string) {
        const store = rows.get(name)!;
        return {
          get: (key: IDBValidKey) => request(store.get(key)),
          put: (value: unknown, key: IDBValidKey) => (staged.push(() => store.set(key, value)), request(key)),
          delete: (key: IDBValidKey) => (staged.push(() => store.delete(key)), request(undefined)),
          getAllKeys: () => request([...store.keys()]),
          getAll: () => request([...store.values()]),
        };
      },
    };
    // Ends once the caller has had its turns (the cache awaits its reads first).
    setTimeout(() => {
      if (ending === 'complete') {
        staged.forEach((apply) => apply());
        tx.oncomplete?.();
      } else tx.onabort?.();
    }, 10);
    return tx;
  },
};
Object.assign(globalThis, {
  indexedDB: {
    // The same object the success event goes to, with the open request's other handlers.
    open: () => Object.assign(request(db), { onupgradeneeded: null, onblocked: null }),
  },
});

const { storePiece, readPiece } = await import('../src/planner-cache.ts');

test('a stored piece is reported as stored, and reads back', async () => {
  ending = 'complete';
  assert.equal(await storePiece('kept', { n: 1 }), true);
  assert.deepEqual(await readPiece('kept'), { n: 1 });
});

test('a write that is aborted is reported as not stored', async () => {
  ending = 'abort';
  assert.equal(await storePiece('lost', { n: 2 }), false);
  assert.equal(rows.get('pieces')!.has('lost'), false);
});

test('a piece too big for the cache is not stored', async () => {
  ending = 'complete';
  assert.equal(await storePiece('huge', { mesh: new Float32Array(5_000_000) }), false);
});
