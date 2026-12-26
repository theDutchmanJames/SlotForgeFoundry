// Rows of houses ready to use. Only the settings of the row: its houses are
// made from them (geometry/terrace-maker.ts), and kept once it is saved.
export const TERRACE_PRESETS = [
  {
    id: 'row-canal', name: 'Canal street', note: 'A row of five tall brick houses, no two alike: stepped, curved and straight gables, small panes, shutters and flower boxes, with a shop here and there. Each house prints as a kit of its own',
    building: { kind: 'terrace', style: 'canal', count: 5, widthFrom: 72, widthTo: 92, storeysFrom: 3, storeysTo: 4, number: 7, shops: 'some' },
  },
  {
    id: 'row-hill', name: 'Brick terrace on a hill', note: 'Five brick houses under slates going down a sloping street, each a step lower than the last, with bay windows, chimneys and a corner house at the end',
    building: { kind: 'terrace', style: 'brick', count: 5, widthFrom: 78, widthTo: 96, storeysFrom: 2, storeysTo: 2, number: 3, shops: 'some', cornerRight: true, fall: 'right', drop: 6 },
  },
] as const;
export const TERRACE_IDS = TERRACE_PRESETS.map((p) => p.id);
