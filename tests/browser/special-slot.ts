import assert from 'node:assert/strict';
import { newProject, type Project } from '../../src/project.ts';
import { specialTrackParams } from '../../src/special-pieces.ts';
import { starterPack } from '../../src/library-profile.ts';
import { openPackCreator } from './track-pack-creator.ts';
import type { Locator, Page } from 'playwright-core';

interface Checks {
  page: Page;
  action: (name: string) => Locator;
  tab: (name: string) => Locator;
  input: (name: string) => Locator;
  live: (state?: string) => Promise<void>;
  download: (trigger: Locator) => Promise<{ name: string; bytes: Buffer }>;
  openProject: (buffer: Buffer, name: string) => Promise<void>;
  openSection: (name: string) => Promise<void>;
}

// Off-centre slots on a diamond crossing and a pit, set in Track Set, and on
// a flowing curve, set in its drawing.
export async function checkSpecialSlots({ page, action, tab, input, live, download, openProject, openSection }: Checks) {
  const saved = async () => JSON.parse((await download(action('save'))).bytes as unknown as string).track;
  const slot = (mm: number) => ({ version: 1, edge: 'outer', startMm: mm, endMm: mm });
  const straight = structuredClone(starterPack(1).pieces[0].track.params);
  for (const type of ['diamond', 'pit']) {
    const project = newProject() as Project;
    project.name = type + ' slot test';
    project.track = { params: specialTrackParams(type, { ...straight, slotPosition: slot(30) }), plan: null, sourceName: type };
    await openProject(Buffer.from(JSON.stringify(project)), type + '-slot.slotfab');
    await tab('geometry').click();
    await openSection('Lane layout');
    const group = page.locator('#settings-form [data-slot-position]');
    assert.equal(await group.isVisible(), true, type);
    assert.equal(await group.locator('[data-slot-mode]').inputValue(), 'off', type);
    assert.equal(await input('slotStart').inputValue(), '30', type);
    // One distance, the same at both ends.
    assert.equal(await group.locator('[data-slot-end]').isVisible(), false, type);
    assert.match(await group.locator('[data-slot-curve]').innerText(), /A diamond crossing or a pit keeps one slot position, the same at both ends\./);
    await input('slotStart').fill('25');
    await live();
    assert.equal(await page.locator('#live-status').getAttribute('data-state'), 'ready', type);
    assert.deepEqual((await saved()).params.slotPosition, slot(25), type);
  }

  // Create a track piece: the diamond and the pit show the slot with one
  // distance; the other specials do not show it.
  const creator = await openPackCreator(page, action, 'Off-centre specials', {
    packWidth: 100, packLanes: 1, packR1: 150, packAngle: 30,
  });
  const group = creator.locator('[data-slot-position]');
  for (const [special, shown] of [['diamond', true], ['hairpin', false], ['pit', true], ['chicane', false]] as [string, boolean][]) {
    await creator.locator('[data-special="' + special + '"]').click();
    assert.equal(await group.isVisible(), shown, special);
    if (shown) {
      await group.locator('[data-slot-mode]').selectOption('off');
      assert.equal(await group.locator('[data-slot-end]').isVisible(), false, special);
      assert.match(await group.locator('[data-slot-curve]').innerText(), /keeps one slot position/, special);
      await group.locator('[data-slot-mode]').selectOption('centre');
    }
  }
  await creator.getByRole('button', { name: 'Cancel' }).click();
  await creator.waitFor({ state: 'detached' });
  const library = page.locator('dialog.track-library');
  if (await library.isVisible()) await library.locator('[data-lib="close"]').click();
  await action('mode-track').click();

  // A flowing curve sets its slot in its drawing.
  const project = newProject() as Project;
  project.name = 'Flowing slot test';
  project.track = {
    params: { ...straight, kind: 'import' },
    custom: { shape: 'flowing', version: 1, controlPoints: [[0, 0], [150, 0], [250, 200], [400, 200]] },
    plan: null,
    sourceName: 'Off-centre bend',
  };
  await openProject(Buffer.from(JSON.stringify(project)), 'flowing-slot.slotfab');
  await tab('geometry').click();
  await action('edit-custom').click();
  const dialog = page.locator('dialog.custom-track-editor');
  const field = (name: string) => dialog.locator('[name="' + name + '"]');
  const choice = dialog.locator('[data-ct-slot]');
  assert.equal(await choice.inputValue(), '');
  assert.equal(await dialog.locator('[data-ct-slot-fields]').isVisible(), false);
  await choice.selectOption('outer');
  // Starting where a centred slot is: half the 100 mm road.
  assert.deepEqual([await field('ctSlotStart').inputValue(), await field('ctSlotEnd').inputValue()], ['50', '50']);
  await field('ctSlotStart').fill('30');
  await field('ctSlotEnd').fill('30');
  const lane = dialog.locator('.ct-lane').first();
  await page.waitForFunction((el) => el.getAttribute('points')?.startsWith('0,20 '), await lane.elementHandle());
  // Too near the edge, and the dialog says so.
  await field('ctSlotEnd').fill('3');
  await dialog.locator('.ct-error').filter({ hasText: 'The slot at end B is 3 mm from the left edge' }).waitFor();
  await field('ctSlotEnd').fill('30');
  await dialog.getByRole('button', { name: 'Use track piece' }).click();
  await dialog.waitFor({ state: 'detached' });
  const track = await saved();
  assert.deepEqual(track.params.slotPosition, slot(30));
  assert.ok(Math.abs(track.plan.lanes[0][0][1] - 20) < 1e-9);
  // Track Set does not call it a centred lane; the drawing reopens with it.
  await tab('geometry').click();
  await openSection('Lane layout');
  assert.equal(await page.locator('[data-centred-lane]').isVisible(), false);
  await action('edit-custom').click();
  assert.equal(await choice.inputValue(), 'outer');
  assert.equal(await field('ctSlotStart').inputValue(), '30');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await dialog.waitFor({ state: 'detached' });
  console.log('✓ Off-centre slots: a diamond and a pit set in Track Set and the creator with one distance; a flowing curve set in its drawing, refused too near the edge, saved and reopened');
}
