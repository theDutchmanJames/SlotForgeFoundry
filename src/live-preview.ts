// A worker boolean cannot be interrupted between faces. Keep one job in flight
// and coalesce newer inputs so a slow result never replaces a later edit.
export interface LivePreviewOptions<T, R> {
  build: (trial: T) => Promise<R> | R;
  show: (trial: T, result: R) => void;
  fail: (error: unknown) => void;
  delay?: number;
}
interface LivePreviewJob<T> {
  trial: T;
  generation: number;
  ready: boolean;
}

export function createLivePreview<T, R>({ build, show, fail, delay = 160 }: LivePreviewOptions<T, R>) {
  let generation = 0;
  let timer: ReturnType<typeof setTimeout> | undefined,
    pending: LivePreviewJob<T> | null | undefined,
    running = false;
  function cancel() {
    generation++;
    clearTimeout(timer);
    pending = null;
  }
  async function run() {
    if (running || !pending?.ready) return;
    running = true;
    const job = pending;
    pending = null;
    try {
      const result = await build(job.trial);
      if (job.generation === generation) show(job.trial, result);
    } catch (error) {
      if (job.generation === generation) fail(error);
    } finally {
      running = false;
      // pending may be set again by schedule() while build() runs.
      if ((pending as LivePreviewJob<T> | null)?.ready) void run();
    }
  }
  function schedule(trial: T) {
    cancel();
    const job: LivePreviewJob<T> = (pending = { trial, generation, ready: false });
    timer = setTimeout(() => {
      job.ready = true;
      void run();
    }, delay);
  }
  return { schedule, cancel };
}
