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
  closeEnvironments,
  environmentPill,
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

// saved-last-response-fixes, phase 2 (items 1, 2, 8): a running send shows under the saved request it belongs to, and
// is named under any other. The stubs hold the request before it reaches the server, so no call is recorded until
// release() and the open loads the call before it.
async function holdBeforeServer(channel: string) {
  const held = gate();
  const stub = await stubOperation(
    testApp.window,
    channel,
    async (_input, real) => {
      await held.wait();
      return real();
    },
  );
  return {
    release: async () => {
      held.release();
      await settle(testApp.window);
    },
    // The held request finishes against the server before the stub goes, so its answer is not left without a route.
    restore: async () => {
      held.release();
      await settle(testApp.window);
      await stub.restore();
    },
  };
}

test("(g) reopening a saved request while its own Send runs shows that Send's response when it completes", async () => {
  await saveRequest('Own send', 'own-send');
  respond(200, 'own older');
  await send(200);

  const hold = await holdBeforeServer(channels.send);
  try {
    respond(201, 'own newer');
    await button('Send').click();
    await expect(testApp.window.getByTestId('in-flight')).toBeVisible();
    await open('Own send');
    await expect(result()).toContainText('own older');
    await expect(testApp.window.getByTestId('in-flight')).toBeVisible();

    await hold.release();
    await expect(result().getByTestId('response-status')).toContainText('201');
    await expect(result()).toContainText('own newer');
  } finally {
    await hold.restore();
  }
});

test('(h) a send from another form is named under the opened saved request, with Cancel', async () => {
  const { window } = testApp;
  await saveRequest('Beside running', 'beside-running');
  respond(200, 'beside body');
  await send(200);

  await button('New').click();
  await window.getByLabel('URL').fill(`${capture.url}/x-running`);
  const hold = await holdBeforeServer(channels.send);
  try {
    respond(202, 'x body');
    await button('Send').click();
    await open('Beside running');
    await expect(result()).toContainText('beside body');
    await expect(window.getByTestId('other-send')).toContainText(
      'GET /x-running',
    );
    await expect(button('Cancel')).toBeVisible();

    await hold.release();
    await expect(button('Send')).toBeVisible();
    await expect(window.getByTestId('other-send')).toHaveCount(0);
    await expect(result()).toContainText('beside body');
  } finally {
    await hold.restore();
  }
});

test("(n) a Replay of another saved request's call does not land under the opened request", async () => {
  const { window } = testApp;
  await saveRequest('Replay source', 'replay-source');
  respond(200, 'source body');
  await send(200);
  await saveRequest('Replay target', 'replay-target');
  respond(200, 'target body');
  await send(200);

  // The source's call, opened from History while the form stays linked to the target.
  await showSidebarTab(window, 'History');
  await window
    .getByTestId('history')
    .getByRole('button', { name: /\/replay-source/ })
    .first()
    .click();
  await expect(window.getByTestId('call-panel')).toBeVisible();
  const hold = await holdBeforeServer(channels.replay);
  try {
    respond(203, 'replayed source');
    await button('Resend exactly').click();
    await open('Replay target');
    await expect(window.getByTestId('other-send')).toContainText(
      'GET /replay-source',
    );

    await hold.release();
    await expect(button('Send')).toBeVisible();
    await expect(result()).toContainText('target body');
    await expect(result()).not.toContainText('replayed source');
  } finally {
    await hold.restore();
  }
});

// saved-last-response-fixes, phase 3 (items 4, 5, 7): a last response loaded by an open belongs to that saved request;
// replacing the form clears it, and none is loaded while the database is not up.
async function openWithLoadedCall(name: string, path: string, text: string) {
  await saveRequest(name, path);
  respond(200, text);
  await send(200);
  await saveRequest(`${name} other`, `${path}-other`);
  await open(name);
  await expect(result()).toContainText(text);
}

