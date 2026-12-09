// Slice 5, phase 2: environments in the app (plan.md). A path typed in the form goes to the environment the select
// shows; switching and sending at once goes to the new one (plan revision 2, B1); each call names the environment it
// was sent against, as it was then. Composition and recording are tested below this layer (phase 1); only the
// assembled app shows the select, the send handler and the panel connecting (test-strategy.md T2.7, T2.9).
import { expect, test } from '@playwright/test';
import { channels } from '../src/shared/ipc-contract';
import {
  type CaptureServer,
  startCaptureServer,
} from '../test-support/capture-server';
import {
  callOperation,
  containing,
  gate,
  launchWithTestDatabase,
  openEnvironments,
  rowName,
  settle,
  showRequest,
  showSidebarTab,
  stubOperation,
  type TestApp,
  chooseEnvironment,
  environmentPill,
  environmentId,
  expectEnvironmentChoices,
  closeEnvironments,
} from './support';

const activeId = async () =>
  (
    (await callOperation(testApp.window, channels.listEnvironments)) as {
      activeId?: string | null;
    }
  ).activeId;

let a: CaptureServer;
let b: CaptureServer;
let c: CaptureServer;
let testApp: TestApp;
const errors: string[] = [];

test.beforeAll(async () => {
  a = await startCaptureServer();
  b = await startCaptureServer();
  c = await startCaptureServer();
  testApp = await launchWithTestDatabase();
  testApp.window.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  testApp.window.on('pageerror', (error) => errors.push(error.message));
  await expect(testApp.window.getByTestId('db-status')).toContainText(
    `up (${testApp.database})`,
    { timeout: 15_000 },
  );
});

test.afterAll(async () => {
  await testApp?.close();
  await a?.close();
  await b?.close();
  await c?.close();
});

// Each test starts on the request form with History shown (slice 6: the shell keeps one view at a time).
test.beforeEach(async () => {
  await showRequest(testApp.window);
  await showSidebarTab(testApp.window, 'History');
});

const button = (name: string) =>
  testApp.window.getByRole('button', { name, exact: true });

// The row number of the saved environment with this name (rows are listed by name).
async function rowOf(name: string): Promise<number> {
  await openEnvironments(testApp.window);
  const names = testApp.window
    .getByTestId('environments')
    .getByLabel(/^Environment name \d+$/);
  const indexOf = async () =>
    (
      await names.evaluateAll((inputs) =>
        inputs.map((input) => (input as HTMLInputElement).value),
      )
    ).indexOf(name);
  // The list refreshes after a save answers: wait for the row rather than read a list that has not caught up.
  await expect
    .poll(indexOf, { message: `no environment named ${name}` })
    .not.toBe(-1);
  return (await indexOf()) + 1;
}

async function addEnvironment(name: string, baseUrl: string) {
  const { window } = testApp;
  await openEnvironments(window);
  await window.getByLabel('New environment name').fill(name);
  await window.getByLabel('New environment base address').fill(baseUrl);
  await button('Add environment').click();
}

