// Slice 5, phase 4: saved requests in the app (plan.md). Save the form under a name, find it in the list, open it, save
// over it or as new, delete it; a call sent from it links back. Storage is tested below this layer (phase 3); only the
// assembled app shows the list, the form's link and the call panel connecting (test-strategy.md T2.7, T2.9, T2.10).
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { channels } from '../src/shared/ipc-contract';
import {
  type CaptureServer,
  startCaptureServer,
} from '../test-support/capture-server';
import {
  callOperation,
  chooseBodyType,
  containing,
  gate,
  launchWithTestDatabase,
  openEnvironments,
  rowName,
  settle,
  showRequest,
  showRequestTab,
  showSidebarTab,
  stubOperation,
  type TestApp,
  chooseEnvironment,
  expectEnvironmentChoices,
} from './support';

let capture: CaptureServer;
let other: CaptureServer;
let testApp: TestApp;
let dir: string;
const errors: string[] = [];

test.beforeAll(async () => {
  capture = await startCaptureServer();
  other = await startCaptureServer();
  dir = await mkdtemp(join(tmpdir(), 'dp-saved-e2e-'));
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
  await capture?.close();
  await other?.close();
  await rm(dir, { recursive: true, force: true });
});

test.beforeEach(async () => {
  await showRequest(testApp.window);
  await showSidebarTab(testApp.window, 'History');
  capture.requests.length = 0;
  other.requests.length = 0;
  errors.length = 0;
});

const button = (name: string) =>
  testApp.window.getByRole('button', { name, exact: true });
const saved = () =>
  testApp.window.getByTestId('saved-requests').getByRole('listitem');
const history = () =>
  testApp.window.getByTestId('history').getByRole('listitem');

// Answers a channel with the server's own result, but holds the first answer until release(); restore() hands the
// channel back to the server.
async function holdFirstAnswer(channel: string) {
  // The gate exists before any call arrives, so release() works whenever it is called.
  const first = gate();
  let held = false;
  const stub = await stubOperation(
    testApp.window,
    channel,
    async (_input, real) => {
      const answer = await real();
      if (!held) {
        held = true;
        await first.wait();
      }
      return answer;
    },
  );
  return {
    release: async () => {
      first.release();
      // The held answer reaches the page, then a later round trip and a frame let React commit it.
      await settle(testApp.window);
    },
    restore: stub.restore,
  };
}

test('save, find, open, save over, save as new, send with a link back, and delete', async () => {
  const { window } = testApp;
  const panel = window.getByTestId('call-panel');
  const url = `${capture.url}/orders`;

  await button('New').click();
  await window.getByLabel('URL').fill(url);
  await showRequestTab(testApp.window, 'Headers');
  await button('Add header').click();
  await window.getByLabel('Header name 1').fill('X-Version');
  await window.getByLabel('Header value 1').fill('one');
  await window.getByLabel('Saved request name').fill('Get orders');
  await button('Save').click();
  await showSidebarTab(testApp.window, 'Saved');
  // Each row is named by its open button: "<name> — <method> <URL>" (saved-sidebar: the visible text is split up).
  await expect(saved()).toHaveCount(1);
  await expect(saved().getByRole('button').first()).toHaveAccessibleName(
    `Get orders — GET ${url}`,
  );
  await expect(window.getByTestId('saved-request-link')).toHaveText(
    'Editing saved request: Get orders',
  );

  // Save over it, then open it from an empty form.
  await window.getByLabel('Header value 1').fill('two');
  await button('Save').click();
  await button('New').click();
  await expect(window.getByLabel('URL')).toHaveValue('');
  await expect(window.getByTestId('saved-request-link')).toHaveCount(0);
  await saved()
    .first()
    .getByRole('button', { name: /^Get orders/ })
    .click();
  await expect(window.getByLabel('URL')).toHaveValue(url);
  await expect(window.getByLabel('Header value 1')).toHaveValue('two');
  await expect(window.getByLabel('URL')).toBeInViewport();

  // Save as new keeps the original and links the form to the copy.
  await window.getByLabel('Saved request name').fill('Get orders copy');
  await button('Save as new').click();
  await expect(saved()).toHaveCount(2);
  await expect(window.getByTestId('saved-request-link')).toHaveText(
    'Editing saved request: Get orders copy',
  );

  // A call sent from a saved request links back to it.
  await saved()
    .first()
    .getByRole('button', { name: /^Get orders —/ })
    .click();
  await button('Send').click();
  await showSidebarTab(testApp.window, 'History');
  await expect(rowName(history().first())).toHaveAccessibleName(
    containing(`GET ${url} — 200`),
  );
  await history().first().getByRole('button').first().click();
  await expect(panel.getByTestId('call-saved-request')).toHaveText(
    'From saved request: Get orders',
  );

  // Deleting it leaves the call, which now says its saved request was deleted.
  await showSidebarTab(testApp.window, 'Saved');
  await saved()
    .filter({
      has: testApp.window.getByRole('button', { name: /^Get orders — / }),
    })
    .getByRole('button', { name: 'Delete' })
    .click();
  await expect(saved()).toHaveCount(1);
  await expect(saved().first()).toBeInViewport();
  await showSidebarTab(testApp.window, 'History');
  await history().first().getByRole('button').first().click();
  await expect(panel.getByTestId('call-saved-request')).toHaveText(
    'From a deleted saved request',
  );
  expect(errors).toEqual([]);
});

