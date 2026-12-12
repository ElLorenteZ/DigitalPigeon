// saved-last-response, phase 2: opening a saved request shows the newest call sent from it under the selected
// environment, or "Not sent yet", or why it could not be loaded. The read is tested below this layer (phase 1); only the
// assembled app shows which response the panel holds after an open, and in what order answers land (test-strategy.md
// T2.9, T2.10).
import { expect, test } from '@playwright/test';
import { channels } from '../src/shared/ipc-contract';
import {
  type CaptureServer,
  startCaptureServer,
} from '../test-support/capture-server';
import {
  chooseEnvironment,
  expectEnvironmentChoices,
  gate,
  launchWithTestDatabase,
  openEnvironments,
  settle,
  showRequest,
  showSidebarTab,
  stubOperation,
  type TestApp,
} from './support';

let capture: CaptureServer;
let testApp: TestApp;
const errors: string[] = [];

test.beforeAll(async () => {
  capture = await startCaptureServer();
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
});

test.beforeEach(async () => {
  await showRequest(testApp.window);
  await showSidebarTab(testApp.window, 'History');
  capture.requests.length = 0;
  errors.length = 0;
});

const button = (name: string) =>
  testApp.window.getByRole('button', { name, exact: true });
const result = () => testApp.window.getByTestId('result');
const notSent = () => testApp.window.getByTestId('not-sent');

const respond = (status: number, text: string) =>
  capture.respondWith({
    status,
    headers: { 'content-type': 'text/plain' },
    body: Buffer.from(text),
  });

/** A new form for `path`, saved under `name`; it is not sent. */
async function saveRequest(name: string, path: string) {
  const { window } = testApp;
  await button('New').click();
  await window
    .getByLabel('URL')
    .fill(path.startsWith('/') ? path : `${capture.url}/${path}`);
  await window.getByLabel('Saved request name').fill(name);
  await button('Save').click();
  await expect(window.getByTestId('saved-request-link')).toHaveText(
    `Editing saved request: ${name}`,
  );
}

async function send(status: number) {
  await button('Send').click();
  await expect(result().getByTestId('response-status')).toContainText(
    String(status),
  );
}

/** Opens a saved request from the Saved tab by its name. */
async function open(name: string) {
  const { window } = testApp;
  await showSidebarTab(window, 'Saved');
  await window
    .getByTestId('saved-requests')
    .getByRole('button', { name: new RegExp(`^${name} — `) })
    .click();
  await expect(window.getByTestId('saved-request-link')).toHaveText(
    `Editing saved request: ${name}`,
  );
}

test('(a) reopening a saved request shows its last response and strip, and keeps the form in view', async () => {
  const { window } = testApp;
  // Tall enough to reach below the fold.
  const tall = [
    'last-a first line',
    ...Array.from({ length: 400 }, (_, i) => `line ${i}`),
  ].join('\n');
  await saveRequest('Last A', 'last-a');
  respond(200, tall);
  await send(200);
  await saveRequest('Last B', 'last-b');
  respond(201, 'last-b body');
  await send(201);

  // A window short enough that the response reaches below the fold, so scrolling it into view would move the form.
  const size = window.viewportSize();
  await window.setViewportSize({ width: 1100, height: 500 });
  try {
    await open('Last A');
    await expect(result().getByTestId('response-status')).toContainText('200');
    await expect(result().getByTestId('response-body')).toContainText(
      'last-a first line',
    );
    await expect(result()).not.toContainText('last-b body');
    await expect(result().getByTestId('responses-strip')).toBeAttached();
    await settle(window);
    await expect(window.getByLabel('URL')).toBeInViewport();
  } finally {
    if (size) await window.setViewportSize(size);
  }
  expect(errors).toEqual([]);
});

test('(b) a saved request never sent shows "Not sent yet", not the previous response', async () => {
  await saveRequest('Sent before', 'sent-before');
  respond(200, 'previous response');
  await send(200);
  await saveRequest('Never sent', 'never-sent');
  await saveRequest('Other open', 'other-open');

  await open('Sent before');
  await expect(result()).toContainText('previous response');
  await open('Never sent');
  await expect(notSent()).toBeVisible();
  await expect(notSent()).toContainText('Not sent yet');
  await expect(result()).toHaveCount(0);
});