test('a path goes to the chosen environment, a switch takes effect at once, and calls keep the environment they used', async () => {
  const { window } = testApp;
  await showSidebarTab(window, 'History');
  const history = window.getByTestId('history').getByRole('listitem');
  const panel = window.getByTestId('call-panel');

  await addEnvironment('alpha', `${a.url}/api`);
  await addEnvironment('beta', `${b.url}/api/`);
  await expectEnvironmentChoices(testApp.window, async (options) => {
    const names = [
      'All environments',
      `alpha — ${a.url}/api`,
      `beta — ${b.url}/api/`,
    ];
    await expect(options).toHaveCount(names.length);
    for (const [index, name] of names.entries()) {
      await expect(options.nth(index)).toHaveAccessibleName(name);
    }
  });

  await chooseEnvironment(testApp.window, `alpha — ${a.url}/api`);
  await window.getByLabel('URL').fill('/orders?x=1');
  await button('Send').click();
  await expect(history).toHaveCount(1);
  await expect(rowName(history.first())).toHaveAccessibleName(
    containing(`GET ${a.url}/api/orders?x=1`),
  );
  expect(a.requests.map((r) => r.url)).toEqual(['/api/orders?x=1']);

  // B1: no wait between the switch and the send.
  await chooseEnvironment(testApp.window, `beta — ${b.url}/api/`);
  await button('Send').click();
  // History lists the chosen environment's calls (environment-aware-history).
  await expect(rowName(history.first())).toHaveAccessibleName(
    containing(`GET ${b.url}/api/orders?x=1`),
  );
  await expect(history).toHaveCount(1);
  expect(b.requests.map((r) => r.url)).toEqual(['/api/orders?x=1']);
  expect(a.requests).toHaveLength(1);
  await chooseEnvironment(testApp.window, 'All environments');
  await expect(history).toHaveCount(2);

  await history.nth(1).getByRole('button').first().click();
  await expect(panel.getByTestId('call-environment')).toHaveText(
    `env: alpha — ${a.url}/api`,
  );
  await expect(panel.getByTestId('call-environment')).toHaveAttribute(
    'title',
    `${a.url}/api`,
  );

  // Editing alpha leaves the earlier call as it was recorded.
  const alpha = await rowOf('alpha');
  await window
    .getByLabel(`Environment base address ${alpha}`)
    .fill(`${a.url}/v2`);
  await window.getByLabel(`Environment name ${alpha}`).fill('alpha2');
  await button(`Save environment ${alpha}`).click();
  await expectEnvironmentChoices(testApp.window, async (options) => {
    await expect(
      options.and(
        testApp.window.getByRole('option', {
          name: `alpha2 — ${a.url}/v2`,
          exact: true,
        }),
      ),
    ).toHaveCount(1);
  });
  await history.first().getByRole('button').first().click();
  await history.nth(1).getByRole('button').first().click();
  await expect(panel.getByTestId('call-environment')).toHaveText(
    `env: alpha — ${a.url}/api`,
  );
  await expect(panel.getByTestId('call-environment')).toHaveAttribute(
    'title',
    `${a.url}/api`,
  );

  // Copy as curl from the form composes with the environment the select shows.
  await chooseEnvironment(testApp.window, `alpha2 — ${a.url}/v2`);
  await showRequest(window);
  await button('Copy as curl').click();
  await expect(window.getByTestId('form-curl')).toContainText(
    `${a.url}/v2/orders?x=1`,
  );
  expect(errors).toEqual([]);
});

test('a refused base URL says why, and deleting the chosen environment leaves All, so a path is refused in view', async () => {
  const { window } = testApp;
  await showSidebarTab(window, 'History');
  const history = window.getByTestId('history').getByRole('listitem');

  await addEnvironment('bad', 'https://a.test/v1?x=1');
  // The reason shows in the dialog, not behind its backdrop (environment-pill, code review 1).
  await expect(
    window
      .getByRole('dialog', { name: 'Environments' })
      .getByTestId('environments-error'),
  ).toContainText('cannot have a query');

  await addEnvironment('gone', `${b.url}/gone`);
  await chooseEnvironment(testApp.window, `gone — ${b.url}/gone`);
  await button(`Delete environment ${await rowOf('gone')}`).click();
  await closeEnvironments(window);
  await expect.poll(() => environmentId(testApp.window)).toBe('');
  // environment-aware-history, phase 3: "All" replaces "None"; a path is still refused with it.
  await expect(environmentPill(testApp.window)).toHaveAttribute(
    'data-environment-label',
    'All environments',
  );

  // The select now shows All: wait for History to list every call before counting (environment-aware-history).
  const all = (await callOperation(window, channels.listCalls)) as {
    calls: unknown[];
  };
  await expect(history).toHaveCount(all.calls.length);
  const rowsBefore = await history.count();
  await window.getByLabel('URL').fill('/orders');
  await button('Send').click();
  const result = window.getByTestId('result');
  await expect(result).toContainText('Not sent');
  await expect(result).toContainText('choose an environment');
  await expect(result).toBeInViewport();
  await expect(history).toHaveCount(rowsBefore);

  // Copy as curl refuses the path for the same reason (plan phase 2; review F1).
  await showRequest(window);
  await button('Copy as curl').click();
  await expect(window.getByTestId('form-curl-error')).toContainText(
    'choose an environment',
  );
  expect(errors).toEqual([]);
});