// Review R2: the form still names a saved request deleted since it was opened. The send goes out and records no link.
test('a send from a saved request deleted after it was opened records no link', async () => {
  const { window } = testApp;
  const panel = window.getByTestId('call-panel');
  await button('New').click();
  await window.getByLabel('URL').fill(`${capture.url}/r2`);
  await window.getByLabel('Saved request name').fill('Soon gone');
  await button('Save').click();
  await showSidebarTab(testApp.window, 'Saved');
  await saved()
    .filter({
      has: testApp.window.getByRole('button', { name: /^Soon gone — / }),
    })
    .getByRole('button', { name: 'Delete' })
    .click();
  await expect(
    saved().filter({
      has: testApp.window.getByRole('button', { name: /^Soon gone/ }),
    }),
  ).toHaveCount(0);

  await button('Send').click();
  await showSidebarTab(testApp.window, 'History');
  await expect(rowName(history().first())).toHaveAccessibleName(
    containing(`GET ${capture.url}/r2 — 200`),
  );
  await history().first().getByRole('button').first().click();
  await expect(panel.getByTestId('call-request-line')).toContainText('/r2');
  await expect(panel.getByTestId('call-saved-request')).toHaveCount(0);
});

test('a saved request with a 17 MiB file sends the same bytes after the file is deleted from disk', async () => {
  const { window } = testApp;
  const path = join(dir, 'upload.bin');
  const file = randomBytes(17 * 1024 * 1024);
  await writeFile(path, file);

  await button('New').click();
  await window.getByLabel('Method').selectOption('POST');
  await window.getByLabel('URL').fill(`${capture.url}/upload`);
  await chooseBodyType(window, 'multipart');
  await button('Add file part').click();
  await window.getByLabel('Part name 1').fill('upload');
  await window.getByLabel('Part file 1').setInputFiles(path);
  await expect(window.getByTestId('part-file-1')).toContainText('upload.bin');
  await window.getByLabel('Saved request name').fill('Upload');
  await button('Save').click();
  await showSidebarTab(testApp.window, 'Saved');
  await expect(
    saved().filter({
      has: testApp.window.getByRole('button', { name: /^Upload — / }),
    }),
  ).toHaveCount(1, {
    timeout: 30_000,
  });

  await rm(path);
  expect(existsSync(path)).toBe(false);
  await button('New').click();
  await saved()
    .filter({
      has: testApp.window.getByRole('button', { name: /^Upload — / }),
    })
    .getByRole('button', { name: /^Upload/ })
    .click();
  await expect(window.getByTestId('part-file-1')).toContainText('upload.bin', {
    timeout: 30_000,
  });
  await button('Send').click();
  await showSidebarTab(testApp.window, 'History');
  await expect(rowName(history().first())).toHaveAccessibleName(
    containing(`POST ${capture.url}/upload`),
    {
      timeout: 30_000,
    },
  );
  const received = capture.requests[0]?.body ?? Buffer.alloc(0);
  expect(received.includes(file)).toBe(true);
  expect(errors).toEqual([]);
});

