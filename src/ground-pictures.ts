// The pictures of the ground's and the rocks' settings, packed into the app
// (made by scripts/ground-pictures.ts).
import { PICKS } from './friendly-controls.ts';
import { GROUND_PICKS, setPictures } from './panel-pictures.ts';

const files = import.meta.glob<string>('./assets/ground/*.webp', { eager: true, query: '?inline', import: 'default' });
setPictures(Object.fromEntries(Object.entries(files).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -5), url])));
Object.assign(PICKS, GROUND_PICKS);
