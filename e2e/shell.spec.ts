// Slice 6, phase 1: the workspace shell of design screens 01 and 02 (plan.md). A title bar with the logo, the name and
// the environment select; a sidebar with Saved and History tabs; the request above the response, or the opened call in
// its place; a status bar. Only the assembled page shows where things are and what is visible (test-strategy E2E).
import { expect, test } from '@playwright/test';
import {
  type CaptureServer,
  startCaptureServer,
} from '../test-support/capture-server';
import { channels } from '../src/shared/ipc-contract';
import {
  type TestApp,
  bodyTypeButton,
  breadcrumb,
  chooseBodyType,
  expectBodyText,
  showBodyView,
  launchWithTestDatabase,
  openEnvironments,
  showRequest,
  showRequestTab,
  stubOperation,
  expectFormBody,
  fillBody,
} from './support';

let testApp: TestApp;
let capture: CaptureServer;

test.beforeAll(async () => {
  capture = await startCaptureServer();
  testApp = await launchWithTestDatabase();
  await expect(testApp.window.getByTestId('db-status')).toContainText(
    `up (${testApp.database})`,
    { timeout: 15_000 },
  );
});

test.afterAll(async () => {
  await testApp?.close();
  await capture?.close();
});

const button = (name: string) =>
  testApp.window.getByRole('button', { name, exact: true });
const panel = (name: string) =>
  testApp.window.getByRole('tabpanel', { name, exact: true });
const requestTab = (name: string) =>
  testApp.window
    .getByRole('tablist', { name: 'Request' })
    .getByRole('tab', { name: new RegExp(`^${name}`) });
const tab = (name: string) =>
  testApp.window
    .getByRole('tablist', { name: 'Sidebar' })
    .getByRole('tab', { name: new RegExp(`^${name}`) });

test('the title bar shows the logo, the name and the environment select', async () => {
  const titleBar = testApp.window.getByRole('banner');
  await expect(
    titleBar.getByRole('img', { name: 'DigitalPigeon logo' }),
  ).toBeVisible();
  await expect(
    titleBar.getByRole('heading', { name: 'DigitalPigeon' }),
  ).toBeVisible();
  await expect(
    titleBar.getByLabel('Environment', { exact: true }),
  ).toBeVisible();
});

test('the status bar sits at the bottom of the window, and the page itself does not scroll', async () => {
  const { window } = testApp;
  const footer = window.getByRole('contentinfo');
  await expect(footer.getByTestId('db-status')).toBeVisible();
  const box = await footer.boundingBox();
  const viewport = window.viewportSize();
  expect(box && viewport && Math.round(box.y + box.height)).toBe(
    viewport?.height,
  );
  expect(
    await window.evaluate(
      () => document.documentElement.scrollHeight <= globalThis.innerHeight,
    ),
  ).toBe(true);
});

test('the sidebar opens on History, and Saved switches the list shown', async () => {
  await expect(tab('History')).toHaveAttribute('aria-selected', 'true');
  await expect(panel('History')).toBeVisible();
  await expect(panel('Saved')).toBeHidden();

  await tab('Saved').click();
  await expect(tab('Saved')).toHaveAttribute('aria-selected', 'true');
  await expect(panel('Saved')).toBeVisible();
  await expect(panel('History')).toBeHidden();

  await tab('History').click();
  await expect(panel('History')).toBeVisible();
});

