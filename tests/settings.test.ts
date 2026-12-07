import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanSettings, readSettingsForm, roleColours, PART_COLOURS, PRINTERS, DEFAULT_SETTINGS } from '../src/settings.ts';
import type { ThemeState } from '../src/app-theme.ts';

test('settings fall back to defaults field by field', () => {
  assert.deepEqual(cleanSettings(null), DEFAULT_SETTINGS);
  const s = cleanSettings({ printer: 'nope', plate: { width: 'x', depth: 300, margin: 4 }, infill: 500 });
  assert.equal(s.printer, 'custom');
  assert.deepEqual(s.plate, { width: 200, depth: 300, margin: 4 });
  assert.equal(s.infill, DEFAULT_SETTINGS.infill);
});

test('a margin that would leave no plate is dropped', () => {
  assert.equal(cleanSettings({ plate: { width: 20, depth: 20, margin: 10 } }).plate.margin, 0);
});

test('choosing a printer fills the plate; editing the plate makes it custom', () => {
  const form = (values: object) => ({
    elements: Object.fromEntries(Object.entries(values).map(([k, value]) => [k, { value }])),
  }) as unknown as HTMLFormElement;
  const base = {
    printer: 'bambu-a1',
    width: 200,
    depth: 200,
    margin: 0,
    material: 'pla',
    infill: 100,
    spoolPrice: 0,
    braidSpare: 50,
  };
  const picked = readSettingsForm(form(base), DEFAULT_SETTINGS, 'printer');
  const a1 = PRINTERS.find((p) => p.id === 'bambu-a1')!;
  assert.deepEqual(picked.plate, { width: a1.width, depth: a1.depth, margin: 0 });
  const edited = readSettingsForm(form({ ...base, width: 240 }), picked, 'width');
  assert.equal(edited.printer, 'custom');
  assert.equal(edited.plate.width, 240);
  // A cleared field keeps the last value instead of a factory default or zero.
  const cleared = readSettingsForm(form({ ...base, width: '', margin: '', braidSpare: '' }), { ...edited, braidSpare: 80 }, 'width');
  assert.equal(cleared.plate.width, 240);
  assert.equal(cleared.plate.margin, 0);
  assert.equal(cleared.braidSpare, 80);
});

test('each settings group says what it holds', async () => {
  const { settingsSummary } = await import('../src/settings.ts');
  const s = cleanSettings({ plate: { width: 240, depth: 220, margin: 5 }, material: 'petg', infill: 40 });
  assert.equal(settingsSummary('printer', s, { theme: 'dark' }), '240 × 220 mm · 5 mm margin');
  assert.equal(settingsSummary('printer', cleanSettings({ plate: { width: 200, depth: 200, margin: 0 } }), {} as ThemeState), '200 × 200 mm');
  assert.equal(settingsSummary('shopping', s, {} as ThemeState), 'PETG · 40 % fill');
  assert.equal(settingsSummary('look', s, { theme: 'dark' }), 'Dark');
});

test('part colours: only your own are kept, checked; the view gets them by role, clips with their keepers', () => {
  const s = cleanSettings({ ...DEFAULT_SETTINGS, colours: { road: '#112233', border: '#4B6152', clip: '#ABCDEF', fence: 'red', nope: '#000000' } });
  assert.deepEqual(s.colours, { road: '#112233', clip: '#abcdef' }, 'the shipped border colour, a name and an unknown part are not kept');
  assert.deepEqual(roleColours(s), { road: 0x112233, clip: 0xabcdef, retainer: 0xabcdef });
  assert.deepEqual(cleanSettings(null).colours, {});
  // Read from the form: every colour field, the shipped ones dropped again.
  const fields: Record<string, { value: string }> = { printer: { value: 'custom' }, width: { value: '200' }, depth: { value: '200' }, margin: { value: '0' }, material: { value: 'pla' }, infill: { value: '100' }, spoolPrice: { value: '0' }, braidSpare: { value: '50' } };
  for (const [key, , , , shipped] of PART_COLOURS) fields['colour-' + key] = { value: key === 'body' ? '#ff8800' : shipped };
  const read = readSettingsForm({ elements: fields } as unknown as HTMLFormElement, s, 'colour-body');
  assert.deepEqual(read.colours, { body: '#ff8800' }, 'road and clips set back to their shipped colours are dropped');
});

test('part colours: guard rails and barriers apart', async () => {
  const { colourRole } = await import('../src/viewport.ts');
  for (const id of ['post-outer-1', 'rail-outer-1-a', 'rail-inner-2', 'cover-outer-3', 'p4/rail-outer-1-b']) assert.equal(colourRole({ id, role: 'barrier' }), 'guardRail', id);
  for (const id of ['barrier-inner-1', 'board-outer-2']) assert.equal(colourRole({ id, role: 'barrier' }), 'barrier', id);
  assert.equal(colourRole({ id: 'rail-outer-1', role: 'fence' }), 'fence', 'only barriers are split');
  const s = cleanSettings({ ...DEFAULT_SETTINGS, colours: { guardRail: '#ff0000', barrier: '#0000ff' } });
  assert.deepEqual(roleColours(s), { guardRail: 0xff0000, barrier: 0x0000ff });
});
