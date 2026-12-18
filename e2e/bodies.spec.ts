// T2.7, T2.9: journeys with a request body and a 17 MiB response. The bytes and the storage are tested
// below this layer; only the assembled app shows the form, the panel and Load more connecting to them.
import { type Locator, expect, test } from '@playwright/test';
import {
  type CaptureServer,
  startCaptureServer,
} from '../test-support/capture-server';
import {
  bodyEdge,
  bodyLines,
  bodyTypeButton,
  callOperation,
  chooseBodyType,
  expectBodyText,
  launchWithTestDatabase,
  showBodyView,
  showCall,
  settle,
  showRequest,
  showRequestTab,
  showSidebarTab,
  type TestApp,
  expectFormBody,
  fillBody,
  requestBodyEditor,
} from './support';
import { channels } from '../src/shared/ipc-contract';

const MIB = 1024 * 1024;

let capture: CaptureServer;
let testApp: TestApp;

test.beforeAll(async () => {
  capture = await startCaptureServer();
  testApp = await launchWithTestDatabase();
  await expect(testApp.window.getByTestId('db-status')).toContainText(
    `up (${testApp.database})`,
    { timeout: 15_000 },
  );
  // The Copy presses below must not overwrite the system clipboard (AGENTS.md).
  await testApp.window.evaluate(() => {
    Object.defineProperty(navigator.clipboard, 'writeText', {
      value: async () => {},
    });
  });
});

test.afterAll(async () => {
  await testApp?.close();
  await capture?.close();
});

// Each test starts on the request form with History shown (slice 6: the shell keeps one view at a time).
test.beforeEach(async () => {
  await showRequest(testApp.window);
  await showSidebarTab(testApp.window, 'History');
});

const button = (name: string) =>
  testApp.window.getByRole('button', { name, exact: true });
const history = () =>
  testApp.window.getByTestId('history').getByRole('listitem');
const panel = () => testApp.window.getByTestId('call-panel');

// Fills the whole request, so no scenario depends on what an earlier one left in the form.
const fillTextRequest = async (
  method: string,
  path: string,
  type: string,
  text: string,
) => {
  const { window } = testApp;
  await window.getByLabel('Method').selectOption(method);
  await window.getByLabel('URL').fill(`${capture.url}${path}`);
  await chooseBodyType(window, type);
  await fillBody(window, text);
};

// Sends and returns the History row for a path unique to this run: History is read by that URL, not by position or
// count (lessons.md, "Read History in a scenario only when the scenario controls what History lists").
const sendAndSeeRowFor = async (path: string) => {
  await button('Send').click();
  const row = history().filter({ hasText: path });
  await expect(row).toHaveCount(1, { timeout: 30_000 });
  return row;
};

const sendAndSeeNewRow = async () => {
  const before = await history().count();
  await button('Send').click();
  await expect(history()).toHaveCount(before + 1, { timeout: 30_000 });
};

