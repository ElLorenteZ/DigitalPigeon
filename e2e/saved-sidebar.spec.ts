// saved-sidebar (screens 06 and 11): the Saved sidebar's empty state, the filter field, folded folder sections and the
// in-place delete confirmation. Only the assembled sidebar shows which rows are listed and folded.
import { expect, test } from '@playwright/test';
import {
  type CaptureServer,
  startCaptureServer,
} from '../test-support/capture-server';
import {
  type TestApp,
  launchWithTestDatabase,
  showSidebarTab,
} from './support';

let capture: CaptureServer;
let testApp: TestApp;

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
const list = () => testApp.window.getByTestId('saved-requests');
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const rowNamed = (name: string) =>
  list().getByRole('button', { name: new RegExp(`^${escaped(name)} — `) });

async function saveRequest(name: string, path: string, folder: string) {
  const { window } = testApp;
  await button('New').click();
  await window.getByLabel('URL').fill(`${capture.url}${path}`);
  await window.getByLabel('Saved request name').fill(name);
  await window
    .getByLabel('Folder', { exact: true })
    .selectOption({ label: folder });
  await button('Save').click();
  await expect(rowNamed(name)).toHaveCount(1);
}

test('with nothing saved, the sidebar says so; the filter narrows by name or address; a folder folds; delete asks in place', async () => {
  const { window } = testApp;
  await showSidebarTab(window, 'Saved');
  await expect(window.getByTestId('saved-empty')).toContainText(
    'Nothing saved yet',
  );

  await window.getByLabel('New folder name').fill('Orders');
  await button('Add folder').click();
  await expect(window.getByLabel('New folder name')).toHaveValue('');
  await expect(window.getByTestId('saved-empty')).toHaveCount(0);
  await saveRequest('Create order', '/api/orders', 'Orders');
  await saveRequest('Health', '/v1/health', 'Orders');
  await expect(window.getByTestId('saved-count')).toHaveText('2 in 1 folder');

  // The filter matches the name or the address.
  const filter = window.getByLabel('Filter saved requests');
  await filter.fill('order');
  await expect(rowNamed('Create order')).toHaveCount(1);
  await expect(rowNamed('Health')).toHaveCount(0);
  await filter.fill('/v1/');
  await expect(rowNamed('Health')).toHaveCount(1);
  await expect(rowNamed('Create order')).toHaveCount(0);
  // The host is not shown in a row, so it does not match (code review 1, 4); nothing matching says so.
  await filter.fill('127.0.0.1');
  await expect(window.getByTestId('saved-no-match')).toBeVisible();
  // While filtered, the folder still names all it holds, and so does its delete confirmation (code review 1, 1-2).
  await filter.fill('health');
  await expect(
    list().getByRole('button', { name: 'Orders, 2 saved' }),
  ).toBeVisible();
  await list()
    .getByRole('region', { name: 'Orders', exact: true })
    .getByRole('button', { name: 'Delete folder' })
    .click();
  await expect(window.getByTestId('folder-confirm')).toContainText(
    'Delete folder Orders and its 2 saved requests?',
  );
  await window
    .getByTestId('folder-confirm')
    .getByRole('button', { name: 'Cancel', exact: true })
    .click();
  await filter.fill('');

  // The folder's head folds and unfolds its rows.
  const head = list().getByRole('button', { name: 'Orders, 2 saved' });
  await expect(head).toHaveAttribute('aria-expanded', 'true');
  await head.click();
  await expect(head).toHaveAttribute('aria-expanded', 'false');
  await expect(rowNamed('Create order')).toHaveCount(0);
  await head.click();
  await expect(rowNamed('Create order')).toHaveCount(1);

  // Delete is confirmed in place, saying what happens to the calls.
  await list()
    .getByRole('region', { name: 'Orders', exact: true })
    .getByRole('button', { name: 'Delete folder' })
    .click();
  const confirm = window.getByTestId('folder-confirm');
  await expect(confirm).toContainText(
    'Delete folder Orders and its 2 saved requests?',
  );
  await expect(confirm).toContainText(
    'Their calls stay in History. This cannot be undone.',
  );
  await confirm.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(confirm).toHaveCount(0);
});
