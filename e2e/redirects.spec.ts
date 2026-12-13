// follow-redirects, phase 3: the form's "Follow redirects" switch, saved with a request, and the redirects followed,
// listed with the response and in the call view. Following itself is tested below this layer (phase 1, T1.3).
import { expect, test } from '@playwright/test';
import {
  type CaptureServer,
  startCaptureServer,
} from '../test-support/capture-server';
import {
  launchWithTestDatabase,
  showRequest,
  showSidebarTab,
  type TestApp,
} from './support';

let capture: CaptureServer;
let testApp: TestApp;

test.beforeAll(async () => {
  capture = await startCaptureServer();
  capture.respondBy(({ url }) =>
    url.startsWith('/r-start')
      ? { status: 302, headers: { location: '/r-end' } }
      : { status: 200, body: Buffer.from('landed') },
  );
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

test.beforeEach(async () => {
  await showRequest(testApp.window);
});

const button = (name: string) =>
  testApp.window.getByRole('button', { name, exact: true });
const follow = () => testApp.window.getByLabel('Follow redirects');
const result = () => testApp.window.getByTestId('result');

test('(a) a redirect is followed: the final response shows, with the redirect it followed', async () => {
  await button('New').click();
  await testApp.window.getByLabel('URL').fill(`${capture.url}/r-start?a`);
  await expect(follow()).toBeChecked();
  await button('Send').click();
  await expect(result().getByTestId('response-status')).toContainText('200');
  const hops = result().getByTestId('redirects');
  await expect(hops).toContainText('302');
  await expect(hops).toContainText(`GET ${capture.url}/r-end`);
});

test('(b) with the switch off the redirect is the response', async () => {
  await button('New').click();
  await testApp.window.getByLabel('URL').fill(`${capture.url}/r-start?b`);
  await follow().uncheck();
  await button('Send').click();
  await expect(result().getByTestId('response-status')).toContainText('302');
  await expect(result().getByTestId('redirects')).toHaveCount(0);
});

test('(c) the switch is saved with the request and named as an unsaved change', async () => {
  const { window } = testApp;
  await button('New').click();
  await window.getByLabel('URL').fill(`${capture.url}/r-start?c`);
  await follow().uncheck();
  await window.getByLabel('Saved request name').fill('No following');
  await button('Save').click();
  await button('New').click();
  await expect(follow()).toBeChecked();

  await showSidebarTab(window, 'Saved');
  await window
    .getByTestId('saved-requests')
    .getByRole('button', { name: /^No following — / })
    .click();
  await expect(follow()).not.toBeChecked();
  await follow().check();
  await expect(window.getByTestId('unsaved-changes')).toContainText(
    'redirects',
  );
});

test('(d) the call view lists the redirects a call followed', async () => {
  const { window } = testApp;
  await button('New').click();
  await window.getByLabel('URL').fill(`${capture.url}/r-start?d`);
  await button('Send').click();
  await expect(result().getByTestId('response-status')).toContainText('200');
  await showSidebarTab(window, 'History');
  await window
    .getByTestId('history')
    .getByRole('button', { name: /\/r-start\?d/ })
    .first()
    .click();
  const panel = window.getByTestId('call-panel');
  await expect(panel).toBeVisible();
  await expect(panel.getByTestId('redirects')).toContainText(
    `GET ${capture.url}/r-end`,
  );
});
