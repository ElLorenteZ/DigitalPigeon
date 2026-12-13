// saved-request-drafts: each saved request keeps its unsaved edits when another is opened and after a reload; Save,
// Discard and typing the stored value back remove them. Storage is tested below this layer (phase 1); only the
// assembled app shows the form restored, and the order of draft writes against Save (test-strategy.md T2.10).
import { expect, test } from '@playwright/test';
import { channels } from '../src/shared/ipc-contract';
import {
  type CaptureServer,
  startCaptureServer,
} from '../test-support/capture-server';
import {
  callOperation,
  gate,
  launchWithTestDatabase,
  settle,
  showRequest,
  showSidebarTab,
  stubOperation,
  type TestApp,
} from './support';

let capture: CaptureServer;
let testApp: TestApp;
const errors: string[] = [];

test.beforeAll(async () => {
  capture = await startCaptureServer();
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
});

test.beforeEach(async () => {
  await showRequest(testApp.window);
  errors.length = 0;
});

const button = (name: string) =>
  testApp.window.getByRole('button', { name, exact: true });
const url = () => testApp.window.getByLabel('URL');
const nameField = () => testApp.window.getByLabel('Saved request name');
const unsaved = () => testApp.window.getByTestId('unsaved-changes');

/** A new form for `path`, saved under `name`. */
async function saveRequest(name: string, path: string) {
  await button('New').click();
  await url().fill(`${capture.url}/${path}`);
  await nameField().fill(name);
  await button('Save').click();
  await expect(testApp.window.getByTestId('saved-request-link')).toHaveText(
    `Editing saved request: ${name}`,
  );
}

/** The stored draft of the saved request named `name`, as the server returns it. */
async function draftOf(
  name: string,
): Promise<{ request: { url: string } } | null> {
  const list = (await callOperation(
    testApp.window,
    channels.listSavedRequests,
  )) as { savedRequests: { id: string; name: string }[] };
  const id = list.savedRequests.find((r) => r.name === name)?.id;
  const got = (await callOperation(
    testApp.window,
    channels.getSavedRequest,
    id,
  )) as { savedRequest: { draft: { request: { url: string } } | null } };
  return got.savedRequest.draft;
}

/** Reloads the page and waits for the database status, as at startup; then, unless told not to, for the startup reopen. */
async function reload({ waitForReopen = true } = {}) {
  await testApp.window.reload();
  await expect(testApp.window.getByTestId('db-status')).toContainText(
    `up (${testApp.database})`,
    { timeout: 15_000 },
  );
  // The startup reopen has answered before the scenario reads the form.
  if (waitForReopen) await settle(testApp.window);
}

/** Opens a saved request from the Saved tab by its stored name. */
async function open(name: string) {
  const { window } = testApp;
  await showSidebarTab(window, 'Saved');
  await window
    .getByTestId('saved-requests')
    .getByRole('button', { name: new RegExp(`^${name} — `) })
    .click();
  await expect(window.getByTestId('saved-request-link')).toHaveText(
    `Editing saved request: ${name}`,
  );
}

test('(a) edits to a saved request are back after another one was opened', async () => {
  await saveRequest('Draft A', 'draft-a');
  await saveRequest('Draft B', 'draft-b');
  await open('Draft A');
  await url().fill(`${capture.url}/draft-a-edited`);
  await nameField().fill('Draft A renamed');
  await expect(unsaved()).toContainText('URL');

  await open('Draft B');
  await expect(url()).toHaveValue(`${capture.url}/draft-b`);
  await expect(unsaved()).toHaveCount(0);
  await open('Draft A');
  await expect(url()).toHaveValue(`${capture.url}/draft-a-edited`);
  await expect(nameField()).toHaveValue('Draft A renamed');
  await expect(unsaved()).toContainText('name');
  await expect(unsaved()).toContainText('URL');
  expect(errors).toEqual([]);
});

test('(b) after Save, switching away and back shows no unsaved changes', async () => {
  await saveRequest('Saved draft', 'saved-draft');
  await saveRequest('Saved other', 'saved-other');
  await open('Saved draft');
  await url().fill(`${capture.url}/saved-draft-2`);
  await expect(unsaved()).toContainText('URL');
  await button('Save').click();
  await expect(unsaved()).toHaveCount(0);

  await open('Saved other');
  await open('Saved draft');
  await expect(url()).toHaveValue(`${capture.url}/saved-draft-2`);
  await expect(unsaved()).toHaveCount(0);
});

test('(c) Discard changes restores the stored request, and the draft is gone', async () => {
  await saveRequest('Discard me', 'discard-me');
  await saveRequest('Discard other', 'discard-other');
  await open('Discard me');
  await url().fill(`${capture.url}/discard-me-edited`);
  await expect(unsaved()).toContainText('URL');
  // The draft is on the server before Discard: switching away writes it.
  await open('Discard other');
  await open('Discard me');
  await expect(unsaved()).toContainText('URL');
  await button('Discard changes').click();
  await expect(url()).toHaveValue(`${capture.url}/discard-me`);
  await expect(unsaved()).toHaveCount(0);

  await open('Discard other');
  await open('Discard me');
  await expect(url()).toHaveValue(`${capture.url}/discard-me`);
  await expect(unsaved()).toHaveCount(0);
});

