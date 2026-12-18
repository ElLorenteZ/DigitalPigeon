// Launching the app for e2e: the built local server (dist/server/main.mjs) against a throwaway database
// (test-support/e2e-database.ts), opened in the installed Chrome (plan.md, phase 3; ADR 0002). Answers the server
// cannot be made to give from outside are arranged at the network layer with `stubOperation`, so the server carries
// no test-only code.
import { type ChildProcess, spawn } from 'node:child_process';
import {
  type Browser,
  type BrowserContext,
  type Locator,
  type Page,
  type Route,
  chromium,
  expect,
} from '@playwright/test';
import { decode, encode } from '../src/shared/wire-codec';
import { createE2eDatabase } from '../test-support/e2e-database';

export interface TestApp {
  /** The browser context the app runs in: `app.pages()` counts every open page. */
  app: BrowserContext;
  window: Page;
  database: string;
  /** `http://127.0.0.1:<port>`. */
  origin: string;
  close: () => Promise<void>;
}

// Reads a body shown in the editor. Monaco draws only the lines in view and reuses their elements, so DOM order
// is not reading order: lines are sorted by their top (spike-monaco.md). Spaces are drawn as no-break spaces.
// A model line that wraps is drawn as several lines, so this reads what a reader sees, line by line.
export function bodyLines(body: Locator): Promise<string[]> {
  return body.evaluate((element) =>
    [...element.querySelectorAll<HTMLElement>('.view-line')]
      .sort((a, b) => parseFloat(a.style.top) - parseFloat(b.style.top))
      .map((line) => (line.textContent ?? '').replace(/\u00a0/g, ' ')),
  );
}

export const expectBodyText = (body: Locator, expected: string) =>
  expect
    .poll(async () => (await bodyLines(body)).join('\n'), {
      message: `the body shown as ${JSON.stringify(expected)}`,
    })
    .toBe(expected);

// Moves to the start or end of a body and returns the first or last line drawn there. The editor takes focus from a
// click on a point inside its text area; a click on the line container scrolls it instead (spike-monaco.md).
export async function bodyEdge(
  page: Page,
  body: Locator,
  edge: 'start' | 'end',
): Promise<string> {
  const box = await body.boundingBox();
  if (!box) throw new Error('the body is not shown');
  await page.mouse.click(box.x + box.width / 2, box.y + 30);
  await page.keyboard.press(edge === 'end' ? 'Meta+ArrowDown' : 'Meta+ArrowUp');
  let line = '';
  await expect
    .poll(async () => {
      const lines = await bodyLines(body);
      line = (edge === 'end' ? lines.at(-1) : lines[0]) ?? '';
      return line;
    })
    .not.toBe('');
  // One more frame, so the lines read are the ones drawn after the move.
  await page.evaluate(() => new Promise(requestAnimationFrame));
  const lines = await bodyLines(body);
  return (edge === 'end' ? lines.at(-1) : lines[0]) ?? line;
}

// A JSON or XML body opens Pretty; a test that checks the recorded text presses Raw first. An HTML response body
// opens in Code; Preview shows it rendered in a sandboxed frame (ADR 0005).
export const showBodyView = (
  scope: Page | Locator,
  testId: string,
  view: 'Pretty' | 'Raw' | 'Code' | 'Preview',
) =>
  scope
    .getByTestId(`${testId}-view`)
    .locator('..')
    .getByRole('button', { name: view, exact: true })
    .click();

/**
 * How History is grouped when the browser has no stored choice (history-grouping). The app opens grouped by request;
 * specs written before that run with 'day' unless they ask otherwise. The choice is seeded only when none is stored,
 * so a reload keeps what a test chose. 'unset' seeds nothing: the app's own default applies.
 */
export type HistoryGroupingSeed = 'day' | 'request' | 'unset';

