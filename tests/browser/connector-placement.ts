import assert from 'node:assert/strict';
import { strFromU8, unzipSync } from 'fflate';
import { newProject } from '../../src/project.ts';
import type { Locator, Page } from 'playwright-core';

/** A downloaded file: its suggested name and its bytes. */
interface Download {
  name: string;
  bytes: Buffer;
}
interface CheckConnectorPlacementContext {
  page: Page;
  action: (k: string) => Locator;
  tab: (k: string) => Locator;
  openProject: (buffer: Buffer, name: string) => Promise<void>;
  openSection: (name: string) => Promise<void>;
  download: (trigger: Locator) => Promise<Download>;
  waitText: (selector: string, text: string) => Promise<void>;
  snap: (name: string) => Promise<unknown>;
}
interface CheckAutomaticCountsContext {
  page: Page;
  action: (k: string) => Locator;
  tab: (k: string) => Locator;
  openProject: (buffer: Buffer, name: string) => Promise<void>;
  openSection: (name: string) => Promise<void>;
  download: (trigger: Locator) => Promise<Download>;
  snap: (name: string) => Promise<unknown>;
}
interface CheckSideScrewClipsContext {
  page: Page;
  tab: (k: string) => Locator;
  openProject: (buffer: Buffer, name: string) => Promise<void>;
  openSection: (name: string) => Promise<void>;
  /** The marks the placement map lists, by kind, for a scope (and a seam). */
  marks: (scope: string, seamIndex?: number) => Promise<Record<string, number[]>>;
  markDialog: Locator;
  field: (name: string) => Locator;
}

