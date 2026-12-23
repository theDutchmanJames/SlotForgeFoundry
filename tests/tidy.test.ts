// Tests leave no folder behind, also when they fail (tests/tidy.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const tidyUrl = new URL('./tidy.ts', import.meta.url).href;
const endings = {
  'the test ends': { code: '', status: 0 },
  'the test fails': { code: "throw Error('failed');", status: 1 },
  'an error nobody caught ends it': {
    code: "Promise.reject(Error('late')); await new Promise((r) => setTimeout(r, 5000));",
    status: 1,
  },
  'it is tidied twice': { code: 'tidy(process.argv[1]);', status: 0 },
};
for (const [name, { code, status }] of Object.entries(endings))
  test('a test folder is removed when ' + name, (t) => {
    const base = mkdtempSync(join(tmpdir(), 'foundry-tidy-'));
    t.after(() => rmSync(base, { recursive: true, force: true }));
    const dir = join(base, 'own');
    mkdirSync(join(dir, 'inner'), { recursive: true });
    writeFileSync(join(dir, 'inner', 'file.txt'), 'x');
    const script = `import { tidy } from ${JSON.stringify(tidyUrl)}; tidy(process.argv[1]); ${code}`;
    const run = spawnSync(process.execPath, ['--input-type=module', '-e', script, dir], { encoding: 'utf8' });
    assert.equal(run.status, status, run.stderr);
    assert.equal(existsSync(dir), false, 'the folder is gone');
    assert.equal(existsSync(base), true, 'and only that folder');
  });
