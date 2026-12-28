'use strict';
// Interface tests in the real desktop window (started by ui-test-runner.cts
// with SLOTFORGE_UI_TESTS). GitHub is replaced by a fake answer.
import type { App, BrowserWindow } from 'electron';
import type { DataLocation } from './data-location.cts';
import type { SaveFilesModule } from './save-files.cts';
import type { UpdateCheckModule } from './update-check.cts';
type UpdateCheck = InstanceType<UpdateCheckModule['UpdateCheck']>;
const fs: typeof import('node:fs') = require('node:fs');
const path: typeof import('node:path') = require('node:path');
const crypto: typeof import('node:crypto') = require('node:crypto');

const tests: UiTest[] = [];
const test = (name: string, fn: UiTest['fn']) => tests.push({ name, fn });
const assert = (ok: unknown, message: string) => {
  if (!ok) throw Error(message);
};

test("a newer release opens the update window: What's new, Skip, and Download into Downloads", async (h) => {
  const u = h.context.updateCheck;
  // In the runner's own folder, which it removes also when this test fails.
  const folder = fs.mkdtempSync(path.join(path.dirname(process.env.SLOTFORGE_UI_TESTS!), 'downloads-'));
  const bytes = Buffer.from('a pretend installer');
  let tag = 'v9.9.0';
  const name = () => `SlotForgeFoundry-${tag.slice(1)}-Setup-x64.exe`;
  const requests: string[] = [];
  u.edition = { platform: 'win32', arch: 'x64' };
  u.downloads = folder;
  // any: a stand-in for GitHub, with only the parts of a Response that UpdateCheck reads.
  u.fetch = async (url: string): Promise<any> => {
    requests.push(url);
    return url.includes('/releases/download/')
      ? {
          ok: true,
          status: 200,
          body: {
            getReader: () => {
              const parts = [bytes];
              return { read: async () => (parts.length ? { done: false, value: parts.shift() } : { done: true }) };
            },
          },
        }
      : {
          ok: true,
          status: 200,
          text: async () =>
            JSON.stringify({
              tag_name: tag,
              draft: false,
              prerelease: false,
              published_at: '2026-01-01T00:00:00Z',
              body: "Intro.\n\n## What's new\n\n- **Desktop app:** Foundry as an installer and a portable app.\n\n## Verification\n\n- tests",
              assets: [
                { name: name(), size: bytes.length, digest: 'sha256:' + crypto.createHash('sha256').update(bytes).digest('hex') },
              ],
            }),
        };
  };
  const dialog = () =>
    h.js(`const d = document.getElementById('update-dialog');
      return d && { open: d.open, title: d.querySelector('h2')?.textContent, news: d.querySelector('.update-news')?.textContent,
        text: d.textContent, buttons: [...d.querySelectorAll('.dialog-actions button')].map(b => b.textContent) };`);
  // At start: the check opens the window by itself.
  await u.check(); // what the check at start does (it is off in automated runs)
  await h.waitFor(`return document.getElementById('update-dialog')?.open;`, 'the update window');
  let d = await dialog();
  assert(d.title === 'Foundry 9.9.0', `title "${d.title}"`);
  assert(/Desktop app: Foundry as an installer/.test(d.news) && !/tests/.test(d.news), `What's new "${d.news}"`);
  assert(/Windows · installer/.test(d.text), 'the window does not say which copy this is');
  assert(!/null|undefined/.test(d.text), `stray words in the window: ${d.text}`);
  assert(d.buttons.join() === 'Skip this version,Download', `buttons ${d.buttons}`);
  assert(requests[0] === 'https://api.github.com/repos/theDutchmanJames/SlotForgeFoundry/releases/latest', `asked ${requests[0]}`);
  await h.shot('update-window');
  if (process.env.SLOTFORGE_UI_SHOTS) {
    await h.js(`document.querySelector('[data-action="theme-light"]').click();`);
    await h.shot('update-window-light');
    await h.js(`document.querySelector('[data-action="theme-dark"]').click();`);
  }
  // Download: saved in the Downloads folder and checked; Show in folder is offered.
  await h.click('#update-download');
  await h.waitFor(`return !!document.getElementById('update-show');`, 'the finished download');
  assert(fs.readFileSync(path.join(folder, name())).equals(bytes), 'the downloaded file is not the release file');
  assert(/Saved in Downloads/.test((await dialog()).text), 'no saved message');
  assert(/your packs, layouts and STL parts stay where they are/.test((await dialog()).text), 'no word on what an update keeps');
  await h.shot('update-saved');
  await h.js(`document.getElementById('update-dialog').close();`);
  // Settings → Updates shows the newer version.
  u.download = { state: 'idle' };
  await h.js(`document.querySelector('[data-action="mode-settings"]').click();`);
  await h.waitFor(`return /Version 9\\.9\\.0 is available/.test(document.querySelector('.update-card')?.textContent);`, 'Settings → Updates');
  await h.shot('settings-updates');
  // Check now shows the window again; Skip keeps it away until a newer version.
  await h.click('#update-check-now');
  await h.waitFor(`return document.getElementById('update-dialog')?.open;`, 'the window from Check now');
  await h.click('#update-skip');
  await h.waitFor(`return !document.getElementById('update-dialog')?.open;`, 'the window to close after Skip');
  assert(u.status().notify === false, 'a skipped version still asks to open');
  tag = 'v9.10.0';
  await u.check();
  await h.waitFor(`return document.getElementById('update-dialog')?.open && /9\\.10\\.0/.test(document.querySelector('#update-dialog h2').textContent);`, 'the next version');
  await h.js(`document.getElementById('update-dialog').close();`);
  fs.rmSync(folder, { recursive: true, force: true });
});

