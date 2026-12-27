// The user's own picture on a sign, as a field of the Buildings page: a button
// to choose an SVG file, what was read of it, and a menu for each of its paints.
// The file is read as text by drawings/sign-picture.ts and never put in the page:
// what is drawn here is made of the numbers of the picture it gives.
import { faceOf, readSignPicture, repaint, SVG_MOST } from './drawings/sign-picture.ts';
import { hexText } from './building-colours.ts';
import { PICTURE_PAINTS, pictureColours, readPicture } from './geometry/signs-picture.ts';
import { esc } from './ui.ts';

const nameOf = (id: string) => PICTURE_PAINTS.find(([q]) => q === id)?.[1] ?? id;
function preview(text: string) {
  const p = readPicture(text);
  return `<svg class="bd-picture-view" viewBox="0 0 ${p.width} ${p.height}" role="img" aria-label="Your picture"><g transform="matrix(1 0 0 -1 0 ${p.height})">${p.shapes.map((s) => `<path fill="${hexText(faceOf(s.colour))}" fill-rule="${s.whole ? 'nonzero' : 'evenodd'}" d="${s.loops.map((r) => 'M' + r.map((q) => q.join(' ')).join('L') + 'Z').join('')}"/>`).join('')}</g></svg>`;
}
/** The field; `note` is what the user should know of the file just read. */
export function pictureField(name: string, label: string, value: string, off = '', note = '') {
  const colours = value ? pictureColours(value) : [];
  return `<div class="bd-picture" data-bd-picture-field data-label="${esc(label)}"${off}><span class="bd-picture-label">${esc(label)}</span><input type="hidden" name="${name}" value="${esc(value)}">${value ? preview(value) : ''}<div class="bd-picture-buttons"><button type="button" class="sf-btn" data-bd-picture>${value ? 'Choose another file' : 'Choose an SVG file'}</button>${value ? '<button type="button" class="sf-btn" data-bd-picture-off>Take it off</button>' : ''}</div>${colours.map((c, i) => `<label class="bd-row field"><span>Paint ${i + 1}</span><select data-bd-picture-paint="${c}">${PICTURE_PAINTS.map(([id]) => `<option value="${id}"${id === c ? ' selected' : ''}>${nameOf(id)}</option>`).join('')}</select></label>`).join('')}<p class="bd-hint hint">${esc(note) || (value ? 'The building keeps the picture: the file is no longer needed. Lines that would be thinner than 0.8 mm are left out.' : 'Plain filled shapes in up to four colours.')}</p></div>`;
}
/** Listens for the fields within a form: each change goes through its hidden input, as if it were typed. */
export function listenPictures(form: HTMLElement, fail: (why: string) => void) {
  const set = (box: HTMLElement, value: string, note = '') => {
    const input = box.querySelector<HTMLInputElement>('input[type="hidden"]')!, name = input.name, off = box.hidden ? ' hidden' : '';
    box.outerHTML = pictureField(name, box.dataset.label ?? '', value, off, note);
    form.querySelector<HTMLInputElement>(`input[name="${name}"]`)?.dispatchEvent(new Event('change', { bubbles: true }));
  };
  form.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-bd-picture], [data-bd-picture-off]'), box = b?.closest<HTMLElement>('[data-bd-picture-field]');
    if (!b || !box) return;
    if (b.dataset.bdPictureOff !== undefined) return set(box, '');
    const name = box.querySelector<HTMLInputElement>('input[type="hidden"]')!.name, file = document.createElement('input');
    file.type = 'file';
    file.accept = '.svg,image/svg+xml';
    file.addEventListener('change', async () => {
      const f = file.files?.[0];
      if (!f) return;
      try {
        if (f.size > SVG_MOST * 2) throw Error('This file is too large for a picture on a sign: at most 1.5 MB. Choose a simpler drawing.');
        const read = readSignPicture(await f.text()), now = form.querySelector<HTMLInputElement>(`input[name="${name}"]`)?.closest<HTMLElement>('[data-bd-picture-field]');
        // The add-on may have gone while the file was read.
        if (now) set(now, read.picture, 'In ' + read.colours.join(', ').toLowerCase() + '. ' + read.notes.join(' '));
      } catch (err) {
        fail((err as Error).message);
      }
    });
    file.click();
  });
  form.addEventListener('change', (e) => {
    const s = e.target as HTMLSelectElement, box = s.closest<HTMLElement>('[data-bd-picture-field]');
    if (!box || s.dataset.bdPicturePaint === undefined) return;
    e.stopPropagation();
    set(box, repaint(box.querySelector<HTMLInputElement>('input[type="hidden"]')!.value, s.dataset.bdPicturePaint, s.value));
  }, true);
}