export async function checkConnectorPlacement({
  page,
  action,
  tab,
  openProject,
  openSection,
  download,
  waitText,
  snap,
}: CheckConnectorPlacementContext) {
  const project = newProject();
  project.name = 'Connector placement test';
  project.track.params.placements = { innerSideClips: [0.75, 0.25] };
  Object.assign(project.track.params, {
    kind: 'straight',
    length: 400,
    width: 190,
    borderSide: 'both',
    segments: 1,
    borderSegments: 1,
    borderEntry: 58,
    borderApex: 58,
    borderExit: 58,
    joint: 'none',
    jointStart: 'none',
    jointEnd: 'none',
    borderMount: 'none',
    borderJoint: 'none',
  });
  await openProject(
    Buffer.from(JSON.stringify(project)),
    'connector-placement.slotfab',
  );
  await tab('joints').click();
  await action('place-connectors').click();
  const dialog = page.locator('dialog.connector-placement');
  const find = (k: string) => dialog.locator('[data-cp-' + k + ']');
  const committedParts = (count: number) =>
    page.waitForFunction(
      (n) =>
        !document.querySelector('dialog[open]') &&
        document.querySelector('#app')!.getAttribute('aria-busy') === 'false' &&
        document.querySelector('[data-action="save"] span')!.textContent ===
          'Save' &&
        document.querySelectorAll('#parts [data-part]').length === n,
      count,
    );
  await find('scope').selectOption('outerSide');
  await dialog.locator('[data-cp-kind="clip"]').click();
  async function point(f: number) {
    return find('edge').evaluate((el: SVGGeometryElement, f): [number, number] => {
      const p = el
        .getPointAtLength(el.getTotalLength() * f)
        .matrixTransform(el.getScreenCTM()!);
      return [p.x, p.y];
    }, f);
  }
  // Each click redraws the map, so wait for its count before the next one.
  let placed = 0;
  const countIs = (n: number, timeout: number) =>
    page
      .waitForFunction(
        (n) => document.querySelector<HTMLInputElement>('dialog.connector-placement [data-cp-count]')?.value === String(n),
        n,
        { timeout },
      )
      .then(() => true, () => false);
  const click = async (f: number) => {
    await page.mouse.click(...(await point(f)));
    placed++;
    // A click that lands while the map redraws is lost: measure again and retry once.
    if (!(await countIs(placed, 4000)) && (await find('count').inputValue()) === String(placed - 1))
      await page.mouse.click(...(await point(f)));
    await page
      .waitForFunction(
        (n) => document.querySelector<HTMLInputElement>('dialog.connector-placement [data-cp-count]')?.value === String(n),
        placed,
        { timeout: 10000 },
      )
      .catch(async () => {
        throw Error(
          `Click at ${f} did not add mark ${placed}: count ${await find('count').inputValue()}, ` +
            `status "${await dialog.locator('[data-cp-status], .cp-status, [role=status]').first().textContent().catch(() => '?')}"`,
        );
      });
  };
  for (const f of [0.16, 0.4, 0.84]) await click(f);
  assert.equal(await find('count').inputValue(), '3');
  const markValues = () => find('pick').locator('option').allTextContents();
  const middlePercent = async () =>
    Number((await markValues())[2].split(' · ')[1].split(' ')[0]);
  assert.ok(Math.abs((await middlePercent()) - 50) < 0.6);
  await dialog.locator('[data-cp-kind="tab"]').click();
  placed = 0;
  await click(0.29);
  // Well clear of the clip at 84%, which a smaller dialog would otherwise pick.
  await click(0.62);
  assert.equal(await find('count').inputValue(), '2');
  await find('scope').selectOption('innerSide');
  assert.equal(await find('count').inputValue(), '0');
  await dialog.locator('[data-cp-kind="clip"]').click();
  assert.equal(await find('count').inputValue(), '0');
  await find('scope').selectOption('outerSide');
  assert.equal(await find('count').inputValue(), '3');
  // Move the middle clip directly; the two outer marks stay pinned.
  // Let the live fit check finish first: it redraws the map, which would drop a drag.
  await page.waitForFunction(() => document.querySelector<HTMLElement>('#live-status')?.dataset.state !== 'updating');
  const middle = dialog.locator('[data-cp-type=clip][data-cp-index="1"]');
  const box = (await middle.boundingBox())!,
    target = await point(0.43); // clear of the tabs at 29% and 62%
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(...target, { steps: 8 });
  await page.mouse.up();
  assert.equal(await find('spacing').inputValue(), 'exact');
  await find('value').fill('55');
  await find('value').press('Tab');
  assert.equal(await find('value').inputValue(), '55');
  await find('spacing').selectOption('even');
  assert.ok(Math.abs((await middlePercent()) - 50) < 0.6);
  await snap('click-to-place-connectors');
  await find('apply').click();
  await dialog.waitFor({ state: 'detached' });
  await committedParts(9);
  const file = (await download(action('save'))).bytes,
    params = JSON.parse(file as unknown as string).track.params;
  assert.equal(params.borderMount, 'both');
  assert.equal(params.placements.outerSideClips.length, 3);
  assert.equal(params.placements.outerSideTabs.length, 2);
  assert.deepEqual(params.placements.innerSideClips, [0.75, 0.25]);
  assert.ok(params.mutedPlacements.includes('innerSideClips'));
  assert.deepEqual(params.placements.innerSideTabs, []);
  const [a, b, c] = params.placements.outerSideClips;
  assert.ok(Math.abs(b - (a + c) / 2) < 1e-6);
  await openProject(file, 'saved-connector-positions.slotfab');
  await tab('joints').click();
  await action('place-connectors').click();
  await find('scope').selectOption('outerSide');
  await dialog.locator('[data-cp-kind="clip"]').click();
  await find('count').fill('0');
  await find('count').press('Tab');
  await find('apply').click();
  await committedParts(3);
  await action('undo').click();
  await committedParts(9);
  await waitText('#model-title', 'Connector placement test');
  await tab('joints').click();
  await action('place-connectors').click();
  await find('scope').selectOption('innerSide');
  await dialog.getByRole('button', { name: 'Use saved marks' }).click();
  assert.equal(await find('count').inputValue(), '2');
  await find('apply').click();
  await committedParts(13);
  await openSection('Try it first');
  await action('test-joint').click();
  assert.equal(await action('coupon-side-outer').isVisible(), true);
  const insideKit = unzipSync(
    (await download(action('coupon-side-inner'))).bytes,
  );
  assert.equal(
    Object.keys(insideKit).filter((name) => name.endsWith('.stl') && !name.startsWith('tools/')).length,
    4,
  );
  assert.ok(insideKit['tools/keeper-turning-tool.stl']);
  assert.match(
    strFromU8(insideKit['parts.csv']),
    /"C1",[^\r\n]+,"2","side-clip-inner-1 \| side-clip-inner-1-2"/,
  );
  assert.match(
    strFromU8(insideKit['parts.csv']),
    /"R1",[^\r\n]+,"2","side-clip-inner-1-retainer \| side-clip-inner-1-2-retainer"/,
  );
  await action('place-connectors').click();
  await find('scope').selectOption('innerSide');
  await find('spacing').selectOption('exact');
  await find('count').fill('4');
  await find('count').press('Tab');
  const positions = (await markValues())
    .slice(1)
    .map((row) => Number(row.split(' · ')[1].split(' ')[0]));
  assert.equal(positions.length, 4);
  assert.ok(positions.includes(25) && positions.includes(75));
  await find('apply').click();
  await committedParts(17);
  console.log(
    '✓ Joint clicks, exact dragging, even spacing, per-side counts, zero, editable project round-trip and undo produce the requested track parts',
  );
  await checkAutomaticCounts({ page, action, tab, openProject, openSection, download, snap });
}