test('in an automated run, the release page and the downloads folder are not opened for real', async (h) => {
  const before = h.context.opened.length;
  const answer = await h.js(`return window.slotforgeDesktop.updateCheck('open');`);
  assert(answer?.value?.opened === true, `the page was told ${JSON.stringify(answer)}`);
  const url = h.context.opened.slice(before).join();
  assert(/^https:\/\/github\.com\/theDutchmanJames\/SlotForgeFoundry\/releases\/tag\/v9\.10\.0$/.test(url), `opened ${url}`);
});

test('Settings → Updates leaves the other settings alone and switches the check at start', async (h) => {
  const u = h.context.updateCheck;
  u.automatic = true; // as in an installed copy
  u.onChange(); // the page asks for the status again
  // One click at a time: Foundry ignores a click while the last one is busy.
  await h.click('[data-action="mode-home"]');
  await h.waitFor(`return !document.getElementById('home').hidden;`, 'Home');
  await h.waitFor(
    `const page = document.getElementById('settings-page');
     if (page.hidden) document.querySelector('[data-action="mode-settings"]').click();
     return !page.hidden;`,
    'Settings',
  );
  await h.waitFor(`return !!document.getElementById('update-toggle');`, 'the switch').catch(async (e) => {
    throw Error(e.message + ' | ' + JSON.stringify(u.status()).slice(0, 300) + ' | ' + (await h.js(`return [!!document.querySelector('.st-updates'), document.querySelector('.st-updates')?.innerHTML.length, !document.getElementById('settings-page').hidden, document.querySelector('#settings-page h2')?.textContent].join(',')`)));
  });
  const before = u.status().enabled;
  await h.click('#update-toggle');
  await h.waitFor(`return document.getElementById('update-toggle').checked === ${!before};`, 'the switch to move');
  assert(u.status().enabled === !before, 'the switch did not change the setting');
  await h.click('#update-toggle');
  const groups = await h.js(`return [...document.querySelectorAll('#settings-page h2')].map(h => h.textContent).join(',');`);
  assert(/Look/.test(groups) && /Printer/.test(groups) && /Updates/.test(groups), `Settings groups: ${groups}`);
});

