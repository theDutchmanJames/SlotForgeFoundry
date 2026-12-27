// The thumbnail of each standard building, packed into the app as data URLs
// (rendered by scripts/preset-thumbnails.ts). A preset without one shows its
// name alone.
const files = import.meta.glob<string>('./assets/presets/*.webp', { eager: true, query: '?inline', import: 'default' });
const THUMBS = Object.fromEntries(Object.entries(files).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -5), url]));
export const presetThumb = (id: string) => THUMBS[id] ?? null;
// The buildings of a set in one style, in the set's colours (the same script with --sets).
const setFiles = import.meta.glob<string>('./assets/sets/*.webp', { eager: true, query: '?inline', import: 'default' });
export const setPicture = (set: string, id: string) => setFiles[`./assets/sets/${set}-${id}.webp`] ?? null;