// environment-aware-history, phase 3: a full URL is recorded under the environment whose base address it starts with,
// and the select moves to that environment; a URL under none leaves the select as it was; a choice made while the send
// is in flight is kept. Matching itself is tested in url.test.ts and environment-store.int.test.ts.
test('a full URL under an environment moves the select to it and records it; a URL under none leaves the select', async () => {
  const { window } = testApp;
  await showSidebarTab(window, 'History');
  const history = window.getByTestId('history').getByRole('listitem');
  const panel = window.getByTestId('call-panel');
  await addEnvironment('detected', `${c.url}/det`);
  await chooseEnvironment(testApp.window, 'All environments');

  await window.getByLabel('URL').fill(`${c.url}/det/orders`);
  await button('Send').click();
  await expect(environmentPill(testApp.window)).toHaveAttribute(
    'data-environment-label',
    `detected — ${c.url}/det`,
  );
  const detectedId = await environmentId(testApp.window);
  await expect(rowName(history.first())).toHaveAccessibleName(
    containing(`GET ${c.url}/det/orders`),
  );
  await history.first().getByRole('button').first().click();
  await expect(panel.getByTestId('call-environment')).toHaveText(
    `env: detected — ${c.url}/det`,
  );
  await expect(panel.getByTestId('call-environment')).toHaveAttribute(
    'title',
    `${c.url}/det`,
  );

  // The choice is stored like a manual one: a reload opens on it.
  await expect.poll(() => activeId()).toBe(detectedId);
  await window.reload();
  await expect(window.getByTestId('db-status')).toContainText('up', {
    timeout: 15_000,
  });
  await expect.poll(() => environmentId(testApp.window)).toBe(detectedId);

  // A URL under no environment: recorded with none, and the select stays.
  await showRequest(window);
  await window.getByLabel('URL').fill(`${c.url}/elsewhere`);
  await button('Send').click();
  await expect(window.getByTestId('result')).toContainText('200');
  await expect.poll(() => environmentId(testApp.window)).toBe(detectedId);
  expect(errors).toEqual([]);
});

test('a choice made while a full-URL send is in flight is kept when the send is recorded', async () => {
  const { window } = testApp;
  await showSidebarTab(window, 'History');
  const history = window.getByTestId('history').getByRole('listitem');
  const panel = window.getByTestId('call-panel');
  await addEnvironment('heldmatch', `${c.url}/held`);
  await addEnvironment('picked', `${b.url}/picked`);
  await chooseEnvironment(testApp.window, 'All environments');

  const held = gate();
  const send = await stubOperation(window, channels.send, async (_i, real) => {
    await held.wait();
    return real();
  });
  try {
    await window.getByLabel('URL').fill(`${c.url}/held/x`);
    await button('Send').click();
    await chooseEnvironment(testApp.window, `picked — ${b.url}/picked`);
    const pickedId = await environmentId(testApp.window);
    held.release();
    await expect(window.getByTestId('result')).toContainText('200');
    await settle(window);
    await expect.poll(() => environmentId(testApp.window)).toBe(pickedId);
    // The call is still recorded under the environment its URL starts with; History lists it under All.
    await chooseEnvironment(testApp.window, 'All environments');
    await history.first().getByRole('button').first().click();
    await expect(panel.getByTestId('call-environment')).toHaveText(
      `env: heldmatch — ${c.url}/held`,
    );
    await expect(panel.getByTestId('call-environment')).toHaveAttribute(
      'title',
      `${c.url}/held`,
    );
  } finally {
    held.release();
    await send.restore();
  }
});