test('(i) New and opening a template clear a last response loaded by an open', async () => {
  const { window } = testApp;
  await openWithLoadedCall('Loaded clear', 'loaded-clear', 'loaded clear body');
  await button('New').click();
  await expect(window.getByLabel('URL')).toHaveValue('');
  await expect(result()).toHaveCount(0);

  // One OpenAPI template, imported through the dialog.
  await window.getByRole('tab', { name: 'Templates', exact: true }).click();
  await button('Import OpenAPI / WSDL').click();
  const dialog = window.getByRole('dialog', { name: 'Import templates' });
  await dialog.getByLabel('Spec file').setInputFiles({
    name: 'clear-api.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        openapi: '3.1.0',
        info: { title: 'Clear API', version: '1' },
        paths: { '/tpl-clear': { get: { tags: ['clear'] } } },
      }),
    ),
  });
  await dialog.getByRole('button', { name: /^Generate 1 template/ }).click();
  await expect(dialog).toBeHidden();

  await open('Loaded clear');
  await expect(result()).toContainText('loaded clear body');
  await window.getByRole('tab', { name: 'Templates', exact: true }).click();
  await window
    .getByTestId('templates-tree')
    .getByRole('button', { name: /^GET \/tpl-clear\b/ })
    .click();
  await expect(window.getByLabel('URL')).toHaveValue('/tpl-clear');
  await expect(result()).toHaveCount(0);
});

test('(j) Save as new clears the last response loaded for the original', async () => {
  const { window } = testApp;
  await openWithLoadedCall('Loaded copy', 'loaded-copy', 'loaded copy body');
  await window.getByLabel('Saved request name').fill('Loaded copy two');
  await button('Save as new').click();
  await expect(window.getByTestId('saved-request-link')).toHaveText(
    'Editing saved request: Loaded copy two',
  );
  await expect(result()).toHaveCount(0);
});

test('(k) while the database is not up an open loads no last call, and loads it once the database is up', async () => {
  const { window } = testApp;
  await openWithLoadedCall('Loaded down', 'loaded-down', 'loaded down body');
  await saveRequest('Before down', 'before-down');
  const stub = await stubOperation(window, channels.dbStatus, () => ({
    status: 'down',
    configPath: '/cfg/config.json',
  }));
  try {
    await expect(window.getByTestId('system-notice')).toContainText(
      'Sending is paused',
    );
    await open('Loaded down');
    await settle(window);
    await expect(result()).toHaveCount(0);
    await expect(window.getByTestId('latest-error')).toHaveCount(0);
  } finally {
    await stub.restore();
  }
  await expect(window.getByTestId('db-status')).toContainText(
    `up (${testApp.database})`,
  );
  await expect(result()).toContainText('loaded down body');
});

// saved-last-response-fixes, phase 4 (items 3, 10): the shown last call follows an environment choice, also after a
// Send (author: "Whenever B is linked"), and a completed delete of the shown call.
test("(l) choosing another environment reloads the saved request's last call under it, also after a Send", async () => {
  const { window } = testApp;
  for (const [name, base] of [
    ['switch-one', `${capture.url}/s1`],
    ['switch-two', `${capture.url}/s2`],
  ] as const) {
    await openEnvironments(window);
    await window.getByLabel('New environment name').fill(name);
    await window.getByLabel('New environment base address').fill(base);
    await button('Add environment').click();
    await expectEnvironmentChoices(window, async (options) => {
      await expect(
        options.and(
          window.getByRole('option', {
            name: `${name} — ${base}`,
            exact: true,
          }),
        ),
      ).toHaveCount(1);
    });
  }
  try {
    await chooseEnvironment(window, `switch-one — ${capture.url}/s1`);
    await saveRequest('Switch path', '/switch-path');
    respond(200, 'switch one body');
    await send(200);

    await chooseEnvironment(window, `switch-two — ${capture.url}/s2`);
    await expect(notSent()).toBeVisible();
    await expect(result()).toHaveCount(0);
    await chooseEnvironment(window, `switch-one — ${capture.url}/s1`);
    await expect(result()).toContainText('switch one body');
  } finally {
    await chooseEnvironment(window, 'All environments');
  }
});

const deletedToast = () =>
  testApp.window.getByRole('status', { name: 'Deleted' });

test('(m) when the shown call is deleted for good, the older call shows', async () => {
  await saveRequest('Delete shown', 'delete-shown');
  respond(200, 'first kept');
  await send(200);
  respond(201, 'second deleted');
  await send(201);

  await result()
    .getByTestId('responses-strip')
    .getByRole('button', { name: /^Delete response 201/ })
    .click();
  await expect(deletedToast()).toContainText('Call deleted');
  await expect(result()).toContainText('first kept', { timeout: 15_000 });
  await expect(result().getByTestId('response-status')).toContainText('200');
});

