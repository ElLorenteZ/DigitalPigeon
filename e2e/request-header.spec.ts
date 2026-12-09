// The request header (screens 01, 06, 10, 11; context/changes/request-header-bar/plan.md). What only a rendered page
// shows: the dimmed base follows the Environment select, and "Unsaved changes" follows opens, edits and saves. The
// comparison rules themselves are unit tests (src/renderer/request/form-state.test.ts).
import { createServer, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test } from '@playwright/test';
import { channels } from '../src/shared/ipc-contract';
import {
  type CaptureServer,
  startCaptureServer,
} from '../test-support/capture-server';
import {
  callOperation,
  chooseBodyType,
  fillBody,
  launchWithTestDatabase,
  openEnvironments,
  showRequest,
  showSidebarTab,
  type TestApp,
  breadcrumb,
  chooseEnvironment,
  environmentPill,
} from './support';

let capture: CaptureServer;
// Answers on request, so a send stays in flight while the test acts (the pattern in panel-actions.spec.ts).
let holding: Server;
let holdingUrl: string;
const held: ServerResponse[] = [];
let testApp: TestApp;
const errors: string[] = [];

test.beforeAll(async () => {
  capture = await startCaptureServer();
  holding = createServer((_req, res) => {
    held.push(res);
  });
  await new Promise<void>((resolve) =>
    holding.listen(0, '127.0.0.1', () => resolve()),
  );
  holdingUrl = `http://127.0.0.1:${(holding.address() as AddressInfo).port}`;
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
  for (const res of held) res.end();
  holding?.close();
});

test.beforeEach(async () => {
  await showRequest(testApp.window);
  await button('New').click();
  // Each scenario starts on All, so History lists every call whatever the last scenario chose or detected.
  await chooseEnvironment(testApp.window, 'All environments');
  errors.length = 0;
});

test.afterEach(() => {
  expect(errors).toEqual([]);
});

const button = (name: string) =>
  testApp.window.getByRole('button', { name, exact: true });
const unsaved = () => testApp.window.getByTestId('unsaved-changes');
const base = () => testApp.window.getByTestId('url-base');

async function saveAs(name: string) {
  await testApp.window.getByLabel('Saved request name').fill(name);
  await button('Save').click();
  await expect(testApp.window.getByTestId('saved-request-link')).toHaveText(
    `Editing saved request: ${name.trim()}`,
  );
}

async function openSaved(name: string) {
  await showSidebarTab(testApp.window, 'Saved');
  await testApp.window
    .getByTestId('saved-requests')
    .getByRole('listitem')
    .getByRole('button', { name: new RegExp(`^${name} —`) })
    .click();
  await expect(testApp.window.getByTestId('saved-request-link')).toHaveText(
    `Editing saved request: ${name}`,
  );
}

test("the dimmed base before a path is the selected environment's, follows a switch, and is not drawn for a full URL", async () => {
  const { window } = testApp;
  await openEnvironments(window);
  for (const [name, baseUrl] of [
    ['alpha', 'http://alpha.test/api/'],
    ['beta', 'http://beta.test/'],
  ] as const) {
    await window.getByLabel('New environment name').fill(name);
    await window.getByLabel('New environment base address').fill(baseUrl);
    await button('Add environment').click();
  }
  await chooseEnvironment(testApp.window, 'alpha — http://alpha.test/api/');
  await window.getByLabel('URL').fill('/orders?dryRun=false');
  await expect(base()).toHaveText('http://alpha.test/api');
  // The base is drawn, not typed: the field still holds only the path.
  await expect(window.getByLabel('URL')).toHaveValue('/orders?dryRun=false');

  await chooseEnvironment(testApp.window, 'beta — http://beta.test/');
  await expect(base()).toHaveText('http://beta.test');

  await window.getByLabel('URL').fill(`${capture.url}/orders`);
  await expect(base()).toHaveCount(0);

  await window.getByLabel('URL').fill('/orders');
  await chooseEnvironment(testApp.window, 'All environments');
  await expect(base()).toHaveCount(0);
});