test('Save asks where to put the file, and the next time starts in that folder', async (h) => {
  const s = h.context.saver,
    root = fs.mkdtempSync(path.join(path.dirname(process.env.SLOTFORGE_UI_TESTS!), 'saved-'));
  s.options.downloads = path.join(root, 'downloads');
  const prints = path.join(root, 'my prints'), asked: string[] = [];
  fs.mkdirSync(prints);
  // The answer a person would give in the window.
  s.options.ask = async (o) => {
    asked.push(o.defaultPath!);
    return { canceled: false, filePath: path.join(prints, 'saved-' + asked.length + path.extname(o.defaultPath!)) };
  };
  const until = async (n: number) => {
    for (let i = 0; i < 120 && !fs.existsSync(path.join(root, 'my prints', 'saved-' + n + '.slotfab')); i++) await new Promise((r) => setTimeout(r, 250));
    await s.queue;
  };
  await h.js(`document.querySelectorAll('dialog[open]').forEach((d) => d.close());`);
  await h.click('[data-action="mode-track"]');
  for (const n of [1, 2]) {
    await h.waitFor(`return document.querySelector('#app').getAttribute('aria-busy') !== 'true' && !document.querySelector('#app').hasAttribute('data-acting');`, 'Track Set');
    await h.click('[data-action="save"]');
    await until(n);
    assert(fs.statSync(path.join(prints, 'saved-' + n + '.slotfab')).size > 500, 'file ' + n + ' is not whole');
  }
  assert(path.dirname(asked[0]) === s.options.downloads, 'the first window started in ' + asked[0]);
  assert(path.dirname(asked[1]) === prints, 'the second window started in ' + asked[1]);
  const kept = JSON.parse(fs.readFileSync(path.join(h.context.app.getPath('userData'), 'save-folder.json'), 'utf8'));
  assert(kept.folder === prints, 'kept for the next start: ' + kept.folder);
  assert(s.waiting.size === 0, 'a temporary file is left');
  fs.rmSync(root, { recursive: true, force: true });
});

// any: what the page's script returns.
type Js = (body: string) => Promise<any>;

test('Thin walls colours the example enclosure and finds its thinnest wall', async (h) => {
  await h.js(`document.querySelectorAll('dialog[open]').forEach((d) => d.close());`);
  await h.click('[data-action="mode-editor"]');
  await h.waitFor(`return document.querySelector('#app').getAttribute('aria-busy') !== 'true' && !document.querySelector('#app').hasAttribute('data-acting');`, 'STL Edit to be ready', 30000);
  await h.click('.thickness-toggle');
  await h.waitFor(`return /Thinnest/.test(document.querySelector('.thickness-controls output').textContent);`, 'the walls measured', 60000);
  const said = await h.js(`return document.querySelector('.thickness-controls output').textContent;`);
  if (!/Thinnest \d/.test(String(said))) throw new Error('No thinnest wall: ' + said);
  await new Promise((r) => setTimeout(r, 500));
  await h.shot('thickness-view');
  // A thinner limit recolours without measuring again.
  await h.js(`const el = document.querySelector('.thickness-controls [type=number]'); el.value = '3'; el.dispatchEvent(new Event('input', { bubbles: true }));`);
  await new Promise((r) => setTimeout(r, 500));
  await h.shot('thickness-view-3mm');
  await h.click('.thickness-toggle');
});

test('Round all edges rounds every edge of the example enclosure, as an edit in the history', async (h) => {
  await h.js(`document.querySelectorAll('dialog[open]').forEach((d) => d.close());`);
  // A fresh example in STL Edit: the workshop enclosure, with posts, bores and a rim.
  await h.click('[data-action="mode-editor"]');
  await h.waitFor(`return document.querySelector('#app').getAttribute('aria-busy') !== 'true' && !document.querySelector('#app').hasAttribute('data-acting');`, 'STL Edit to be ready', 30000);
  await h.click('[data-section="whole"]');
  await h.waitFor(`return !!document.querySelector('#inspector [data-tab="reshape"]');`, 'the tools for the whole part');
  await h.click('#inspector [data-tab="reshape"]');
  await h.waitFor(`return !!document.querySelector('#settings-form [name="reshapeMode"]');`, 'the Round all edges settings');
  const set = (name: string, value: string) =>
    h.js(`const el = document.querySelector('#settings-form [name="${name}"]'); el.value = ${JSON.stringify(value)}; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));`);
  await set('reshapeMode', 'outside');
  await set('reshapeAmount', '1');
  // The live result, then applied as an edit in the history.
  // The live result: shown once nothing is being worked out any more.
  await new Promise((r) => setTimeout(r, 500));
  await h.waitFor(`return !/Updating/.test(document.body.innerText);`, 'the live result', 90000);
  await h.shot('reshape-round');
  await h.click('#settings-form [type="submit"], #settings-form button.primary');
  await h.waitFor(`return [...document.querySelectorAll('#history *')].some((el) => /Round edges 1 mm/.test(el.textContent));`, 'the edit in the history', 60000);
  await h.shot('reshape-applied');
});