async function checkAutomaticCounts({ page, action, tab, openProject, openSection, download, snap }: CheckAutomaticCountsContext) {
  const project = newProject();
  project.name = 'Counted joints';
  Object.assign(project.track.params, {
    kind: 'straight', length: 360, width: 300, laneSpacing: 100,
    segments: 2, borderSide: 'both', borderSegments: 2,
    borderEntry: 70, borderApex: 70, borderExit: 70,
    joint: 'clips', jointStart: 'none', jointEnd: 'none',
    borderMount: 'none', borderJoint: 'none',
    placements: { seamClips: [-80] },
  });
  await openProject(Buffer.from(JSON.stringify(project)), 'counted-joints.slotfab');
  await tab('joints').click();
  await openSection('How it joins: Between parts');
  const field = (name: string) => page.locator('#settings-form select[name="' + name + '"]');
  const choose = (name: string, value: string | number) => field(name).selectOption(String(value));
  const markDialog = page.locator('dialog.connector-placement');
  async function marks(scope: string, seamIndex?: number) {
    // The last choice has to be in the piece before the window opens on it.
    await page.waitForFunction(() => document.querySelector<HTMLElement>('#live-status')?.dataset.state !== 'updating');
    await action('place-connectors').click();
    await markDialog.locator('[data-cp-scope]').selectOption(scope);
    if (seamIndex !== undefined) {
      await markDialog.locator('[data-cp-example]').selectOption(String(seamIndex));
    }
    const positions: Record<string, number[]> = {};
    for (const kind of ['clip', 'tab']) {
      await markDialog.locator('[data-cp-kind="' + kind + '"]').click();
      positions[kind] = await markDialog.locator('[data-cp-pick] option').evaluateAll(
        (options) => options.slice(1).map((o) => parseFloat(o.textContent.split(' · ')[1])).sort((a, b) => a - b),
      );
    }
    await markDialog.locator('[data-cp-done]').click();
    return positions;
  }
  await choose('count_seamClips', 1);
  assert.deepEqual((await marks('seam')).clip, [0], 'one clip replaces the old manual offset with a centred clip');
  await choose('count_seamClips', 2);
  const flanks = (await marks('seam')).clip;
  assert.equal(flanks.length, 2);
  assert.ok(flanks[0] < 0 && Math.abs(flanks[0] + flanks[1]) < 0.001);
  await choose('count_seamClips', 3);
  const three = (await marks('seam')).clip;
  assert.deepEqual(three, [flanks[0], 0, flanks[1]]);

  await choose('joint', 'both');
  await choose('count_seamTabs', 2);
  assert.equal(await field('count_seamTabs').locator('option[value="3"]').isDisabled(), true);
  async function checkMix(majority: string) {
    // On a slow computer the second of two choices can still be on its way.
    let positions = await marks('seam');
    for (let i = 0; i < 20 && positions.clip.length + positions.tab.length < 5; i++) {
      await page.waitForTimeout(250);
      positions = await marks('seam');
    }
    const order = Object.entries(positions)
      .flatMap(([kind, values]) => values.map((value) => ({ value, kind })))
      .sort((a, b) => a.value - b.value);
    const minority = majority === 'clip' ? 'tab' : 'clip';
    assert.deepEqual(order.map(({ kind }) => kind), [majority, minority, majority, minority, majority]);
    assert.equal(order[2].value, 0);
  }
  await checkMix('clip');
  await choose('count_seamClips', 2);
  await choose('count_seamTabs', 3);
  assert.equal(await field('count_seamClips').locator('option[value="3"]').isDisabled(), true);
  await checkMix('tab');
  await page.locator('#live-status[data-state="ready"]').waitFor();
  await action('bottom').click();
  await snap('automatic-road-connectors');

  await openSection('How it joins: Borders');
  await choose('borderMount', 'clips');
  await choose('count_sideClips', 3);
  const outside = (await marks('outerSide')).clip;
  assert.equal(outside.length, 3);
  assert.equal(outside[1], 50);
  assert.ok(outside[0] < 50 && Math.abs(100 - outside[0] - outside[2]) < 0.001);
  assert.deepEqual((await marks('innerSide')).clip, outside);
  const file = (await download(action('save'))).bytes;
  const saved = JSON.parse(file as unknown as string).track.params;
  assert.equal(saved.connectorCounts.seamClips, 2);
  assert.equal(saved.connectorCounts.seamTabs, 3);
  assert.equal(saved.connectorCounts.sideClips, 3);
  assert.equal(saved.placements?.seamClips, undefined);
  await openProject(file, 'reopened-counted-joints.slotfab');
  await tab('joints').click();
  await openSection('How it joins: Between parts');
  assert.equal(await field('count_seamClips').inputValue(), '2');
  assert.equal(await field('count_seamTabs').inputValue(), '3');
  await action('export-menu').click();
  const kit = unzipSync((await download(action('export-kit'))).bytes);
  const parts = strFromU8(kit['parts.csv']);
  assert.match(parts, /"C1",[^\r\n]+,"14",/);
  assert.match(parts, /"R1",[^\r\n]+,"14",/);
  for (const id of ['road-clip-1-2', 'side-clip-inner-1-3', 'side-clip-outer-1-3']) {
    assert.ok(parts.includes(id), 'kit contains ' + id);
  }
  project.track.params.lanes = 1;
  await openProject(Buffer.from(JSON.stringify(project)), 'centre-slot.slotfab');
  await tab('joints').click();
  await openSection('How it joins: Between parts');
  await choose('count_seamClips', 1);
  const warning = page.locator('#live-status[data-state="error"]');
  await warning.waitFor();
  assert.match(await warning.innerText(), /centre|center|middle/i);
  assert.match(await warning.innerText(), /lane|slot/i);
  await action('place-connectors').click();
  await markDialog.locator('[data-cp-scope]').selectOption('seam');
  await markDialog.locator('[data-cp-kind="clip"]').click();
  await markDialog.locator('[data-cp-pick]').selectOption('0');
  const offset = markDialog.locator('[data-cp-value]');
  assert.equal(await offset.inputValue(), '0');
  await offset.fill('60');
  await offset.press('Tab');
  await markDialog.locator('[data-cp-apply]').click();
  await markDialog.waitFor({ state: 'detached' });
  await page.waitForFunction(() =>
    document.querySelector<HTMLElement>('#live-status')?.dataset.state === 'idle' &&
    document.querySelector('#app')!.getAttribute('aria-busy') === 'false');
  const corrected = JSON.parse((await download(action('save'))).bytes as unknown as string);
  assert.deepEqual(corrected.track.params.placements.seamClips, [60]);

  await openSection('How it joins: Between parts');
  await choose('count_seamClips', 2);
  await page.locator('#live-status[data-state="ready"]').waitFor();
  assert.equal((await marks('seam')).clip.length, 2);

  const bend = newProject();
  Object.assign(bend.track.params, {
    kind: 'curve', width: 200, radius: 185, angle: 90, laneSpacing: 85,
    segments: 3, borderSide: 'none', joint: 'clips', clipType: 'carrera-retained',
    connectorCounts: { seamClips: 2 },
  });
  await openProject(Buffer.from(JSON.stringify(bend)), 'three-segment-carrera-bend.slotfab');
  await tab('joints').click();
  const curveClips = (await marks('seam', 2)).clip;
  assert.equal(curveClips.length, 2);
  assert.ok(Math.abs(curveClips[0] + 29) < 1 && Math.abs(curveClips[1] - 29) < 1,
    'the map must show the built pocket offsets on this curve, got ' + curveClips.join(', '));
  console.log('✓ Count dropdowns place centred, flanking and alternating connectors, persist road and border settings, and export matching hardware quantities');
  await checkSideScrewClips({ page, tab, openProject, openSection, marks, markDialog, field });
}