test('T2.7 — a call with a body can be opened, replayed and edited, and the original keeps its body', async () => {
  const { window } = testApp;
  capture.requests.length = 0;
  capture.respondWith({ status: 200, body: Buffer.from('json response') });
  await fillTextRequest('POST', '/orders', 'json', '{"item":"é"}');
  await showSidebarTab(testApp.window, 'History');
  const before = await history().count();
  await sendAndSeeNewRow();

  await history().first().getByRole('button').first().click();
  // A JSON body opens Pretty, labelled; Raw shows the recorded text.
  await expect(panel().getByTestId('call-request-body-view')).toHaveAttribute(
    'data-view',
    'pretty',
  );
  await expectBodyText(
    panel().getByTestId('call-request-body'),
    '{\n  "item": "é"\n}',
  );
  await showBodyView(panel(), 'call-request-body', 'Raw');
  await expectBodyText(
    panel().getByTestId('call-request-body'),
    '{"item":"é"}',
  );
  // A body with no JSON or XML type has no switch.
  await expect(panel().getByTestId('response-body-view')).toHaveCount(0);
  await expectBodyText(panel().getByTestId('response-body'), 'json response');

  await button('Resend exactly').click();
  await expect.poll(() => capture.requests.length).toBe(2);
  expect(capture.requests[1]?.body).toEqual(capture.requests[0]?.body);
  expect(capture.requests[0]?.body.toString()).toBe('{"item":"é"}');
  expect(capture.requests[1]?.rawHeaders).toEqual(
    capture.requests[0]?.rawHeaders,
  );

  await showCall(testApp.window);
  await button('Edit & resend').click();
  await expectFormBody(window, '{"item":"é"}');
  await expect(bodyTypeButton(window, 'json')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(requestBodyEditor(window)).toBeInViewport();

  await fillBody(window, '{"item":"changed"}');
  await expect(history()).toHaveCount(before + 2);
  await sendAndSeeNewRow();
  expect(capture.requests[2]?.body.toString()).toBe('{"item":"changed"}');

  await history().nth(2).getByRole('button').first().click();
  await showBodyView(panel(), 'call-request-body', 'Raw');
  await expectBodyText(
    panel().getByTestId('call-request-body'),
    '{"item":"é"}',
  );
  await history().first().getByRole('button').first().click();
  await showBodyView(panel(), 'call-request-body', 'Raw');
  await expectBodyText(
    panel().getByTestId('call-request-body'),
    '{"item":"changed"}',
  );
});

test('a Form body typed through rows arrives encoded, and loads back as rows', async () => {
  const { window } = testApp;
  capture.requests.length = 0;
  await window.getByLabel('Method').selectOption('POST');
  await window.getByLabel('URL').fill(`${capture.url}/form`);
  await chooseBodyType(window, 'form');
  await expect(window.getByLabel('Form field name 1')).toHaveCount(0);
  await button('Add field').click();
  await window.getByLabel('Form field name 1').fill('a b');
  await window.getByLabel('Form field value 1').fill('1&2=é');
  await sendAndSeeNewRow();

  expect(capture.requests[0]?.body.toString()).toBe('a+b=1%262%3D%C3%A9');
  const received = capture.requests[0]?.rawHeaders ?? [];
  expect(received[received.findIndex((h) => h === 'content-type') + 1]).toBe(
    'application/x-www-form-urlencoded',
  );

  await window.getByLabel('Form field value 1').fill('other');
  await showSidebarTab(testApp.window, 'History');
  await history().first().getByRole('button').first().click();
  await expectBodyText(
    panel().getByTestId('call-request-body'),
    'a+b=1%262%3D%C3%A9',
  );
  await button('Edit & resend').click();
  await expect(window.getByLabel('Form field value 1')).toHaveValue('1&2=é');
});

test('T2.9 — a refused HEAD with a body says so in view, and adds no row', async () => {
  const { window } = testApp;
  capture.requests.length = 0;
  await fillTextRequest('HEAD', '/head', 'text', 'not allowed');
  await showSidebarTab(testApp.window, 'History');
  const before = await history().count();

  await button('Send').click();

  const result = window.getByTestId('result');
  await expect(result).toContainText('Not sent');
  await expect(result).toBeInViewport();
  await expect(history()).toHaveCount(before);
  expect(capture.requests).toHaveLength(0);
});

test('T2.9 — switching a JSON response between Pretty and Raw keeps it in view, and History is one scroll below a 1 MiB response', async () => {
  const { window } = testApp;
  // 1 MiB of JSON that stays inline (just under BODY_PAGE_BYTES), so it opens in the result view.
  const items: string[] = [];
  let size = 2;
  for (let i = 0; size < MIB - 64; i += 1) {
    const item = `{"i":${i}}`;
    items.push(item);
    size += item.length + 1;
  }
  capture.respondWith({
    status: 200,
    headers: { 'Content-Type': 'application/json' },
    body: Buffer.from(`[${items.join(',')}]`),
  });
  await window.getByLabel('Method').selectOption('GET');
  await window.getByLabel('URL').fill(`${capture.url}/switch`);
  await chooseBodyType(window, 'none');
  await sendAndSeeNewRow();

  const result = window.getByTestId('result');
  const shown = result.getByTestId('response-body');
  await expect(shown).toBeInViewport({ ratio: 0.9 });
  for (const view of ['Raw', 'Pretty'] as const) {
    await showBodyView(result, 'response-body', view);
    await expect(result.getByTestId('response-body-view')).toHaveAttribute(
      'data-view',
      view.toLowerCase(),
    );
    // Most of the body area, not any sliver of it: the page is short, so a scroll can leave an edge in view.
    await expect(shown).toBeInViewport({ ratio: 0.9 });
  }

  // The body scrolls in its own area, so History is at most one page of scrolling below it (T3.10's long scroll).
  await window.evaluate(() => scrollBy(0, innerHeight));
  await expect(
    window.getByRole('heading', { name: 'History', exact: true }),
  ).toBeInViewport();
});

test('a body that could not be shown does not leave its error on the next call opened (code review, finding 1)', async () => {
  const { window } = testApp;
  const respondJson = (text: string) =>
    capture.respondWith({
      status: 200,
      headers: { 'Content-Type': 'application/json' },
      body: Buffer.from(text),
    });
  await window.getByLabel('Method').selectOption('GET');
  await chooseBodyType(window, 'none');
  respondJson('{"second":2}');
  await window.getByLabel('URL').fill(`${capture.url}/shows`);
  await sendAndSeeNewRow();
  respondJson('{"first":1}');
  await window.getByLabel('URL').fill(`${capture.url}/fails-to-show`);
  await sendAndSeeNewRow();

  // The editor constructs a ResizeObserver for its layout; one that throws makes the next body opened fail to show.
  await window.evaluate(() => {
    const scope = globalThis as unknown as {
      ResizeObserver: unknown;
      __resizeObserver: unknown;
    };
    scope.__resizeObserver = scope.ResizeObserver;
    scope.ResizeObserver = class {
      constructor() {
        throw new Error('forced for this test');
      }
    };
  });
  await showSidebarTab(testApp.window, 'History');
  await history().first().getByRole('button').first().click();
  await expect(panel().getByTestId('call-request-line')).toContainText(
    '/fails-to-show',
  );
  await expect(panel().getByTestId('response-body-error')).toContainText(
    'forced for this test',
  );

  await window.evaluate(() => {
    const scope = globalThis as unknown as {
      ResizeObserver: unknown;
      __resizeObserver: unknown;
    };
    scope.ResizeObserver = scope.__resizeObserver;
  });
  await history().nth(1).getByRole('button').first().click();
  await expect(panel().getByTestId('call-request-line')).toContainText(
    '/shows',
  );
  await expect(panel().getByTestId('response-body-error')).toHaveCount(0);
  await showBodyView(panel(), 'response-body', 'Raw');
  await expectBodyText(panel().getByTestId('response-body'), '{"second":2}');
});

test('a stored JSON response loads page by page, formatted, to its final value', async () => {
  const items: string[] = [];
  let size = 2;
  for (let i = 0; size < 2.5 * MIB; i += 1) {
    const item = `{"i":${i},"v":"value-${i}"}`;
    items.push(item);
    size += item.length + 1;
  }
  const last = items.length - 1;
  capture.respondWith({
    status: 200,
    headers: { 'Content-Type': 'application/json' },
    body: Buffer.from(`[${items.join(',')}]`),
  });
  await testApp.window.getByLabel('Method').selectOption('GET');
  await testApp.window.getByLabel('URL').fill(`${capture.url}/stored-json`);
  await chooseBodyType(testApp.window, 'none');
  await sendAndSeeNewRow();

  await showSidebarTab(testApp.window, 'History');
  await history().first().getByRole('button').first().click();
  const text = panel().getByTestId('response-body');
  const loadMore = panel().getByRole('button', { name: 'Load more' });
  await expect(panel().getByTestId('response-body-view')).toHaveAttribute(
    'data-view',
    'pretty',
  );
  const remaining = panel().getByTestId('response-body-remaining');
  const total = Buffer.byteLength(`[${items.join(',')}]`);
  let expected = total - MIB;
  await expect(remaining).toHaveAttribute('data-remaining', String(expected));
  while (expected > 0) {
    await loadMore.click();
    expected = Math.max(expected - MIB, 0);
    if (expected > 0) {
      await expect(remaining).toHaveAttribute(
        'data-remaining',
        String(expected),
      );
    } else {
      await expect(loadMore).toHaveCount(0);
    }
  }
  await expect(text).toHaveAttribute('data-loaded-chars', String(total));

  // The last object, indented as the first one is: the formatter kept its depth across every page.
  expect(await bodyEdge(testApp.window, text, 'end')).toBe(']');
  const lines = await bodyLines(text);
  expect(lines.slice(-5)).toEqual([
    '  {',
    `    "i": ${last},`,
    `    "v": "value-${last}"`,
    '  }',
    ']',
  ]);
  // A reader scrolling back a little sees the lines in order.
  const box = await text.boundingBox();
  if (!box) throw new Error('the body is not shown');
  await testApp.window.mouse.move(
    box.x + box.width / 2,
    box.y + box.height / 2,
  );
  await testApp.window.mouse.wheel(0, -90);
  await expect.poll(async () => (await bodyLines(text)).at(-1)).not.toBe(']');
  const shownIs = (await bodyLines(text))
    .map((line) => /"i": (\d+)/.exec(line)?.[1])
    .filter((value) => value !== undefined)
    .map(Number);
  expect(shownIs.length).toBeGreaterThan(1);
  expect(shownIs).toEqual([...shownIs].sort((x, y) => x - y));
});

// The editor draws only the lines in view, so the loaded length comes from data-loaded-chars and the start and end are
// read by moving there with the keyboard (plan.md, phase 3).
test('a 17 MiB response can be read to its end with Load more', async () => {
  const start = 'START-MARKER';
  const end = 'FINAL-MARKER';
  const body = Buffer.concat([
    Buffer.from(start),
    Buffer.alloc(17 * MIB, 0x61),
    Buffer.from(end),
  ]);
  capture.respondWith({ status: 200, body });
  await testApp.window.getByLabel('Method').selectOption('GET');
  await testApp.window.getByLabel('URL').fill(`${capture.url}/large`);
  await chooseBodyType(testApp.window, 'none');
  await sendAndSeeNewRow();

  await showSidebarTab(testApp.window, 'History');
  await history().first().getByRole('button').first().click();
  const text = panel().getByTestId('response-body');
  const remaining = panel().getByTestId('response-body-remaining');
  const loadMore = panel().getByRole('button', { name: 'Load more' });
  await expect(remaining).toHaveAttribute(
    'data-remaining',
    String(body.length - MIB),
  );
  await expect(text).toHaveAttribute('data-loaded-chars', String(MIB));
  // system-states (screen 03, "Large body, paged"): how much is shown, and that the rest is stored.
  await expect(remaining).toContainText(/^Showing .+ of .+ · stored in full/);
  expect((await bodyEdge(testApp.window, text, 'start')).slice(0, 12)).toBe(
    start,
  );

  let expected = body.length - MIB;
  while (expected > 0) {
    await loadMore.click();
    const next = Math.max(expected - MIB, 0);
    if (next > 0) {
      await expect(remaining).toHaveAttribute('data-remaining', String(next));
      // T2.9: the body scrolls in its own area, so after Load more the area and the remaining count stay in view.
      await expect(text).toBeInViewport({ ratio: 0.9 });
      await expect(remaining).toBeInViewport({ ratio: 1 });
    } else {
      await expect(loadMore).toHaveCount(0);
    }
    expected = next;
    await expect(text).toHaveAttribute(
      'data-loaded-chars',
      String(body.length - expected),
    );
  }

  await expect(remaining).toHaveCount(0);
  expect((await bodyEdge(testApp.window, text, 'end')).slice(-12)).toBe(end);
  expect((await bodyEdge(testApp.window, text, 'start')).slice(0, 12)).toBe(
    start,
  );
});

test('opening the call already shown does not load another page (second review, finding 1)', async () => {
  capture.respondWith({ status: 200, body: Buffer.alloc(3 * MIB, 0x61) });
  await testApp.window.getByLabel('Method').selectOption('GET');
  await testApp.window.getByLabel('URL').fill(`${capture.url}/reopen`);
  await chooseBodyType(testApp.window, 'none');
  await sendAndSeeNewRow();
  await showSidebarTab(testApp.window, 'History');
  const row = history().first().getByRole('button').first();
  const remaining = panel().getByTestId('response-body-remaining');

  await row.click();
  await expect(remaining).toHaveAttribute('data-remaining', String(2 * MIB));

  await row.click();
  // Later round trips to the server return after the open's answer and any read it started.
  for (let round = 0; round < 3; round += 1) {
    await callOperation(testApp.window, channels.getCall, 'no-such-call');
    await testApp.window.evaluate(() => new Promise(requestAnimationFrame));
  }
  await callOperation(testApp.window, channels.dbStatus);
  await testApp.window.evaluate(() => new Promise(requestAnimationFrame));

  await expect(remaining).toHaveAttribute('data-remaining', String(2 * MIB));
});

test('a large typed body pages in the panel, replays the same bytes, and Edit and curl say why not, in view', async () => {
  const text = `${'z'.repeat(2 * MIB)}TAIL`;
  capture.requests.length = 0;
  capture.respondWith({ status: 200, body: Buffer.from('ok') });
  await fillTextRequest('POST', '/large-request', 'text', text);
  await sendAndSeeNewRow();
  expect(capture.requests[0]?.body.toString()).toBe(text);

  await showSidebarTab(testApp.window, 'History');
  await history().first().getByRole('button').first().click();
  await expect(
    panel().getByTestId('call-request-body-remaining'),
  ).toHaveAttribute('data-remaining', String(MIB + 4));

  await button('Resend exactly').click();
  await expect.poll(() => capture.requests.length).toBe(2);
  expect(
    capture.requests[1]?.body.equals(capture.requests[0]?.body as Buffer),
  ).toBe(true);

  await showCall(testApp.window);
  await button('Edit & resend').click();
  const editError = panel().getByTestId('call-edit-error');
  await expect(editError).toContainText('too large to edit');
  await expect(editError).toBeInViewport();
  // The form is left alone: its URL here, and its body checked at the wire below.
  await expect(testApp.window.getByLabel('URL')).toHaveValue(
    `${capture.url}/large-request`,
  );

  await showCall(testApp.window);
  await button('Copy as curl').click();
  const curlError = panel().getByTestId('call-curl-error');
  await expect(curlError).toContainText('too long for a shell command');
  await expect(curlError).toBeInViewport();

  // The refused Edit left the 2 MiB body in the form: sending it again sends the same bytes.
  await showRequest(testApp.window);
  await sendAndSeeNewRow();
  expect(capture.requests.at(-1)?.body.toString()).toBe(text);
});

// response-panel, phase 3: Pretty / Raw is drawn on the response tab row. Its byte order mark note stays above the body,
// and the switch hides with the body's panel when another tab is chosen.
test('on the response tab row, Pretty / Raw hides with the Body tab, and the byte order mark note stays above the body', async () => {
  const { window } = testApp;
  capture.respondWith({
    status: 202,
    headers: { 'Content-Type': 'application/json' },
    body: Buffer.from('\uFEFF{"bom":true}'),
  });
  await window.getByLabel('Method').selectOption('GET');
  await window.getByLabel('URL').fill(`${capture.url}/bom-${Date.now()}`);
  await chooseBodyType(window, 'none');
  await button('Send').click();

  const result = window.getByTestId('result');
  await expect(result.getByTestId('response-status')).toContainText('202');
  await expect(result.getByTestId('response-body-bom')).toContainText(
    'byte order mark',
  );
  const tabs = result.getByRole('tablist', { name: 'Response' });
  const pretty = result.getByRole('button', { name: 'Pretty', exact: true });
  await expect(pretty).toBeVisible();
  await tabs.getByRole('tab', { name: /^Headers/ }).click();
  await expect(pretty).toBeHidden();
  await tabs.getByRole('tab', { name: /^Body / }).click();
  await expect(pretty).toBeVisible();
});

test('an HTML response shows highlighted in the editor, its Body tab reads HTML, and it has no Pretty / Raw switch', async () => {
  const { window } = testApp;
  capture.respondWith({
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
    body: Buffer.from('<p class="a">hi</p>'),
  });
  await window.getByLabel('Method').selectOption('GET');
  const path = `/html-${Date.now()}`;
  await window.getByLabel('URL').fill(`${capture.url}${path}`);
  await chooseBodyType(window, 'none');
  await sendAndSeeRowFor(path);

  const result = window.getByTestId('result');
  const shown = result.getByTestId('response-body');
  await expectBodyText(shown, '<p class="a">hi</p>');
  await expect(
    result.getByRole('tab', { name: 'Body HTML', exact: true }),
  ).toBeVisible();
  // The HTML grammar splits the line into tokens (tag, attribute, value, text); plaintext draws it as one span.
  await expect
    .poll(() => shown.locator('.view-line span span').count())
    .toBeGreaterThan(1);
  await expect(
    result.getByRole('button', { name: 'Pretty', exact: true }),
  ).toHaveCount(0);
});

// Code | Preview (html-response-preview, phase 3). Preview is an <iframe sandbox=""> fed by srcdoc (ADR 0005); its
// inertness is T1.8's, in body-safety.spec.ts.
const PAGE = '<h1>Pigeon page</h1><p>rendered text</p>';

const sendHtml = async (path: string, page: string = PAGE) => {
  const { window } = testApp;
  capture.respondWith({
    status: 200,
    headers: { 'Content-Type': 'text/html' },
    body: Buffer.from(page),
  });
  await window.getByLabel('Method').selectOption('GET');
  const unique = `/${path}-${Date.now()}`;
  await window.getByLabel('URL').fill(`${capture.url}${unique}`);
  await chooseBodyType(window, 'none');
  await sendAndSeeRowFor(unique);
  return window.getByTestId('result');
};

test('an HTML response opens in Code, Preview shows it rendered, and Code shows the text again', async () => {
  const result = await sendHtml('preview');
  const view = result.getByTestId('response-body-view');
  await expect(view).toHaveAttribute('data-view', 'code');
  await expectBodyText(result.getByTestId('response-body'), PAGE);
  await expect(result.getByTestId('response-body-preview')).toHaveCount(0);

  await showBodyView(result, 'response-body', 'Preview');
  await expect(view).toHaveAttribute('data-view', 'preview');
  const frame = result.frameLocator('[data-testid="response-body-preview"]');
  await expect(
    frame.getByRole('heading', { name: 'Pigeon page' }),
  ).toBeVisible();
  await expect(frame.locator('body')).toContainText('rendered text');
  await expect(result.getByTestId('response-body')).toBeHidden();

  await showBodyView(result, 'response-body', 'Code');
  await expect(view).toHaveAttribute('data-view', 'code');
  await expectBodyText(result.getByTestId('response-body'), PAGE);
  await expect(result.getByTestId('response-body-preview')).toHaveCount(0);
});

test('T2.9 — switching an HTML response between Code and Preview keeps the body area in view', async () => {
  const result = await sendHtml('preview-view');
  // Where the result lands after Send varies by a few dozen pixels between runs (the body box can start at 452 or 498
  // px in an 800 px viewport), which is not what this checks: bring the body into view first, then switch.
  const code = result.getByTestId('response-body');
  await code.scrollIntoViewIfNeeded();
  await expect(code).toBeInViewport({ ratio: 0.9 });
  for (const [view, shown] of [
    ['Preview', 'response-body-preview'],
    ['Code', 'response-body'],
    ['Preview', 'response-body-preview'],
  ] as const) {
    await showBodyView(result, 'response-body', view);
    await expect(result.getByTestId(shown)).toBeInViewport({ ratio: 0.9 });
  }
});

test('a request sent with Content-Type text/html shows no Code / Preview switch in Request as sent', async () => {
  const { window } = testApp;
  capture.respondWith({
    status: 200,
    headers: { 'Content-Type': 'text/html' },
    body: Buffer.from(PAGE),
  });
  // Short: the panel is narrow and wraps a long line.
  const sent = '<b>sent</b>';
  const path = `/sent-html-${Date.now()}`;
  await fillTextRequest('POST', path, 'text', sent);
  await showRequestTab(window, 'Headers');
  await button('Add header').click();
  await window.getByLabel('Header name 1').fill('Content-Type');
  await window.getByLabel('Header value 1').fill('text/html');
  let row;
  try {
    row = await sendAndSeeRowFor(path);
  } finally {
    // The form keeps its headers; later scenarios must not send this one.
    await showRequestTab(window, 'Headers');
    await button('Remove header 1').click();
  }

  await row.getByRole('button').first().click();
  await expectBodyText(panel().getByTestId('call-request-body'), sent);
  await expect(panel().getByTestId('call-request-body-view')).toHaveCount(0);
  // The response in the same panel has the switch, so the request's lack of one is not a missing panel.
  await expect(panel().getByTestId('response-body-view')).toHaveCount(1);
  await expect(
    panel().getByRole('button', { name: 'Preview', exact: true }),
  ).toHaveCount(1);
});

test('the preview frame carries an empty sandbox attribute (ADR 0005: no allow-* token)', async () => {
  const result = await sendHtml('preview-sandbox');
  await showBodyView(result, 'response-body', 'Preview');
  const frame = result.getByTestId('response-body-preview');
  await expect(frame).toHaveAttribute('sandbox', '');
});

test('the preview frame has a white background, so a page with none of its own is readable on the dark theme', async () => {
  const result = await sendHtml('preview-background');
  await showBodyView(result, 'response-body', 'Preview');
  await expect(result.getByTestId('response-body-preview')).toHaveCSS(
    'background-color',
    'rgb(255, 255, 255)',
  );
});

// Code review (html-response-preview): the <base> prefix went in front of a doctype, so the page rendered in quirks
// mode, and a leading byte order mark opened <body> before the page's <head>.
// The <style> checks that the frame's own policy (preview-document.ts) keeps a page's inline styles.
const STANDARDS_PAGE =
  '<!DOCTYPE html><html><head><title>Std</title><style>p { color: rgb(0, 128, 0) }</style></head><body><p>standards</p></body></html>';
for (const [name, page] of [
  ['a doctype', STANDARDS_PAGE],
  ['a byte order mark and a doctype', `\uFEFF${STANDARDS_PAGE}`],
] as const) {
  test(`Preview of a page with ${name} renders in standards mode, with its head in the head`, async () => {
    const result = await sendHtml('preview-standards', page);
    await showBodyView(result, 'response-body', 'Preview');
    const element = result.getByTestId('response-body-preview');
    await expect(
      result
        .frameLocator('[data-testid="response-body-preview"]')
        .getByText('standards'),
    ).toBeVisible();
    const frame = await (await element.elementHandle())?.contentFrame();
    if (!frame) throw new Error('the preview frame has no document');
    expect(
      await frame.evaluate(() => ({
        mode: document.compatMode,
        title: document.head.querySelector('title')?.textContent ?? null,
        color: getComputedStyle(document.querySelector('p') as Element).color,
      })),
    ).toEqual({ mode: 'CSS1Compat', title: 'Std', color: 'rgb(0, 128, 0)' });
  });
}

test('Code after Preview keeps the place a reader scrolled to in an HTML response', async () => {
  const lines = Array.from({ length: 400 }, (_, n) => `<p>line ${n}</p>`);
  const result = await sendHtml('preview-scroll', lines.join('\n'));
  const code = result.getByTestId('response-body');
  await expect
    .poll(async () => (await bodyLines(code))[0])
    .toBe('<p>line 0</p>');
  const box = await code.boundingBox();
  if (!box) throw new Error('the body is not shown');
  await testApp.window.mouse.move(
    box.x + box.width / 2,
    box.y + box.height / 2,
  );
  await testApp.window.mouse.wheel(0, 3000);
  await expect
    .poll(async () => (await bodyLines(code))[0])
    .not.toBe('<p>line 0</p>');
  // One more frame, so the line read is the one drawn after the scroll settled.
  await testApp.window.evaluate(() => new Promise(requestAnimationFrame));
  const top = (await bodyLines(code))[0];

  await showBodyView(result, 'response-body', 'Preview');
  await expect(result.getByTestId('response-body-preview')).toBeVisible();
  await showBodyView(result, 'response-body', 'Code');
  await expect(code).toBeVisible();
  await expect.poll(async () => (await bodyLines(code))[0]).toBe(top);
});

// A paged HTML body (over 1 MiB) previews the pages loaded so far (html-response-preview, phase 5). Every line is 16
// bytes with its leading line break, so each 1 MiB page ends at the end of a line: line n is `<p>F${n, 7 digits}</p>`.
const pagedLine = (n: number) => `<p>F${String(n).padStart(7, '0')}</p>`;
const sendPagedHtml = async (path: string) => {
  const lines = ['<p>FIRST-MRK</p>'];
  for (let n = 1; lines.length * 16 < 2.5 * MIB; n += 1)
    lines.push(pagedLine(n));
  lines.push('<p>FINAL-MRK</p>');
  const body = lines.join('\n');
  capture.respondWith({
    status: 200,
    headers: { 'Content-Type': 'text/html' },
    body: Buffer.from(body),
  });
  await testApp.window.getByLabel('Method').selectOption('GET');
  const unique = `/${path}-${Date.now()}`;
  await testApp.window.getByLabel('URL').fill(`${capture.url}${unique}`);
  await chooseBodyType(testApp.window, 'none');
  const row = await sendAndSeeRowFor(unique);
  await row.getByRole('button').first().click();
  await expect(panel().getByTestId('response-body-remaining')).toHaveAttribute(
    'data-remaining',
    String(body.length - MIB),
  );
  return body.length;
};

test('a paged HTML response previews the pages loaded, says so, and renders the rest as Load more reads it', async () => {
  const total = await sendPagedHtml('paged-preview');
  await showBodyView(panel(), 'response-body', 'Preview');
  const frame = panel().frameLocator('[data-testid="response-body-preview"]');
  const partial = panel().getByTestId('response-body-preview-partial');
  await expect(frame.getByText('FIRST-MRK')).toBeVisible();
  await expect(partial).toBeVisible();
  await expect(frame.getByText('FINAL-MRK')).toHaveCount(0);

  const loadMore = panel().getByRole('button', { name: 'Load more' });
  const remaining = panel().getByTestId('response-body-remaining');
  let expected = total - MIB;
  while (expected > 0) {
    await loadMore.click();
    expected = Math.max(expected - MIB, 0);
    if (expected > 0) {
      await expect(remaining).toHaveAttribute(
        'data-remaining',
        String(expected),
      );
    } else {
      await expect(loadMore).toHaveCount(0);
    }
  }
  await expect(partial).toHaveCount(0);
  await expect(frame.locator('body')).toContainText('FINAL-MRK');
});

test('Code after Preview on a paged HTML response shows the text, with the pages read while Preview was shown', async () => {
  await sendPagedHtml('paged-code');
  const code = panel().getByTestId('response-body');
  await expect(code).toHaveAttribute('data-loaded-chars', String(MIB));
  await showBodyView(panel(), 'response-body', 'Preview');
  await expect(
    panel().getByTestId('response-body-preview-partial'),
  ).toBeVisible();
  await panel().getByRole('button', { name: 'Load more' }).click();
  await expect(code).toHaveAttribute('data-loaded-chars', String(2 * MIB));

  await showBodyView(panel(), 'response-body', 'Code');
  await expect(panel().getByTestId('response-body-preview')).toHaveCount(0);
  await expect(code).toBeVisible();
  await expect
    .poll(async () => (await bodyLines(code))[0])
    .toBe('<p>FIRST-MRK</p>');
  // The second page, read while Preview was shown, is in the editor: its last line is the text's last line.
  expect(await bodyEdge(testApp.window, code, 'end')).toBe(
    pagedLine((2 * MIB) / 16 - 1),
  );
});

// Preview renders at most PREVIEW_MAX_CHARS (16 MiB) of a paged body: joining every page loaded meets V8's string
// limit, and the failure took the Code view with it (code review 2). The pages are read in Code first, so the frame
// renders once.
test('Preview of a paged HTML response larger than 16 MiB renders its first 16 MiB and says Code shows the rest', async () => {
  const lines = ['<p>FIRST-MRK</p>'];
  for (let n = 1; lines.length * 16 < 17.5 * MIB; n += 1)
    lines.push(pagedLine(n));
  lines.push('<p>FINAL-MRK</p>');
  const body = lines.join('\n');
  capture.respondWith({
    status: 200,
    headers: { 'Content-Type': 'text/html' },
    body: Buffer.from(body),
  });
  await testApp.window.getByLabel('Method').selectOption('GET');
  const unique = `/paged-capped-${Date.now()}`;
  await testApp.window.getByLabel('URL').fill(`${capture.url}${unique}`);
  await chooseBodyType(testApp.window, 'none');
  const row = await sendAndSeeRowFor(unique);
  await row.getByRole('button').first().click();

  const loadMore = panel().getByRole('button', { name: 'Load more' });
  const code = panel().getByTestId('response-body');
  for (let read = MIB; read < body.length; read += MIB) {
    await expect(code).toHaveAttribute('data-loaded-chars', String(read));
    await loadMore.click();
  }
  await expect(loadMore).toHaveCount(0);
  await expect(code).toHaveAttribute('data-loaded-chars', String(body.length));

  await showBodyView(panel(), 'response-body', 'Preview');
  const frame = panel().frameLocator('[data-testid="response-body-preview"]');
  await expect(frame.getByText('FIRST-MRK')).toBeVisible({ timeout: 30_000 });
  await expect(panel().getByTestId('response-body-preview-capped')).toHaveText(
    'Preview shows the first 16,777,216 characters of the page; Code shows the rest.',
  );
  await expect(frame.getByText('FINAL-MRK')).toHaveCount(0);
  await expect(
    panel().getByTestId('response-body-preview-partial'),
  ).toHaveCount(0);
  await expect(panel().getByTestId('response-body-error')).toHaveCount(0);
  await expect(panel().getByTestId('response-body-preview-error')).toHaveCount(
    0,
  );
});

// An HTML response is read in its declared charset (fix-preview-review-nits, phase 2): a byte order mark, then the
// Content-Type charset, then a <meta> in the first 1024 bytes, then UTF-8 (src/core/charset.ts).
const sendHtmlBytes = async (
  path: string,
  contentType: string,
  bytes: Buffer,
) => {
  const { window } = testApp;
  capture.respondWith({
    status: 200,
    headers: { 'Content-Type': contentType },
    body: bytes,
  });
  await window.getByLabel('Method').selectOption('GET');
  const unique = `/${path}-${Date.now()}`;
  await window.getByLabel('URL').fill(`${capture.url}${unique}`);
  await chooseBodyType(window, 'none');
  return sendAndSeeRowFor(unique);
};
const previewText = (scope: Locator) =>
  scope.frameLocator('[data-testid="response-body-preview"]').locator('body');

test('an HTML response declared windows-1252 shows "é" in Code and Preview', async () => {
  await sendHtmlBytes(
    'charset-1252',
    'text/html; charset=windows-1252',
    Buffer.from('<p>caf\xe9</p>', 'latin1'),
  );
  const result = testApp.window.getByTestId('result');
  await expectBodyText(result.getByTestId('response-body'), '<p>café</p>');
  await showBodyView(result, 'response-body', 'Preview');
  await expect(previewText(result)).toHaveText('café');
});

test('an HTML response whose charset is declared only in a <meta> is read in it', async () => {
  const page = Buffer.concat([
    Buffer.from('<meta charset="shift_jis"><p>'),
    Buffer.from([0x82, 0xa0]),
    Buffer.from('</p>'),
  ]);
  await sendHtmlBytes('charset-meta', 'text/html', page);
  const result = testApp.window.getByTestId('result');
  await expectBodyText(
    result.getByTestId('response-body'),
    '<meta charset="shift_jis"><p>あ</p>',
  );
  await showBodyView(result, 'response-body', 'Preview');
  await expect(previewText(result)).toHaveText('あ');
});

test('an HTML response declaring a charset no decoder knows is shown as UTF-8, and says so', async () => {
  await sendHtmlBytes(
    'charset-bogus',
    'text/html; charset=bogus',
    Buffer.from('<p>zażółć</p>'),
  );
  const result = testApp.window.getByTestId('result');
  await expectBodyText(result.getByTestId('response-body'), '<p>zażółć</p>');
  await expect(result.getByTestId('response-body-charset')).toContainText(
    '"bogus"',
  );
});

test('an unsupported header charset is skipped for a <meta> charset, and the note names the encoding used', async () => {
  const page = Buffer.concat([
    Buffer.from('<meta charset="shift_jis"><p>'),
    Buffer.from([0x82, 0xa0]),
    Buffer.from('</p>'),
  ]);
  await sendHtmlBytes('charset-bogus-meta', 'text/html; charset=bogus', page);
  const result = testApp.window.getByTestId('result');
  await expectBodyText(
    result.getByTestId('response-body'),
    '<meta charset="shift_jis"><p>あ</p>',
  );
  await expect(result.getByTestId('response-body-charset')).toHaveText(
    'The body declares charset "bogus", which is not supported; shown as SHIFT_JIS.',
  );
});

test('a UTF-8 byte order mark wins over a declared windows-1252, and the byte order mark note stays', async () => {
  await sendHtmlBytes(
    'charset-bom',
    'text/html; charset=windows-1252',
    Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from('<p>é</p>')]),
  );
  const result = testApp.window.getByTestId('result');
  await expectBodyText(result.getByTestId('response-body'), '<p>é</p>');
  await expect(result.getByTestId('response-body-bom')).toBeVisible();
  await expect(result.getByTestId('response-body-charset')).toHaveCount(0);
});