test('a saved request opens with nothing unsaved; an edit is named until Save', async () => {
  const { window } = testApp;
  await window.getByLabel('URL').fill(`${capture.url}/marker`);
  await saveAs('Marker');
  await expect(unsaved()).toHaveCount(0);

  await button('New').click();
  await openSaved('Marker');
  await expect(unsaved()).toHaveCount(0);

  await chooseBodyType(window, 'json');
  await fillBody(window, '{"express":true}');
  await expect(unsaved()).toHaveText('Unsaved changes · body');
  await window.getByLabel('URL').fill(`${capture.url}/marker/2`);
  await expect(unsaved()).toHaveText('Unsaved changes · URL, body');

  await button('Save').click();
  await expect(unsaved()).toHaveCount(0);
});

test('a name saved with spaces around it shows as stored, with nothing unsaved', async () => {
  const { window } = testApp;
  await window.getByLabel('URL').fill(`${capture.url}/padded`);
  await saveAs('  Padded  ');
  await expect(window.getByLabel('Saved request name')).toHaveValue('Padded');
  await expect(unsaved()).toHaveCount(0);
});

test('a folder chosen for a saved request is named until the folder it is in is chosen again', async () => {
  const { window } = testApp;
  await showSidebarTab(window, 'Saved');
  await window.getByLabel('New folder name').fill('Header folder');
  await button('Add folder').click();
  await expect(window.getByLabel('New folder name')).toHaveValue('');

  await window.getByLabel('URL').fill(`${capture.url}/folder`);
  await saveAs('Foldered');
  await window
    .getByLabel('Folder', { exact: true })
    .selectOption({ label: 'Header folder' });
  await expect(unsaved()).toHaveText('Unsaved changes · folder');
  await window
    .getByLabel('Folder', { exact: true })
    .selectOption({ label: 'No folder' });
  await expect(unsaved()).toHaveCount(0);
});

test('Edit of a call shows nothing unsaved, even after a saved request with changes', async () => {
  const { window } = testApp;
  await window.getByLabel('URL').fill(`${capture.url}/copy`);
  await saveAs('Copied');
  await window.getByLabel('URL').fill(`${capture.url}/copy/changed`);
  await expect(unsaved()).toHaveText('Unsaved changes · URL');
  await button('Send').click();

  await showSidebarTab(window, 'History');
  const history = window.getByTestId('history').getByRole('listitem');
  await history.first().getByRole('button').first().click();
  await button('Edit & resend').click();
  await expect(window.getByLabel('URL')).toHaveValue(
    `${capture.url}/copy/changed`,
  );
  await expect(window.getByTestId('saved-request-link')).toHaveCount(0);
  await expect(unsaved()).toHaveCount(0);
});

// Unique per test run: with --repeat-each the database keeps what earlier runs recorded.
const runId = () => Math.random().toString(36).slice(2, 8);

const banner = () => testApp.window.getByTestId('edit-banner');
const notSent = () => testApp.window.getByTestId('not-sent');
const history = () =>
  testApp.window.getByTestId('history').getByRole('listitem');
const panel = () => testApp.window.getByTestId('call-panel');

/** Sends the form's URL and waits for the call to be listed in History. */
async function sendTo(url: string) {
  const { window } = testApp;
  await showSidebarTab(window, 'History');
  const before = await history().count();
  await window.getByLabel('URL').fill(url);
  await button('Send').click();
  await expect(history()).toHaveCount(before + 1);
}

/** Opens the newest call from History and presses Edit; returns the id the call record shows ("#…"). */
async function editNewest(path: string) {
  await showSidebarTab(testApp.window, 'History');
  await history().first().getByRole('button').first().click();
  await expect(panel().getByTestId('call-request-line')).toContainText(path);
  const id = await breadcrumb(testApp.window).locator('code').innerText();
  await panel()
    .getByRole('button', { name: 'Edit & resend', exact: true })
    .click();
  await expect(banner()).toBeVisible();
  return id;
}