// The Kevan Sideclip: its pack settings replace the keeper settings, the
// road sides can be switched off, and the map shows the clips at the edges
// without letting them be moved.
async function checkSideScrewClips({ page, tab, openProject, openSection, marks, markDialog, field }: CheckSideScrewClipsContext) {
  const project = newProject();
  project.name = 'Kevan Sideclips';
  Object.assign(project.track.params, {
    kind: 'straight', length: 300, width: 200, laneSpacing: 100, segments: 2,
    borderSide: 'none', joint: 'both', jointStart: 'none', jointEnd: 'none',
    clipType: 'side-screw', jointFitVersion: 2,
  });
  await openProject(Buffer.from(JSON.stringify(project)), 'kevan-sideclips.slotfab');
  await tab('joints').click();
  const visible = (selector: string) => page.locator('#settings-form ' + selector).first().isVisible();
  await openSection('Clip');
  assert.equal(await visible('[data-clip-family="screw"]'), true);
  assert.equal(await visible('[data-clip-family="keeper"]'), false);
  const length = page.locator('#settings-form input[name="screwLength"]');
  assert.equal(await length.inputValue(), '');
  assert.equal(await length.getAttribute('placeholder'), 'Auto (10)');
  assert.equal(await page.locator('#settings-form input[name="screwClipCorner"]').inputValue(), '6');
  await openSection('How the clip works');
  assert.match(await page.locator('[data-clip-diagram] figcaption').innerText(),
    /^Kevan Sideclip · 30 × 18 × 3 mm, 6 mm inner corners\. Two 2\.5 × 10 mm countersunk wood screws.*Each screw grips 5\.35 mm of thread: 3\.00 mm in the clip and 2\.35 mm in the road/);
  await openSection('How it joins: Between parts');
  assert.equal(await visible('[data-screw-sides]'), true);
  assert.equal(await visible('[data-count-row="clip"] select[name="count_seamClips"]'), false);
  assert.equal(await visible('select[name="screwFromLeft"]'), false);
  await field('screwDirection').selectOption('side');
  assert.equal(await visible('select[name="screwFromLeft"]'), true);
  const both = await marks('seam');
  assert.deepEqual(both.clip, [-89.925, 89.925]);
  assert.equal(both.tab.length, 2);
  for (const x of both.tab) assert.ok(Math.abs(x) + 5.2 <= 100 - 20.15 + 1e-6, String(x));
  await page.locator('[data-action="place-connectors"]').click();
  await markDialog.locator('[data-cp-scope]').selectOption('seam');
  await markDialog.locator('[data-cp-kind="clip"]').click();
  assert.match(await markDialog.locator('[data-cp-hint]').innerText(), /Kevan Sideclips sit at the road edges/);
  assert.equal(await markDialog.locator('[data-cp-count]').isDisabled(), true);
  await markDialog.locator('[data-cp-done]').click();
  await field('sideClipLeft').selectOption('none');
  await page.locator('#live-status[data-state="ready"]').waitFor();
  assert.deepEqual((await marks('seam')).clip, [-89.925]);
  // Back to the dovetail key: the keeper settings return.
  await field('clipType').selectOption('draw-key');
  assert.equal(await visible('[data-clip-family="keeper"]'), true);
  assert.equal(await visible('[data-screw-sides]'), false);
  console.log('✓ Kevan Sideclips show their settings, sit at both road edges, switch off per side and stay fixed in the placement map');
}
