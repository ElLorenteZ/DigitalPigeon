// Slice 9 (history-search): screen 04. Search text and facets in the History tab narrow a results table in the main
// area; each facet option shows its count; a selection can be resent (new records, originals unchanged) or deleted
// with Undo; an empty result says so. Only the assembled app shows the table, the counts and the selection.
import { expect, test } from '@playwright/test';
import { channels } from '../src/shared/ipc-contract';
import {
  type CaptureServer,
  startCaptureServer,
} from '../test-support/capture-server';
import {
  type TestApp,
  breadcrumb,
  callOperation,
  launchWithTestDatabase,
  showRequest,
  showRequestTab,
  showSidebarTab,
  stubOperation,
} from './support';

let capture: CaptureServer;
let testApp: TestApp;

const button = (name: string) =>
  testApp.window.getByRole('button', { name, exact: true });
const searchBox = () => testApp.window.getByLabel('Search history');
const results = () => testApp.window.getByTestId('search-results');
const resultRows = () =>
  results()
    .getByRole('row')
    .filter({ has: testApp.window.getByRole('checkbox') });
const facet = (section: string, option: string) =>
  testApp.window
    .getByRole('group', { name: section })
    .getByRole('checkbox', { name: new RegExp(`^${option}\\b`) });

async function send(method: string, path: string) {
  const { window } = testApp;
  capture.respondWith({ status: 200, body: Buffer.from(`${method} ${path}`) });
  await window.getByLabel('Method').selectOption(method);
  await window.getByLabel('URL').fill(`${capture.url}${path}`);
  await button('Send').click();
  await expect(window.getByTestId('result')).toContainText('200');
}

test.beforeAll(async () => {
  capture = await startCaptureServer();
  testApp = await launchWithTestDatabase();
  await expect(testApp.window.getByTestId('db-status')).toContainText(
    `up (${testApp.database})`,
    { timeout: 15_000 },
  );
  await send('POST', '/orders');
  await send('POST', '/orders?again=1');
  await send('GET', '/orders/7');
  await send('GET', '/customers');
  await send('PUT', '/orders/7');
});

test.afterAll(async () => {
  await testApp?.close();
  await capture?.close();
});

test.beforeEach(async () => {
  await showRequest(testApp.window);
  await showSidebarTab(testApp.window, 'History');
  const clearAll = button('Clear all');
  if (await clearAll.isVisible()) await clearAll.click();
});

test('text and a method narrow the results, each option shows its count, and Clear all returns to the request', async () => {
  const { window } = testApp;
  await searchBox().fill('orders');
  await expect(results()).toContainText('4 calls match');
  await expect(resultRows()).toHaveCount(4);
  await expect(facet('Method', 'POST')).toBeVisible();
  await expect(facet('Method', 'POST')).toHaveAccessibleName(/^POST\s*2$/);

  await facet('Method', 'POST').check();
  await expect(results()).toContainText('2 calls match');
  await expect(resultRows()).toHaveCount(2);
  // Method counts ignore the method filter: GET still counts its 1 match.
  await expect(facet('Method', 'GET')).toHaveAccessibleName(/^GET\s*1$/);

  await button('Clear all').click();
  await expect(results()).toBeHidden();
  await expect(window.getByLabel('URL')).toBeVisible();
  await expect(searchBox()).toHaveValue('');
});

test('an empty result says so and offers to clear the filters', async () => {
  await searchBox().fill('nothing-is-called-this');
  await expect(results()).toContainText('No calls match');
  // system-states (screen 03, "No calls match the filters").
  await expect(results()).toContainText('Nothing here yet');
  await results().getByRole('button', { name: 'Clear filters' }).click();
  await expect(results()).toBeHidden();
});