// Plan phase 5, the slice outcome (roadmap.md slice 5): one saved request with a path, two environments; switching
// sends the same saved request to the other baseUrl; each call names its environment and links back; Replay keeps
// both; Edit loads an unlinked form with the path restored, and saving it leaves the original unchanged.
test('one saved request goes to whichever environment is chosen, and calls keep where they went and where they came from', async () => {
  const { window } = testApp;
  const panel = window.getByTestId('call-panel');
  const addEnvironment = async (name: string, baseUrl: string) => {
    await openEnvironments(window);
    await window.getByLabel('New environment name').fill(name);
    await window.getByLabel('New environment base address').fill(baseUrl);
    await button('Add environment').click();
    await expectEnvironmentChoices(window, async (options) => {
      await expect(
        options.and(
          window.getByRole('option', {
            name: `${name} — ${baseUrl}`,
            exact: true,
          }),
        ),
      ).toHaveCount(1);
    });
  };
  await addEnvironment('first', `${capture.url}/v1`);
  await addEnvironment('second', `${other.url}/v2`);

  await button('New').click();
  await window.getByLabel('URL').fill('/orders');
  await window.getByLabel('Saved request name').fill('Orders');
  await button('Save').click();
  const orders = () =>
    saved()
      .filter({
        has: testApp.window.getByRole('button', {
          name: /^Orders — GET \/orders/,
        }),
      })
      .getByRole('button', { name: /^Orders/ });

  await chooseEnvironment(window, `first — ${capture.url}/v1`);
  await showSidebarTab(window, 'Saved');
  await orders().click();
  await button('Send').click();
  await showSidebarTab(window, 'History');
  await expect(rowName(history().first())).toHaveAccessibleName(
    containing(`GET ${capture.url}/v1/orders — 200`),
  );

  await chooseEnvironment(window, `second — ${other.url}/v2`);
  await showSidebarTab(window, 'Saved');
  await orders().click();
  await button('Send').click();
  await showSidebarTab(window, 'History');
  await expect(rowName(history().first())).toHaveAccessibleName(
    containing(`GET ${other.url}/v2/orders — 200`),
  );
  expect(capture.requests.map((q) => q.url)).toEqual(['/v1/orders']);
  expect(other.requests.map((q) => q.url)).toEqual(['/v2/orders']);

  // Each call names the environment it went to and links to the saved request. History lists the chosen
  // environment's calls only (environment-aware-history): All lists both.
  await chooseEnvironment(window, 'All environments');
  await history().nth(1).getByRole('button').first().click();
  await expect(panel.getByTestId('call-environment')).toHaveText(
    `env: first — ${capture.url}/v1`,
  );
  await expect(panel.getByTestId('call-environment')).toHaveAttribute(
    'title',
    `${capture.url}/v1`,
  );
  await expect(panel.getByTestId('call-saved-request')).toHaveText(
    'From saved request: Orders',
  );

  // Replay of the first call goes where it went, and keeps both.
  await button('Resend exactly').click();
  await expect(rowName(history().first())).toHaveAccessibleName(
    containing(`GET ${capture.url}/v1/orders — 200`),
  );
  expect(capture.requests).toHaveLength(2);
  await history().first().getByRole('button').first().click();
  await expect(panel.getByTestId('call-environment')).toHaveText(
    `env: first — ${capture.url}/v1`,
  );
  await expect(panel.getByTestId('call-environment')).toHaveAttribute(
    'title',
    `${capture.url}/v1`,
  );
  await expect(panel.getByTestId('call-saved-request')).toHaveText(
    'From saved request: Orders',
  );

  // Edit of the first call: unlinked, path restored; saved as a new request that follows the environment.
  await history().nth(2).getByRole('button').first().click();
  await panel
    .getByRole('button', { name: 'Edit & resend', exact: true })
    .click();
  await expect(window.getByLabel('URL')).toHaveValue('/orders');
  await expect(window.getByTestId('saved-request-link')).toHaveCount(0);
  await showRequestTab(testApp.window, 'Headers');
  await button('Add header').click();
  await window.getByLabel('Header name 1').fill('X-Edited');
  await window.getByLabel('Header value 1').fill('yes');
  await window.getByLabel('Saved request name').fill('Orders edited');
  await button('Save').click();
  await expect(window.getByTestId('saved-request-link')).toHaveText(
    'Editing saved request: Orders edited',
  );
  // The edited path goes to the chosen environment: choose second again.
  await chooseEnvironment(window, `second — ${other.url}/v2`);
  // second's one earlier call has the same name as the new one: wait for the new row.
  await expect(history()).toHaveCount(1);
  await button('Send').click();
  await expect(history()).toHaveCount(2);
  await expect(rowName(history().first())).toHaveAccessibleName(
    containing(`GET ${other.url}/v2/orders — 200`),
  );
  expect(other.requests).toHaveLength(2);

  // The original saved request is unchanged.
  await showSidebarTab(window, 'Saved');
  await orders().click();
  await expect(window.getByLabel('URL')).toHaveValue('/orders');
  await expect(window.getByLabel('Header name 1')).toHaveCount(0);
  // Later tests in this file read History with no environment chosen (environment-aware-history).
  await chooseEnvironment(window, 'All environments');
  expect(errors).toEqual([]);
});

// Code review of saved-requests-and-environments, #1: a save that finishes after New must not link the new form.
test('a save that finishes after New leaves the new form unlinked', async () => {
  const { window } = testApp;
  await button('New').click();
  await window.getByLabel('URL').fill(`${capture.url}/cr1`);
  await window.getByLabel('Saved request name').fill('CR1');
  const save = await holdFirstAnswer(channels.saveSavedRequest);
  await button('Save').click();
  await button('New').click();
  await save.release();
  await save.restore();

  await showSidebarTab(testApp.window, 'Saved');
  await expect(
    saved().filter({
      has: testApp.window.getByRole('button', { name: /^CR1 — / }),
    }),
  ).toHaveCount(1);
  await expect(window.getByTestId('saved-request-link')).toHaveCount(0);
  await expect(window.getByLabel('URL')).toHaveValue('');
});