test("(o) a delete completing after another saved request was opened leaves that request's call", async () => {
  await saveRequest('Opened during', 'opened-during');
  respond(200, 'during body');
  await send(200);
  await saveRequest('Deleted before', 'deleted-before');
  respond(200, 'before first');
  await send(200);
  respond(201, 'before second');
  await send(201);

  await result()
    .getByTestId('responses-strip')
    .getByRole('button', { name: /^Delete response 201/ })
    .click();
  await expect(deletedToast()).toContainText('Call deleted');
  await open('Opened during');
  await expect(result()).toContainText('during body');
  await expect(deletedToast()).toHaveCount(0, { timeout: 15_000 });
  await settle(testApp.window);
  await expect(result()).toContainText('during body');
  await expect(testApp.window.getByTestId('saved-request-link')).toHaveText(
    'Editing saved request: Opened during',
  );
});

// saved-last-response-fixes, code review fixes: whether a running send shows under the form follows the saved request
// it belongs to (items 1, 2, 4); reloads still run beside another request's send; the database coming up clears a
// load error (3); calls in their undo window are passed over (7); an environment change that is not a choice
// reloads (9).
async function addEnvironmentNamed(name: string, base: string) {
  const { window } = testApp;
  await openEnvironments(window);
  await window.getByLabel('New environment name').fill(name);
  await window.getByLabel('New environment base address').fill(base);
  await button('Add environment').click();
  await expectEnvironmentChoices(window, async (options) => {
    await expect(
      options.and(
        window.getByRole('option', { name: `${name} — ${base}`, exact: true }),
      ),
    ).toHaveCount(1);
  });
}

test("(q) reopening a saved request during its own Send, after another open, still shows that Send's response", async () => {
  const { window } = testApp;
  await saveRequest('Round trip', 'round-trip');
  respond(200, 'round older');
  await send(200);
  await saveRequest('Round other', 'round-other');
  await open('Round trip');

  const hold = await holdBeforeServer(channels.send);
  try {
    respond(201, 'round newer');
    await button('Send').click();
    await open('Round other');
    await expect(window.getByTestId('other-send')).toContainText(
      'GET /round-trip',
    );
    await open('Round trip');
    await expect(window.getByTestId('other-send')).toHaveCount(0);
    await expect(window.getByTestId('in-flight')).toBeVisible();

    await hold.release();
    await expect(result()).toContainText('round newer');
  } finally {
    await hold.restore();
  }
});

test("(r) an environment choice reloads the last call while another request's send runs", async () => {
  const { window } = testApp;
  await addEnvironmentNamed('beside-one', `${capture.url}/b1`);
  await addEnvironmentNamed('beside-two', `${capture.url}/b2`);
  try {
    await chooseEnvironment(window, `beside-one — ${capture.url}/b1`);
    await saveRequest('Env beside', '/env-beside');
    respond(200, 'beside one body');
    await send(200);

    await button('New').click();
    await window.getByLabel('URL').fill(`${capture.url}/beside-other`);
    const hold = await holdBeforeServer(channels.send);
    try {
      await button('Send').click();
      await open('Env beside');
      await expect(result()).toContainText('beside one body');
      await chooseEnvironment(window, `beside-two — ${capture.url}/b2`);
      await expect(notSent()).toBeVisible();
      await hold.release();
      await expect(button('Send')).toBeVisible();
      await expect(notSent()).toBeVisible();
    } finally {
      await hold.restore();
    }
  } finally {
    await chooseEnvironment(window, 'All environments');
  }
});

test('(s) a load error is replaced by the last call when the database comes up', async () => {
  const { window } = testApp;
  await openWithLoadedCall('Error then up', 'error-then-up', 'error up body');
  await saveRequest('Error before', 'error-before');
  const failing = await stubOperation(window, channels.getLatestCall, () => ({
    ok: false,
    message: 'database went away',
  }));
  await open('Error then up');
  await expect(window.getByTestId('latest-error')).toContainText(
    'database went away',
  );
  await failing.restore();

  const down = await stubOperation(window, channels.dbStatus, () => ({
    status: 'down',
    configPath: '/cfg/config.json',
  }));
  await expect(window.getByTestId('system-notice')).toContainText(
    'Sending is paused',
  );
  await down.restore();
  await expect(result()).toContainText('error up body');
  await expect(window.getByTestId('latest-error')).toHaveCount(0);
});