// Code review #5: the startup choice is stored in the order the choices were made.
test('two quick choices store the later one for startup', async () => {
  const { window } = testApp;
  await addEnvironment('early', `${a.url}/early`);
  await addEnvironment('late', `${b.url}/late`);

  // Hold the first save of the choice, as the B1 scenario below does, but answer with the server's own result.
  const firstChoice = gate();
  let firstChoiceStored!: () => void;
  const firstChoiceDone = new Promise<void>((resolve) => {
    firstChoiceStored = resolve;
  });
  let held = false;
  const choice = await stubOperation(
    window,
    channels.setActiveEnvironment,
    async (_input, real) => {
      if (held) return real();
      held = true;
      await firstChoice.wait();
      const answer = await real();
      firstChoiceStored();
      return answer;
    },
  );

  await chooseEnvironment(testApp.window, `early — ${a.url}/early`);
  await chooseEnvironment(testApp.window, `late — ${b.url}/late`);
  const lateId = await environmentId(testApp.window);
  firstChoice.release();
  // The held first choice has now been stored; anything queued behind it has had its turn too.
  await firstChoiceDone;
  await expect.poll(() => activeId()).toBe(lateId);

  await choice.restore();
});

// Second code review, #5: one failed save of the choice does not stop later choices from being saved.
test('after one choice fails to be stored, a later choice is stored', async () => {
  const { window } = testApp;
  await addEnvironment('fails', `${a.url}/fails`);
  await addEnvironment('recovers', `${b.url}/recovers`);

  let failed = false;
  const choice = await stubOperation(
    window,
    channels.setActiveEnvironment,
    async (_input, real) => {
      if (!failed) {
        failed = true;
        throw new Error('store refused once');
      }
      return real();
    },
  );

  await chooseEnvironment(testApp.window, `fails — ${a.url}/fails`);
  await expect(window.getByTestId('environments-error')).toContainText(
    'store refused once',
  );
  await chooseEnvironment(testApp.window, `recovers — ${b.url}/recovers`);
  const recoversId = await environmentId(testApp.window);
  await expect.poll(() => activeId()).toBe(recoversId);

  await choice.restore();
});

// B1, made deterministic: the switch's save is held while the send runs. A send that read the stored setting
// would go to the old environment; one that names its environment goes to the new one. Replaces the answer for the
// rest of this launch, so it runs last.
test('a send while the switch is still being saved goes to the environment the select shows', async () => {
  const { window } = testApp;
  await showSidebarTab(window, 'History');
  const history = window.getByTestId('history').getByRole('listitem');
  await addEnvironment('first', `${a.url}/first`);
  await addEnvironment('second', `${b.url}/second`);
  await chooseEnvironment(testApp.window, `first — ${a.url}/first`);
  await expect.poll(() => environmentId(testApp.window)).toMatch(/.+/);
  // Wait until the server has stored "first" as active, so the held save below is the only one pending.
  const firstId = await environmentId(testApp.window);
  await expect.poll(() => activeId()).toBe(firstId);

  const save = gate();
  const held = await stubOperation(
    window,
    channels.setActiveEnvironment,
    async () => {
      await save.wait();
      return { ok: true };
    },
  );

  b.requests.length = 0;
  await chooseEnvironment(testApp.window, `second — ${b.url}/second`);
  await window.getByLabel('URL').fill('/held');
  await button('Send').click();
  // History lists second's calls (environment-aware-history): second was created above, so this send is its only one.
  await expect(history).toHaveCount(1);
  expect(b.requests.map((r) => r.url)).toEqual(['/second/held']);

  save.release();
  // The stub answers without storing: once its answer has reached the page, hand the operation back so later choices
  // are stored (environment-pill).
  await settle(window);
  await held.restore();
});