test('a paged HTML response declared windows-1252 shows "é" on its first and last lines in Code', async () => {
  // 16-byte lines, as sendPagedHtml: each 1 MiB page ends at a line end.
  const lines = ['<p>FIRST-MRK</p>'];
  for (let n = 1; lines.length * 16 < 2.5 * MIB; n += 1)
    lines.push(`<p>\xe9${String(n).padStart(7, '0')}</p>`);
  lines.push('<p>\xe9INAL-MRK</p>');
  const body = Buffer.from(lines.join('\n'), 'latin1');
  const row = await sendHtmlBytes(
    'charset-paged',
    'text/html; charset=windows-1252',
    body,
  );
  await row.getByRole('button').first().click();
  const code = panel().getByTestId('response-body');
  const loadMore = panel().getByRole('button', { name: 'Load more' });
  for (let read = MIB; read < body.length; read += MIB) {
    await expect(code).toHaveAttribute('data-loaded-chars', String(read));
    await loadMore.click();
  }
  await expect(loadMore).toHaveCount(0);
  await expect
    .poll(async () => (await bodyLines(code))[1])
    .toBe('<p>é0000001</p>');
  expect(await bodyEdge(testApp.window, code, 'end')).toBe('<p>éINAL-MRK</p>');
});

// A body's target="_self" link navigates the preview frame; the frame is re-mounted with the body when it loads
// anything it did not start (fix-preview-review-nits, phase 3; spike-self-navigation.md). The request still goes out.
const SELF_PAGE =
  '<p>SELF-BODY</p><a id="self" target="_self" href="/nav-self">go-self</a>';