test("(t) Save as new during the original's Send does not show that Send's response under the new request", async () => {
  const { window } = testApp;
  await saveRequest('Copy during', 'copy-during');
  respond(200, 'copy older');
  await send(200);

  const hold = await holdBeforeServer(channels.send);
  try {
    respond(201, 'copy newer');
    await button('Send').click();
    await window.getByLabel('Saved request name').fill('Copy during two');
    await button('Save as new').click();
    await expect(window.getByTestId('saved-request-link')).toHaveText(
      'Editing saved request: Copy during two',
    );
    await expect(window.getByTestId('other-send')).toContainText(
      'GET /copy-during',
    );
    await hold.release();
    await expect(button('Send')).toBeVisible();
    await expect(window.getByText('copy newer')).toHaveCount(0);
  } finally {
    await hold.restore();
  }
});

test('(p) after the shown call is deleted, a call still in its undo window is not shown in its place', async () => {
  await saveRequest('Two deletes', 'two-deletes');
  respond(200, 'td first');
  await send(200);
  respond(201, 'td second');
  await send(201);

  // The second delete's answer is held, so the 200 stays in its undo window after the 201 is gone for good.
  const second = gate();
  let deletes = 0;
  const stub = await stubOperation(
    testApp.window,
    channels.deleteCall,
    async (_input, real) => {
      deletes += 1;
      if (deletes > 1) await second.wait();
      return real();
    },
  );
  try {
    const strip = result().getByTestId('responses-strip');
    await strip.getByRole('button', { name: /^Delete response 201/ }).click();
    await strip.getByRole('button', { name: /^Delete response 200/ }).click();
    await expect.poll(() => deletes, { timeout: 15_000 }).toBe(2);
    await expect(notSent()).toBeVisible();
    await expect(result()).toHaveCount(0);
  } finally {
    second.release();
    await settle(testApp.window);
    await stub.restore();
  }
});

test('(u) an environment change that is not a choice (the chosen one deleted) reloads the last call', async () => {
  const { window } = testApp;
  await addEnvironmentNamed('kept-env', `${capture.url}/k`);
  await addEnvironmentNamed('gone-env', `${capture.url}/g`);
  try {
    await chooseEnvironment(window, `kept-env — ${capture.url}/k`);
    await saveRequest('Env fallback', '/env-fallback');
    respond(200, 'kept body');
    await send(200);
    await chooseEnvironment(window, `gone-env — ${capture.url}/g`);
    await expect(notSent()).toBeVisible();

    await openEnvironments(window);
    const names = window
      .getByTestId('environments')
      .getByLabel(/^Environment name \d+$/);
    const values = await names.evaluateAll((inputs) =>
      inputs.map((input) => (input as HTMLInputElement).value),
    );
    await button(
      `Delete environment ${values.indexOf('gone-env') + 1}`,
    ).click();
    await closeEnvironments(window);
    await expect(environmentPill(window)).toHaveAttribute(
      'data-environment-label',
      'All environments',
    );
    await expect(result()).toContainText('kept body');
  } finally {
    await chooseEnvironment(window, 'All environments');
  }
});

// saved-last-response-fixes, third code review (F6): New and a template replace the form for a running send too (2);
// a deferred reload is for the request that asked for it (3); a full-URL send from another form does not stop the
// reload of the one on screen (1); Save as new loads the new request's last call (5).
test("(v) New during a saved request's Send does not take that Send's response or notice", async () => {
  const { window } = testApp;
  await saveRequest('New during', 'new-during');
  const hold = await holdBeforeServer(channels.send);
  try {
    respond(201, 'new during response');
    await button('Send').click();
    await expect(window.getByTestId('in-flight')).toBeVisible();
    await button('New').click();
    await expect(window.getByTestId('in-flight')).toHaveCount(0);
    await expect(window.getByTestId('other-send')).toContainText(
      'GET /new-during',
    );
    await hold.release();
    await expect(button('Send')).toBeVisible();
    await expect(window.getByText('new during response')).toHaveCount(0);
  } finally {
    await hold.restore();
  }
});

test("(w) a reload put off for one request's Send does not reset another request's picked response", async () => {
  const { window } = testApp;
  await saveRequest('Pick here', 'pick-here');
  respond(200, 'pick old');
  await send(200);
  respond(201, 'pick new');
  await send(201);
  await saveRequest('Put off', 'put-off');

  const hold = await holdBeforeServer(channels.send);
  try {
    await button('Send').click();
    // The database goes down and comes up while Put off's own Send runs: its reload waits for that Send.
    const down = await stubOperation(window, channels.dbStatus, () => ({
      status: 'down',
      configPath: '/cfg/config.json',
    }));
    await expect(window.getByTestId('system-notice')).toContainText(
      'Sending is paused',
    );
    await down.restore();
    await expect(window.getByTestId('db-status')).toContainText(
      `up (${testApp.database})`,
    );

    await open('Pick here');
    await expect(result()).toContainText('pick new');
    await result()
      .getByTestId('responses-strip')
      .getByRole('button', { name: /^200 / })
      .click();
    await expect(result()).toContainText('pick old');

    await hold.release();
    await expect(button('Send')).toBeVisible();
    await expect(result()).toContainText('pick old');
  } finally {
    await hold.restore();
  }
});