// environment-pill, phase 2 (screens 01 and 09): the pill opens a listbox the keyboard can drive; Enter chooses and
// stores the choice, Escape closes it unchanged, and the pill names the choice with its base address.
test('the environment menu is driven by keyboard, and the pill shows the chosen name and base address', async () => {
  const { window } = testApp;
  const kbd = `kbd-${Date.now()}`;
  await addEnvironment(kbd, `${a.url}/kbd`);
  await chooseEnvironment(window, 'All environments');
  const pill = environmentPill(window);
  const list = window.getByRole('listbox', { name: 'Environments' });

  await pill.focus();
  await window.keyboard.press('Enter');
  await expect(list).toBeFocused();
  const names = await list
    .getByRole('option')
    .evaluateAll((options) => options.map((o) => o.getAttribute('aria-label')));
  const target = names.indexOf(`${kbd} — ${a.url}/kbd`);
  for (let i = 0; i < target; i += 1) await window.keyboard.press('ArrowDown');
  await window.keyboard.press('Enter');
  await expect(list).toHaveCount(0);
  await expect(pill).toBeFocused();
  await expect(pill).toContainText(kbd);
  await expect(pill).toContainText(`${a.url}/kbd`);
  const chosen = await environmentId(window);
  await expect.poll(() => activeId()).toBe(chosen);

  await window.keyboard.press('Enter');
  await expect(list).toBeVisible();
  await window.keyboard.press('Home');
  await window.keyboard.press('Escape');
  await expect(list).toHaveCount(0);
  await expect(pill).toContainText(kbd);

  // Tab from the list reaches "Manage environments…"; the dialog it opens hands focus back to the pill
  // (environment-pill, code review 1).
  await window.keyboard.press('Enter');
  await expect(list).toBeFocused();
  await window.keyboard.press('Tab');
  await expect(
    window.getByRole('button', { name: 'Manage environments…', exact: true }),
  ).toBeFocused();
  await window.keyboard.press('Enter');
  const dialog = window.getByRole('dialog', { name: 'Environments' });
  await expect(dialog).toBeVisible();
  await window.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(pill).toBeFocused();
  await chooseEnvironment(window, 'All environments');
});

// environment-pill, phase 3 (screen 08): Save shows only for a row with an unsaved edit, the footer names that edit,
// and Escape closes the dialog.
test('the environments dialog offers Save only for an edited row, names the unsaved edit, and closes with Escape', async () => {
  const { window } = testApp;
  const dlg = `dlg-${Date.now()}`;
  await addEnvironment(dlg, `${a.url}/dlg`);
  const n = await rowOf(dlg);
  const unsaved = window.getByTestId('environments-unsaved');
  await expect(button(`Save environment ${n}`)).toHaveCount(0);
  await expect(unsaved).toHaveCount(0);

  await window
    .getByLabel(`Environment base address ${n}`)
    .fill(`${a.url}/dlg2`);
  await expect(button(`Save environment ${n}`)).toBeVisible();
  await expect(unsaved).toHaveText(`Unsaved: ${dlg}'s base address`);

  await window.keyboard.press('Escape');
  await expect(
    window.getByRole('dialog', { name: 'Environments' }),
  ).toHaveCount(0);
  // After a click on the backdrop, Escape still closes it (code review 1).
  await openEnvironments(window);
  await window.locator('.dialog-backdrop').click({ position: { x: 5, y: 5 } });
  await window.keyboard.press('Escape');
  await expect(
    window.getByRole('dialog', { name: 'Environments' }),
  ).toHaveCount(0);
});

// environment-pill, code review 2: a failed choice is not shown in the dialog as a refused save, and Shift+Tab from
// the freshly opened dialog stays inside it.
test('the dialog shows only its own errors, and keeps keyboard focus inside', async () => {
  const { window } = testApp;
  const name = `cr2-${Date.now()}`;
  await addEnvironment(name, `${a.url}/cr2`);
  const stub = await stubOperation(
    window,
    channels.setActiveEnvironment,
    () => {
      throw new Error('choice not stored');
    },
  );
  await chooseEnvironment(window, `${name} — ${a.url}/cr2`);
  await expect(window.getByTestId('environments-error')).toContainText(
    'choice not stored',
  );
  await settle(window);
  await stub.restore();

  await openEnvironments(window);
  const dialog = window.getByRole('dialog', { name: 'Environments' });
  await expect(dialog.getByTestId('environments-error')).toHaveCount(0);
  await window.keyboard.press('Shift+Tab');
  await expect(dialog.locator(':focus')).toHaveCount(1);
  await closeEnvironments(window);
  await chooseEnvironment(window, 'All environments');
});
