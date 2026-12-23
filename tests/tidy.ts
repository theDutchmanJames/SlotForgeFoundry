// A test's own folder goes when the test ends, also when it failed or an error nobody caught ended it.
// What Windows still holds at that moment stays: that is no test failure.
//   const dir = tidy(await mkdtemp(…));
// Playwright stops its browser as the process exits, but only after what was registered before the
// browser started. So call tidy(dir) again once the browser runs: the folder then goes last.
import { rmSync } from 'node:fs';

const removers = new Map<string, () => void>();

export function tidy(dir: string): string {
  const earlier = removers.get(dir);
  if (earlier) process.off('exit', earlier);
  const remove = () => {
    try {
      rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    } catch {
      /* still held */
    }
  };
  removers.set(dir, remove);
  process.on('exit', remove);
  return dir;
}