test('Edit of a call names the call in a banner and shows "Not sent yet"; Send fills the response and keeps the banner; New removes it', async () => {
  const { window } = testApp;
  await sendTo(`${capture.url}/api/orders/1287?notify=true`);
  const id = await editNewest('/api/orders/1287');

  await expect(banner()).toContainText(
    `Editing a copy of call ${id} · GET /api/orders/1287?notify=true · 200 ·`,
  );
  await expect(notSent()).toContainText('Not sent yet');
  await expect(window.getByTestId('result')).toHaveCount(0);
  await expect(window.getByTestId('unlinked-copy')).toHaveText(
    'not linked to a saved request',
  );

  await button('Send').click();
  await expect(window.getByTestId('result')).toContainText('200');
  await expect(notSent()).toHaveCount(0);
  await expect(banner()).toBeVisible();

  await button('New').click();
  await expect(banner()).toHaveCount(0);
  await expect(window.getByTestId('unlinked-copy')).toHaveCount(0);
});

test('Open the call goes to the call the copy was made from, not the call opened last', async () => {
  const { window } = testApp;
  const copied = `/copied-${runId()}`;
  await sendTo(`${capture.url}/opened-last`);
  await sendTo(`${capture.url}${copied}`);
  // The call record shows /opened-last; the copy is made from /copied in the search results.
  await history().nth(1).getByRole('button').first().click();
  await expect(panel().getByTestId('call-request-line')).toContainText(
    '/opened-last',
  );
  // Back on the request, the call record stays the last one opened.
  await showRequest(window);
  await window.getByLabel('Search history').fill(copied);
  const results = window.getByTestId('search-results');
  await expect(results).toContainText('1 call matches');
  await results.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(banner()).toContainText(`GET ${copied}`);

  await banner().getByRole('button', { name: 'Open the call' }).click();
  await expect(panel().getByTestId('call-request-line')).toContainText(copied);
  await window.getByLabel('Search history').fill('');
});

test("a send still in flight when Edit is pressed does not fill the copy's response area", async () => {
  const { window } = testApp;
  await sendTo(`${capture.url}/earlier`);
  await window.getByLabel('URL').fill(`${holdingUrl}/slow`);
  await button('Send').click();
  await expect(button('Cancel')).toBeVisible();

  // By URL, not position: the in-flight row is listed by a poll, so positions move.
  await history()
    .filter({ hasText: '/earlier' })
    .getByRole('button')
    .first()
    .click();
  await expect(panel().getByTestId('call-request-line')).toContainText(
    '/earlier',
  );
  await panel()
    .getByRole('button', { name: 'Edit & resend', exact: true })
    .click();
  await expect(notSent()).toBeVisible();

  for (const res of held.splice(0)) res.end('late');
  await expect(button('Send')).toBeVisible();
  await expect(history().first()).toContainText('/slow');
  await expect(history().first()).toContainText('200');
  await expect(notSent()).toBeVisible();
  await expect(window.getByTestId('result')).toHaveCount(0);
});

test('a call with no response names what happened to it in the banner', async () => {
  // Nothing listens on port 9 of 127.0.0.1 here; the connection is refused and recorded as a network error.
  await sendTo('http://127.0.0.1:9/refused');
  await editNewest('/refused');
  await expect(banner()).toContainText('GET /refused · network ·');
});

test('a Replay after the Edit shows its response under the copy and keeps the banner', async () => {
  const { window } = testApp;
  await sendTo(`${capture.url}/replayed`);
  await editNewest('/replayed');
  await expect(notSent()).toBeVisible();

  await banner().getByRole('button', { name: 'Open the call' }).click();
  await panel()
    .getByRole('button', { name: 'Resend exactly', exact: true })
    .click();
  await expect(window.getByTestId('result')).toContainText('200');
  await expect(notSent()).toHaveCount(0);
  await expect(banner()).toBeVisible();
});

