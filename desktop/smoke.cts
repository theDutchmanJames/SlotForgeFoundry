'use strict';
// Starts the desktop app on a throwaway portable data folder, twice, and
// checks what the page shows: Foundry's Home with its packs, the desktop
// bridge and the update check, no console errors, and the data folder used.
// Run after npm run build: npm run test:desktop
const assert: typeof import('node:assert/strict') = require('node:assert/strict');
const { spawn }: typeof import('node:child_process') = require('node:child_process');
const fs: typeof import('node:fs') = require('node:fs');
const os: typeof import('node:os') = require('node:os');
const path: typeof import('node:path') = require('node:path');
// Outside Electron, require('electron') gives the path of its program.
const electron: string = require('electron');

const root = path.resolve(__dirname, '..');
if (!fs.existsSync(path.join(root, 'dist', 'index.html'))) throw Error('Run npm run build first.');
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'foundry-desktop-'));

function launch() {
  const result = path.join(data, 'smoke-' + Date.now() + '.json');
  // any: the report the app wrote (desktop/main.cts, smoke()).
  return new Promise<any>((resolve, reject) => {
    // SLOTFORGE_ELECTRON_ARGS adds Chromium switches, such as software WebGL on a CI machine.
    const extra = (process.env.SLOTFORGE_ELECTRON_ARGS || '').split(/\s+/).filter(Boolean);
    const child = spawn(electron, [...extra, root, '--portable-data-dir=' + data], {
      env: { ...process.env, SLOTFORGE_DESKTOP_SMOKE: result, SLOTFORGE_NO_UPDATE_CHECK: '1' },
      stdio: 'inherit',
    });
    const timer = setTimeout(() => {
      child.kill();
      reject(Error('The desktop app did not finish within 90 s.'));
    }, 90_000);
    child.on('exit', () => {
      clearTimeout(timer);
      try {
        resolve(JSON.parse(fs.readFileSync(result, 'utf8')));
      } catch (e: any) {
        // any: a file or JSON error.
        reject(Error('The desktop app wrote no result: ' + e.message));
      }
    });
  });
}

(async () => {
  try {
    for (const round of ['first start', 'second start']) {
      const r = await launch();
      assert.equal(r.failed, undefined, r.message);
      assert.equal(r.mode, 'portable', round);
      assert.equal(path.resolve(r.profile), path.join(data, 'app-profile'), round + ': data stays in the given folder');
      assert.ok(r.page?.home, round + ': Home did not appear: ' + JSON.stringify(r.page));
      assert.ok(r.page.packs >= 2, round + ': the starter packs are listed');
      assert.ok(r.page.desktop && r.page.updates, round + ': the desktop bridge and the update check are there');
      assert.match(r.page.href, /^file:/, round);
      // SLOTFORGE_NO_WEBGL_OK: a CI machine that cannot draw 3D at all (the Linux
      // release runner) may report only that; every other console error still fails.
      const errors = process.env.SLOTFORGE_NO_WEBGL_OK
        ? r.errors.filter((e: string) => !/WebGL context|Error creating WebGL context/i.test(String(e)))
        : r.errors;
      if (errors.length < r.errors.length) console.log('  (this machine cannot draw 3D; that error is allowed here)');
      assert.deepEqual(errors, [], round + ': console errors');
      assert.equal(r.page.starts, round === 'first start' ? 1 : 2, round + ': saved data is there after a restart');
      // The native geometry engine answers, unless this run says it is not built (SLOTFORGE_NO_NATIVE_OK).
      if (!process.env.SLOTFORGE_NO_NATIVE_OK) assert.equal(r.page.engine, 'native', round + ': the native geometry engine');
      console.log('✓ ' + round + ': Foundry ' + r.version + ' opened from ' + r.page.href.split('/').slice(-2).join('/') + ', on its ' + (r.page.engine || 'unknown') + ' geometry engine');
    }
    // The Library, autosave and settings live in the portable folder.
    assert.ok(fs.existsSync(path.join(data, 'app-profile', 'IndexedDB')), 'the Library is kept in the portable folder');
    console.log('✓ the Library and settings are kept in the portable data folder');
  } finally {
    fs.rmSync(data, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
})().catch((e: Error) => {
  console.error(e.message);
  process.exit(1);
});
