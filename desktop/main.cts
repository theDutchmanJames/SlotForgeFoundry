'use strict';
// SlotForge Foundry desktop shell. Foundry is a single offline page
// (dist/index.html, built by Vite); this shows it in its own window, keeps
// its data in the right place for this copy (installed or portable), and adds
// the SlotForge update check (desktop/update-check.cts).
import type { BrowserWindow as Window, IpcMainInvokeEvent, MenuItemConstructorOptions, Shell } from 'electron';
import type { DataLocationModule } from './data-location.cts';
import type { SaveFilesModule } from './save-files.cts';
import type { UpdateCheckModule } from './update-check.cts';
import type { UiTestsModule } from './ui-tests.cts';
const { app, BrowserWindow, Menu, dialog, shell, session, ipcMain, net, utilityProcess, MessageChannelMain }: typeof import('electron') = require('electron');
const fs: typeof import('node:fs') = require('node:fs');
const path: typeof import('node:path') = require('node:path');
const location: DataLocationModule = require('./data-location.cts');
const { randomUUID }: typeof import('node:crypto') = require('node:crypto');
const { SaveFiles }: SaveFilesModule = require('./save-files.cts');
const { UpdateCheck }: UpdateCheckModule = require('./update-check.cts');

const ROOT = path.resolve(__dirname, '..');
const PAGE = path.join(ROOT, 'dist', 'index.html');
// The native geometry engine: its process (src/native/engine-host.ts, bundled) and the add-on it loads, which
// the packaged app keeps outside its archive (resources/native) and a development copy in native/bin or native/build.
const ENGINE_HOST = path.join(ROOT, 'dist', 'engine-host.cjs');
function nativeAddon() {
  const places = app.isPackaged
    ? [path.join(process.resourcesPath, 'native', 'foundry_native.node')]
    : [
        path.join(ROOT, 'native', 'bin', process.platform + '-' + process.arch, 'foundry_native.node'),
        path.join(ROOT, 'native', 'build', 'Release', 'foundry_native.node'),
      ];
  return places.find((p) => fs.existsSync(p)) ?? null;
}
const HOMEPAGE: string = require('../package.json').homepage;

const where = location.resolve({ packaged: app.isPackaged });
if (where.profile) app.setPath('userData', where.profile);
app.setAppUserModelId('nl.slotforge.foundry');
// Test machines without a usable GPU (a CI virtual display): draw WebGL in
// software with Chromium's SwiftShader. Never set for normal use.
if (process.env.SLOTFORGE_SOFTWARE_GL) {
  app.commandLine.appendSwitch('use-gl', 'angle');
  app.commandLine.appendSwitch('use-angle', 'swiftshader');
  app.commandLine.appendSwitch('enable-unsafe-swiftshader');
  app.commandLine.appendSwitch('ignore-gpu-blocklist');
}
const logFile = () => path.join(app.getPath('userData'), 'desktop.log');

function log(message: string) {
  try {
    const file = logFile();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    try {
      if (fs.statSync(file).size > 256 * 1024) fs.renameSync(file, file + '.previous');
    } catch {}
    fs.appendFileSync(file, `${new Date().toISOString()} ${message}\n`);
  } catch {}
}

const automated = !!(process.env.SLOTFORGE_DESKTOP_SMOKE || process.env.SLOTFORGE_UI_TESTS);
// Automated runs (the desktop tests) never reach the user's things: the links,
// files and folders they would open are only written to the log and kept here.
const opened: string[] = [];
const outside: Pick<Shell, 'openExternal' | 'openPath' | 'showItemInFolder'> = automated
  ? {
      openExternal: async (url: string) => {
        opened.push(url);
        log('Automated run, not opened: ' + url);
      },
      openPath: async (file: string) => {
        opened.push(file);
        log('Automated run, not opened: ' + file);
        return '';
      },
      showItemInFolder: (file: string) => {
        opened.push(file);
        log('Automated run, not shown: ' + file);
      },
    }
  : shell;
function fail(title: string, message: string) {
  log(`${title}: ${message}`);
  if (automated)
    fs.writeFileSync(
      (process.env.SLOTFORGE_DESKTOP_SMOKE || process.env.SLOTFORGE_UI_TESTS)!,
      JSON.stringify({ failed: title, message }),
    );
  else dialog.showErrorBox(title, message);
  app.exit(1);
}