test('a selection of two is resent as two new records, and the originals are unchanged', async () => {
  const { window } = testApp;
  await searchBox().fill('/orders/7');
  await expect(resultRows()).toHaveCount(2);
  const before = (await callOperation(window, channels.listCalls)) as {
    calls: { send: { _id: string } }[];
  };
  const ids = before.calls.slice(0, 5).map((c) => c.send._id);
  const originals = await Promise.all(
    ids.map((id) => callOperation(window, channels.getCall, id)),
  );

  for (const row of await resultRows().all()) {
    await row.getByRole('checkbox').check();
  }
  await expect(results()).toContainText('2 selected');
  await button('Resend 2').click();
  await expect(resultRows()).toHaveCount(4);
  expect(
    capture.requests
      .slice(-2)
      .map((r) => r.url)
      .sort(),
  ).toEqual(['/orders/7', '/orders/7']);
  const after = await Promise.all(
    ids.map((id) => callOperation(window, channels.getCall, id)),
  );
  expect(after).toEqual(originals);
});

test('a selection of two is deleted with Undo, and after the window only those two are gone', async () => {
  const { window } = testApp;
  await button('Filters').click();
  await facet('Method', 'POST').check();
  await expect(resultRows()).toHaveCount(2);
  for (const row of await resultRows().all()) {
    await row.getByRole('checkbox').check();
  }
  await button('Delete 2').click();
  await expect(resultRows()).toHaveCount(0);
  await expect(window.getByRole('status', { name: 'Deleted' })).toHaveCount(2);
  await expect
    .poll(
      async () =>
        (
          (await callOperation(window, channels.searchCalls, {
            methods: ['POST'],
          })) as { total: number }
        ).total,
      { timeout: 15_000 },
    )
    .toBe(0);
  const remaining = (await callOperation(window, channels.searchCalls, {})) as {
    total: number;
  };
  expect(remaining.total).toBeGreaterThanOrEqual(5);
});

// Code review of history-search (2026-11-21), findings 2 and 5.
test('deleting a call opened from the results keeps the results on screen', async () => {
  const { window } = testApp;
  await searchBox().fill('/customers');
  await expect(resultRows()).toHaveCount(1);
  await resultRows()
    .first()
    .getByRole('button', { name: /^\S+\/customers$/ })
    .click();
  await expect(window.getByTestId('call-panel')).toBeVisible();
  await breadcrumb(window)
    .getByRole('button', { name: 'Search results', exact: true })
    .click();
  await resultRows()
    .first()
    .getByRole('button', { name: /^Delete / })
    .click();
  await expect(results()).toBeVisible();
  await expect(results()).toContainText('No calls match');
  await window
    .getByRole('status', { name: 'Deleted' })
    .getByRole('button', { name: 'Undo' })
    .click();
  await expect(resultRows()).toHaveCount(1);
});

test('a resend that fails says so', async () => {
  const stub = await stubOperation(testApp.window, channels.replay, () => ({
    ok: false,
    error: { kind: 'unexpected', message: 'replay refused' },
  }));
  await searchBox().fill('/customers');
  await expect(resultRows()).toHaveCount(1);
  await resultRows().first().getByRole('button', { name: 'Resend' }).click();
  await expect(results()).toContainText('replay refused');
  await stub.restore();
});

// history-grouping, phase 1: a call sent with a Cookie and no Authorization is filed under its Cookie, and every
// place that shows the value says it is a Cookie.
test('a call sent with only a Cookie is labelled Cookie in the facet, the table and the summary', async () => {
  const { window } = testApp;
  await showRequest(window);
  capture.respondWith({ status: 200, body: Buffer.from('me') });
  await window.getByLabel('Method').selectOption('GET');
  await window.getByLabel('URL').fill(`${capture.url}/me`);
  await showRequestTab(window, 'Headers');
  await button('Add header').click();
  await window.getByLabel('Header name 1').fill('Cookie');
  await window.getByLabel('Header value 1').fill('session=abc123');
  await button('Send').click();
  await expect(window.getByTestId('result')).toContainText('200');

  await showSidebarTab(window, 'History');
  await searchBox().fill('/me');
  await expect(resultRows()).toHaveCount(1);
  // search-results (screen 04): auth values are masked to the scheme and the credential's last characters.
  const option = facet('Auth header', 'Cookie …c123');
  await expect(option).toBeVisible();
  await expect(resultRows().first()).toContainText('Cookie …c123');
  // Sent reads as the day and the time (screen 04).
  await expect(resultRows().first().locator('.sent-cell')).toContainText(
    /^Today /,
  );

  await option.check();
  await expect(results()).toContainText('Cookie …c123');
  await expect(results()).not.toContainText('Authorization');
  await expect(window.getByTestId('search-results')).not.toContainText(
    'session=abc123',
  );
  await expect(window.locator('.search-filters')).not.toContainText(
    'session=abc123',
  );
});