// Second code review, #1: a second Save while the first is in flight must not create a second saved request.
test('Save is unavailable while a save is in flight, so one press makes one saved request', async () => {
  const { window } = testApp;
  await button('New').click();
  await window.getByLabel('URL').fill(`${capture.url}/double`);
  await window.getByLabel('Saved request name').fill('Double');
  const save = await holdFirstAnswer(channels.saveSavedRequest);
  await button('Save').click();
  if (await button('Save').isEnabled()) await button('Save').click();
  await expect(button('Save')).toBeDisabled();
  await save.release();
  await save.restore();

  await expect(button('Save')).toBeEnabled();
  await showSidebarTab(testApp.window, 'Saved');
  await expect(
    saved().filter({
      has: testApp.window.getByRole('button', { name: /^Double — / }),
    }),
  ).toHaveCount(1);
});

// Code review #2: an open that answers after the form changed must not replace it.
test('typing while a saved request opens keeps what was typed', async () => {
  const { window } = testApp;
  await button('New').click();
  await window.getByLabel('URL').fill(`${capture.url}/cr2`);
  await window.getByLabel('Saved request name').fill('CR2');
  await button('Save').click();
  await showSidebarTab(testApp.window, 'Saved');
  await expect(
    saved().filter({
      has: testApp.window.getByRole('button', { name: /^CR2 — / }),
    }),
  ).toHaveCount(1);
  await button('New').click();

  const open = await holdFirstAnswer(channels.getSavedRequest);
  await saved()
    .filter({
      has: testApp.window.getByRole('button', { name: /^CR2 — / }),
    })
    .getByRole('button', { name: /^CR2/ })
    .click();
  await window.getByLabel('URL').fill('http://typed-meanwhile.test/');
  await open.release();
  await open.restore();

  await expect(window.getByLabel('URL')).toHaveValue(
    'http://typed-meanwhile.test/',
  );
  await expect(window.getByTestId('saved-request-link')).toHaveCount(0);
});

// Code review #4: a call whose saved request is missing from a list that failed to load is not called deleted.
test('a call linked to a saved request the list could not load is not called deleted', async () => {
  const { window } = testApp;
  const panel = window.getByTestId('call-panel');
  const list = await stubOperation(window, channels.listSavedRequests, () => ({
    ok: false,
    message: 'list unavailable',
  }));

  await button('New').click();
  await window.getByLabel('URL').fill(`${capture.url}/cr4`);
  await window.getByLabel('Saved request name').fill('CR4');
  await button('Save').click();
  await expect(window.getByTestId('saved-requests-error')).toContainText(
    'list unavailable',
  );
  await button('Send').click();
  await showSidebarTab(testApp.window, 'History');
  await expect(rowName(history().first())).toHaveAccessibleName(
    containing(`GET ${capture.url}/cr4 — 200`),
  );
  await history().first().getByRole('button').first().click();
  await expect(panel.getByTestId('call-saved-request')).toHaveText(
    'From a saved request',
  );

  await list.restore();
});

// T2.10: opening one saved request and then another, the form holds the later one whichever answer arrives last. The
// get answer is held for the first open, so this runs last.
test('when two opens overlap, the form holds the later saved request', async () => {
  const { window } = testApp;
  await button('New').click();
  await window.getByLabel('URL').fill(`${capture.url}/first`);
  await window.getByLabel('Saved request name').fill('Overlap first');
  await button('Save').click();
  await button('New').click();
  await window.getByLabel('URL').fill(`${capture.url}/second`);
  await window.getByLabel('Saved request name').fill('Overlap second');
  await button('Save').click();
  await showSidebarTab(testApp.window, 'Saved');
  await expect(
    saved().filter({
      has: testApp.window.getByRole('button', { name: /^Overlap/ }),
    }),
  ).toHaveCount(2);

  const open = await holdFirstAnswer(channels.getSavedRequest);

  await button('New').click();
  await saved()
    .filter({
      has: testApp.window.getByRole('button', { name: /^Overlap first/ }),
    })
    .getByRole('button', { name: /^Overlap first/ })
    .click();
  await saved()
    .filter({
      has: testApp.window.getByRole('button', { name: /^Overlap second/ }),
    })
    .getByRole('button', { name: /^Overlap second/ })
    .click();
  await expect(window.getByLabel('URL')).toHaveValue(`${capture.url}/second`);

  await open.release();
  await expect(window.getByLabel('URL')).toHaveValue(`${capture.url}/second`);
  await expect(window.getByTestId('saved-request-link')).toHaveText(
    'Editing saved request: Overlap second',
  );
});

