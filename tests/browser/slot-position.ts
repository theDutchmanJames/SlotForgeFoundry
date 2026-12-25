import assert from 'node:assert/strict';
import { parseSTL } from '../../src/editor.ts';
import { newProject } from '../../src/project.ts';
import type { Locator, Page } from 'playwright-core';
import type { Wasm } from '../../src/types.ts';

interface Checks {
  page: Page;
  wasm: Wasm;
  action: (name: string) => Locator;
  tab: (name: string) => Locator;
  input: (name: string) => Locator;
  live: (state?: string) => Promise<void>;
  download: (trigger: Locator) => Promise<{ name: string; bytes: Buffer }>;
  downloadSelected: () => Promise<{ name: string; bytes: Buffer }>;
  openProject: (buffer: Buffer, name: string) => Promise<void>;
  openSection: (name: string) => Promise<void>;
  waitText: (selector: string, text: string) => Promise<void>;
  snap: (name: string) => Promise<void>;
}

// Slot position, through the real controls: a single-lane straight whose slot
// runs from 35 mm to 145 mm from the left edge of a 200 mm road.
export async function checkSlotPosition({
  page,
  wasm,
  action,
  tab,
  input,
  live,
  download,
  downloadSelected,
  openProject,
  openSection,
  waitText,
  snap,
}: Checks) {
  const saved = async () =>
    JSON.parse((await download(action('save'))).bytes as unknown as string).track.params;
  const slot = { version: 1, edge: 'outer', startMm: 35, endMm: 145 };
  const pathPoints = (d: string | null) =>
    [...d!.matchAll(/[ML]\s*(-?[\d.]+)[ ,](-?[\d.]+)/g)].map((m) => [+m[1], +m[2]]);

  const project = newProject();
  project.name = 'Slot position test';
  Object.assign(project.track.params, {
    kind: 'straight',
    length: 300,
    width: 200,
    lanes: 1,
    laneSpacing: 100,
    borderSide: 'none',
    borderSegments: 1,
    joint: 'clips',
    connectorCounts: { seamClips: 2 },
  });
  await openProject(Buffer.from(JSON.stringify(project)), 'slot-position.slotfab');

  // ---- The inspector: edit the open straight.
  await tab('geometry').click();
  await openSection('Lanes');
  const group = page.locator('#settings-form [data-slot-position]');
  const mode = group.locator('[data-slot-mode]');
  const notes = group.locator('[data-slot-notes]');
  const error = page.locator('#live-status[data-state="error"]');
  assert.equal(await mode.inputValue(), 'centre');
  assert.equal(await group.locator('[data-slot-options]').isVisible(), false);
  assert.equal(await page.locator('[data-centred-lane]').isVisible(), true);
  await mode.selectOption('off');
  assert.equal(await input('slotEdge').inputValue(), 'outer');
  assert.equal(await input('slotEdge').locator('option:checked').textContent(), 'Left edge');
  assert.equal(await group.locator('[data-slot-looking]').isVisible(), true);
  assert.equal(await page.locator('[data-centred-lane]').isVisible(), false);
  // Restore brings the unapplied choice back to Centred.
  await live();
  await action('restore').click();
  await live('idle');
  assert.equal(await mode.inputValue(), 'centre');
  assert.equal(await group.locator('[data-slot-options]').isVisible(), false);
  await mode.selectOption('off');
  // A second lane offers the Lanes choice and numbers the slots; one lane does not.
  const lanesChoice = group.locator('[data-slot-lanes-choice]');
  assert.equal(await lanesChoice.isVisible(), false);
  await input('lanes').fill('2');
  await lanesChoice.waitFor();
  assert.equal(await mode.inputValue(), 'off');
  assert.equal(await group.locator('[data-slot-options]').isVisible(), true);
  assert.equal((await group.locator('[data-slot-label="start"]').innerText()).trim(), 'Slot 1 at end A');
  await input('lanes').fill('1');
  await lanesChoice.waitFor({ state: 'hidden' });
  assert.equal(await mode.inputValue(), 'off');
  assert.equal((await group.locator('[data-slot-label="start"]').innerText()).trim(), 'At end A');
  await input('slotStart').fill('35');
  await input('slotEnd').fill('145');
  await live();
  assert.equal(await page.locator('#live-status').getAttribute('data-state'), 'ready');
  assert.match(
    await group.locator('[data-slot-readout]').innerText(),
    /End A is 165 mm and end B 55 mm from the right edge\. Room on this road: /,
  );
  // 110 mm sideways in 300 mm is a gentle bend: a note, not a warning.
  assert.match(await notes.innerText(), /tightest bend in the slot is about \d+ mm radius, which is gentle/);
  assert.equal(await notes.locator('.slot-warning').count(), 0);
  await input('length').fill('150');
  await notes.locator('.slot-warning').filter({ hasText: 'tightest bend' }).waitFor();
  assert.match(await notes.locator('.slot-warning').first().innerText(), /make the piece at least \d+ mm long/);
  await input('length').fill('300');
  await notes.locator('.slot-warning').waitFor({ state: 'detached' });
  await live();
  const applied = await saved();
  assert.deepEqual(applied.slotPosition, slot);
  await snap('slot-position-inspector');
  // The printable road has its slot where it was typed: 65 mm left of centre
  // at end A, 10 mm at mid-length and 45 mm right of centre at end B.
  const road = parseSTL(wasm, (await downloadSelected()).bytes);
  try {
    const { min, max } = road.boundingBox();
    assert.ok(Math.abs(max[0] - min[0] - 300) < 0.002 && Math.abs(max[1] - min[1] - 200) < 0.002);
    const top = (x: number, y: number) => road.rayCast([x, y, applied.height + 1], [x, y, -1])[0]?.position[2];
    const floor = applied.height - applied.slotDepth;
    for (const [x, y] of [[-149.5, 65], [0, 10], [149.5, -45]]) {
      assert.ok(Math.abs(top(x, y) - floor) < 0.002, 'slot floor at ' + x + ', ' + y + ': ' + top(x, y));
      assert.ok(Math.abs(top(x, -y) - applied.height) < 0.002, 'plain road at ' + x + ', ' + -y);
    }
    assert.ok(Math.abs(top(0, 0) - applied.height) < 0.002, 'no slot on the road centre');
  } finally {
    road.delete();
  }

  // 3 mm puts the braid off the road: the edit is refused, not built.
  await tab('geometry').click();
  await openSection('Lanes');
  await input('slotStart').fill('3');
  await error.waitFor();
  assert.match(
    await error.innerText(),
    /The slot at end A is 3 mm from the left edge\. Keep it between [\d.]+ and [\d.]+ mm so the slot and braids stay on the road\./,
  );
  await page.locator('#settings-form [data-action="apply"]').click();
  await waitText('#notice', 'so the slot and braids stay on the road');
  await page.locator('#notice').click();
  assert.equal(await page.locator('#live-status').getAttribute('data-state'), 'error');
  assert.equal(await page.locator('[data-action="save"] span').textContent(), 'Apply & save');
  // Typing the applied distance again leaves nothing to apply.
  await input('slotStart').fill('35');
  await live('idle');
  assert.equal(await page.locator('[data-action="save"] span').textContent(), 'Save');

  // A corner keeps one distance: end B is not asked for.
  await input('kind').selectOption('curve');
  await live();
  assert.equal(await group.locator('[data-slot-end]').isVisible(), false);
  assert.equal(await group.locator('[data-slot-curve]').isVisible(), true);
  assert.equal(await group.locator('[data-slot-looking]').isVisible(), false);
  assert.equal(await input('slotEdge').locator('option:checked').textContent(), 'Outer edge');
  assert.deepEqual((await saved()).slotPosition, { ...slot, endMm: 35 });
  await tab('geometry').click();
  await input('kind').selectOption('straight');
  await openSection('Lanes');
  await input('slotEnd').fill('145');
  await live();
  assert.deepEqual((await saved()).slotPosition, slot);

  // ---- Connector positions: the map draws the slot where it runs.
  await tab('joints').click();
  await action('place-connectors').click();
  const placement = page.locator('dialog.connector-placement');
  const find = (k: string) => placement.locator('[data-cp-' + k + ']');
  // Across the joint, measured on the map: 0 at one road edge, 1 at the other.
  async function slotAcross(end: string) {
    await find('scope').selectOption(end);
    await placement.locator('.cp-lane').first().waitFor({ state: 'attached' });
    const lane = pathPoints(await placement.locator('.cp-lane').first().getAttribute('d'));
    const edge = pathPoints(await find('edge').getAttribute('d'));
    const [a, b] = [edge[0], edge.at(-1)!];
    const point = end === 'start' ? lane[0] : lane.at(-1)!;
    const along =
      ((point[0] - a[0]) * (b[0] - a[0]) + (point[1] - a[1]) * (b[1] - a[1])) /
      ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2);
    // The map plots y upwards, so the left edge of this straight is on top.
    const top = a[1] < b[1] ? along : 1 - along;
    return top;
  }
  assert.ok(Math.abs((await slotAcross('start')) - 35 / 200) < 0.01, 'slot 35 mm from the left edge at end A');
  assert.match(await find('hint').innerText(), /off-centre slot/);
  await placement.locator('[data-cp-kind="clip"]').click();
  const clips = await find('pick').locator('option').evaluateAll((options: HTMLOptionElement[]) =>
    options.slice(1).map((o) => parseFloat(o.textContent!.split(' · ')[1])),
  );
  assert.equal(clips.length, 2);
  // Offsets are measured from the road centre; the slot is at +65 mm here.
  assert.ok(clips.every((mm) => Math.abs(mm - 65) > 9), 'clips keep clear of the slot: ' + clips.join(', '));
  assert.ok(Math.abs((await slotAcross('finish')) - 145 / 200) < 0.01, 'slot 145 mm from the left edge at end B');
  await snap('slot-position-connectors');
  await find('done').click();
  await placement.waitFor({ state: 'detached' });

  // ---- Back to Centred: nothing is stored.
  await tab('geometry').click();
  await openSection('Lanes');
  await mode.selectOption('centre');
  await live();
  assert.equal(await group.locator('[data-slot-options]').isVisible(), false);
  assert.equal(await page.locator('[data-centred-lane]').isVisible(), true);
  assert.equal('slotPosition' in (await saved()), false);

  // ---- A connector the moving slot leaves no room for points at Slot position.
  const tight = newProject();
  tight.name = 'Slot position warning';
  Object.assign(tight.track.params, {
    ...project.track.params,
    length: 400,
    clipType: 'carrera-retained',
    connectorCounts: undefined,
    slotPosition: { version: 1, edge: 'outer', startMm: 100, endMm: 35 },
  });
  await openProject(Buffer.from(JSON.stringify(tight)), 'slot-position-warning.slotfab');
  await tab('geometry').click();
  await input('length').fill('150');
  await error.waitFor();
  assert.match(await error.innerText(), /Road start · Carrera clip/);
  assert.match(await error.innerText(), /the slot moves sideways into the room this pocket needs/);
  await tab('joints').click();
  await error.waitFor();
  const jump = error.locator('[data-action="show-warning-setting"]');
  assert.equal((await jump.innerText()).trim(), 'Slots on the road');
  await jump.click();
  await page.waitForFunction(() => (document.activeElement as HTMLInputElement | null)?.name === 'slotStart');
  assert.equal(await input('slotStart').isVisible(), true);
  await action('restore').click();
  await live('idle');

  // ---- Two lanes: lanes moving together, then each lane set.
  const pair = newProject();
  pair.name = 'Two-lane slot position';
  Object.assign(pair.track.params, {
    ...project.track.params,
    lanes: 2,
    laneSpacing: 70,
    joint: 'none',
    connectorCounts: undefined,
  });
  await openProject(Buffer.from(JSON.stringify(pair)), 'slot-position-lanes.slotfab');
  await tab('geometry').click();
  await openSection('Lanes');
  assert.equal(await mode.isDisabled(), false);
  await mode.selectOption('off');
  await input('slotEdge').selectOption('outer');
  assert.equal(await input('slotLanes').inputValue(), 'together');
  assert.match(
    await group.locator('[data-slot-follow]').innerText(),
    /Slot 1 is nearest the edge you measure from\. The others follow every 70 mm\./,
  );
  await input('slotStart').fill('35');
  await input('slotEnd').fill('95');
  await live();
  assert.match(
    await group.locator('[data-slot-readout]').innerText(),
    /End A is 165\/95 mm and end B 105\/35 mm from the right edge\./,
  );
  assert.match(await notes.innerText(), /tightest bend in the slots/);
  const together = { version: 1, edge: 'outer', startMm: 35, endMm: 95 };
  assert.deepEqual((await saved()).slotPosition, together);

  await tab('geometry').click();
  await openSection('Lanes');
  // Set each lane: the table starts from the slots of lanes moving together.
  await input('slotLanes').selectOption('each');
  await group.locator('[data-slot-each]').waitFor();
  assert.equal(await group.locator('[data-slot-together]').isVisible(), false);
  assert.deepEqual(
    [
      await input('slotLane1Start').inputValue(), await input('slotLane1End').inputValue(),
      await input('slotLane2Start').inputValue(), await input('slotLane2End').inputValue(),
    ],
    ['35', '95', '105', '165'],
  );
  assert.equal(await input('slotLane3Start').isVisible(), false);
  assert.equal(await page.locator('[data-slot-spacing-unused]').isVisible(), true);
  // A 35/105 to 95/165 list is spaced 70 mm at both ends: it is stored as the
  // lanes moving together.
  await live();
  assert.deepEqual((await saved()).slotPosition, together);
  await tab('geometry').click();
  await openSection('Lanes');
  if ((await input('slotLanes').inputValue()) !== 'each') await input('slotLanes').selectOption('each');
  await group.locator('[data-slot-each]').waitFor();
  await input('slotLane2Start').fill('120.2');
  await input('slotLane2Start').press('Tab');
  // A committed distance settles on its half millimetre.
  assert.equal(await input('slotLane2Start').inputValue(), '120');
  await input('slotLane2End').fill('170');
  await live();
  assert.match(
    await group.locator('[data-slot-readout]').innerText(),
    /End A is 165\/80 mm and end B 105\/30 mm from the right edge\./,
  );
  const each = {
    version: 1,
    edge: 'outer',
    lanes: [{ startMm: 35, endMm: 95 }, { startMm: 120, endMm: 170 }],
  };
  const applied2 = await saved();
  assert.deepEqual(applied2.slotPosition, each);
  assert.equal(Object.keys(applied2).some((key) => /^slot(Edge|Start|End|Lanes|Lane\d)/.test(key)), false);
  await snap('slot-position-each-lane');

  // Crossing lanes are refused with a message that names the slots.
  await tab('geometry').click();
  await openSection('Lanes');
  await input('slotLane2Start').fill('20');
  await error.waitFor();
  assert.match(await error.innerText(), /slot 2 is not further from the left edge than slot 1/);
  await action('restore').click();
  await live('idle');
  // Slots whose braids would meet are refused too.
  await input('slotLane2Start').fill('40');
  await error.waitFor();
  assert.match(
    await error.innerText(),
    /At end A slots 1 and 2 are only 5 mm apart\. Keep neighbouring slots more than [\d.]+ mm apart so their braids do not meet\./,
  );
  await action('restore').click();
  await live('idle');

  // Squeeze / spread and moved slots exclude each other.
  await input('laneMode').selectOption('squeeze');
  await error.waitFor();
  assert.match(await error.innerText(), /A piece can squeeze or spread its lanes, or move its slots, not both\./);
  assert.equal(await group.locator('[data-slot-unavailable]').isVisible(), true);
  await action('restore').click();
  await live('idle');

  // Back to lanes moving together: slot 1 is kept, the others follow 70 mm on.
  await input('slotLanes').selectOption('together');
  assert.equal(await input('slotStart').inputValue(), '35');
  assert.equal(await input('slotEnd').inputValue(), '95');
  await live();
  assert.deepEqual((await saved()).slotPosition, together);
  await tab('geometry').click();
  await openSection('Lanes');
  // Restore brings the whole lane list back.
  await action('restore').click();
  await live();
  assert.equal(await input('slotLanes').inputValue(), 'each');
  assert.equal(await input('slotLane2Start').inputValue(), '120');
  assert.deepEqual((await saved()).slotPosition, each);
  await tab('geometry').click();

  // ---- The piece creator, in a single-lane pack 200 mm wide.
  const library = page.locator('dialog.track-library');
  const control = (key: string) => library.locator('[data-lib="' + key + '"]');
  const setting = (key: string) => library.locator('[name="' + key + '"]');
  const pack = 'Slot position pack';
  async function openLibrary(group?: string) {
    // Foundry ignores clicks while it is still building: try again until the
    // Library dialog opens.
    for (let attempt = 0; ; attempt++) {
      await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('aria-busy') !== 'true');
      await action('mode-library').click();
      await action('packs-dialog').click();
      try {
        await library.waitFor({ timeout: 3000 });
        break;
      } catch (e) {
        if (attempt >= 5) throw e;
      }
    }
    if (group) await setting('collection').selectOption({ label: group });
  }
  await openLibrary();
  await control('new').click();
  await setting('itemName').fill(pack);
  await setting('startWith').selectOption('empty');
  await setting('packWidth').fill('200');
  await setting('packLanes').fill('1');
  await setting('packR1').fill('200');
  await control('commit-new').click();
  await control('create-piece').waitFor();
  assert.equal(await setting('collection').locator('option:checked').textContent(), pack);

  const creator = page.locator('dialog.piece-creator');
  const pc = (name: string) => creator.locator('[name="' + name + '"]');
  const pcStatus = creator.locator('[data-ct-status]');
  const add = creator.locator('[data-pc-apply]');
  async function createStraight(start: number, end: number, check?: () => Promise<void>) {
    await control('create-piece').click();
    await creator.locator('[data-card="straight"]').click();
    await pc('pcLength').fill('300');
    assert.equal(await pc('pcWidth').inputValue(), '200');
    assert.equal(await pc('pcLanes').inputValue(), '1');
    // A new piece starts centred, whatever piece is open.
    assert.equal(await creator.locator('[data-slot-mode]').inputValue(), 'centre');
    await creator.locator('[data-slot-mode]').selectOption('off');
    await pc('pcSlotEdge').selectOption('outer');
    await pc('pcSlotStart').fill(String(start));
    await pc('pcSlotEnd').fill(String(end));
    const name = 'Straight · 300 mm · slot ' + (start === end ? start : start + '-' + end) + ' from left';
    assert.equal(await creator.locator('[data-piece-name]').inputValue(), name);
    assert.equal(await pcStatus.innerText(), '');
    await check?.();
    await add.click();
    await creator.waitFor({ state: 'detached' });
    await waitText('#model-title', name);
    return name;
  }
  const sName = await createStraight(35, 145, async () => {
    assert.equal(await pc('pcSlotEdge').locator('option:checked').textContent(), 'Left edge');
    const preview = creator.locator('svg[data-piece-preview]');
    assert.deepEqual(await preview.locator('.ct-end-label').allTextContents(), ['A', 'B']);
    assert.deepEqual(await preview.locator('.ct-edge-label').allTextContents(), ['left', 'right']);
    // The preview plots -y: 35 mm from the left edge is 65 mm above centre.
    const lane = (await preview.locator('.ct-lane').getAttribute('points'))!
      .split(' ')
      .map((pair: string) => pair.split(',').map(Number));
    assert.deepEqual(lane[0], [-150, -65]);
    assert.deepEqual(lane.at(-1), [150, 45]);
    const creatorNotes = creator.locator('[data-slot-notes]');
    assert.match(await creatorNotes.innerText(), /tightest bend in the slot is about \d+ mm radius, which is gentle/);
    assert.equal(await creatorNotes.locator('.slot-warning').count(), 0);
    await snap('slot-position-creator');

    await pc('pcSlotStart').fill('3');
    assert.match(await pcStatus.innerText(), /Keep it between [\d.]+ and [\d.]+ mm so the slot and braids stay on the road\./);
    assert.equal(await pcStatus.evaluate((el) => el.classList.contains('ct-error')), true);
    assert.equal(await add.isDisabled(), true);
    assert.equal(await preview.locator('.ct-lane').count(), 0);
    await pc('pcSlotStart').fill('35');
    assert.equal(await add.isDisabled(), false);

    await creator.locator('[data-shape="curve"]').click();
    assert.equal(await creator.locator('[data-slot-end]').isVisible(), false);
    assert.equal(await creator.locator('[data-slot-curve]').isVisible(), true);
    assert.equal(await pc('pcSlotEdge').locator('option:checked').textContent(), 'Outer edge');
    assert.deepEqual(await preview.locator('.ct-end-label').allTextContents(), ['A', 'B']);
    await creator.locator('[data-card="straight"]').click();
    assert.equal(await creator.locator('[data-slot-end]').isVisible(), true);
    assert.equal(await pc('pcSlotEnd').inputValue(), '145');
  });
  const made = await saved();
  assert.deepEqual(made.slotPosition, slot);
  assert.equal(made.length, 300);
  assert.equal(made.width, 200);
  assert.equal(made.lanes, 1);
  assert.equal(Object.keys(made).some((key) => /^pcSlot|^slot(Edge|Start|End)$/.test(key)), false);

  await openLibrary(pack);
  const sCard = library.locator('[data-open-piece]').filter({ hasText: 'slot 35-145' });
  assert.match(await library.locator('.lib-section-head').innerText(), /200 mm wide · 1 lane · some slots off-centre/);
  assert.deepEqual(await sCard.locator('.lib-thumb .lib-end').allTextContents(), ['A', 'B']);
  assert.match(await sCard.innerText(), /slot 35-145 from left/);
  await snap('slot-position-pack');
  const endName = await createStraight(145, 145);
  assert.deepEqual((await saved()).slotPosition, { ...slot, startMm: 145 });

  // ---- Track Planner: equal slots join, different slots are refused.
  const panel = page.locator('#track-planner');
  // A pack from the menu at the top of the list.
  const cmdPack = async (name: string) => {
    await panel.locator('[data-pl="pack-menu"]').click();
    await panel.locator('[data-pl-pack]').filter({ has: page.getByText(name, { exact: true }) }).click();
  };
  const idle = () =>
    page.waitForFunction(
      () => !document.querySelector('#track-planner')!.hasAttribute('aria-busy'),
    );
  const place = async (name: string) => {
    await panel.locator('.pl-card').filter({ hasText: name }).click();
    await idle();
  };
  const layout = async () => JSON.parse((await download(action('save'))).bytes as unknown as string);
  const message = panel.locator('.pl-message');
  await action('mode-planner').click();
  await panel.waitFor();
  await panel.locator('[data-pl="new"]').click();
  await idle();
  await cmdPack(pack);
  await page.waitForFunction(() => document.querySelectorAll('.pl-card').length === 2);
  assert.match(await panel.locator('.pl-card').filter({ hasText: sName }).innerText(), /slot 35-145/);
  await place(sName);
  assert.equal(await message.evaluate((el) => el.classList.contains('error')), false, await message.innerText());
  const first = (await layout()).nodes.length;
  assert.ok(first >= 1);
  // End B of the S piece is 145 mm from the left edge, like the next piece.
  await place(endName);
  assert.equal(await message.evaluate((el) => el.classList.contains('error')), false, await message.innerText());
  const joined = (await layout()).nodes.length;
  assert.ok(joined > first, 'the matching piece was added');
  assert.match(await panel.locator('.pl-stats').innerText(), /2 open ends/);
  assert.doesNotMatch(await panel.locator('.pl-stats').innerText(), /slots out of line/);
  await snap('slot-position-planner');
  // The S piece starts at 35 mm: it does not follow an end at 145 mm.
  await place(sName);
  assert.equal(await message.evaluate((el) => el.classList.contains('error')), true);
  assert.match(
    await message.innerText(),
    /The guide slots do not line up at this joint: the slot is 145 mm from the left edge on this piece and 35 mm on the next\./,
  );
  assert.equal((await layout()).nodes.length, joined);
  await panel.locator('[data-pl="new"]').click();
  await idle();
  await action('mode-track').click();

  // ---- Two lanes in a pack: an S with the lanes together, and a straight
  // set lane by lane that is stored as lanes together.
  const pairPack = 'Two-lane slot pack';
  await openLibrary();
  await control('new').click();
  await setting('itemName').fill(pairPack);
  await setting('startWith').selectOption('empty');
  await setting('packWidth').fill('200');
  await setting('packLanes').fill('2');
  await setting('packLaneSpacing').fill('70');
  await setting('packR1').fill('200');
  await control('commit-new').click();
  await control('create-piece').waitFor();
  assert.equal(await setting('collection').locator('option:checked').textContent(), pairPack);
  async function createPairStraight(fill: () => Promise<void>, name: string) {
    await control('create-piece').click();
    await creator.locator('[data-card="straight"]').click();
    await pc('pcLength').fill('300');
    assert.equal(await pc('pcLanes').inputValue(), '2');
    await creator.locator('[data-slot-mode]').selectOption('off');
    await pc('pcSlotEdge').selectOption('outer');
    await fill();
    assert.equal(await creator.locator('[data-piece-name]').inputValue(), name);
    assert.equal(await pcStatus.innerText(), '');
    await add.click();
    await creator.waitFor({ state: 'detached' });
    await waitText('#model-title', name);
    return name;
  }
  const pairS = await createPairStraight(async () => {
    assert.equal(await pc('pcSlotLanes').inputValue(), 'together');
    await pc('pcSlotStart').fill('35');
    await pc('pcSlotEnd').fill('95');
  }, 'Straight · 300 mm · slots 35/105-95/165 from left');
  assert.deepEqual((await saved()).slotPosition, together);
  await openLibrary(pairPack);
  assert.match(await library.locator('.lib-section-head').innerText(), /200 mm wide · 2 lanes · 70 mm spacing · some slots off-centre/);
  const pairEnd = await createPairStraight(async () => {
    await pc('pcSlotStart').fill('95');
    await pc('pcSlotEnd').fill('95');
    await pc('pcSlotLanes').selectOption('each');
    await creator.locator('[data-slot-each]').waitFor();
    assert.deepEqual(
      [
        await pc('pcSlotLane1Start').inputValue(), await pc('pcSlotLane1End').inputValue(),
        await pc('pcSlotLane2Start').inputValue(), await pc('pcSlotLane2End').inputValue(),
      ],
      ['95', '95', '165', '165'],
    );
  }, 'Straight · 300 mm · slots 95/165 from left');
  assert.deepEqual((await saved()).slotPosition, { ...together, startMm: 95 });

  await action('mode-planner').click();
  await panel.waitFor();
  await panel.locator('[data-pl="new"]').click();
  await idle();
  await cmdPack(pairPack);
  await page.waitForFunction(() => document.querySelectorAll('.pl-card').length === 2);
  await place(pairS);
  assert.equal(await message.evaluate((el) => el.classList.contains('error')), false, await message.innerText());
  const pairFirst = (await layout()).nodes.length;
  // End B of the S has its slots 95 and 165 mm from the left edge, like the next piece.
  await place(pairEnd);
  assert.equal(await message.evaluate((el) => el.classList.contains('error')), false, await message.innerText());
  const pairJoined = (await layout()).nodes.length;
  assert.ok(pairJoined > pairFirst, 'the matching two-lane piece was added');
  assert.doesNotMatch(await panel.locator('.pl-stats').innerText(), /slots out of line/);
  await place(pairS);
  assert.equal(await message.evaluate((el) => el.classList.contains('error')), true);
  assert.match(
    await message.innerText(),
    /The guide slots do not line up at this joint: the slots are 95 and 165 mm from the left edge on this piece and 35 and 105 mm on the next\./,
  );
  assert.equal((await layout()).nodes.length, pairJoined);
  await panel.locator('[data-pl="new"]').click();
  await idle();
  await action('mode-track').click();
  console.log(
    '✓ Slot position: an off-centre S on a single-lane straight applies live, shows its ends, notes and connector map, refuses a slot off the road, keeps one distance on a corner, clears when centred, and only joins matching slots in the Track Planner; two lanes move together or are set one by one, are stored normalised, refuse slots that cross or crowd, and join only matching two-lane pieces',
  );
}