test('(c) only a call recorded under the selected environment is shown', async () => {
  const { window } = testApp;
  const addEnvironment = async (name: string, baseUrl: string) => {
    await openEnvironments(window);
    await window.getByLabel('New environment name').fill(name);
    await window.getByLabel('New environment base address').fill(baseUrl);
    await button('Add environment').click();
    await expectEnvironmentChoices(window, async (options) => {
      await expect(
        options.and(
          window.getByRole('option', {
            name: `${name} — ${baseUrl}`,
            exact: true,
          }),
        ),
      ).toHaveCount(1);
    });
  };
  await addEnvironment('latest-one', `${capture.url}/one`);
  await addEnvironment('latest-two', `${capture.url}/two`);
  try {
    await chooseEnvironment(window, `latest-one — ${capture.url}/one`);
    await saveRequest('Env path', '/env-path');
    respond(200, 'sent to one');
    await send(200);

    await chooseEnvironment(window, `latest-two — ${capture.url}/two`);
    await open('Env path');
    await expect(notSent()).toBeVisible();
    await expect(result()).toHaveCount(0);

    await chooseEnvironment(window, `latest-one — ${capture.url}/one`);
    await open('Env path');
    await expect(result()).toContainText('sent to one');

    await chooseEnvironment(window, 'All environments');
    await saveRequest('Placeholder', 'placeholder');
    await open('Env path');
    await expect(result()).toContainText('sent to one');
  } finally {
    await chooseEnvironment(window, 'All environments');
  }
});

test('(d) a last-call answer arriving after Send does not replace the response to that Send', async () => {
  await saveRequest('Slow open', 'slow-open');
  respond(200, 'old response');
  await send(200);
  await saveRequest('Elsewhere', 'elsewhere');

  // The first answer is held until release(); later ones go straight through.
  const held = gate();
  let first = true;
  const stub = await stubOperation(
    testApp.window,
    channels.getLatestCall,
    async (_input, real) => {
      const answer = await real();
      if (first) {
        first = false;
        await held.wait();
      }
      return answer;
    },
  );
  try {
    await open('Slow open');
    respond(201, 'fresh response');
    await send(201);
    held.release();
    await settle(testApp.window);
    await expect(result()).toContainText('fresh response');
    await expect(result().getByTestId('response-status')).toContainText('201');
  } finally {
    held.release();
    await stub.restore();
  }
});

test('(e) when the last call cannot be loaded, the request still opens and the panel says why', async () => {
  await saveRequest('Lookup fails', 'lookup-fails');
  await saveRequest('Before lookup', 'before-lookup');
  const stub = await stubOperation(
    testApp.window,
    channels.getLatestCall,
    () => ({ ok: false, message: 'lookup exploded' }),
  );
  try {
    await open('Lookup fails');
    await expect(testApp.window.getByLabel('URL')).toHaveValue(
      `${capture.url}/lookup-fails`,
    );
    await expect(testApp.window.getByTestId('latest-error')).toContainText(
      'lookup exploded',
    );
    await expect(result()).toHaveCount(0);
  } finally {
    await stub.restore();
  }
});

test('(f) a send in flight from another form does not land under the opened saved request', async () => {
  const { window } = testApp;
  await saveRequest('Target', 'target');
  respond(200, 'target response');
  await send(200);

  await button('New').click();
  await window.getByLabel('URL').fill(`${capture.url}/flying`);
  respond(202, 'flying response');
  const held = gate();
  const stub = await stubOperation(
    window,
    channels.send,
    async (_input, real) => {
      const answer = await real();
      await held.wait();
      return answer;
    },
  );
  try {
    await button('Send').click();
    await expect(window.getByTestId('in-flight')).toBeVisible();
    await open('Target');
    await expect(result()).toContainText('target response');
    await expect(window.getByTestId('in-flight')).toHaveCount(0);

    held.release();
    await settle(window);
    await expect(button('Send')).toBeVisible();
    await expect(result()).toContainText('target response');
    await expect(result()).not.toContainText('flying response');
    await showSidebarTab(window, 'History');
    await expect(
      window
        .getByTestId('history')
        .getByRole('listitem')
        .filter({ hasText: '/flying' }),
    ).toHaveCount(1);
  } finally {
    held.release();
    await stub.restore();
  }
});