test('a template names its source until the form is replaced', async () => {
  const { window } = testApp;
  const spec = {
    openapi: '3.1.0',
    info: { title: `Header Orders API ${runId()}`, version: '1' },
    paths: { '/orders': { post: { tags: ['orders'] } } },
  };
  await window.getByRole('tab', { name: 'Templates', exact: true }).click();
  await button('Import OpenAPI / WSDL').click();
  const dialog = window.getByRole('dialog', { name: 'Import templates' });
  await dialog.getByLabel('Spec file').setInputFiles({
    name: 'header-orders.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(spec)),
  });
  await dialog.getByRole('button', { name: /^Generate/ }).click();
  await expect(dialog).toBeHidden();
  await window
    .getByTestId('templates-tree')
    .getByRole('listitem')
    .filter({ hasText: spec.info.title })
    .getByRole('button', { name: /^POST \/orders\b/ })
    .click();
  await expect(window.getByTestId('template-notice')).toContainText(
    `From ${spec.info.title} / orders / POST /orders`,
  );

  await button('New').click();
  await expect(window.getByTestId('template-notice')).toHaveCount(0);
});

test('a full URL recorded under another environment is announced until the select is changed', async () => {
  const { window } = testApp;
  const name = `staging-${runId()}`;
  const base = `${capture.url}/${name}`;
  await openEnvironments(window);
  await window.getByLabel('New environment name').fill(name);
  await window.getByLabel('New environment base address').fill(base);
  await button('Add environment').click();
  await chooseEnvironment(testApp.window, 'All environments');

  await window.getByLabel('URL').fill(`${base}/health`);
  await button('Send').click();
  const notice = window.getByTestId('detected-notice');
  await expect(notice).toContainText(
    `Recorded under ${name} · selector moved to ${name}`,
  );

  await chooseEnvironment(testApp.window, 'All environments');
  await expect(notice).toHaveCount(0);
});

test('a Save that links an Edit copy or a template form ends the copy display', async () => {
  const { window } = testApp;
  await sendTo(`${capture.url}/saved-copy`);
  await editNewest('/saved-copy');
  await expect(window.getByTestId('unlinked-copy')).toBeVisible();
  await saveAs(`Saved copy ${runId()}`);
  await expect(banner()).toHaveCount(0);
  await expect(window.getByTestId('unlinked-copy')).toHaveCount(0);
  await expect(notSent()).toHaveCount(0);

  const spec = {
    openapi: '3.1.0',
    info: { title: `Saved Template API ${runId()}`, version: '1' },
    paths: { '/things': { post: { tags: ['things'] } } },
  };
  await window.getByRole('tab', { name: 'Templates', exact: true }).click();
  await button('Import OpenAPI / WSDL').click();
  const dialog = window.getByRole('dialog', { name: 'Import templates' });
  await dialog.getByLabel('Spec file').setInputFiles({
    name: 'saved-template.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(spec)),
  });
  await dialog.getByRole('button', { name: /^Generate/ }).click();
  await expect(dialog).toBeHidden();
  await window
    .getByTestId('templates-tree')
    .getByRole('listitem')
    .filter({ hasText: spec.info.title })
    .getByRole('button', { name: /^POST \/things\b/ })
    .click();
  await expect(window.getByTestId('template-notice')).toBeVisible();
  await saveAs(`Saved template ${runId()}`);
  await expect(window.getByTestId('template-notice')).toHaveCount(0);
});

test('a send that lands after the form was replaced moves the select but announces nothing on the new form', async () => {
  const { window } = testApp;
  const name = `late-${runId()}`;
  const base = `${holdingUrl}/${name}`;
  await openEnvironments(window);
  await window.getByLabel('New environment name').fill(name);
  await window.getByLabel('New environment base address').fill(base);
  await button('Add environment').click();
  await chooseEnvironment(testApp.window, 'All environments');

  await window.getByLabel('URL').fill(`${base}/health`);
  await button('Send').click();
  await expect(button('Cancel')).toBeVisible();
  await button('New').click();
  await expect(window.getByLabel('URL')).toHaveValue('');

  for (const res of held.splice(0)) res.end('late');
  await expect(button('Send')).toBeVisible();
  // The select still follows the recorded environment, as before this change.
  await expect(environmentPill(testApp.window)).toHaveAttribute(
    'data-environment-label',
    `${name} — ${base}`,
  );
  await expect(window.getByTestId('detected-notice')).toHaveCount(0);
});