// saved-request-folders, phase 1 (ADR 0004): a folder is created, a request saved into it is listed under it, and the
// form shows the folder again when the request is reopened, also after a reload.
test('create a folder, save a request into it, it is listed under the folder, and reopening it shows the folder', async () => {
  const { window } = testApp;
  const folderName = `Orders API ${randomBytes(3).toString('hex')}`;
  const url = `${capture.url}/folder-orders`;
  const inFolder = () =>
    window
      .getByTestId('saved-requests')
      .getByRole('region', { name: folderName, exact: true })
      .getByRole('listitem');

  await showSidebarTab(testApp.window, 'Saved');
  await window.getByLabel('New folder name').fill(folderName);
  await button('Add folder').click();
  await expect(window.getByLabel('New folder name')).toHaveValue('');

  await button('New').click();
  await window.getByLabel('URL').fill(url);
  await window.getByLabel('Saved request name').fill('Filed order');
  await window
    .getByLabel('Folder', { exact: true })
    .selectOption({ label: folderName });
  await button('Save').click();
  await showSidebarTab(testApp.window, 'Saved');
  await expect(inFolder()).toHaveCount(1);
  await expect(inFolder().getByRole('button').first()).toHaveAccessibleName(
    `Filed order — GET ${url}`,
  );

  // Reopened from an empty form, the select shows its folder.
  await button('New').click();
  await expect(window.getByLabel('Folder', { exact: true })).toHaveValue('');
  await inFolder()
    .getByRole('button', { name: /^Filed order/ })
    .click();
  await expect(
    window.getByLabel('Folder', { exact: true }).locator('option:checked'),
  ).toHaveText(folderName);

  // A duplicate name is refused with a message, and nothing is added.
  await window.getByLabel('New folder name').fill(folderName.toUpperCase());
  await button('Add folder').click();
  await expect(window.getByTestId('folder-error')).toContainText(
    'already exists',
  );
  // system-states (screen 11, "Rename refused"): why the name is taken.
  await expect(window.getByTestId('folder-error')).toContainText(
    'Names ignore case',
  );

  await window.reload();
  await showSidebarTab(testApp.window, 'Saved');
  await expect(inFolder()).toHaveCount(1);
  await expect(inFolder().getByRole('button').first()).toHaveAccessibleName(
    `Filed order — GET ${url}`,
  );
  expect(errors).toEqual([]);
});

// saved-request-folders, phase 2: rename a folder; delete one holding two requests, which asks first and names the
// count. Cancel keeps everything; Delete removes the folder and its requests, and a request outside it stays.
test('rename a folder, and delete one with its saved requests after a confirmation naming how many', async () => {
  const { window } = testApp;
  const tag = randomBytes(3).toString('hex');
  const first = `Billing ${tag}`;
  const renamed = `Invoices ${tag}`;
  const url = `${capture.url}/folder-billing`;
  const folder = (name: string) =>
    window
      .getByTestId('saved-requests')
      .getByRole('region', { name, exact: true });
  const saveInto = async (name: string, folderName: string | null) => {
    await button('New').click();
    await window.getByLabel('URL').fill(url);
    await window.getByLabel('Saved request name').fill(name);
    if (folderName) {
      await window
        .getByLabel('Folder', { exact: true })
        .selectOption({ label: folderName });
    }
    await button('Save').click();
    await expect(window.getByTestId('saved-request-link')).toHaveText(
      `Editing saved request: ${name}`,
    );
  };

  await showSidebarTab(testApp.window, 'Saved');
  await window.getByLabel('New folder name').fill(first);
  await button('Add folder').click();
  await saveInto(`In ${tag} one`, first);
  await saveInto(`In ${tag} two`, first);
  await saveInto(`Outside ${tag}`, null);
  await showSidebarTab(testApp.window, 'Saved');
  await expect(folder(first).getByRole('listitem')).toHaveCount(2);

  // Rename keeps the requests in the folder.
  await folder(first).getByRole('button', { name: 'Rename' }).click();
  await window.getByLabel(`Folder name for ${first}`).fill(renamed);
  await button('Save name').click();
  await expect(folder(first)).toHaveCount(0);
  await expect(folder(renamed).getByRole('listitem')).toHaveCount(2);

  // Delete asks first: pressing it deletes nothing by itself, and Cancel changes nothing.
  await folder(renamed).getByRole('button', { name: 'Delete folder' }).click();
  await settle(window);
  await expect(
    saved().filter({
      has: testApp.window.getByRole('button', { name: `In ${tag}` }),
    }),
  ).toHaveCount(2);
  const confirm = folder(renamed).getByTestId('folder-confirm');
  await expect(confirm).toContainText(
    `Delete folder ${renamed} and its 2 saved requests?`,
  );
  await confirm.getByRole('button', { name: 'Cancel' }).click();
  await expect(confirm).toHaveCount(0);
  await expect(folder(renamed).getByRole('listitem')).toHaveCount(2);

  // Delete removes the folder and its two requests; the one outside stays, and the form is no longer linked.
  await folder(renamed).getByRole('button', { name: 'Delete folder' }).click();
  await confirm.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(folder(renamed)).toHaveCount(0);
  await expect(
    saved().filter({
      has: testApp.window.getByRole('button', { name: `In ${tag}` }),
    }),
  ).toHaveCount(0);
  await expect(
    saved().filter({
      has: testApp.window.getByRole('button', { name: `Outside ${tag}` }),
    }),
  ).toHaveCount(1);
  expect(errors).toEqual([]);
});

