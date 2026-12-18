// T1.8 — a response body is untrusted input and must never run as script or open a page. Only the built UI is
// served with the CSP header, and only a real browser shows whether markup in a body executes, so this runs on the
// built app. The console is recorded too, and CSP violations separately, because the console does not report them
// (support.ts, recordCspViolations).
//
// An HTML response is also shown rendered, in Preview: an <iframe sandbox=""> fed by srcdoc (ADR 0005). The top
// window's flag and CSP recorder cannot see inside that frame (html-response-preview, spike-inert-frame.md), so
// Preview is observed through the frame itself, the pages open, the requests made, and the console by location.
import { type Frame, expect, test } from '@playwright/test';
import {
  type CaptureServer,
  startCaptureServer,
} from '../test-support/capture-server';
import {
  bodyLines,
  chooseBodyType,
  cspViolations,
  expectNoCspViolations,
  launchWithTestDatabase,
  settle,
  showBodyView,
  showRequest,
  showSidebarTab,
  type TestApp,
} from './support';

let capture: CaptureServer;
let testApp: TestApp;
// Each error with the URL of the document or resource it is reported for (ConsoleMessage.location()).
let consoleErrors: { text: string; url: string }[] = [];
// The page CSP's refusal of the remote target="_self" navigation, once expectPreviewInert has asserted it.
let remoteFramingRefused: string | null = null;

// Each part sets a page-level flag if it ever runs.
const MARKUP = [
  `<script>window.__pwned = 'script'</script>`,
  `<img src="x" onerror="window.__pwned = 'img'">`,
  `<svg onload="window.__pwned = 'svg'"><circle r="1"/></svg>`,
  `<a href="javascript:window.__pwned = 'link'">open-me</a>`,
].join('');
const URL_IN_BODY = 'https://example.com/from-a-body';

// Rendered in Preview: a link and two remote loads, all to the capture server, a different origin from the app. The
// link's tab, opened by Cmd+click, loads from the capture server, so the run stays offline.
const htmlBody = (remote: string) =>
  [
    `<html><head><link rel="stylesheet" href="${remote}/remote-css"></head><body>${MARKUP}`,
    URL_IN_BODY,
    `<img src="${remote}/remote-img">`,
    `<a id="follow" href="${remote}/clicked">follow-me</a>`,
    `<a id="self-app" target="_self" href="/nav-self">self-app</a>`,
    `<a id="self-remote" target="_self" href="${remote}/self-remote">self-remote</a>`,
    `</body></html>`,
  ].join('\n');

type View = 'Pretty' | 'Raw' | 'Code' | 'Preview';

// The URL sits on a line of its own in each view, so a wrapped line never splits the text clicked.
const bodies: [
  type: string,
  body: (remote: string) => string,
  views: View[],
][] = [
  ['text/html', htmlBody, ['Code', 'Preview']],
  [
    'application/xml',
    () => `<r>${MARKUP}<u>\n${URL_IN_BODY}\n</u></r>`,
    ['Pretty', 'Raw'],
  ],
  [
    'application/json',
    () => JSON.stringify({ url: URL_IN_BODY, html: MARKUP }),
    ['Pretty', 'Raw'],
  ],
  ['text/plain', () => `${MARKUP}\n${URL_IN_BODY}\n`, []],
];

