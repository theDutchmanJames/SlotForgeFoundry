// Writes the app icon in the standard Linux sizes to desktop/build/icons.
// Linux desktops look up app icons in the hicolor sizes up to 512 px, so a
// lone 1024 px icon shows as a blank one there. electron-builder installs
// every "<size>x<size>.png" in the folder that build.linux.icon names.
// Run it again after changing desktop/build/icon.png: npm run icons
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

export const LINUX_ICON_SIZES = [16, 24, 32, 48, 64, 96, 128, 256, 512];

const root = join(import.meta.dirname, '..');
const source = join(root, 'desktop', 'build', 'icon.png');
const out = join(root, 'desktop', 'build', 'icons');

if (import.meta.main) {
  mkdirSync(out, { recursive: true });
  for (const size of LINUX_ICON_SIZES) {
    await sharp(source)
      .resize(size, size, { kernel: 'lanczos3' })
      .png({ compressionLevel: 9 })
      .toFile(join(out, `${size}x${size}.png`));
  }
  console.log(`Wrote ${LINUX_ICON_SIZES.length} icons to ${out}`);
}