// saved-request-folders, review F2 (plan.md phase 1, revision 2): Save into a folder deleted since it was chosen is
// refused with a message, the Folder select falls back to "No folder", and the form keeps what was typed.
test('saving into a folder deleted meanwhile says so, resets the folder, and keeps the form', async () => {
  const { window } = testApp;
  const folderName = `Gone ${randomBytes(3).toString('hex')}`;
  const url = `${capture.url}/folder-gone`;
  await showSidebarTab(testApp.window, 'Saved');
  await window.getByLabel('New folder name').fill(folderName);
  await button('Add folder').click();
  await button('New').click();
  await window.getByLabel('URL').fill(url);
  await window.getByLabel('Saved request name').fill('Into a gone folder');
  await window
    .getByLabel('Folder', { exact: true })
    .selectOption({ label: folderName });

  // The folder disappears behind the form's back.
  const listed = (await callOperation(window, channels.listSavedRequests)) as {
    folders: { id: string; name: string }[];
  };
  const id = listed.folders.find((f) => f.name === folderName)?.id;
  expect(id).toBeTruthy();
  await callOperation(window, channels.deleteSavedRequestFolder, id);

  await button('Save').click();
  await expect(window.getByTestId('saved-requests-error')).toHaveText(
    'That folder no longer exists',
  );
  await expect(window.getByLabel('Folder', { exact: true })).toHaveValue('');
  await expect(window.getByLabel('URL')).toHaveValue(url);
  await expect(window.getByLabel('Saved request name')).toHaveValue(
    'Into a gone folder',
  );
  await expect(
    saved().filter({
      has: testApp.window.getByRole('button', { name: 'Into a gone folder' }),
    }),
  ).toHaveCount(0);

  // The select shows "No folder" either way; what the reset changes is the next Save, which now succeeds.
  await button('Save').click();
  await expect(window.getByTestId('saved-requests-error')).toHaveCount(0);
  await showSidebarTab(testApp.window, 'Saved');
  await expect(
    window
      .getByTestId('saved-requests')
      .getByRole('region', { name: 'No folder', exact: true })
      .getByRole('listitem')
      .filter({ hasText: 'Into a gone folder' }),
  ).toHaveCount(1);
});

// Code review CR1: a saved request moved to another folder elsewhere (another tab) stays there when this form, opened
// before the move, saves an unrelated edit. Only a change of the Folder select files it.
test('saving an edit keeps a folder change made elsewhere since the request was opened', async () => {
  const { window } = testApp;
  const tag = randomBytes(3).toString('hex');
  const first = `First ${tag}`;
  const second = `Second ${tag}`;
  const url = `${capture.url}/folder-moved`;
  const folder = (name: string) =>
    window
      .getByTestId('saved-requests')
      .getByRole('region', { name, exact: true })
      .getByRole('listitem');

  await showSidebarTab(testApp.window, 'Saved');
  for (const name of [first, second]) {
    await window.getByLabel('New folder name').fill(name);
    await button('Add folder').click();
    await expect(window.getByLabel('New folder name')).toHaveValue('');
  }
  await button('New').click();
  await window.getByLabel('URL').fill(url);
  await window.getByLabel('Saved request name').fill(`Moved ${tag}`);
  await window
    .getByLabel('Folder', { exact: true })
    .selectOption({ label: first });
  await button('Save').click();
  await expect(window.getByTestId('saved-request-link')).toHaveText(
    `Editing saved request: Moved ${tag}`,
  );

  // Another tab moves it to the second folder.
  const listed = (await callOperation(window, channels.listSavedRequests)) as {
    savedRequests: { id: string; name: string }[];
    folders: { id: string; name: string }[];
  };
  const id = listed.savedRequests.find((s) => s.name === `Moved ${tag}`)?.id;
  const secondId = listed.folders.find((f) => f.name === second)?.id;
  const got = (await callOperation(window, channels.getSavedRequest, id)) as {
    savedRequest: { name: string; request: unknown };
  };
  await callOperation(window, channels.saveSavedRequest, {
    id,
    name: got.savedRequest.name,
    request: got.savedRequest.request,
    folderId: secondId,
  });

  // This form, still showing the first folder, saves an edit to the URL.
  await window.getByLabel('URL').fill(`${url}?v=2`);
  await button('Save').click();
  await expect(window.getByTestId('saved-requests-error')).toHaveCount(0);
  await showSidebarTab(testApp.window, 'Saved');
  await expect(folder(second).filter({ hasText: `Moved ${tag}` })).toHaveCount(
    1,
  );
  await expect(folder(first).filter({ hasText: `Moved ${tag}` })).toHaveCount(
    0,
  );
});