// saved-request-folders, phase 3 (ADR 0004): the Folder facet selects the calls sent from the saved requests in a
// folder; a call sent without a saved request is in no folder.
test('the Folder facet shows only calls sent from saved requests in that folder', async () => {
  const { window } = testApp;
  const folderName = `Orders API ${Date.now().toString(36)}`;
  await showSidebarTab(window, 'Saved');
  await window.getByLabel('New folder name').fill(folderName);
  await button('Add folder').click();
  await expect(
    window
      .getByTestId('saved-requests')
      .getByRole('region', { name: folderName, exact: true }),
  ).toBeVisible();

  // One call from a saved request in the folder, one from a form with no saved request.
  await button('New').click();
  await window.getByLabel('URL').fill(`${capture.url}/folder-filed`);
  await window.getByLabel('Saved request name').fill('Filed');
  await window
    .getByLabel('Folder', { exact: true })
    .selectOption({ label: folderName });
  await button('Save').click();
  await expect(window.getByTestId('saved-request-link')).toHaveText(
    'Editing saved request: Filed',
  );
  await button('Send').click();
  await expect(window.getByTestId('result')).toContainText('200');
  await button('New').click();
  await window.getByLabel('URL').fill(`${capture.url}/folder-loose`);
  await button('Send').click();
  await expect(window.getByTestId('result')).toContainText('200');

  await showSidebarTab(window, 'History');
  await searchBox().fill('/folder-');
  await expect(resultRows()).toHaveCount(2);
  await expect(facet('Folder', folderName)).toHaveAccessibleName(
    new RegExp(`^${folderName}\\s*1$`),
  );
  await facet('Folder', folderName).check();
  await expect(resultRows()).toHaveCount(1);
  await expect(resultRows().first()).toContainText('/folder-filed');
  await facet('Folder', folderName).uncheck();
  await facet('Folder', 'No folder').check();
  await expect(resultRows()).toHaveCount(1);
  await expect(resultRows().first()).toContainText('/folder-loose');
});

// Third code review, S4: folder changes re-run an active search, so the Folder facet shows the folders as they are now.
test('S4 — renaming a folder while a search is active updates the Folder facet', async () => {
  const { window } = testApp;
  const suffix = Date.now().toString(36);
  const before = `Before ${suffix}`;
  const after = `After ${suffix}`;
  await showSidebarTab(window, 'Saved');
  await window.getByLabel('New folder name').fill(before);
  await button('Add folder').click();
  const region = window
    .getByTestId('saved-requests')
    .getByRole('region', { name: before, exact: true });
  await expect(region).toBeVisible();
  await button('New').click();
  await window.getByLabel('URL').fill(`${capture.url}/renamed-${suffix}`);
  await window.getByLabel('Saved request name').fill(`Renamed ${suffix}`);
  await window
    .getByLabel('Folder', { exact: true })
    .selectOption({ label: before });
  await button('Save').click();
  await expect(window.getByTestId('saved-request-link')).toHaveText(
    `Editing saved request: Renamed ${suffix}`,
  );
  await button('Send').click();
  await expect(window.getByTestId('result')).toContainText('200');

  await showSidebarTab(window, 'History');
  await searchBox().fill(`/renamed-${suffix}`);
  await expect(resultRows()).toHaveCount(1);
  await expect(facet('Folder', before)).toBeVisible();

  await showSidebarTab(window, 'Saved');
  await region.getByRole('button', { name: 'Rename', exact: true }).click();
  await window.getByLabel(`Folder name for ${before}`).fill(after);
  await button('Save name').click();
  await expect(
    window
      .getByTestId('saved-requests')
      .getByRole('region', { name: after, exact: true }),
  ).toBeVisible();

  await showSidebarTab(window, 'History');
  await expect(facet('Folder', before)).toHaveCount(0);
  await expect(facet('Folder', after)).toBeVisible();
});