test('Make a mould turns the example enclosure into two halves with keys and a pour hole', async (h) => {
  await h.js(`document.querySelectorAll('dialog[open]').forEach((d) => d.close());`);
  await h.click('[data-action="mode-editor"]');
  await h.waitFor(`return document.querySelector('#app').getAttribute('aria-busy') !== 'true' && !document.querySelector('#app').hasAttribute('data-acting');`, 'STL Edit to be ready', 30000);
  await h.click('[data-section="whole"]');
  await h.waitFor(`return !!document.querySelector('#inspector [data-tab="mould"]');`, 'the tools for the whole part');
  await h.click('#inspector [data-tab="mould"]');
  await h.waitFor(`return !!document.querySelector('#settings-form [name="mouldMargin"]');`, 'the Make a mould settings');
  await new Promise((r) => setTimeout(r, 500));
  await h.waitFor(`return !/Updating/.test(document.body.innerText);`, 'the live result', 90000);
  await h.click('#settings-form [type="submit"], #settings-form button.primary');
  await h.waitFor(`return [...document.querySelectorAll('#history *')].some((el) => /Mould/.test(el.textContent));`, 'the mould in the history', 90000);
  // The whole mould in view, cut through its middle: both halves, the cavity, a key and the pour hole.
  await h.js(`const b = Object.assign(document.createElement('button'), { hidden: true }); b.dataset.action = 'fit'; document.body.append(b); b.click(); b.remove();`);
  await h.click('#view-tools .section-toggle');
  await h.waitFor(`return /View only/.test(document.querySelector('.section-controls output').textContent);`, 'the section', 60000);
  await new Promise((r) => setTimeout(r, 1000));
  await h.shot('mould');
  await h.click('#view-tools .section-toggle');
  const names = await h.js(`return document.body.innerText;`);
  if (!/mould, upper/.test(String(names))) throw new Error('No upper half in the parts list');
});