test('a call opened from History takes the place of the request, and its History crumb brings back what was typed', async () => {
  const { window } = testApp;
  await window.getByLabel('URL').fill(`${capture.url}/shell`);
  await button('Send').click();
  await expect(window.getByTestId('result')).toContainText('200');

  await window.getByLabel('URL').fill(`${capture.url}/typed-after`);
  await window
    .getByTestId('history')
    .getByRole('button', { name: /\/shell/ })
    .first()
    .click();
  await expect(window.getByTestId('call-panel')).toBeVisible();
  await expect(window.getByLabel('URL')).toBeHidden();
  // call-record (screen 02): the breadcrumb is the one way back, on screen, not scrolled above it by the scroll that
  // brings the call into view.
  const crumbs = breadcrumb(window);
  await expect(crumbs).toContainText(/Call #\S+…\S{4}/);
  await expect(button('Back to the request')).toHaveCount(0);
  const back = crumbs.getByRole('button', { name: 'History', exact: true });
  await expect(back).toBeInViewport();

  await back.click();
  await expect(window.getByTestId('call-panel')).toBeHidden();
  await expect(window.getByLabel('URL')).toHaveValue(
    `${capture.url}/typed-after`,
  );
});

// call-record, phase 2 (carried from response-panel code review): the auth chip shows the scheme and the last
// characters of the credential, never its head.
test('the call record names its auth by scheme and the last characters of the credential only', async () => {
  const { window } = testApp;
  const token = 'eyJhbGciHEAD.middle.part.a91f';
  await window.getByLabel('URL').fill(`${capture.url}/auth-chip`);
  await showRequestTab(window, 'Headers');
  await button('Add header').click();
  const row = (await window.getByLabel(/^Header name \d+$/).count()) || 1;
  await window.getByLabel(`Header name ${row}`).fill('Authorization');
  await window.getByLabel(`Header value ${row}`).fill(`Bearer ${token}`);
  await button('Send').click();
  await expect(window.getByTestId('result')).toContainText('200');
  await button(`Remove header ${row}`).click();

  await window
    .getByTestId('history')
    .getByRole('button', { name: /\/auth-chip/ })
    .first()
    .click();
  const chip = window.getByTestId('call-panel').getByTestId('call-auth');
  await expect(chip).toHaveText('Authorization: Bearer …a91f');
  await expect(chip).not.toContainText('eyJh');
  await showRequest(window);
  await showRequestTab(window, 'Body');
});

test('the request opens on Body, Headers shows the header rows, and each tab counts its rows', async () => {
  const { window } = testApp;
  await expect(requestTab('Body')).toHaveAttribute('aria-selected', 'true');
  await expect(window.getByRole('group', { name: 'Body type' })).toBeVisible();
  await expect(button('Add header')).toBeHidden();

  await requestTab('Headers').click();
  await expect(requestTab('Headers')).toHaveText(/^Headers\s*0$/);
  await button('Add header').click();
  await window.getByLabel('Header name 1').fill('X-Shell');
  await expect(requestTab('Headers')).toHaveText(/^Headers\s*1$/);
  await expect(window.getByRole('group', { name: 'Body type' })).toBeHidden();

  await requestTab('Body').click();
  await expect(window.getByLabel('Header name 1')).toBeHidden();
  await requestTab('Headers').click();
  await expect(window.getByLabel('Header name 1')).toHaveValue('X-Shell');
});

// Code review of workspace-shell (2026-11-21), findings 1, 3, 4 and 8.
test('a failed environment choice is shown while the environments editor is closed', async () => {
  const { window } = testApp;
  await openEnvironments(window);
  await window.getByLabel('New environment name').fill('shell-env');
  await window.getByLabel('New environment base address').fill(capture.url);
  await button('Add environment').click();
  await button('Environments').click();
  await expect(window.getByLabel('New environment name')).toBeHidden();

  const stub = await stubOperation(
    window,
    channels.setActiveEnvironment,
    () => {
      throw new Error('not stored');
    },
  );
  await window
    .getByLabel('Environment', { exact: true })
    .selectOption({ label: `shell-env — ${capture.url}/` });
  await expect(window.getByTestId('environments-error')).toBeVisible();
  await expect(window.getByTestId('environments-error')).toContainText(
    'not stored',
  );
  await stub.restore();
});

test('a saved request that cannot be opened while a call is shown says why', async () => {
  const { window } = testApp;
  await window.getByLabel('URL').fill(`${capture.url}/saved-fail`);
  await window.getByLabel('Saved request name').fill('Will fail');
  await button('Save').click();
  await button('Send').click();
  await expect(window.getByTestId('result')).toContainText('200');
  await window
    .getByTestId('history')
    .getByRole('button', { name: /\/saved-fail/ })
    .first()
    .click();
  await expect(window.getByTestId('call-panel')).toBeVisible();

  const stub = await stubOperation(window, channels.getSavedRequest, () => ({
    ok: false,
    message: 'gone meanwhile',
  }));
  await tab('Saved').click();
  await window
    .getByTestId('saved-requests')
    .getByRole('button', { name: /^Will fail/ })
    .click();
  await expect(window.getByTestId('saved-requests-error')).toBeVisible();
  await expect(window.getByTestId('saved-requests-error')).toContainText(
    'gone meanwhile',
  );
  await stub.restore();
  await tab('History').click();
});

test('arrow keys on the body type do not throw away what was typed', async () => {
  const { window } = testApp;
  await showRequestTab(window, 'Body');
  await chooseBodyType(window, 'json');
  await fillBody(window, '{"kept":true}');
  await bodyTypeButton(window, 'json').focus();
  await window.keyboard.press('ArrowRight');
  await window.keyboard.press('ArrowRight');
  await window.keyboard.press('ArrowRight');
  await expect(bodyTypeButton(window, 'json')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expectFormBody(window, '{"kept":true}');
});

// call-record, phase 4 (screen 02): the call record stacks the response's headers above its body, with no tabs, so a
// tab left open on one call cannot hide the body of the next (the risk the earlier tab scenario covered).
test('each call opened shows its response headers and body together, with Pretty / Raw beside the body', async () => {
  const { window } = testApp;
  const panel = window.getByTestId('call-panel');
  await chooseBodyType(window, 'none');
  for (const path of ['/stack-a', '/stack-b']) {
    capture.respondWith({
      status: 200,
      headers: { 'content-type': 'application/json' },
      body: Buffer.from(`{"path":"${path}"}`),
    });
    await window.getByLabel('URL').fill(`${capture.url}${path}`);
    await button('Send').click();
    await expect(window.getByTestId('result')).toContainText('200');
  }

  for (const path of ['/stack-a', '/stack-b']) {
    await window
      .getByTestId('history')
      .getByRole('button', { name: new RegExp(path) })
      .first()
      .click();
    await expect(panel.getByTestId('call-request-line')).toContainText(path);
    await expect(panel.getByRole('tablist', { name: 'Response' })).toHaveCount(
      0,
    );
    await expect(panel.getByTestId('response-headers')).toBeVisible();
    await expect(panel.getByTestId('response-headers')).toContainText(
      'content-type',
    );
    await expectBodyText(
      panel.getByTestId('response-body'),
      `{\n  "path": "${path}"\n}`,
    );
  }
  await showBodyView(panel, 'response-body', 'Raw');
  await expect(panel.getByTestId('response-body-view')).toHaveAttribute(
    'data-view',
    'raw',
  );
  await showRequest(window);
});
