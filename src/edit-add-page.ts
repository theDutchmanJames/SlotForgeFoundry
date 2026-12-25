// Add a part: a full page with every way to put something on the plate.
import { addDetail, addPageMarkup, isShapeCard } from './edit-menus.ts';
import { listenFriendlyControls, mountFriendlyControls } from './friendly-controls.ts';
import { helpPill } from './help-pill.ts';

type Sizes = Record<string, string | number>;
interface AddPageOptions {
  /** The size settings of a basic shape, with what is filled in so far. */
  sizes(id: string, filled: Sizes): string;
  /** A basic shape goes on the model with these sizes. */
  onShape(id: string, filled: Sizes): void;
}
export function openAddPage({ sizes, onShape }: AddPageOptions) {
  const dialog = document.createElement('dialog');
  dialog.className = 'custom-track-editor add-pieces add-part';
  dialog.setAttribute('aria-label', 'Add a part');
  dialog.innerHTML = addPageMarkup();
  dialog.querySelector('header')!.insertAdjacentHTML('beforeend', helpPill('editor/add'));
  document.querySelector('#app')!.append(dialog);
  const all = <T extends HTMLElement>(selector: string) => [...dialog.querySelectorAll<T>(selector)];
  const form = () => dialog.querySelector('form')!; // drawn with every card
  let shown = '',
    group = 'all';
  const filled = (): Sizes =>
    Object.fromEntries(
      [...(form().elements as unknown as Iterable<HTMLInputElement>)].filter((el) => el.name).map((el) => [el.name, el.type === 'number' ? el.valueAsNumber : el.value]),
    );
  function draw(id: string, values: Sizes = {}) {
    shown = id;
    for (const card of all('[data-ap-card]')) card.setAttribute('aria-pressed', String(card.dataset.apCard === id));
    let settings = '';
    if (isShapeCard(id)) {
      const box = document.createElement('div');
      box.innerHTML = sizes(id, values);
      // The card is the shape, and its place is for the model.
      box.querySelector('[name="primitiveShape"]')!.closest('details')!.remove();
      box.querySelector('[name="shapeX"]')!.closest('details')!.remove();
      settings = box.innerHTML;
    }
    const { body, foot } = addDetail(id, settings);
    dialog.querySelector('.pc-body')!.innerHTML = body;
    dialog.querySelector('footer')!.innerHTML = foot;
    for (const [name, value] of Object.entries(values)) {
      const el = form().elements.namedItem(name) as HTMLInputElement | null;
      if (el) el.value = Number.isNaN(value) ? '' : String(value);
    }
    mountFriendlyControls(form());
  }
  function find() {
    const words = dialog.querySelector<HTMLInputElement>('[data-ap-search]')!.value.toLowerCase().split(/\s+/).filter(Boolean);
    let found = 0;
    for (const section of all('[data-ap-section]')) {
      let here = 0;
      for (const card of section.querySelectorAll<HTMLElement>('[data-ap-card]')) {
        const text = card.textContent!.toLowerCase();
        card.hidden = !words.every((w) => text.includes(w));
        if (!card.hidden) here++;
      }
      section.hidden = !here || (group !== 'all' && section.dataset.apSection !== group);
      if (!section.hidden) found += here;
    }
    dialog.querySelector<HTMLElement>('[data-ap-none]')!.hidden = found > 0;
  }
  function put() {
    if (!isShapeCard(shown)) return void dialog.close(); // its button does the rest
    if (!form().reportValidity()) return;
    const values = filled();
    dialog.close();
    onShape(shown, values);
  }
  listenFriendlyControls(dialog);
  dialog.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('button');
    if (!b) return;
    if (b.dataset.apCard) draw(b.dataset.apCard);
    else if (b.dataset.apGroup) {
      group = b.dataset.apGroup;
      for (const g of all('[data-ap-group]')) g.setAttribute('aria-pressed', String(g === b));
      find();
      dialog.querySelector('.pc-cards')!.scrollTop = 0;
    } else if ('apClose' in b.dataset) dialog.close();
    else if ('apPut' in b.dataset) put();
  });
  dialog.addEventListener('dblclick', (e) => {
    if ((e.target as Element).closest('[data-ap-card]')) dialog.querySelector<HTMLElement>('[data-ap-put]')!.click();
  });
  dialog.addEventListener('change', (e) => {
    // Which part it joins or cuts is asked only then.
    if ((e.target as HTMLInputElement).name === 'creationResult') draw(shown, filled());
  });
  dialog.addEventListener('submit', (e) => {
    e.preventDefault();
    put();
  });
  dialog.addEventListener('input', (e) => {
    if ((e.target as Element).matches('[data-ap-search]')) find();
  });
  dialog.addEventListener('close', () => dialog.remove());
  draw('box');
  dialog.showModal();
  dialog.querySelector<HTMLElement>('[data-ap-card="box"]')!.focus();
}