// Code review CR10: a folder error belongs to the action that failed; Cancel clears it.
test('a failed rename shows why, and Cancel clears the message', async () => {
  const { window } = testApp;
  const tag = randomBytes(3).toString('hex');
  await showSidebarTab(testApp.window, 'Saved');
  for (const name of [`Keep ${tag}`, `Other ${tag}`]) {
    await window.getByLabel('New folder name').fill(name);
    await button('Add folder').click();
    await expect(window.getByLabel('New folder name')).toHaveValue('');
  }
  const other = window
    .getByTestId('saved-requests')
    .getByRole('region', { name: `Other ${tag}`, exact: true });
  await other.getByRole('button', { name: 'Rename' }).click();
  await window.getByLabel(`Folder name for Other ${tag}`).fill(`keep ${tag}`);
  await button('Save name').click();
  await expect(window.getByTestId('folder-error')).toContainText(
    'already exists',
  );
  // Typing another name clears the message (fifth code review, U6).
  await window
    .getByLabel(`Folder name for Other ${tag}`)
    .fill(`Other renamed ${tag}`);
  await expect(window.getByTestId('folder-error')).toHaveCount(0);
  await window.getByLabel(`Folder name for Other ${tag}`).fill(`keep ${tag}`);
  await button('Save name').click();
  await expect(window.getByTestId('folder-error')).toContainText(
    'already exists',
  );
  await other.getByRole('button', { name: 'Cancel' }).click();
  await expect(window.getByTestId('folder-error')).toHaveCount(0);
});

// Third code review, S8: a second Enter while a rename is in flight does not send it again.
test('S8 — Save name is unavailable while a rename is in flight, so a double Enter renames once', async () => {
  const { window } = testApp;
  const tag = randomBytes(3).toString('hex');
  await showSidebarTab(testApp.window, 'Saved');
  await window.getByLabel('New folder name').fill(`Twice ${tag}`);
  await button('Add folder').click();
  await expect(window.getByLabel('New folder name')).toHaveValue('');
  const held = gate();
  let calls = 0;
  const stub = await stubOperation(
    testApp.window,
    channels.renameSavedRequestFolder,
    async (_input, real) => {
      calls += 1;
      const answer = await real();
      await held.wait();
      return answer;
    },
  );
  try {
    await window
      .getByTestId('saved-requests')
      .getByRole('region', { name: `Twice ${tag}`, exact: true })
      .getByRole('button', { name: 'Rename' })
      .click();
    const field = window.getByLabel(`Folder name for Twice ${tag}`);
    await field.fill(`Once ${tag}`);
    await field.press('Enter');
    await field.press('Enter');
    held.release();
    await expect(
      window
        .getByTestId('saved-requests')
        .getByRole('region', { name: `Once ${tag}`, exact: true }),
    ).toBeVisible();
    expect(calls).toBe(1);
  } finally {
    held.release();
    await stub.restore();
  }
});