test('Check and repair rebuilds a broken STL as one closed solid on the native engine', async (h) => {
  // A finely meshed ball with a few triangles missing (an STL that will not open as it is), opened through
  // Repair → Check and repair, as if picked from disk.
  // A window an earlier test left open would keep the rest of the page from being clicked.
  await h.js(`document.querySelectorAll('dialog[open]').forEach((d) => d.close());`);
  await h.click('[data-action="mode-editor"]');
  // Opening STL Edit builds its design first: a file can be opened once that is done.
  await h.waitFor(`return document.querySelector('#app').getAttribute('aria-busy') !== 'true' && !document.querySelector('#app').hasAttribute('data-acting');`, 'STL Edit to be ready', 30000);
  await h.js(`
    const tris = [];
    const rings = 24, steps = 48, r = 15;
    const at = (i, j) => { const a = Math.PI * i / rings, b = 2 * Math.PI * j / steps; return [r * Math.sin(a) * Math.cos(b), r * Math.sin(a) * Math.sin(b), r * Math.cos(a)]; };
    for (let i = 0; i < rings; i++) for (let j = 0; j < steps; j++) {
      const p = at(i, j), q = at(i + 1, j), s = at(i + 1, j + 1), t = at(i, j + 1);
      if (i > 0) tris.push([p, q, t]);
      if (i < rings - 1) tris.push([t, q, s]);
    }
    const kept = tris.filter((_, k) => k < 400 || k > 405);
    const bytes = new ArrayBuffer(84 + 50 * kept.length), view = new DataView(bytes);
    view.setUint32(80, kept.length, true);
    kept.forEach((tri, k) => tri.forEach((v, c) => v.forEach((x, d) => view.setFloat32(84 + 50 * k + 12 + 12 * c + 4 * d, x, true))));
    window.brokenBall = bytes;
  `);
  // Opened as soon as the page takes a file (it waits for its first build of STL Edit), tried every second.
  await h.waitFor(`
    if (document.querySelector('dialog.mesh-workbench')) return true;
    if (Date.now() - (window.lastTry || 0) < 1000) return false;
    window.lastTry = Date.now();
    const input = document.querySelector('#file');
    input.click = () => {};
    // Repair → Check and repair, through a button with its action (the menu item is drawn when the menu opens).
    const pick = Object.assign(document.createElement('button'), { hidden: true });
    pick.dataset.action = 'inspect-stl';
    document.body.append(pick);
    pick.click();
    pick.remove();
    // As a person would: the file is picked after the click has been handled.
    await new Promise((r) => setTimeout(r, 300));
    const files = new DataTransfer();
    files.items.add(new File([window.brokenBall], 'Broken ball.stl'));
    input.files = files.files;
    input.dispatchEvent(new Event('change'));
    return false;
  `, 'the Check and repair page', 60000);
  await h.waitFor(`return !!document.querySelector('dialog.mesh-workbench [data-rebuild-section]:not([hidden])');`, 'Rebuild to be offered', 30000);
  await h.shot('repair-rebuild-offered');
  const detail = await h.js(`return document.querySelector('dialog.mesh-workbench [data-detail]').value;`);
  assert(Number(detail) === 0.1, 'the detail to start at suits a 30 mm ball: ' + detail);
  await h.js(`const box = document.querySelector('dialog.mesh-workbench [data-rebuild]'); box.checked = true; box.dispatchEvent(new Event('change'));`);
  await h.waitFor(`return /Rebuilt as one closed solid/.test(document.querySelector('dialog.mesh-workbench [data-message]').textContent) && !document.querySelector('dialog.mesh-workbench [data-accept]').disabled;`, 'the rebuilt preview', 60000);
  assert(await h.js(`return document.querySelector('dialog.mesh-workbench [data-fill]').disabled;`), 'patching is off while rebuilding');
  await h.shot('repair-rebuilt');
  await h.click('dialog.mesh-workbench [data-accept]');
  await h.waitFor(`return !document.querySelector('dialog.mesh-workbench') && /^(29\\.9|30)/.test(document.querySelector('#selected-size')?.textContent ?? '');`, 'the rebuilt ball to open', 60000);
  await h.shot('repair-rebuilt-opened');
});