export async function launchWithTestDatabase({
  historyGrouping = 'day',
}: { historyGrouping?: HistoryGroupingSeed } = {}): Promise<TestApp> {
  const db = createE2eDatabase();
  const server = spawn('node', ['dist/server/main.mjs'], {
    // The container's variables are cleared: a DP_TOKEN left in the shell would keep the token out of the line
    // tokenUrl() reads, and DP_BIND_HOST / DP_MONGO_HOST / DP_MONGO_PORT would move the server or the database.
    env: {
      ...process.env,
      DP_TOKEN: undefined,
      DP_BIND_HOST: undefined,
      DP_MONGO_HOST: undefined,
      DP_MONGO_PORT: undefined,
      ...db.env,
      DP_PORT: '0',
      DP_OPEN_BROWSER: '0',
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  let browser: Browser | undefined;
  try {
    const url = await tokenUrl(server);
    browser = await chromium.launch({ channel: 'chrome' });
    // The size the desktop window had, so layout and viewport checks keep their meaning.
    const app = await browser.newContext({
      viewport: { width: 1100, height: 800 },
    });
    await app.addInitScript(recordCspViolations);
    if (historyGrouping !== 'unset') {
      await app.addInitScript((seed) => {
        try {
          if (localStorage.getItem('dp.history.grouping') === null) {
            localStorage.setItem('dp.history.grouping', seed);
          }
        } catch {
          // A page with no storage keeps the app's default.
        }
      }, historyGrouping);
    }
    const window = await app.newPage();
    await window.goto(url);
    const opened = browser;
    return {
      app,
      window,
      database: db.database,
      origin: new URL(url).origin,
      close: async () => {
        await opened.close();
        await stop(server);
        await db.drop();
      },
    };
  } catch (error) {
    await browser?.close();
    await stop(server);
    await db.drop();
    throw error;
  }
}

// The server prints one line with its token URL (src/server/main.ts).
function tokenUrl(server: ChildProcess): Promise<string> {
  return new Promise((resolve, reject) => {
    let seen = '';
    server.stdout?.on('data', (chunk: Buffer) => {
      seen += chunk.toString();
      const match = /DigitalPigeon listening: (\S+)/.exec(seen);
      if (match) resolve(match[1] as string);
    });
    server.once('exit', (code) =>
      reject(new Error(`the server exited (${code}) before listening`)),
    );
  });
}

function stop(server: ChildProcess): Promise<void> {
  if (server.exitCode !== null) return Promise.resolve();
  return new Promise((resolve) => {
    server.once('exit', () => resolve());
    server.kill('SIGTERM');
  });
}

// Runs in every page before its scripts. The console does not report CSP violations (spike-browser-host.md,
// surprise 1); the securitypolicyviolation event does.
function recordCspViolations() {
  const seen: string[] = [];
  (window as unknown as { __cspViolations: string[] }).__cspViolations = seen;
  document.addEventListener('securitypolicyviolation', (event) => {
    seen.push(
      `${event.effectiveDirective} blocked ${event.blockedURI || 'inline'}`,
    );
  });
}

export const cspViolations = (page: Page): Promise<string[]> =>
  page.evaluate(
    () =>
      (window as unknown as { __cspViolations?: string[] }).__cspViolations ??
      [],
  );

export const expectNoCspViolations = async (page: Page) =>
  expect(await cspViolations(page)).toEqual([]);

const operationUrl = (channel: string) =>
  `**/api/${channel.replace(/^pigeon:/, '')}`;

const pendingAnswers = new WeakMap<Page, Set<Promise<void>>>();

/**
 * Replaces the server's answer to one operation for this page. `answer` gets the decoded input and `real()`, which
 * asks the server for its own answer. A thrown error rejects the call in the page, as a thrown handler rejected an
 * IPC call. Returns `restore`, which hands the operation back to the server.
 */
export async function stubOperation(
  page: Page,
  channel: string,
  answer: (input: unknown, real: () => Promise<unknown>) => unknown,
): Promise<{ restore: () => Promise<void> }> {
  const pattern = operationUrl(channel);
  await page.unroute(pattern);
  const pending = pendingAnswers.get(page) ?? new Set();
  pendingAnswers.set(page, pending);
  await page.route(pattern, (route: Route) => {
    const answered = (async () => {
      const text = route.request().postData() ?? '';
      const real = async () => {
        const response = await route.fetch();
        return decode(await response.text());
      };
      try {
        const result = await answer(
          text === '' ? undefined : decode(text),
          real,
        );
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: encode(result ?? null),
        });
      } catch (error) {
        await route.fulfill({
          status: 500,
          contentType: 'text/plain',
          body: String((error as Error)?.message ?? error),
        });
      }
    })();
    pending.add(answered);
    void answered.finally(() => pending.delete(answered));
    return answered;
  });
  return { restore: () => page.unroute(pattern) };
}

/** A gate a stubbed answer can wait on; `release()` opens it. */
export function gate(): { wait: () => Promise<void>; release: () => void } {
  let release!: () => void;
  const opened = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { wait: () => opened, release };
}

/** One operation, asked from the page as the app asks it; the answer is decoded here. */
export async function callOperation(
  page: Page,
  channel: string,
  input?: unknown,
): Promise<unknown> {
  const text = await page.evaluate(
    async ({ path, body }) => {
      const response = await fetch(path, { method: 'POST', body });
      return response.text();
    },
    {
      path: `/api/${channel.replace(/^pigeon:/, '')}`,
      body: input === undefined ? '' : encode(input),
    },
  );
  return decode(text);
}

/**
 * Waits until every stubbed answer already released has reached the page, then makes one more round trip and lets
 * a frame pass, so React has committed whatever those answers caused.
 */
export async function settle(page: Page): Promise<void> {
  await Promise.all(pendingAnswers.get(page) ?? []);
  await callOperation(page, 'pigeon:db-status');
  await page.evaluate(() => new Promise(requestAnimationFrame));
}

// The shell (slice 6): the request's Query, Headers and Body tabs, the sidebar's Saved and History tabs, the call view
// that takes the request's place, and the environments panel under the title bar. Each helper is a no-op when what it
// shows is already shown.
export async function showRequestTab(
  page: Page,
  name: 'Query' | 'Headers' | 'Body',
): Promise<void> {
  await showRequest(page);
  const tab = page
    .getByRole('tablist', { name: 'Request' })
    .getByRole('tab', { name: new RegExp(`^${name}`) });
  if ((await tab.getAttribute('aria-selected')) !== 'true') await tab.click();
}

export async function showSidebarTab(
  page: Page,
  name: 'Saved' | 'History',
): Promise<void> {
  const tab = page
    .getByRole('tablist', { name: 'Sidebar' })
    .getByRole('tab', { name, exact: true });
  if ((await tab.getAttribute('aria-selected')) !== 'true') await tab.click();
}

/** The call view's breadcrumb (screen 02); its first crumb is the way back to where the call was opened from. */
export const breadcrumb = (page: Page): Locator =>
  page.getByRole('navigation', { name: 'Breadcrumb' });

/** Leaves an opened call for the request form, through the breadcrumb's "History" crumb. The environments dialog is
 * closed first: it is modal, and covers the call view and the form (environment-pill). */
export async function showRequest(page: Page): Promise<void> {
  await closeEnvironments(page);
  const back = breadcrumb(page).getByRole('button', {
    name: 'History',
    exact: true,
  });
  if (await back.isVisible()) await back.click();
}

// The title bar's environment pill and its menu (environment-pill, screens 01 and 09). The menu is a listbox whose
// options are named as the select's were ("All environments", "<name> — <base>").
export const environmentPill = (page: Page): Locator =>
  page.getByRole('button', { name: /^Environment: / });
const environmentList = (page: Page): Locator =>
  page.getByRole('listbox', { name: 'Environments' });
const environmentsEditor = (page: Page): Locator =>
  page.getByTestId('environments');

/** Opens the environments editor through the menu's "Manage environments…". */
export async function openEnvironments(page: Page): Promise<void> {
  if (await environmentsEditor(page).isVisible()) return;
  await environmentPill(page).click();
  await page
    .getByRole('button', { name: 'Manage environments…', exact: true })
    .click();
  await expect(environmentsEditor(page)).toBeVisible();
}

/** Closes the environments editor if it is open. */
export async function closeEnvironments(page: Page): Promise<void> {
  const close = page
    .getByRole('dialog', { name: 'Environments' })
    .getByRole('button', { name: 'Close', exact: true });
  if (await close.isVisible()) await close.click();
}

/** Picks a choice from the environment menu by its name. */
export async function chooseEnvironment(
  page: Page,
  label: string,
): Promise<void> {
  await closeEnvironments(page);
  await environmentPill(page).click();
  await environmentList(page)
    .getByRole('option', { name: label, exact: true })
    .click();
  await expect(environmentList(page)).toHaveCount(0);
}

/** The selected environment's id, '' for All environments. */
export const environmentId = async (page: Page): Promise<string> =>
  (await environmentPill(page).getAttribute('data-environment-id')) ?? '';

/** Opens the menu, runs `check` on its options, and closes it. */
export async function expectEnvironmentChoices(
  page: Page,
  check: (options: Locator) => Promise<void>,
): Promise<void> {
  await closeEnvironments(page);
  await environmentPill(page).click();
  await check(environmentList(page).getByRole('option'));
  await page.keyboard.press('Escape');
  await expect(environmentList(page)).toHaveCount(0);
}

/** The id of the environment listed under `label`. */
export async function environmentIdOf(
  page: Page,
  label: string,
): Promise<string> {
  let id = '';
  await expectEnvironmentChoices(page, async (options) => {
    id =
      (await options
        .and(page.getByRole('option', { name: label, exact: true }))
        .getAttribute('data-environment-id')) ?? '';
  });
  return id;
}

const BODY_TYPE_LABELS: Record<string, string> = {
  none: 'None',
  json: 'JSON',
  xml: 'XML',
  text: 'Text',
  form: 'Form',
  multipart: 'Multipart',
};

// The body type is a group of pressed buttons (code review of workspace-shell, 4: radios changed the type, and threw
// the body away, on every arrow key). A CSS locator, not a role query: it still finds the button while the form is
// hidden behind an opened call.
export const bodyTypeButton = (page: Page, type: string): Locator =>
  page.locator(
    `[role="group"][aria-label="Body type"] button[data-type="${type}"]`,
  );

export async function chooseBodyType(page: Page, type: string): Promise<void> {
  await showRequestTab(page, 'Body');
  await page
    .getByRole('group', { name: 'Body type' })
    .getByRole('button', { name: BODY_TYPE_LABELS[type] ?? type, exact: true })
    .click();
  await expect(bodyTypeButton(page, type)).toHaveAttribute(
    'aria-pressed',
    'true',
  );
}

/** The request form's body editor (Monaco), shown for JSON, XML and Text bodies. */
export const requestBodyEditor = (page: Page): Locator =>
  page.getByTestId('request-body-editor');

/**
 * Replaces the request body's text. Monaco takes input through Chrome's EditContext (`.native-edit-context`), not a
 * form control, so `fill` does not apply. `keyboard.insertText` slows faster than the text grows and crashes the tab
 * at 100,000 characters, so long text goes in as a paste event: the editor's own paste path, with no test hook in the
 * app and the system clipboard untouched (context/changes/body-code-editor/spike-editable-monaco.md). Text with a
 * line break is pasted too: typed, it gets Monaco's auto-indent after each line break and auto-closed brackets, so
 * the editor would hold something other than `text`; a paste is inserted as given. The editor is focused with a
 * locator click, which scrolls it into view; a click at a computed point can land off-screen.
 */
export async function fillBody(page: Page, text: string): Promise<void> {
  const editor = requestBodyEditor(page);
  await editor.locator('.view-lines').click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Delete');
  if (text === '') {
    await expectBodyText(editor, '');
    return;
  }
  if (text.length < 5_000 && !/[\r\n]/.test(text)) {
    await page.keyboard.insertText(text);
  } else {
    await pasteInto(editor, text);
  }
  // What the editor draws must be what was asked for. Checked for short text whose lines do not wrap, since the
  // editor draws only the lines in view and wraps long ones.
  const lines = text.split(/\r\n|\r|\n/);
  if (text.length < 5_000 && lines.every((line) => line.length <= 80)) {
    await expectBodyText(editor, lines.join('\n'));
  }
}

async function pasteInto(editor: Locator, text: string): Promise<void> {
  await editor.evaluate((host, pasted) => {
    const input = host.querySelector<HTMLElement>('.native-edit-context');
    if (!input) throw new Error('no .native-edit-context in the body editor');
    input.focus();
    const data = new DataTransfer();
    data.setData('text/plain', pasted);
    input.dispatchEvent(
      new ClipboardEvent('paste', {
        clipboardData: data,
        bubbles: true,
        cancelable: true,
      }),
    );
  }, text);
}

/** The request body as the editor draws it, line by line; for short bodies (long ones are checked at the wire). */
export const expectFormBody = (page: Page, expected: string | RegExp) =>
  typeof expected === 'string'
    ? expectBodyText(requestBodyEditor(page), expected)
    : expect
        .poll(async () => (await bodyLines(requestBodyEditor(page))).join('\n'))
        .toMatch(expected);

/** A history row's whole call (method, URL, outcome, time) is its button's accessible name. */
export const rowName = (row: Locator): Locator =>
  row.getByRole('button').first();

/** Matches a string containing `text`, for accessible names checked by part. */
export const containing = (text: string): RegExp =>
  new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

/** Returns from the request form to the opened call, as the "Back to the call" button does. */
export async function showCall(page: Page): Promise<void> {
  const back = page.getByRole('button', {
    name: 'Back to the call',
    exact: true,
  });
  if (await back.isVisible()) await back.click();
}
