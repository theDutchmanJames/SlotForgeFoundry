// The "? Help F1" pill that every page and tool window carries. It says which page or tool it stands on;
// main.ts opens the Help drawer with that article, on a click or on F1.
export const helpPill = (tool: string) =>
  `<button type="button" class="help-pill" data-help-here="${tool}" title="Help for this page (F1)" aria-label="Help for this page"><span class="q" aria-hidden="true">?</span>Help<kbd aria-hidden="true">F1</kbd></button>`;