test('(d) typing the stored value back removes the draft', async () => {
  await saveRequest('Typed back', 'typed-back');
  await saveRequest('Typed other', 'typed-other');
  await open('Typed back');
  await url().fill(`${capture.url}/typed-back-edited`);
  await expect(unsaved()).toContainText('URL');
  await open('Typed other');
  await open('Typed back');
  await expect(unsaved()).toContainText('URL');

  await url().fill(`${capture.url}/typed-back`);
  await expect(unsaved()).toHaveCount(0);
  await open('Typed other');
  await open('Typed back');
  await expect(url()).toHaveValue(`${capture.url}/typed-back`);
  await expect(unsaved()).toHaveCount(0);
});

test('(e) a draft write still on its way when Save is pressed does not bring the draft back', async () => {
  await saveRequest('Held draft', 'held-draft');
  await saveRequest('Held other', 'held-other');
  await open('Held draft');

  const held = gate();
  let writes = 0;
  const stub = await stubOperation(
    testApp.window,
    channels.saveSavedRequestDraft,
    async (_input, real) => {
      writes += 1;
      if (writes === 1) await held.wait();
      return real();
    },
  );
  try {
    // The first write (the first edit) is held; the second edit is what Save stores.
    await url().fill(`${capture.url}/held-draft-first`);
    await expect.poll(() => writes).toBe(1);
    await url().fill(`${capture.url}/held-draft-saved`);
    await button('Save').click();
    held.release();
    await settle(testApp.window);
    await expect(unsaved()).toHaveCount(0);
    // A reload reads what the server kept: no draft of the held first edit after the save.
    expect(await draftOf('Held draft')).toBeNull();
    await reload();
    await expect(url()).toHaveValue(`${capture.url}/held-draft-saved`);
    await expect(unsaved()).toHaveCount(0);
  } finally {
    held.release();
    await settle(testApp.window);
    await stub.restore();
  }
});

// saved-request-drafts, phase 3: after a reload the saved request that was open opens again, with its draft.
test('(f) a reload opens the saved request that was open, with its unsaved edits', async () => {
  await saveRequest('Reload me', 'reload-me');
  await url().fill(`${capture.url}/reload-me-edited`);
  await expect(unsaved()).toContainText('URL');
  await expect
    .poll(async () => (await draftOf('Reload me'))?.request.url)
    .toBe(`${capture.url}/reload-me-edited`);
  await reload();
  await expect(testApp.window.getByTestId('saved-request-link')).toHaveText(
    'Editing saved request: Reload me',
  );
  await expect(url()).toHaveValue(`${capture.url}/reload-me-edited`);
  await expect(unsaved()).toContainText('URL');
});

test('(g) after New, a reload opens no saved request', async () => {
  await saveRequest('Left for new', 'left-for-new');
  await button('New').click();
  await url().fill(`${capture.url}/typed-in-new`);
  await settle(testApp.window);
  await reload();
  await expect(testApp.window.getByTestId('saved-request-link')).toHaveCount(0);
  await expect(url()).toHaveValue('');
});

test('(h) a saved request opened while the startup answer is held stays open when it arrives', async () => {
  await saveRequest('Startup open', 'startup-open');
  await saveRequest('Clicked first', 'clicked-first');
  await open('Startup open');
  await settle(testApp.window);

  const held = gate();
  const stub = await stubOperation(
    testApp.window,
    channels.getOpenSavedRequest,
    async (_input, real) => {
      const answer = await real();
      await held.wait();
      return answer;
    },
  );
  try {
    await reload({ waitForReopen: false });
    await open('Clicked first');
    held.release();
    await settle(testApp.window);
    await expect(testApp.window.getByTestId('saved-request-link')).toHaveText(
      'Editing saved request: Clicked first',
    );
  } finally {
    held.release();
    await settle(testApp.window);
    await stub.restore();
  }
});

// saved-request-drafts, code review: a draft write still on its way when Discard is pressed does not bring the
// discarded edits back; typing before the startup answer arrives keeps what was typed.
test('(i) Discard while a draft write is on its way leaves no draft', async () => {
  await saveRequest('Discard in flight', 'discard-in-flight');
  const held = gate();
  let writes = 0;
  const stub = await stubOperation(
    testApp.window,
    channels.saveSavedRequestDraft,
    async (_input, real) => {
      writes += 1;
      if (writes === 1) await held.wait();
      return real();
    },
  );
  try {
    await url().fill(`${capture.url}/discard-in-flight-edited`);
    await expect.poll(() => writes).toBe(1);
    await button('Discard changes').click();
    await expect(url()).toHaveValue(`${capture.url}/discard-in-flight`);
    held.release();
    await settle(testApp.window);
    await expect.poll(() => draftOf('Discard in flight')).toBeNull();
    await reload();
    await expect(url()).toHaveValue(`${capture.url}/discard-in-flight`);
    await expect(unsaved()).toHaveCount(0);
  } finally {
    held.release();
    await settle(testApp.window);
    await stub.restore();
  }
});

test('(j) typing before the startup answer arrives keeps what was typed', async () => {
  await saveRequest('Startup typed', 'startup-typed');
  await settle(testApp.window);
  const held = gate();
  const stub = await stubOperation(
    testApp.window,
    channels.getOpenSavedRequest,
    async (_input, real) => {
      const answer = await real();
      await held.wait();
      return answer;
    },
  );
  try {
    await reload({ waitForReopen: false });
    await url().fill(`${capture.url}/typed-at-startup`);
    held.release();
    await settle(testApp.window);
    await expect(url()).toHaveValue(`${capture.url}/typed-at-startup`);
    await expect(testApp.window.getByTestId('saved-request-link')).toHaveCount(
      0,
    );
  } finally {
    held.release();
    await settle(testApp.window);
    await stub.restore();
  }
});