test('a target="_self" link clicked in Preview leaves the preview showing the body', async () => {
  const result = await sendHtml('self-click', SELF_PAGE);
  await showBodyView(result, 'response-body', 'Preview');
  const frame = result.frameLocator('[data-testid="response-body-preview"]');
  await expect(frame.getByText('SELF-BODY')).toBeVisible();
  // A mark on the element: the re-mount after the navigation replaces it, which shows the link did navigate.
  const element = result.getByTestId('response-body-preview');
  await element.evaluate((node) =>
    node.setAttribute('data-spec-mark', 'before'),
  );
  await frame.locator('#self').click();
  await settle(testApp.window);
  await expect(frame.getByText('SELF-BODY')).toBeVisible();
  await expect(element).toHaveCount(1);
  await expect(element).not.toHaveAttribute('data-spec-mark', 'before');
});

test('a target="_self" link activated with Enter leaves the preview showing the body', async () => {
  const result = await sendHtml('self-enter', SELF_PAGE);
  await showBodyView(result, 'response-body', 'Preview');
  const frame = result.frameLocator('[data-testid="response-body-preview"]');
  await expect(frame.getByText('SELF-BODY')).toBeVisible();
  const element = result.getByTestId('response-body-preview');
  await element.evaluate((node) =>
    node.setAttribute('data-spec-mark', 'before'),
  );
  await frame.locator('#self').focus();
  await testApp.window.keyboard.press('Enter');
  await settle(testApp.window);
  await expect(frame.getByText('SELF-BODY')).toBeVisible();
  await expect(element).not.toHaveAttribute('data-spec-mark', 'before');
});

test('Load more in a paged Preview re-renders in the same frame, with no re-mount', async () => {
  const total = await sendPagedHtml('self-paged');
  await showBodyView(panel(), 'response-body', 'Preview');
  const element = panel().getByTestId('response-body-preview');
  const frame = panel().frameLocator('[data-testid="response-body-preview"]');
  await expect(frame.getByText('FIRST-MRK')).toBeVisible();
  // A mark on the element: a re-mount replaces the element, and the mark with it.
  await element.evaluate((node) => node.setAttribute('data-spec-mark', 'kept'));
  const loadMore = panel().getByRole('button', { name: 'Load more' });
  const code = panel().getByTestId('response-body');
  // The body is about 2.5 MiB: the first Load more reads to 2 MiB, the second to its end.
  for (const read of [2 * MIB, total]) {
    await loadMore.click();
    await expect(code).toHaveAttribute('data-loaded-chars', String(read));
    await expect(frame.getByText('FIRST-MRK')).toBeVisible();
    await settle(testApp.window);
    await expect(element).toHaveAttribute('data-spec-mark', 'kept');
  }
});