// The row number of the saved environment with this name (as environments.spec.ts finds it).
async function environmentRow(name: string): Promise<number> {
  await openEnvironments(testApp.window);
  const values = await testApp.window
    .getByTestId('environments')
    .getByLabel(/^Environment name \d+$/)
    .evaluateAll((inputs) =>
      inputs.map((input) => (input as HTMLInputElement).value),
    );
  return values.indexOf(name) + 1;
}

test('saving a copy does not bring back a response that was held off it', async () => {
  const { window } = testApp;
  await sendTo(`${capture.url}/held-off-earlier`);
  await window.getByLabel('URL').fill(`${holdingUrl}/held-off`);
  await button('Send').click();
  await expect(button('Cancel')).toBeVisible();
  await history()
    .filter({ hasText: '/held-off-earlier' })
    .getByRole('button')
    .first()
    .click();
  await panel()
    .getByRole('button', { name: 'Edit & resend', exact: true })
    .click();
  for (const res of held.splice(0)) res.end('late');
  await expect(button('Send')).toBeVisible();
  await expect(notSent()).toBeVisible();

  await saveAs(`Held off ${runId()}`);
  await expect(banner()).toHaveCount(0);
  await expect(window.getByTestId('result')).toHaveCount(0);
});

test('the banner follows a copied call that was still in flight to its status', async () => {
  const { window } = testApp;
  await window.getByLabel('URL').fill(`${holdingUrl}/finishing`);
  await button('Send').click();
  await expect(button('Cancel')).toBeVisible();
  // system-states (screen 03, "Request in flight"): how long it has waited, and that History holds it.
  await expect(window.getByTestId('in-flight')).toContainText(
    'Already in History as “in flight”',
  );
  await expect(window.getByTestId('in-flight')).toContainText(
    /Waiting for response… \d+\.\d s/,
  );
  await showSidebarTab(window, 'History');
  await history()
    .filter({ hasText: '/finishing' })
    .getByRole('button')
    .first()
    .click();
  await panel()
    .getByRole('button', { name: 'Edit & resend', exact: true })
    .click();
  await expect(banner()).toContainText('GET /finishing · in flight ·');

  for (const res of held.splice(0)) res.end('done');
  await expect(banner()).toContainText('GET /finishing · 200 ·');
});

test('the detected notice goes when its environment is deleted', async () => {
  const { window } = testApp;
  const name = `deleted-${runId()}`;
  const base = `${capture.url}/${name}`;
  await openEnvironments(window);
  await window.getByLabel('New environment name').fill(name);
  await window.getByLabel('New environment base address').fill(base);
  await button('Add environment').click();
  await chooseEnvironment(testApp.window, 'All environments');
  await window.getByLabel('URL').fill(`${base}/health`);
  await button('Send').click();
  const notice = window.getByTestId('detected-notice');
  await expect(notice).toContainText(`Recorded under ${name}`);

  await openEnvironments(window);
  await button(`Delete environment ${await environmentRow(name)}`).click();
  await expect(environmentPill(testApp.window)).not.toHaveAttribute(
    'data-environment-label',
    new RegExp(`^${name}`),
  );
  await expect(notice).toHaveCount(0);
});

test('the coloured URL stays with the field when the window is resized', async () => {
  const { window } = testApp;
  const field = window.getByLabel('URL');
  await field.fill(
    `${capture.url}/${'segment/'.repeat(30)}end?query=${'x'.repeat(40)}`,
  );
  await field.press('End');
  const offsets = () =>
    window.evaluate(() => {
      const input =
        document.querySelector<HTMLInputElement>('[aria-label="URL"]');
      const copy = input?.previousElementSibling as HTMLElement | null;
      return [input?.scrollLeft ?? -1, copy?.scrollLeft ?? -2];
    });
  const [before] = await offsets();
  expect(before).toBeGreaterThan(0);

  const size = window.viewportSize();
  await window.setViewportSize({
    width: (size?.width ?? 1280) + 400,
    height: size?.height ?? 800,
  });
  try {
    await expect
      .poll(async () => {
        const [input, copy] = await offsets();
        return input !== before && input === copy;
      })
      .toBe(true);
  } finally {
    if (size) await window.setViewportSize(size);
  }
});