// Second code review: changes made in another tab, simulated through the operations, while this form is open.
test.describe('folders changed in another tab', () => {
  const tag = () => randomBytes(3).toString('hex');
  const inFolder = (name: string) =>
    testApp.window
      .getByTestId('saved-requests')
      .getByRole('region', { name, exact: true })
      .getByRole('listitem');
  const addFolder = async (name: string) => {
    await showSidebarTab(testApp.window, 'Saved');
    await testApp.window.getByLabel('New folder name').fill(name);
    await button('Add folder').click();
    await expect(testApp.window.getByLabel('New folder name')).toHaveValue('');
  };
  const saveNew = async (name: string, folderName: string | null) => {
    const { window } = testApp;
    await button('New').click();
    await window.getByLabel('URL').fill(`${capture.url}/other-tab`);
    await window.getByLabel('Saved request name').fill(name);
    if (folderName) {
      await window
        .getByLabel('Folder', { exact: true })
        .selectOption({ label: folderName });
    }
    await button('Save').click();
    await expect(window.getByTestId('saved-request-link')).toHaveText(
      `Editing saved request: ${name}`,
    );
  };
  const listed = async () =>
    (await callOperation(testApp.window, channels.listSavedRequests)) as {
      savedRequests: { id: string; name: string }[];
      folders: { id: string; name: string }[];
    };
  const moveBehindTheForm = async (name: string, folderId: string | null) => {
    const id = (await listed()).savedRequests.find((s) => s.name === name)?.id;
    const got = (await callOperation(
      testApp.window,
      channels.getSavedRequest,
      id,
    )) as { savedRequest: { name: string; request: unknown } };
    await callOperation(testApp.window, channels.saveSavedRequest, {
      id,
      name: got.savedRequest.name,
      request: got.savedRequest.request,
      folderId,
    });
  };

  test('R1 — a chosen folder deleted elsewhere does not take an existing request out of its folder on Save', async () => {
    const { window } = testApp;
    const t = tag();
    await addFolder(`Home ${t}`);
    await addFolder(`Doomed ${t}`);
    await saveNew(`Stays ${t}`, `Home ${t}`);
    await window
      .getByLabel('Folder', { exact: true })
      .selectOption({ label: `Doomed ${t}` });
    const doomed = (await listed()).folders.find(
      (f) => f.name === `Doomed ${t}`,
    )?.id;
    await callOperation(window, channels.deleteSavedRequestFolder, doomed);
    await button('Save').click();
    await expect(window.getByTestId('saved-requests-error')).toHaveText(
      'That folder no longer exists',
    );
    // The select shows the folder the request is still in (fifth code review, U5); Save leaves it there.
    await expect(
      window.getByLabel('Folder', { exact: true }).locator('option:checked'),
    ).toHaveText(`Home ${t}`);
    await button('Save').click();
    await expect(window.getByTestId('saved-requests-error')).toHaveCount(0);
    await showSidebarTab(window, 'Saved');
    await expect(
      inFolder(`Home ${t}`).filter({ hasText: `Stays ${t}` }),
    ).toHaveCount(1);
  });

  test('R7 — deleting a folder unlinks the form from a request moved into it elsewhere', async () => {
    const { window } = testApp;
    const t = tag();
    await addFolder(`Target ${t}`);
    await saveNew(`Moved in ${t}`, null);
    const target = (await listed()).folders.find(
      (f) => f.name === `Target ${t}`,
    )?.id as string;
    await moveBehindTheForm(`Moved in ${t}`, target);
    // This tab still lists the request under "No folder"; deleting the folder takes it.
    await showSidebarTab(window, 'Saved');
    const folder = window
      .getByTestId('saved-requests')
      .getByRole('region', { name: `Target ${t}`, exact: true });
    await folder.getByRole('button', { name: 'Delete folder' }).click();
    await folder
      .getByTestId('folder-confirm')
      .getByRole('button', { name: 'Delete', exact: true })
      .click();
    await expect(folder).toHaveCount(0);
    await expect(window.getByTestId('saved-request-link')).toHaveCount(0);
  });

  test('R8 — opening a request filed elsewhere into a folder this tab does not list yet shows that folder', async () => {
    const { window } = testApp;
    const t = tag();
    await saveNew(`Refiled ${t}`, null);
    await callOperation(window, channels.createSavedRequestFolder, `New ${t}`);
    const created = (await listed()).folders.find((f) => f.name === `New ${t}`)
      ?.id as string;
    await moveBehindTheForm(`Refiled ${t}`, created);
    // This tab's list still shows it under "No folder", and has no option for the new folder.
    await showSidebarTab(window, 'Saved');
    await saved()
      .filter({
        has: testApp.window.getByRole('button', { name: `Refiled ${t}` }),
      })
      .getByRole('button', { name: new RegExp(`^Refiled ${t}`) })
      .click();
    await expect(
      window.getByLabel('Folder', { exact: true }).locator('option:checked'),
    ).toHaveText(`New ${t}`);
  });

  // Fourth code review, T1: a Folder change made while a Save is in flight is a choice, and the next Save sends it.
  test('T1 — a folder chosen while a Save is in flight is filed by the next Save', async () => {
    const { window } = testApp;
    const t = tag();
    await addFolder(`First ${t}`);
    await addFolder(`Second ${t}`);
    await saveNew(`Chosen late ${t}`, `First ${t}`);
    const save = await holdFirstAnswer(channels.saveSavedRequest);
    await button('Save').click();
    await window
      .getByLabel('Folder', { exact: true })
      .selectOption({ label: `Second ${t}` });
    await save.release();
    await save.restore();
    await expect(button('Save')).toBeEnabled();
    await button('Save').click();
    await expect(window.getByTestId('saved-requests-error')).toHaveCount(0);
    await showSidebarTab(window, 'Saved');
    await expect(
      inFolder(`Second ${t}`).filter({ hasText: `Chosen late ${t}` }),
    ).toHaveCount(1);
  });

  // Fourth code review, T2: the select follows a move made elsewhere, once this tab's list is reloaded.
  test('T2 — the Folder select follows a move made elsewhere when the list reloads', async () => {
    const { window } = testApp;
    const t = tag();
    await addFolder(`Was ${t}`);
    await addFolder(`Now ${t}`);
    await saveNew(`Moved ${t}`, `Was ${t}`);
    const now = (await listed()).folders.find((f) => f.name === `Now ${t}`)?.id;
    await moveBehindTheForm(`Moved ${t}`, now ?? null);
    await addFolder(`Reload ${t}`);
    await expect(
      window.getByLabel('Folder', { exact: true }).locator('option:checked'),
    ).toHaveText(`Now ${t}`);
  });
});