// Fourth code review, T4: the chip names a folder that exists, even when no call in the result is in it.
test('T4 — the Folder chip keeps the name of a folder that has no calls any more', async () => {
  const { window } = testApp;
  const suffix = Date.now().toString(36);
  const name = `Emptied ${suffix}`;
  await showSidebarTab(window, 'Saved');
  await window.getByLabel('New folder name').fill(name);
  await button('Add folder').click();
  await expect(
    window
      .getByTestId('saved-requests')
      .getByRole('region', { name, exact: true }),
  ).toBeVisible();
  await button('New').click();
  await window.getByLabel('URL').fill(`${capture.url}/emptied-${suffix}`);
  await window.getByLabel('Saved request name').fill(`Emptied ${suffix}`);
  await window
    .getByLabel('Folder', { exact: true })
    .selectOption({ label: name });
  await button('Save').click();
  await expect(window.getByTestId('saved-request-link')).toHaveText(
    `Editing saved request: Emptied ${suffix}`,
  );
  await button('Send').click();
  await expect(window.getByTestId('result')).toContainText('200');

  await showSidebarTab(window, 'History');
  await searchBox().fill(`/emptied-${suffix}`);
  await facet('Folder', name).check();
  await expect(resultRows()).toHaveCount(1);
  await expect(button(`Remove Folder ${name}`)).toBeVisible();

  // The request leaves the folder, as from another tab; the folder stays, now with no calls. Adding a folder here
  // reloads this tab's list, and the search re-runs (S4).
  const listed = (await callOperation(window, channels.listSavedRequests)) as {
    savedRequests: { id: string; name: string }[];
  };
  const id = listed.savedRequests.find((r) => r.name === name)?.id;
  const got = (await callOperation(window, channels.getSavedRequest, id)) as {
    savedRequest: { name: string; request: unknown };
  };
  await callOperation(window, channels.saveSavedRequest, {
    id,
    name: got.savedRequest.name,
    request: got.savedRequest.request,
    folderId: null,
  });
  await showSidebarTab(window, 'Saved');
  await window.getByLabel('New folder name').fill(`Reload ${suffix}`);
  await button('Add folder').click();
  await expect(window.getByLabel('New folder name')).toHaveValue('');
  await showSidebarTab(window, 'History');
  await expect(resultRows()).toHaveCount(0);
  await expect(button('Remove Folder Deleted folder')).toHaveCount(0);
  await expect(button(`Remove Folder ${name}`)).toBeVisible();
});

// search-results, code review 1: two credentials that mask alike are numbered the same way in the facet, the chips
// and the summary, so the user can tell which filter a chip removes.
test('two auth values that mask alike are told apart in the facet, the chips and the summary', async () => {
  const { window } = testApp;
  await showRequest(window);
  await window.getByLabel('Method').selectOption('GET');
  await showRequestTab(window, 'Headers');
  const sendWith = async (auth: string) => {
    capture.respondWith({ status: 200, body: Buffer.from('ok') });
    await window.getByLabel('URL').fill(`${capture.url}/masked-alike`);
    await window.getByLabel('Header value 1').fill(auth);
    await button('Send').click();
    await expect(window.getByTestId('result')).toContainText('200');
  };
  if (!(await window.getByLabel('Header name 1').isVisible())) {
    await button('Add header').click();
  }
  await window.getByLabel('Header name 1').fill('Authorization');
  await sendWith('Bearer one');
  await sendWith('Bearer two');
  await window.getByLabel('Header name 1').fill('');
  await window.getByLabel('Header value 1').fill('');

  await showSidebarTab(window, 'History');
  await searchBox().fill('/masked-alike');
  await expect(resultRows()).toHaveCount(2);
  const authOption = (name: RegExp) =>
    window
      .getByRole('group', { name: 'Auth header' })
      .getByRole('checkbox', { name });
  await authOption(/^Bearer … \d+$/).check();
  await authOption(/^Bearer … \(2\) \d+$/).check();
  await expect(
    window.getByRole('button', { name: 'Remove Auth Bearer …', exact: true }),
  ).toHaveCount(1);
  await expect(
    window.getByRole('button', {
      name: 'Remove Auth Bearer … (2)',
      exact: true,
    }),
  ).toHaveCount(1);
  await expect(results()).toContainText('Bearer … or Bearer … (2)');
});