test('a send that lands after an Edit copy was saved does not show under the saved request', async () => {
  const { window } = testApp;
  await sendTo(`${capture.url}/saved-before-landing`);
  await window.getByLabel('URL').fill(`${holdingUrl}/lands-late`);
  await button('Send').click();
  await expect(button('Cancel')).toBeVisible();
  await history()
    .filter({ hasText: '/saved-before-landing' })
    .getByRole('button')
    .first()
    .click();
  await panel()
    .getByRole('button', { name: 'Edit & resend', exact: true })
    .click();
  await expect(notSent()).toBeVisible();
  await saveAs(`Saved before landing ${runId()}`);
  await expect(banner()).toHaveCount(0);

  for (const res of held.splice(0)) res.end('late');
  await expect(button('Send')).toBeVisible();
  await expect(history().first()).toContainText('/lands-late');
  await expect(window.getByTestId('result')).toHaveCount(0);
});

test("a Save keeps no replay's response under the saved request", async () => {
  const { window } = testApp;
  await sendTo(`${capture.url}/replay-other`);
  await sendTo(`${capture.url}/copied-then-saved`);
  await editNewest('/copied-then-saved');
  await history()
    .filter({ hasText: '/replay-other' })
    .getByRole('button')
    .first()
    .click();
  await panel()
    .getByRole('button', { name: 'Resend exactly', exact: true })
    .click();
  await expect(window.getByTestId('result')).toContainText('200');
  await expect(banner()).toBeVisible();

  await saveAs(`Saved after replay ${runId()}`);
  await expect(window.getByTestId('result')).toHaveCount(0);
});

test('a saved request stored with a nameless row opens with nothing unsaved', async () => {
  const { window } = testApp;
  const name = `Stored nameless ${runId()}`;
  await callOperation(window, channels.saveSavedRequest, {
    name,
    request: {
      method: 'GET',
      url: `${capture.url}/nameless`,
      queryRows: [['', 'orphan']],
      headerRows: [],
    },
  });
  await window.reload();
  await expect(window.getByTestId('db-status')).toContainText(
    `up (${testApp.database})`,
    { timeout: 15_000 },
  );
  await openSaved(name);
  await expect(unsaved()).toHaveCount(0);
});

test('the save bar keeps Save in view in a narrow window, however much is unsaved', async () => {
  const { window } = testApp;
  await window.getByLabel('URL').fill(`${capture.url}/narrow`);
  await saveAs(`Narrow ${runId()}`);
  await window.getByLabel('Method').selectOption('POST');
  await window.getByLabel('URL').fill(`${capture.url}/narrow/changed`);
  await window
    .getByLabel('Saved request name')
    .fill('Narrow, renamed and longer');
  await chooseBodyType(window, 'json');
  await fillBody(window, '{}');
  await expect(unsaved()).toContainText('name, method, URL, body');

  const size = window.viewportSize();
  await window.setViewportSize({ width: 900, height: size?.height ?? 800 });
  try {
    await expect(button('Save')).toBeInViewport({ ratio: 1 });
    await expect(button('New')).toBeInViewport({ ratio: 1 });
  } finally {
    if (size) await window.setViewportSize(size);
  }
});

test("opening a saved request over an Edit copy does not keep a replay's response", async () => {
  const { window } = testApp;
  const name = `Opened over copy ${runId()}`;
  await window.getByLabel('URL').fill(`${capture.url}/opened-over`);
  await saveAs(name);
  await button('New').click();
  await sendTo(`${capture.url}/replayed-under-copy`);
  await sendTo(`${capture.url}/copied-before-open`);
  await editNewest('/copied-before-open');
  await history()
    .filter({ hasText: '/replayed-under-copy' })
    .getByRole('button')
    .first()
    .click();
  await panel()
    .getByRole('button', { name: 'Resend exactly', exact: true })
    .click();
  await expect(window.getByTestId('result')).toContainText('200');

  await openSaved(name);
  await expect(window.getByLabel('URL')).toHaveValue(
    `${capture.url}/opened-over`,
  );
  await expect(window.getByTestId('result')).toHaveCount(0);
});