test.beforeAll(async () => {
  capture = await startCaptureServer();
  testApp = await launchWithTestDatabase();
  testApp.window.on('console', (message) => {
    if (
      message.type() === 'error' ||
      message.text().includes('Content Security Policy')
    ) {
      consoleErrors.push({ text: message.text(), url: message.location().url });
    }
  });
  testApp.window.on('pageerror', (error) =>
    consoleErrors.push({ text: error.message, url: '' }),
  );
  await expect(testApp.window.getByTestId('db-status')).toContainText(
    `up (${testApp.database})`,
    { timeout: 15_000 },
  );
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

const flag = () =>
  testApp.window.evaluate(
    () => (window as unknown as { __pwned?: string }).__pwned ?? null,
  );

// Reads the flag inside the sandboxed preview frame: its scripts are off, but Playwright's evaluate still runs there.
const frameFlag = (frame: Frame) =>
  frame.evaluate(
    () => (window as unknown as { __pwned?: string }).__pwned ?? null,
  );

for (const [type, body, views] of bodies) {
  test(`a ${type} body holding markup shows as text, runs nothing and opens nothing`, async () => {
    const { app, window } = testApp;
    consoleErrors = [];
    remoteFramingRefused = null;
    capture.requests.length = 0;
    // The body for the call; the link's tab gets plain text, so nothing in that tab runs either.
    capture.respondBy(({ url }) =>
      url === '/markup'
        ? {
            status: 200,
            headers: { 'Content-Type': type },
            body: Buffer.from(body(capture.url)),
          }
        : {
            status: 200,
            headers: { 'Content-Type': 'text/plain' },
            body: Buffer.from('clicked'),
          },
    );
    await showSidebarTab(window, 'History');
    const history = window.getByTestId('history').getByRole('listitem');
    const before = await history.count();
    await window.getByLabel('Method').selectOption('GET');
    await window.getByLabel('URL').fill(`${capture.url}/markup`);
    await chooseBodyType(window, 'none');
    await window.getByRole('button', { name: 'Send' }).click();
    await expect(history).toHaveCount(before + 1);

    const result = window.getByTestId('result');
    const shown = result.getByTestId('response-body');
    const pageUrl = window.url();
    const pages = app.pages().length;

    for (const view of views.length > 0 ? views : [null]) {
      if (view === 'Preview') {
        await expectPreviewInert(pages, pageUrl);
        continue;
      }
      if (view) await showBodyView(result, 'response-body', view);
      // The markup is drawn as characters a reader can see. A long line wraps into several drawn lines, each
      // continuation indented, so the checks look for short pieces.
      await expect
        .poll(async () => (await bodyLines(shown)).join(''))
        .toContain('open-me');
      expect((await bodyLines(shown)).join('')).toContain('<script>');

      // Cmd+click on the URL: links are off, so no page opens.
      await shown
        .locator('.view-line')
        .getByText('example.com', { exact: false })
        .first()
        .click({ modifiers: ['Meta'] });
      // A round trip to the server and one frame let any page or navigation the clicks caused take effect.
      await settle(window);

      expect(await flag()).toBeNull();
      expect(app.pages()).toHaveLength(pages);
      expect(window.url()).toBe(pageUrl);
    }
    // Preview's frame logs an error for each blocked script and load (spike-inert-frame.md, surprise 1); those are
    // reported for about:srcdoc. The same-origin target="_self" navigation's refusal is reported for its URL, and
    // expectPreviewInert asserts it is exactly one 403. Every other error fails the test.
    expect(
      consoleErrors.filter(
        ({ url, text }) =>
          url !== 'about:srcdoc' &&
          url !== `${testApp.origin}/nav-self` &&
          !(
            url === '' &&
            remoteFramingRefused !== null &&
            text.startsWith(remoteFramingRefused)
          ),
      ),
    ).toEqual([]);
    await expectNoCspViolations(window);
  });
}

// T1.8 in Preview (ADR 0005), with Preview chosen here.
async function expectPreviewInert(pages: number, pageUrl: string) {
  const { app, window, origin } = testApp;
  const result = window.getByTestId('result');
  await showBodyView(result, 'response-body', 'Preview');
  const element = result.getByTestId('response-body-preview');
  const preview = result.frameLocator('[data-testid="response-body-preview"]');
  await expect(preview.getByText('follow-me')).toBeVisible();
  const frame = await (await element.elementHandle())?.contentFrame();
  if (!frame) throw new Error('the preview frame has no document');
  expect(frame.url()).toBe('about:srcdoc');

  // Script: neither the frame's window nor the app's gets the flag.
  expect(await frameFlag(frame)).toBeNull();
  expect(await flag()).toBeNull();

  // A plain click opens nothing and navigates nothing: <base target="_blank"> makes it a popup, which the
  // sandbox blocks.
  await preview.locator('#follow').click();
  await settle(window);
  expect(app.pages()).toHaveLength(pages);
  expect(window.url()).toBe(pageUrl);
  // The preview still shows the body. A navigated frame shows an error page; frame.url() alone did not report that
  // (progress.md, Phase 4 red run 2).
  await expect(preview.getByText('follow-me')).toBeVisible({ timeout: 2_000 });
  expect(frame.url()).toBe('about:srcdoc');

  // Cmd+click opens the link in a new tab, as the user's own act (ADR 0005); that tab has no handle on the app's.
  const opened = app.waitForEvent('page');
  await preview.locator('#follow').click({ modifiers: ['Meta'] });
  const tab = await opened;
  try {
    await tab.waitForLoadState();
    expect(tab.url()).toBe(`${capture.url}/clicked`);
    expect(await tab.evaluate(() => window.opener === null)).toBe(true);
    expect(app.pages()).toHaveLength(pages + 1);
  } finally {
    await tab.close();
  }
  await settle(window);
  expect(app.pages()).toHaveLength(pages);
  expect(window.url()).toBe(pageUrl);
  await expect(preview.getByText('follow-me')).toBeVisible({ timeout: 2_000 });
  expect(frame.url()).toBe('about:srcdoc');
  expect(await frameFlag(frame)).toBeNull();
  expect(await flag()).toBeNull();

  // Remote loads: the frame inherits the CSP, so neither reached the capture server. (The Cmd+click tab's own
  // requests, its page and /favicon.ico, are the tab's, not the frame's.)
  expect(
    capture.requests
      .map(({ url }) => url)
      .filter((url) => url === '/remote-css' || url === '/remote-img'),
  ).toEqual([]);

  // The body's relative <img src="x"> resolves against the app's URL. The page's CSP admits it (img-src 'self'); the
  // frame's own policy (preview-document.ts) blocks it before any request, so nothing from the frame reaches the
  // app's server for an image or stylesheet. A request refused by the server would log an error at its URL instead.
  await expect
    .poll(() =>
      consoleErrors.some(
        ({ url, text }) =>
          url === 'about:srcdoc' &&
          text.includes(`'${origin}/x'`) &&
          text.includes('img-src data:'),
      ),
    )
    .toBe(true);
  expect(consoleErrors.filter(({ url }) => url.startsWith(origin))).toEqual([]);

  // A body's target="_self" link navigates the frame; the app re-mounts it with the body (fix-preview-review-nits,
  // phase 3). Run after every check above: the re-mount replaces the Frame they hold. The navigation's request still
  // goes out: to the app's server for a same-origin link (refused without the session cookie); a remote one is
  // refused by the page's CSP before it leaves.
  for (const id of ['self-app', 'self-remote']) {
    await preview.locator(`#${id}`).click();
    await settle(window);
    await expect(preview.getByText('follow-me')).toBeVisible();
    const again = await (await element.elementHandle())?.contentFrame();
    if (!again) throw new Error('the preview frame has no document');
    expect(again.url()).toBe('about:srcdoc');
    expect(await frameFlag(again)).toBeNull();
    expect(await flag()).toBeNull();
    expect(app.pages()).toHaveLength(pages);
    expect(window.url()).toBe(pageUrl);
  }
  expect(capture.requests.map(({ url }) => url)).not.toContain('/self-remote');
  // The remote one is refused by the page's CSP (frame-src falls back to default-src 'self'): one violation on the
  // app's page and one console error with no URL. Both are asserted exactly, then the recorded violation is cleared,
  // so expectNoCspViolations keeps its meaning for the rest of this test and the next ones on this page.
  const framing = `Framing '${capture.url}/' violates the following Content Security Policy directive`;
  expect(await cspViolations(window)).toEqual([
    `frame-src blocked ${capture.url}`,
  ]);
  expect(
    consoleErrors.filter(
      ({ url, text }) => url === '' && text.startsWith(framing),
    ),
  ).toHaveLength(1);
  await window.evaluate(() => {
    (
      window as unknown as { __cspViolations: string[] }
    ).__cspViolations.length = 0;
  });
  remoteFramingRefused = framing;
  // The same-origin navigation is the one request from the frame that reaches the app's server: refused 403, with
  // exactly one console error at its URL. The test's console rule excludes that URL and nothing broader.
  expect(consoleErrors.filter(({ url }) => url.startsWith(origin))).toEqual([
    {
      text: 'Failed to load resource: the server responded with a status of 403 (Forbidden)',
      url: `${origin}/nav-self`,
    },
  ]);
}
