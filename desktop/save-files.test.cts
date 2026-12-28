'use strict';
const test: typeof import('node:test') = require('node:test');
const assert: typeof import('node:assert/strict') = require('node:assert/strict');
const fs: typeof import('node:fs') = require('node:fs');
const os: typeof import('node:os') = require('node:os');
const path: typeof import('node:path') = require('node:path');
const { SaveFiles }: import('./save-files.cts').SaveFilesModule = require('./save-files.cts');
type TestContext = import('node:test').TestContext;

function setUp(t: TestContext) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'foundry-save-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = (name: string) => (fs.mkdirSync(path.join(root, name)), path.join(root, name));
  const profile = dir('profile'), downloads = dir('downloads'), prints = dir('prints');
  const asked: string[] = [], failed: string[] = [], answers: string[] = [], filters: string[] = [];
  let open = 0, most = 0, n = 0;
  const start = () =>
    new SaveFiles({
      profile,
      downloads,
      ask: async (o) => {
        asked.push(o.defaultPath!);
        filters.push(o.filters![0].name);
        most = Math.max(most, ++open);
        await new Promise((r) => setTimeout(r, 5));
        open--;
        const filePath = answers.shift() ?? '';
        return { canceled: !filePath, filePath };
      },
      failed: (name) => failed.push(name),
    });
  const temp = (text: string) => {
    const f = path.join(root, `t${n++}.tmp`);
    fs.writeFileSync(f, text);
    return f;
  };
  return { profile, downloads, prints, asked, failed, answers, filters, start, temp, most: () => most };
}

test('the first save starts in Downloads, the next in the folder used last, also after a restart', async (t) => {
  const s = setUp(t), a = s.start(), temp = s.temp('one');
  s.answers.push(path.join(s.prints, 'mine.stl'), path.join(s.prints, 'kit.zip'));
  await a.save(temp, 'road.stl');
  await a.save(s.temp('two'), 'kit.zip');
  await s.start().save(s.temp('three'), 'club.slotplan');
  assert.deepEqual(s.asked, [path.join(s.downloads, 'road.stl'), path.join(s.prints, 'kit.zip'), path.join(s.prints, 'club.slotplan')]);
  assert.deepEqual(s.filters, ['STL model', 'ZIP folder', 'SlotForge Foundry layout']);
  assert.equal(fs.readFileSync(path.join(s.prints, 'mine.stl'), 'utf8'), 'one');
  assert.equal(fs.existsSync(temp), false);
});

test('files saved together are asked for one at a time, each in the folder of the one before', async (t) => {
  const s = setUp(t), a = s.start();
  s.answers.push(path.join(s.prints, 'a.stl'), path.join(s.prints, 'b.stl'));
  await Promise.all([a.save(s.temp('1'), 'a.stl'), a.save(s.temp('2'), 'b.stl')]);
  assert.equal(s.most(), 1);
  assert.equal(s.asked[1], path.join(s.prints, 'b.stl'));
});

test('cancelling saves nothing, removes the temporary file and keeps the folder', async (t) => {
  const s = setUp(t), a = s.start(), temp = s.temp('1');
  a.remember(s.prints);
  await a.save(temp, 'road.stl');
  assert.equal(a.folder(), s.prints);
  assert.equal(fs.existsSync(temp), false);
  assert.deepEqual(fs.readdirSync(s.prints), []);
});

test('a folder that is gone, or a damaged file, falls back to Downloads', (t) => {
  const s = setUp(t);
  s.start().remember(s.prints);
  assert.equal(s.start().folder(), s.prints);
  fs.rmdirSync(s.prints);
  assert.equal(s.start().folder(), s.downloads);
  for (const text of ['{', 'null', '{"folder":5}', '{"folder":"prints"}']) {
    fs.writeFileSync(path.join(s.profile, 'save-folder.json'), text);
    assert.equal(s.start().folder(), s.downloads, text);
  }
});

test('a file that cannot be written is said, and the next one is still asked for', async (t) => {
  const s = setUp(t), a = s.start();
  s.answers.push(path.join(s.prints, 'no such folder', 'a.stl'), path.join(s.prints, 'b.stl'));
  await Promise.all([a.save(s.temp('1'), 'a.stl'), a.save(s.temp('2'), 'b.stl')]);
  assert.deepEqual(s.failed, ['a.stl']);
  assert.equal(s.asked[1], path.join(s.downloads, 'b.stl'), 'the folder that failed is not remembered');
  assert.equal(fs.readFileSync(path.join(s.prints, 'b.stl'), 'utf8'), '2');
});

test('quitting with the window open leaves no temporary files', async (t) => {
  const s = setUp(t), a = s.start(), temps = [s.temp('1'), s.temp('2')];
  const done = Promise.all(temps.map((f) => a.save(f, 'road.stl')));
  a.clear();
  assert.ok(temps.every((f) => !fs.existsSync(f)));
  await done;
});
