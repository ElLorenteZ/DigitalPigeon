// M3 slice 3 — the Query, Headers, Form and Multipart editors as screen 07 draws them
// (context/changes/request-editors/plan.md). What is sent is tested below this layer; these scenarios cover the
// editors' rows reaching the send, which only the assembled form shows.
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import {
  type CaptureServer,
  startCaptureServer,
} from '../test-support/capture-server';
import {
  chooseBodyType,
  launchWithTestDatabase,
  showRequest,
  showRequestTab,
  showSidebarTab,
  type TestApp,
} from './support';

let capture: CaptureServer;
let testApp: TestApp;
let dir: string;

const button = (name: string) =>
  testApp.window.getByRole('button', { name, exact: true });

test.beforeAll(async () => {
  capture = await startCaptureServer();
  dir = await mkdtemp(join(tmpdir(), 'dp-request-editors-e2e-'));
  testApp = await launchWithTestDatabase();
  await expect(testApp.window.getByTestId('db-status')).toContainText(
    `up (${testApp.database})`,
    { timeout: 15_000 },
  );
});

test.afterAll(async () => {
  await testApp?.close();
  await capture?.close();
  await rm(dir, { recursive: true, force: true });
});

test.beforeEach(async () => {
  await showRequest(testApp.window);
  await showSidebarTab(testApp.window, 'History');
  await button('New').click();
  capture.requests.length = 0;
});

test('query parameters are sent in order, and × removes its own row (T1.3)', async () => {
  const { window } = testApp;
  const run = `q-${Date.now()}`;
  await window.getByLabel('URL').fill(`${capture.url}/${run}`);
  await showRequestTab(window, 'Query');
  await button('Add parameter').click();
  await window.getByLabel('Query name 1').fill('first');
  await window.getByLabel('Query value 1').fill('one');
  await button('Add parameter').click();
  await window.getByLabel('Query name 2').fill('second');
  await window.getByLabel('Query value 2').fill('a,b');
  await button('Add parameter').click();
  await window.getByLabel('Query name 3').fill('third');
  await window.getByLabel('Query value 3').fill('3');

  await button('Remove query 1').click();
  await expect(window.getByLabel('Query name 1')).toHaveValue('second');
  await expect(window.getByLabel('Query name 3')).toHaveCount(0);

  await button('Send').click();
  await expect.poll(() => capture.requests.length).toBe(1);
  expect(capture.requests[0]?.url).toBe(`/${run}?second=a%2Cb&third=3`);
});

// Risk: a header Send would refuse is typed with no sign in its row, so the author learns of it only after Send, from
// a message that does not say which row. The rule is unit-tested (header-check.test.ts); this covers the rendered mark.
test('a refused header is marked in its own row while typing, and Send with it records nothing (T1.2)', async () => {
  const { window } = testApp;
  const run = `refused-${Date.now()}`;
  const headers = window.getByRole('tabpanel', { name: 'Headers' });
  const notice = headers.getByTestId('refused-header');
  await window.getByLabel('URL').fill(`${capture.url}/${run}`);
  await showRequestTab(window, 'Headers');
  await button('Add header').click();
  await window.getByLabel('Header name 1').fill('Accept');
  await window.getByLabel('Header value 1').fill('application/json');
  await expect(notice).toHaveCount(0);

  await button('Add header').click();
  await window.getByLabel('Header name 2').fill('transfer-encoding');
  await window.getByLabel('Header value 2').fill('chunked');
  await expect(window.getByLabel('Header name 2')).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  await expect(window.getByLabel('Header value 2')).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  await expect(window.getByLabel('Header name 1')).not.toHaveAttribute(
    'aria-invalid',
    'true',
  );
  await expect(notice).toHaveText(
    'Not sent: transfer-encoding is set by the sender, not typed. Remove it to send — nothing was recorded.',
  );

  // A value the client cannot send is marked too, with core's reason.
  await window.getByLabel('Header value 1').fill('café');
  await expect(window.getByLabel('Header value 1')).toHaveAttribute(
    'aria-invalid',
    'true',
  );

  await button('Remove header 2').click();
  await expect(window.getByLabel('Header value 1')).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  await expect(notice).toHaveText(/^Not sent: Invalid header "Accept"/);
  await window.getByLabel('Header value 1').fill('application/json');
  await expect(window.getByLabel('Header value 1')).not.toHaveAttribute(
    'aria-invalid',
    'true',
  );
  await expect(notice).toHaveCount(0);

  // Send is not blocked: the server refuses, as before, and History lists nothing for this run.
  await button('Add header').click();
  await window.getByLabel('Header name 2').fill('Expect');
  await window.getByLabel('Header value 2').fill('100-continue');
  await expect(window.getByLabel('Header name 2')).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  await button('Send').click();
  await expect(window.getByTestId('result')).toContainText('Not sent');
  await expect(
    window
      .getByTestId('history')
      .getByRole('listitem')
      .filter({ hasText: run }),
  ).toHaveCount(0);
  expect(capture.requests).toHaveLength(0);
});

// Risk: switching a part between Text and File leaves the old value or file behind, so a part shows one thing and
// sends another, or a picked file cannot be replaced through the "Choose file…" box (screen 07).
test('a part switches between Text and File, discarding what the other kind held, and both kinds are sent', async () => {
  const { window } = testApp;
  const run = `parts-${Date.now()}`;
  const path = join(dir, `${run}.txt`);
  await writeFile(path, 'file body');
  await window.getByLabel('Method').selectOption('POST');
  await window.getByLabel('URL').fill(`${capture.url}/${run}`);
  await chooseBodyType(window, 'multipart');
  const kind = (n: number, text: 'Text' | 'File') =>
    window
      .getByRole('group', { name: `Part kind ${n}` })
      .getByRole('button', { name: text, exact: true });

  await button('Add text part').click();
  await window.getByLabel('Part name 1').fill('note');
  await window.getByLabel('Part value 1').fill('typed');
  await expect(kind(1, 'Text')).toHaveAttribute('aria-pressed', 'true');

  await kind(1, 'File').click();
  await expect(window.getByLabel('Part value 1')).toHaveCount(0);
  await expect(window.getByTestId('part-file-1')).toHaveText('No file');
  await window.getByLabel('Part file 1').setInputFiles(path);
  await expect(window.getByTestId('part-file-1')).toHaveText(`${run}.txt 9 B`);

  await kind(1, 'Text').click();
  await expect(window.getByLabel('Part value 1')).toHaveValue('');
  await expect(window.getByTestId('part-file-1')).toHaveCount(0);
  await expect(window.getByLabel('Part name 1')).toHaveValue('note');

  await kind(1, 'File').click();
  await expect(window.getByTestId('part-file-1')).toHaveText('No file');
  await window.getByLabel('Part file 1').setInputFiles(path);
  await expect(window.getByTestId('part-file-1')).toContainText(`${run}.txt`);
  await button('Add text part').click();
  await window.getByLabel('Part name 2').fill('which');
  await window.getByLabel('Part value 2').fill(run);

  await button('Send').click();
  await expect.poll(() => capture.requests.length).toBe(1);
  const body = capture.requests[0]?.body.toString('latin1') ?? '';
  expect(body).toContain(
    `name="note"; filename="${run}.txt"\r\nContent-Type: text/plain\r\n\r\nfile body\r\n`,
  );
  expect(body).toContain(`name="which"\r\n\r\n${run}\r\n`);
  expect(body).not.toContain('typed');
});
