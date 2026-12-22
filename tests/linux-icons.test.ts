import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LINUX_ICON_SIZES } from '../scripts/linux-icons.ts';

const root = join(import.meta.dirname, '..');

// Linux desktops only look in the hicolor sizes up to 512 px, so the Linux
// packages must get a folder of sizes, not the lone 1024 px icon.
test('Linux packages get the icon in every standard size', () => {
  const build = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).build;
  const folder = join(root, build.linux.icon);
  assert.ok(!build.linux.icon.endsWith('.png'), 'linux.icon must name the folder of sizes');
  assert.ok(LINUX_ICON_SIZES.includes(512) && LINUX_ICON_SIZES.includes(16));
  for (const size of LINUX_ICON_SIZES) {
    const file = join(folder, `${size}x${size}.png`);
    assert.ok(existsSync(file), `missing ${size}x${size}.png; run npm run icons`);
    const png = readFileSync(file);
    assert.equal(png.readUInt32BE(16), size, `${size}x${size}.png width`);
    assert.equal(png.readUInt32BE(20), size, `${size}x${size}.png height`);
  }
});
