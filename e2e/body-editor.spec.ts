// T1.3 through the request editor (body-code-editor, phase 4): the form keeps a body exactly as it was loaded, and the
// editor writes back only what the user types. A body Edit or a saved request loads with a byte order mark or CR line
// breaks is sent unchanged when nothing is typed, keeps its BOM and CRLF when typed into, and a body with mixed or
// lone-CR line breaks says before an edit that the edit writes LF (author: "Keep bytes until edited").
import { expect, test } from '@playwright/test';
import {
  type CaptureServer,
  startCaptureServer,
} from '../test-support/capture-server';
import {
  callOperation,
  chooseBodyType,
  cspViolations,
  expectFormBody,
  fillBody,
  launchWithTestDatabase,
  requestBodyEditor,
  showRequest,
  showSidebarTab,
  type TestApp,
} from './support';
import { channels } from '../src/shared/ipc-contract';

const BOM = '\uFEFF';

let capture: CaptureServer;
let testApp: TestApp;
const pageErrors: string[] = [];

test.beforeAll(async () => {
  capture = await startCaptureServer();
  testApp = await launchWithTestDatabase();
  testApp.window.on('pageerror', (error) => pageErrors.push(error.message));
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
const history = () =>
  testApp.window.getByTestId('history').getByRole('listitem');
const panel = () => testApp.window.getByTestId('call-panel');
const note = () => testApp.window.getByTestId('body-line-break-note');

// Reloads, so History and the saved list show what an operation stored behind the page's back.
const reload = async () => {
  await testApp.window.reload();
  await expect(testApp.window.getByTestId('db-status')).toContainText(
    `up (${testApp.database})`,
    { timeout: 15_000 },
  );
};

const sendNow = async (): Promise<Buffer> => {
  const before = capture.requests.length;
  await button('Send').click();
  await expect.poll(() => capture.requests.length).toBe(before + 1);
  return capture.requests.at(-1)?.body as Buffer;
};

// Records a call through the app's own send operation, then opens it and presses Edit.
const editRecordedCall = async (
  path: string,
  type: 'json' | 'xml' | 'text',
  text: string,
) => {
  await callOperation(testApp.window, channels.send, {
    clientRequestId: `seed-${path}`,
    method: 'POST',
    url: `${capture.url}${path}`,
    queryRows: [],
    headerRows: [],
    body: { type, text },
  });
  expect(capture.requests.at(-1)?.body.toString()).toBe(text);
  await reload();
  await showSidebarTab(testApp.window, 'History');
  await history()
    .filter({ hasText: path })
    .first()
    .getByRole('button')
    .first()
    .click();
  await expect(panel().getByTestId('call-request-line')).toContainText(path);
  await panel()
    .getByRole('button', { name: 'Edit & resend', exact: true })
    .click();
  await expect(testApp.window.getByLabel('URL')).toHaveValue(
    `${capture.url}${path}`,
  );
  await expect(requestBodyEditor(testApp.window)).toBeInViewport();
};

// Puts the cursor at the very end of the body.
const toEnd = async () => {
  await requestBodyEditor(testApp.window).locator('.view-lines').click();
  await testApp.window.keyboard.press('ControlOrMeta+End');
};

test.beforeEach(() => {
  capture.respondWith({ status: 200, body: Buffer.from('ok') });
});

test('a BOM and CRLF body from Edit is sent unchanged, and typing into it keeps both', async () => {
  const text = `${BOM}{\r\n  "a": 1\r\n}`;
  await editRecordedCall('/bom-crlf', 'json', text);
  const first = capture.requests.at(-1)?.body as Buffer;
  await expect(note()).toHaveCount(0);

  expect((await sendNow()).equals(first)).toBe(true);

  await toEnd();
  await testApp.window.keyboard.press('ArrowLeft');
  await testApp.window.keyboard.insertText('X');
  expect((await sendNow()).toString()).toBe(`${BOM}{\r\n  "a": 1\r\nX}`);
});

test('a line break typed into a CRLF body is CRLF', async () => {
  await editRecordedCall('/crlf-enter', 'text', 'line1\r\nline2');
  await toEnd();
  await testApp.window.keyboard.press('Enter');
  await testApp.window.keyboard.insertText('line3');
  expect((await sendNow()).toString()).toBe('line1\r\nline2\r\nline3');
});

test('a saved request with a BOM and CRLF body is sent unchanged when reopened', async () => {
  const text = `${BOM}{\r\n  "saved": true\r\n}`;
  await callOperation(testApp.window, channels.saveSavedRequest, {
    name: 'bom crlf saved',
    request: {
      method: 'POST',
      url: `${capture.url}/saved-bom`,
      queryRows: [],
      headerRows: [],
      body: { type: 'json', text },
    },
  });
  await reload();
  await showSidebarTab(testApp.window, 'Saved');
  await testApp.window
    .getByTestId('saved-requests')
    .getByRole('button', { name: /^bom crlf saved —/ })
    .click();
  await expect(testApp.window.getByLabel('URL')).toHaveValue(
    `${capture.url}/saved-bom`,
  );
  await expectFormBody(testApp.window, '{\n  "saved": true\n}');

  expect((await sendNow()).toString()).toBe(text);
});

test('a body with mixed line breaks says so, is sent unchanged, and is LF once edited', async () => {
  await editRecordedCall('/mixed', 'text', 'a\r\nb\nc');
  await expect(note()).toContainText(
    'mixes CRLF and LF line breaks. Editing it writes every line break as LF',
  );

  expect((await sendNow()).toString()).toBe('a\r\nb\nc');

  await toEnd();
  await testApp.window.keyboard.insertText('x');
  expect((await sendNow()).toString()).toBe('a\nb\ncx');
  // Once edited, every line break is LF, so the warning no longer applies (code review, 2026-12-04).
  await expect(note()).toHaveCount(0);
});

test('a body with a lone CR says so, is sent unchanged, and is LF once edited', async () => {
  await editRecordedCall('/lone-cr', 'text', 'a\rb');
  await expect(note()).toContainText(
    'carriage return without a line feed. Editing it writes every line break as LF',
  );

  expect((await sendNow()).toString()).toBe('a\rb');

  await toEnd();
  await testApp.window.keyboard.insertText('x');
  expect((await sendNow()).toString()).toBe('a\nbx');
  await expect(note()).toHaveCount(0);
});

test('an XML body from Edit can be typed into and sent, with no page error or CSP violation', async () => {
  await editRecordedCall('/xml', 'xml', '<order id="1"/>');
  await toEnd();
  await testApp.window.keyboard.insertText('<note>é</note>');
  expect((await sendNow()).toString()).toBe('<order id="1"/><note>é</note>');
  expect(pageErrors).toEqual([]);
  expect(await cspViolations(testApp.window)).toEqual([]);
});

test('switching JSON to XML and back keeps what was typed', async () => {
  await showRequest(testApp.window);
  await button('New').click();
  await testApp.window.getByLabel('Method').selectOption('POST');
  await testApp.window.getByLabel('URL').fill(`${capture.url}/switch`);
  await chooseBodyType(testApp.window, 'json');
  await fillBody(testApp.window, '{"k":1}');
  await chooseBodyType(testApp.window, 'xml');
  await expectFormBody(testApp.window, '{"k":1}');
  await chooseBodyType(testApp.window, 'json');
  await expectFormBody(testApp.window, '{"k":1}');
  expect((await sendNow()).toString()).toBe('{"k":1}');
});

// Review F2 (a): the editor stays mounted when a body of the same type replaces the form's, so only the replacement
// counter makes it show the new body. Without it the editor keeps the old text, and a keystroke writes that back.
test('Edit of a call replaces a JSON body already in the form, and typing edits the new one', async () => {
  await callOperation(testApp.window, channels.send, {
    clientRequestId: 'seed-/replaced',
    method: 'POST',
    url: `${capture.url}/replaced`,
    queryRows: [],
    headerRows: [],
    body: { type: 'json', text: '{"recorded":1}' },
  });
  await reload();
  await testApp.window.getByLabel('URL').fill(`${capture.url}/typed-first`);
  await chooseBodyType(testApp.window, 'json');
  await fillBody(testApp.window, '{"typed":0}');

  await showSidebarTab(testApp.window, 'History');
  await history()
    .filter({ hasText: '/replaced' })
    .first()
    .getByRole('button')
    .first()
    .click();
  await panel()
    .getByRole('button', { name: 'Edit & resend', exact: true })
    .click();
  await expect(testApp.window.getByLabel('URL')).toHaveValue(
    `${capture.url}/replaced`,
  );
  await expectFormBody(testApp.window, '{"recorded":1}');

  await toEnd();
  await testApp.window.keyboard.insertText('X');
  expect((await sendNow()).toString()).toBe('{"recorded":1}X');
});

// Review F2 (b): typing never rebuilds the model, so the cursor stays where the last keystroke left it. A rebuild per
// keystroke would put the cursor back at the start, and the second edit would land before the first.
test('two separate edits land in the order typed', async () => {
  await showRequest(testApp.window);
  await button('New').click();
  await testApp.window.getByLabel('Method').selectOption('POST');
  await testApp.window.getByLabel('URL').fill(`${capture.url}/two-edits`);
  await chooseBodyType(testApp.window, 'text');
  await fillBody(testApp.window, 'ab');
  await testApp.window.keyboard.insertText('c');
  await expectFormBody(testApp.window, 'abc');
  await testApp.window.keyboard.insertText('d');
  await expectFormBody(testApp.window, 'abcd');
  expect((await sendNow()).toString()).toBe('abcd');
});

// Code review 2026-12-04: the model never shows a leading BOM, so it must not outlive an emptied editor.
test('emptying a body that starts with a BOM sends an empty body', async () => {
  await editRecordedCall('/bom-emptied', 'json', `${BOM}{"a":1}`);
  await fillBody(testApp.window, '');
  expect((await sendNow()).length).toBe(0);
});

// Code review 2026-12-04: a type switch changes the highlighting only; the model and its undo history stay.
test('switching the body type keeps the undo history', async () => {
  await showRequest(testApp.window);
  await button('New').click();
  await testApp.window.getByLabel('Method').selectOption('POST');
  await testApp.window.getByLabel('URL').fill(`${capture.url}/undo-switch`);
  // Text first: JSON would auto-close the brace, and undo would step back to `{}` rather than to empty.
  await chooseBodyType(testApp.window, 'text');
  await fillBody(testApp.window, 'undoable');
  await chooseBodyType(testApp.window, 'json');
  await requestBodyEditor(testApp.window).locator('.view-lines').click();
  await testApp.window.keyboard.press('ControlOrMeta+z');
  await expectFormBody(testApp.window, '');
  expect((await sendNow()).length).toBe(0);
});
