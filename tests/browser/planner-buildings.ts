import assert from 'node:assert/strict';
import { unzipSync, strFromU8 } from 'fflate';
import type { Locator, Page } from 'playwright-core';

/** A downloaded file: its suggested name and its bytes. */
interface Download {
  name: string;
  bytes: Buffer;
}
interface CheckPlannerBuildingsContext {
  page: Page;
  action: (k: string) => Locator;
  download: (trigger: Locator) => Promise<Download>;
  snap: (name: string) => Promise<unknown>;
}

// A building from the Library in a layout: placed along the track, seen in
// 3D, kept in the layout file and exported with the print kit. Runs after
// the Buildings checks, which save the Test garage in the Library.
export async function checkPlannerBuildings({ page, action, download, snap }: CheckPlannerBuildingsContext) {
  const panel = page.locator('#track-planner'),
    cmd = (k: string) => panel.locator('[data-pl="' + k + '"]');
  const field = (k: string) => panel.locator('[data-pl-field="' + k + '"]');
  const idle = () => page.waitForFunction(() => !document.querySelector('#track-planner')!.hasAttribute('aria-busy'));
  // A pack from the menu at the top of the list.
  const cmdPack = async (name: string) => {
    await panel.locator('[data-pl="pack-menu"]').click();
    await panel.locator('[data-pl-pack]').filter({ has: page.getByText(name, { exact: true }) }).click();
  };
  await action('mode-planner').click();
  await panel.waitFor();
  await cmd('new').click();
  await idle();
  await cmdPack('SlotForge Basic');
  for (let i = 0; i < 2; i++) {
    await panel.getByRole('button', { name: /^Full straight/ }).click();
    await idle();
  }
  // The saved building is listed; placed, it stands along the track.
  await cmd('shelf-homes').click();
  const saved = panel.locator('.pl-homes [data-home]').filter({ hasText: 'Test garage' });
  await saved.waitFor();
  await saved.click();
  await idle();
  await panel.locator('svg.planner-map [data-building]').waitFor();
  assert.match(await panel.locator('.pl-message').textContent() as string, /Test garage was placed/);
  assert.match(await panel.locator('.pl-selection').textContent() as string, /Test garage[\s\S]*Building · /);
  assert.match(await panel.locator('.pl-stats').textContent() as string, /1 building/);
  assert.match(await panel.locator('.pl-inventory').textContent() as string, /Test garage · building×12/);
  // Turned round, and stood along the track again.
  await cmd('b-turn').click();
  await idle();
  await cmd('b-snap').click();
  await idle();
  assert.match(await panel.locator('.pl-message').textContent() as string, /Standing along the track/);
  assert.match(await panel.locator('.pl-home-place summary').textContent() as string, /Clear of the track/);
  // Taller, for this layout only: opened on the Buildings page and brought back.
  await cmd('b-edit').click();
  await page.locator('#layout-return').waitFor();
  const depth = page.locator('#buildings-page [name="depth"]').first();
  const was = Number(await depth.inputValue());
  await depth.fill(String(was + 4));
  await page.locator('#layout-return button').click();
  await panel.locator('.pl-message').filter({ hasText: 'in this layout only' }).waitFor();
  assert.equal(await page.locator('#layout-return').isVisible(), false);
  assert.equal(JSON.parse((await download(action('save'))).bytes as unknown as string).buildings[0].building.depth, was + 4);
  await cmd('undo').click();
  await idle();
  // In 3D, beside the track.
  await cmd('solid').click();
  await idle();
  await snap('track-planner-building');
  await cmd('plan').click();
  await idle();
  // The kit has the building in a folder of its own, with its notes.
  await action('export-menu').click();
  await page.locator('[data-pl="export-kit"]').click();
  await page.locator('dialog.pl-segment:not(.pl-export)').waitFor();
  await cmd('segment-confirm').click();
  await idle();
  await action('export-menu').click();
  const kit = unzipSync((await download(page.locator('[data-pl="export-kit"]'))).bytes);
  const names = Object.keys(kit);
  assert.ok(names.includes('buildings/Test garage/01 Base plate.stl'), names.join(' '));
  assert.equal(names.filter((k) => /^buildings\/Test garage\/.*\.stl$/.test(k)).length, 12);
  assert.match(strFromU8(kit['buildings/Test garage/README.txt']), /Test garage · SlotForge Foundry building kit/);
  assert.match(strFromU8(kit['parts.csv']), /"Roller door","buildings\/Test garage\/08 Roller door\.stl","1","Test garage"/);
  const plan = JSON.parse(strFromU8(kit['layout.slotplan']));
  assert.equal(plan.buildings.length, 1);
  assert.equal(plan.buildings[0].building.width, 120);
  // Clicked in the plan it is chosen again; Delete takes it out.
  await panel.locator('svg.planner-map [data-building]').click();
  await cmd('remove').click();
  await idle();
  assert.equal(await panel.locator('svg.planner-map [data-building]').count(), 0);
  assert.equal(await panel.locator('.pl-stats').textContent().then((t) => /building/.test(t as string)), false);
  // A pit row: a garage over the end of every bay of a pit ladder, the track
  // running in through its open door.
  await cmd('new').click();
  await idle();
  await cmd('shelf-track').click();
  await cmdPack('SlotForge Basic Single Lane');
  await panel.getByRole('button', { name: /^Full straight/ }).click();
  await idle();
  await cmd('ladder').click();
  await page.locator('dialog.pl-ladder').waitFor();
  // With a garage over each bay, the bays are spaced as far apart as it needs:
  // closer, a garage would stand on the corner that brings the next bay in.
  await field('ladderGarage').selectOption({ label: 'Test garage' });
  await cmd('ladder-confirm').click();
  await idle();
  assert.match(await panel.locator('.pl-message').textContent() as string, /3 pit bays were added, [\d.,]+ mm apart to leave room for the garages[\s\S]*3 garages stand over the pit bays/);
  assert.equal(await panel.locator('svg.planner-map [data-building]').count(), 3);
  // One taken away and put back over its bay from the end stop.
  await panel.locator('svg.planner-map [data-building]').first().click();
  assert.match(await panel.locator('.pl-selection').textContent() as string, /over a pit bay/);
  await cmd('remove').click();
  await idle();
  assert.equal(await panel.locator('svg.planner-map [data-building]').count(), 2);
  const stops = panel.locator('svg.planner-map [data-node]').filter({ has: page.locator('title', { hasText: 'End stop' }) });
  for (let i = 0; i < 3; i++) {
    await stops.nth(i).click();
    await idle();
    if (await cmd('pit-one').count()) break;
  }
  await field('pitHome').selectOption({ label: 'Test garage' });
  await cmd('pit-one').click();
  await idle();
  assert.match(await panel.locator('.pl-message').textContent() as string, /A garage stands over the bay/);
  assert.equal(await panel.locator('svg.planner-map [data-building]').count(), 3);
  const row = JSON.parse((await download(action('save'))).bytes as unknown as string);
  assert.equal(row.buildings.length, 3);
  for (const entry of row.buildings) {
    assert.ok(entry.bay && row.nodes.some((n: { id: string }) => n.id === entry.bay), 'each garage keeps its bay');
    assert.equal(entry.building.door, 'open');
    assert.ok(entry.building.doorWidth >= entry.building.lane.width + 4);
  }
  // A garage over a bay moves with it, not by hand.
  await panel.locator('svg.planner-map [data-building]').first().dragTo(panel.locator('svg.planner-map'), { targetPosition: { x: 20, y: 150 } });
  await idle();
  assert.match(await panel.locator('.pl-message').textContent() as string, /moves with it/);
  await cmd('solid').click();
  await idle();
  await snap('track-planner-pit-row');
  await cmd('plan').click();
  await idle();
  console.log('✓ Track Planner places a building from the Library along the track, turns it, shows it in 3D, keeps it in the layout and exports it with the kit; a pit row puts a garage over every bay, the track running in through its open door');
}