// Only one window per data folder: the profile path makes this lock per
// folder, so a portable copy and an installed copy can run side by side.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  let win: Window | null = null;
  // What the page saves or exports goes to a temporary file first; then a save
  // window asks where to put it, starting in the folder used last (save-files.cts).
  const notSaved = (name: string, message: string) => {
    log('Not saved: ' + name + ': ' + message);
    if (!automated) dialog.showErrorBox('The file could not be saved', name + '\n\n' + message);
  };
  const saver = new SaveFiles({
    profile: app.getPath('userData'),
    downloads: app.getPath('downloads'),
    ask: (options) => (win ? dialog.showSaveDialog(win, options) : dialog.showSaveDialog(options)),
    failed: notSaved,
  });
  const saveDownloads = () =>
    session.defaultSession.on('will-download', (_event, item) => {
      const name = item.getFilename(),
        temp = path.join(app.getPath('temp'), 'slotforge-foundry-' + randomUUID() + '.tmp');
      item.setSavePath(temp);
      item.once('done', (_e, state) => {
        if (state === 'completed') return void saver.save(temp, name);
        saver.drop(temp);
        if (state === 'interrupted') notSaved(name, 'Is there enough room on the disk?');
      });
    });
  // "A new version is available": installed and portable apps ask GitHub once,
  // a few seconds after start; a newer version opens a window with What's new,
  // Skip and Download. Development copies, automated runs and
  // SLOTFORGE_NO_UPDATE_CHECK only check when asked in Settings.
  const updateCheck = new UpdateCheck({
    profile: app.getPath('userData'),
    current: app.getVersion(),
    homepage: HOMEPAGE,
    appName: 'Foundry',
    artifactPrefix: 'SlotForgeFoundry',
    userAgent: 'SlotForge-Foundry',
    fetch: (url: string, init: RequestInit) => net.fetch(url, init),
    automatic: app.isPackaged && !automated && !process.env.SLOTFORGE_NO_UPDATE_CHECK,
    // Which file replaces this copy: the portable app and an AppImage say so through these.
    edition: {
      platform: process.platform,
      arch: process.arch,
      portable: !!process.env.PORTABLE_EXECUTABLE_FILE,
      appImage: !!process.env.APPIMAGE,
    },
    downloads: app.getPath('downloads'),
    onChange: () => {
      if (win && !win.isDestroyed()) win.webContents.send('update:changed');
    },
  });
  let updateTimer = setTimeout(() => void updateCheck.startupCheck(), 5 * 1000);
  updateTimer.unref();
  // Only Foundry's own page may ask: the page is a file, so the sender must be
  // the main frame of Foundry's window showing that file.
  const ownPage = (event: IpcMainInvokeEvent) =>
    !!win &&
    event.sender === win.webContents &&
    event.senderFrame === win.webContents.mainFrame &&
    sameFile(event.senderFrame!.url);
  // any: the page's payload is checked by UpdateCheck (setEnabled, skip).
  // The native geometry engine: each geometry worker the page asks for is a process of its own, reached through
  // the message port sent back to the page. It ends when the page closes its port (Cancel, a new worker, the
  // window closing). Without the add-on or the bundle, the page is told, and keeps its WebAssembly worker.
  // The running engine processes, by the page's token for each, so Cancel can end one mid-calculation.
  const engines = new Map<number, ReturnType<typeof utilityProcess.fork>>();
  ipcMain.on('engine:stop', (event, token: unknown) => {
    if (!ownPage(event as unknown as IpcMainInvokeEvent) || typeof token !== 'number') return;
    engines.get(token)?.kill();
    engines.delete(token);
  });
  ipcMain.on('engine:connect', (event, token: unknown) => {
    if (!ownPage(event as unknown as IpcMainInvokeEvent) || typeof token !== 'number') return;
    const { port1, port2 } = new MessageChannelMain();
    const addon = nativeAddon();
    if (!addon || !fs.existsSync(ENGINE_HOST)) {
      event.sender.postMessage('engine:port', { token, unavailable: 'The native engine is not part of this copy of Foundry.' });
      return;
    }
    const child = utilityProcess.fork(ENGINE_HOST, [addon], { serviceName: 'Foundry geometry engine', stdio: 'inherit' });
    child.postMessage({ connect: true }, [port1]);
    engines.set(token, child);
    child.on('exit', (code) => {
      engines.delete(token);
      if (code && win && !win.isDestroyed()) win.webContents.postMessage('engine:stopped', { token, code });
    });
    event.sender.postMessage('engine:port', { token }, [port2]);
  });
  ipcMain.handle('update:action', async (event, action: string, payload: any) => {
    if (!ownPage(event)) return { error: 'Unknown page.' };
    try {
      if (action === 'status') return { ok: true, value: updateCheck.status() };
      if (action === 'check') return { ok: true, value: await updateCheck.check() };
      if (action === 'enable') return { ok: true, value: updateCheck.setEnabled(payload?.enabled) };
      if (action === 'skip') return { ok: true, value: updateCheck.skip(payload?.version) };
      if (action === 'download') {
        // Not awaited: progress and the result reach the window through update:changed.
        updateCheck.startDownload().catch(() => {});
        return { ok: true, value: updateCheck.status() };
      }
      if (action === 'cancel') return { ok: true, value: updateCheck.cancelDownload() };
      if (action === 'show') {
        outside.showItemInFolder(updateCheck.downloadedFile());
        return { ok: true, value: { shown: true } };
      }
      if (action === 'open') {
        await outside.openExternal(updateCheck.releaseUrl());
        return { ok: true, value: { opened: true } };
      }
      throw Error('Unknown update action.');
    } catch (e: any) {
      // any: whatever was thrown; UpdateCheck's errors carry a code.
      return { error: e.message, code: e.code };
    }
  });

  // The page and nothing else: the same file, any hash or query.
  const pageUrl = new URL('file:' + (process.platform === 'win32' ? '///' : '//') + PAGE.replaceAll('\\', '/'));
  function sameFile(url: string) {
    try {
      const u = new URL(url);
      return u.protocol === 'file:' && decodeURIComponent(u.pathname) === decodeURIComponent(pageUrl.pathname);
    } catch {
      return false;
    }
  }
  function external(url: string) {
    try {
      const u = new URL(url);
      if (['https:', 'http:', 'mailto:'].includes(u.protocol)) outside.openExternal(url);
    } catch {}
  }

  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
  app.on('before-quit', () => {
    clearTimeout(updateTimer);
    updateCheck.stop(); // abandons a check or download in progress
  });
  app.on('will-quit', () => saver.clear());
  app.on('window-all-closed', () => app.quit());

  function openWindow() {
    const ses = session.defaultSession;
    // Copying text is the only permission the page needs.
    ses.setPermissionRequestHandler((_wc, permission, callback) =>
      callback(permission === 'clipboard-sanitized-write'),
    );
    win = new BrowserWindow({
      width: 1440,
      height: 900,
      minWidth: 900,
      minHeight: 600,
      show: false,
      title: 'SlotForge Foundry',
      backgroundColor: '#171b21',
      icon: path.join(ROOT, 'desktop', 'build', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
      autoHideMenuBar: true,
      webPreferences: {
        preload: path.join(__dirname, 'preload.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: false,
      },
    });
    // Links leave in the system browser; the window only ever shows Foundry.
    win.webContents.setWindowOpenHandler(({ url }) => {
      external(url);
      return { action: 'deny' };
    });
    win.webContents.on('will-navigate', (event, url) => {
      if (!sameFile(url)) {
        event.preventDefault();
        external(url);
      }
    });
    win.webContents.on('render-process-gone', (_e, details) => log('Renderer stopped: ' + details.reason));
    win.once('ready-to-show', () => {
      // Interface-test pictures need a painted window.
      if (!automated || process.env.SLOTFORGE_UI_SHOTS) win!.show();
    });
    win.on('closed', () => {
      win = null;
    });
    if (process.env.SLOTFORGE_DESKTOP_SMOKE) smoke(process.env.SLOTFORGE_DESKTOP_SMOKE);
    else if (process.env.SLOTFORGE_UI_TESTS)
      // Interface tests (desktop/ui-tests.cts) are only in the source tree, not in builds.
      win.webContents.once('did-finish-load', () =>
        (require('./ui-tests.cts') as UiTestsModule)
          .run(win!, { app, where, updateCheck, saver, opened })
          .then(result => fs.writeFileSync(process.env.SLOTFORGE_UI_TESTS!, JSON.stringify(result, null, 2)))
          .catch(e => fs.writeFileSync(process.env.SLOTFORGE_UI_TESTS!, JSON.stringify({ crashed: e.stack })))
          .finally(() => app.quit()),
      );
    win.loadFile(PAGE);
  }

  // Automated check used by desktop/smoke.cts: report what the page shows, then quit.
  function smoke(resultFile: string) {
    const errors: string[] = [];
    // smoke() runs right after the window is made.
    win!.webContents.on('console-message', event => {
      if (event.level === 'error') errors.push(event.message);
    });
    win!.webContents.once('did-finish-load', async () => {
      // any: what the page script reports.
      let page: any = null;
      for (let i = 0; i < 80 && !page?.home; i++) {
        await new Promise(r => setTimeout(r, 250));
        page = await win!.webContents
          .executeJavaScript(
            `({ href: location.href, title: document.title, home: !!document.querySelector('#home:not([hidden]) .home-tile'), packs: document.querySelectorAll('#home [data-home="edit"]').length, desktop: !!window.slotforgeDesktop, updates: !!window.UpdateUI })`,
          )
          .catch((e: Error) => ({ error: e.message }));
      }
      // Which geometry engine started for the page's first build: the native one, when it is there.
      for (let i = 0; i < 120 && page?.home && !page.engine; i++) {
        await new Promise(r => setTimeout(r, 250));
        page.engine = await win!.webContents.executeJavaScript('document.documentElement.dataset.engine || ""').catch(() => '');
      }
      // Counted once per start: saved data must survive a restart.
      if (page?.home)
        page.starts = await win!.webContents
          .executeJavaScript(
            `(() => { const n = 1 + Number(localStorage.getItem('foundry.smokeStarts') || 0); localStorage.setItem('foundry.smokeStarts', String(n)); return n; })()`,
          )
          .catch(() => null);
      fs.writeFileSync(
        resultFile,
        JSON.stringify(
          { mode: where.mode, profile: app.getPath('userData'), version: app.getVersion(), page, errors },
          null,
          2,
        ),
      );
      app.quit();
    });
  }

  function menu() {
    const mac = process.platform === 'darwin';
    const template: MenuItemConstructorOptions[] = [
      ...(mac ? [{ role: 'appMenu' } as const] : [{ label: 'File', submenu: [{ role: 'quit' } as const] }]),
      { role: 'editMenu' },
      {
        label: 'View',
        submenu: [
          { role: 'reload' },
          { type: 'separator' },
          { role: 'resetZoom' },
          { role: 'zoomIn' },
          { role: 'zoomOut' },
          { type: 'separator' },
          { role: 'togglefullscreen' },
          { role: 'toggleDevTools' },
        ],
      },
      { role: 'windowMenu' },
      {
        label: 'Help',
        submenu: [
          { label: 'SlotForge Foundry on GitHub', click: () => outside.openExternal(HOMEPAGE) },
          { label: 'Report a problem', click: () => outside.openExternal(HOMEPAGE + '/issues') },
          { type: 'separator' },
          { label: 'Show data folder', click: () => outside.openPath(app.getPath('userData')) },
        ],
      },
    ];
    Menu.setApplicationMenu(Menu.buildFromTemplate(template));
  }

  app
    .whenReady()
    .then(() => {
      if (where.problem) return fail('SlotForge Foundry cannot start here', where.problem);
      if (!fs.existsSync(PAGE))
        return fail('SlotForge Foundry is incomplete', 'The app page is missing:\n' + PAGE + '\n\nRun npm run build first.');
      try {
        fs.mkdirSync(app.getPath('userData'), { recursive: true });
        fs.accessSync(app.getPath('userData'), fs.constants.W_OK);
      } catch (e: any) {
        // any: a file system error.
        return fail(
          'SlotForge Foundry cannot save here',
          `Foundry could not create its data folder:\n${app.getPath('userData')}\n\n${e.message}\n\n` +
            (where.mode === 'portable'
              ? 'Move the portable app to a folder you can write to, such as Documents or a USB drive.'
              : 'Check the folder permissions and try again.'),
        );
      }
      log(`Starting ${app.getVersion()} (${where.mode}) with data in ${app.getPath('userData')}`);
      menu();
      saveDownloads();
      openWindow();
    })
    .catch(e => fail('SlotForge Foundry could not start', (e.stack || e.message) + `\n\nDetails: ${logFile()}`));
}
