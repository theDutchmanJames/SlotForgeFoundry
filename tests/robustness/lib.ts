// Shared harness for the robustness runs: the Vite dev server (so a page can
// import Foundry's own modules and use the real IndexedDB and SQLite), and a
// Chrome or Edge started here, so a test can kill its whole process tree in
// the middle of a save, as a crash or a pulled plug would.
import { spawn, execFileSync, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium, type Browser, type Page } from 'playwright-core';
import { createServer } from 'vite';
import { tidy } from '../tidy.ts';

export const root = fileURLToPath(new URL('../../', import.meta.url));

const browserPaths: Partial<Record<NodeJS.Platform, string[]>> = {
  win32: [
    join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Microsoft/Edge/Application/msedge.exe'),
    join(process.env.ProgramFiles || 'C:\\Program Files', 'Google/Chrome/Application/chrome.exe'),
  ],
  darwin: [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  ],
  linux: ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'],
};
export const executablePath =
  process.env.SLOT_FORGE_BROWSER ||
  [...(browserPaths[process.platform] || []), chromium.executablePath()].find((p) => existsSync(p));
if (!executablePath) throw Error('Install Chromium or set SLOT_FORGE_BROWSER to the browser executable.');

// The dev server serves src/ as modules. The Planner cache is switched off in
// dev builds; `cache: true` switches it on for the crash test.
export async function devServer({ cache = false } = {}) {
  const server = await createServer({
    root,
    logLevel: 'error',
    server: { host: '127.0.0.1', port: 0, strictPort: false, hmr: false, watch: null },
    ...(cache && { define: { 'import.meta.env.DEV': 'false' } }),
  });
  await server.listen();
  // Not in middleware mode, so it has its own HTTP server, listening by now.
  const { port } = server.httpServer!.address() as AddressInfo;
  return { url: 'http://127.0.0.1:' + port, close: () => server.close() };
}

export async function tempDir(name: string) {
  return tidy(await mkdtemp(join(tmpdir(), 'slotforge-' + name + '-')));
}
// A killed browser can hold its profile lock for a while longer (half a minute on a busy computer).
export const removeDir = (dir: string) =>
  rm(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }).catch(() => {});

// Ctrl+C stops the browsers and removes the folders too.
const running = new Map<string, ChildProcess>(); // by profile
process.once('SIGINT', async () => {
  for (const [profile, child] of running) {
    await killBrowser({ child, profile });
    await removeDir(profile);
  }
  process.exit(130);
});

/** A browser started by startBrowser. */
export interface Session {
  browser: Browser;
  child: ChildProcess;
  profile: string;
}
/** A harness page, with the page and console errors it has logged. */
export type HarnessPage = Page & { errors: string[] };

// Starts the browser on a profile folder and connects to it.
export async function startBrowser(profile: string): Promise<Session> {
  const child = spawn(
    executablePath!, // checked when this module loads
    [
      '--headless=new',
      '--remote-debugging-port=0',
      '--user-data-dir=' + profile,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--disable-background-networking',
      '--disable-sync',
      'about:blank',
    ],
    { stdio: 'ignore', detached: process.platform !== 'win32' },
  );
  running.set(profile, child);
  const portFile = join(profile, 'DevToolsActivePort');
  try {
    // A killed browser leaves its old port behind.
    await rm(portFile, { force: true });
    let port: string | undefined;
    for (let i = 0; i < 200 && !port; i++) {
      await sleep(50);
      try {
        port = (await readFile(portFile, 'utf8')).split('\n')[0].trim();
      } catch {
        /* not written yet */
      }
    }
    if (!port) throw Error('The browser did not start.');
    const browser = await chromium.connectOverCDP('http://127.0.0.1:' + port, { timeout: 30_000 });
    return { browser, child, profile };
  } catch (e) {
    await killBrowser({ child, profile }); // or it keeps running, and holds its folder
    throw e;
  }
}

// Kills the browser and every helper process at once: nothing gets to
// finish or flush on its own. On Windows the started process can hand over
// to another, so every browser process on this profile is stopped.
export async function killBrowser({ child, profile }: Pick<Session, 'child' | 'profile'>) {
  if (process.platform === 'win32') {
    const script =
      "Get-CimInstance Win32_Process -Filter \"Name='msedge.exe' or Name='chrome.exe' or Name='chromium.exe'\" | " +
      "Where-Object { $_.CommandLine -and $_.CommandLine.Contains('" + profile.replaceAll("'", "''") + "') } | " +
      'ForEach-Object { try { Stop-Process -Id $_.ProcessId -Force -ErrorAction Stop } catch {} }';
    try {
      execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', script], { stdio: 'ignore' });
    } catch {
      /* already gone */
    }
  } else {
    try {
      // Without a pid (the browser never started) this throws too.
      process.kill(-child.pid!, 'SIGKILL');
    } catch {
      /* already gone */
    }
  }
  running.delete(profile);
  if (child.exitCode === null)
    await Promise.race([new Promise((resolve) => child.once('exit', resolve)), sleep(5000)]);
  await sleep(300);
}
export async function closeBrowser(session: Session) {
  try {
    await session.browser.close();
  } catch {
    /* killed */
  }
  await killBrowser(session);
}

// A page on the dev server with Foundry's modules a call away.
export async function harnessPage(browser: Browser, url: string): Promise<HarnessPage> {
  const context = browser.contexts()[0] ?? (await browser.newContext());
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(url + '/tests/robustness/harness.html');
  (page as HarnessPage).errors = errors;
  return page as HarnessPage;
}

export function prng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