test('Check and repair thickens a single curved sheet into a closed wall', async (h) => {
  await h.js(`document.querySelectorAll('dialog[open]').forEach((d) => d.close());`);
  await h.click('[data-action="mode-editor"]');
  await h.waitFor(`return document.querySelector('#app').getAttribute('aria-busy') !== 'true' && !document.querySelector('#app').hasAttribute('data-acting');`, 'STL Edit to be ready', 30000);
  // A third of a tube's wall as one sheet, 40 mm long: a surface with no inside, like a scanned body panel.
  await h.js(`
    const tris = [], r = 20, around = 32, along = 20;
    const at = (i, j) => { const a = (Math.PI * 2 / 3) * (i / around) - Math.PI / 3; return [r * Math.sin(a), j * 2, r * Math.cos(a)]; };
    for (let i = 0; i < around; i++) for (let j = 0; j < along; j++) {
      const p = at(i, j), q = at(i + 1, j), s = at(i + 1, j + 1), t = at(i, j + 1);
      tris.push([p, q, s], [p, s, t]);
    }
    const bytes = new ArrayBuffer(84 + 50 * tris.length), view = new DataView(bytes);
    view.setUint32(80, tris.length, true);
    tris.forEach((tri, k) => tri.forEach((v, c) => v.forEach((x, d) => view.setFloat32(84 + 50 * k + 12 + 12 * c + 4 * d, x, true))));
    window.sheet = bytes;
    window.lastTry = 0;
  `);
  await h.waitFor(`
    if (document.querySelector('dialog.mesh-workbench')) return true;
    if (Date.now() - (window.lastTry || 0) < 1000) return false;
    window.lastTry = Date.now();
    const input = document.querySelector('#file');
    input.click = () => {};
    const pick = Object.assign(document.createElement('button'), { hidden: true });
    pick.dataset.action = 'inspect-stl';
    document.body.append(pick);
    pick.click();
    pick.remove();
    await new Promise((r) => setTimeout(r, 300));
    const files = new DataTransfer();
    files.items.add(new File([window.sheet], 'Body panel.stl'));
    input.files = files.files;
    input.dispatchEvent(new Event('change'));
    return false;
  `, 'the Check and repair page', 60000);
  await h.waitFor(`return !!document.querySelector('dialog.mesh-workbench [data-rebuild-section]:not([hidden])');`, 'Thicken to be offered', 30000);
  await h.js(`
    const d = document.querySelector('dialog.mesh-workbench');
    d.querySelector('[data-wall]').value = '1.5';
    d.querySelector('[data-thicken]').click();
  `);
  await h.waitFor(`return /closed wall/.test(document.querySelector('dialog.mesh-workbench').textContent);`, 'the thickened wall', 90000);
  await new Promise((r) => setTimeout(r, 800));
  await h.shot('repair-thickened');
  await h.js(`document.querySelectorAll('dialog[open]').forEach((d) => d.close());`);
});

async function run(win: BrowserWindow, context: UiContext): Promise<UiReport> {
  const wc = win.webContents;
  const js: Js = (body) => wc.executeJavaScript(`(async () => { ${body} })()`, true);
  const h = {
    context,
    js,
    click: (selector: string) => js(`const el = document.querySelector(${JSON.stringify(selector)}); if (!el) throw Error('No ' + ${JSON.stringify(selector)}); el.click();`),
    async waitFor(body: string, what: string, ms = 15000) {
      const end = Date.now() + ms;
      while (Date.now() < end) {
        if (await js(body).catch(() => false)) return;
        await new Promise((r) => setTimeout(r, 100));
      }
      throw Error('Timed out waiting for ' + what);
    },
    async shot(name: string) {
      const dir = process.env.SLOTFORGE_UI_SHOTS;
      if (!dir) return;
      await new Promise((r) => setTimeout(r, 300));
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, name + '.png'), (await wc.capturePage()).toPNG());
    },
  };
  // Wait for Foundry's Home before testing.
  await h.waitFor(`return !!document.querySelector('#home:not([hidden]) .home-tile');`, 'Foundry to open', 30000);
  const results: UiResult[] = [];
  for (const t of tests) {
    try {
      await t.fn(h);
      results.push({ name: t.name, ok: true });
    } catch (e: any) {
      // any: whatever the test threw.
      results.push({ name: t.name, ok: false, error: e.stack || e.message });
    }
  }
  return { results };
}

/** What main.cts hands the tests. */
export type UiContext = {
  app: App;
  where: DataLocation;
  updateCheck: UpdateCheck;
  /** Asks where a saved file goes. */
  saver: InstanceType<SaveFilesModule['SaveFiles']>;
  /** The links, files and folders the app would have opened (automated runs open none). */
  opened: string[];
};
export type Harness = {
  context: UiContext;
  js: Js;
  click(selector: string): Promise<unknown>;
  waitFor(body: string, what: string, ms?: number): Promise<void>;
  shot(name: string): Promise<void>;
};
export type UiTest = { name: string; fn: (h: Harness) => Promise<unknown> };
export type UiResult = { name: string; ok: boolean; error?: string };
export type UiReport = { results: UiResult[] };
/** What `require('./ui-tests.cts')` returns. */
export type UiTestsModule = { run: typeof run };
module.exports = { run };