test("(x) a full-URL send from another form moving the select still reloads the opened request's last call", async () => {
  const { window } = testApp;
  await addEnvironmentNamed('det-env', `${capture.url}/det`);
  await addEnvironmentNamed('far-env', 'http://far.invalid/f');
  try {
    await chooseEnvironment(window, `det-env — ${capture.url}/det`);
    await saveRequest('Det shown', '/det-shown');
    respond(200, 'det shown body');
    await send(200);

    await chooseEnvironment(window, 'far-env — http://far.invalid/f');
    await saveRequest('Det sender', 'det/sender');
    const hold = await holdBeforeServer(channels.send);
    try {
      await button('Send').click();
      await open('Det shown');
      await expect(notSent()).toBeVisible();
      await hold.release();
      await expect(environmentPill(window)).toHaveAttribute(
        'data-environment-label',
        `det-env — ${capture.url}/det`,
      );
      await expect(result()).toContainText('det shown body');
    } finally {
      await hold.restore();
    }
  } finally {
    await chooseEnvironment(window, 'All environments');
  }
});

test('(y) Save as new shows "Not sent yet" for the new request', async () => {
  const { window } = testApp;
  await openWithLoadedCall('Copy source', 'copy-source', 'copy source body');
  await window.getByLabel('Saved request name').fill('Copy source two');
  await button('Save as new').click();
  await expect(window.getByTestId('saved-request-link')).toHaveText(
    'Editing saved request: Copy source two',
  );
  await expect(notSent()).toBeVisible();
});

// saved-last-response-fixes, fourth code review (F7 item 1): a Replay started from the call view shows its response
// in the workspace while nothing replaced the form, whichever saved request the replayed call came from.
test("(z) a Replay of another saved request's call, started from the call view, shows its response", async () => {
  const { window } = testApp;
  await saveRequest('Replayed elsewhere', 'replayed-elsewhere');
  respond(200, 'elsewhere first');
  await send(200);
  await saveRequest('Form stays', 'form-stays');

  await showSidebarTab(window, 'History');
  await window
    .getByTestId('history')
    .getByRole('button', { name: /\/replayed-elsewhere/ })
    .first()
    .click();
  await expect(window.getByTestId('call-panel')).toBeVisible();
  const hold = await holdBeforeServer(channels.replay);
  try {
    respond(203, 'elsewhere replayed');
    await button('Resend exactly').click();
    await expect(window.getByTestId('other-send')).toHaveCount(0);
    await hold.release();
    await expect(result()).toContainText('elsewhere replayed');
  } finally {
    await hold.restore();
  }
});

// saved-last-response-fixes, fifth code review (F8 item 3): the database coming up while the form's own Send runs
// does not put off a reload that would replace that Send's response when it lands.
test("(aa) the database coming up during a saved request's own Send leaves that Send's response", async () => {
  const { window } = testApp;
  await saveRequest('Up during send', 'up-during-send');
  respond(200, 'up older');
  await send(200);

  const hold = await holdBeforeServer(channels.send);
  let lookup: { restore: () => Promise<void> } | null = null;
  try {
    respond(201, 'up newer');
    await button('Send').click();
    await expect(window.getByTestId('in-flight')).toBeVisible();
    const down = await stubOperation(window, channels.dbStatus, () => ({
      status: 'down',
      configPath: '/cfg/config.json',
    }));
    await expect(window.getByTestId('system-notice')).toContainText(
      'Sending is paused',
    );
    await down.restore();
    await expect(window.getByTestId('db-status')).toContainText(
      `up (${testApp.database})`,
    );
    // A reload after the Send would show this error in place of its response.
    lookup = await stubOperation(window, channels.getLatestCall, () => ({
      ok: false,
      message: 'reload after the send',
    }));
    await hold.release();
    await expect(result()).toContainText('up newer');
    await settle(window);
    await expect(window.getByTestId('latest-error')).toHaveCount(0);
    await expect(result()).toContainText('up newer');
  } finally {
    await hold.restore();
    await lookup?.restore();
  }
});
