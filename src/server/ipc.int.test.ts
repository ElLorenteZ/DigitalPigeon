// The operations against a real MongoDB, registered through a stand-in `handle`, without the HTTP layer
// (src/server/http.int.test.ts covers that).
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  expect,
  test,
} from 'vitest';
import {
  type CaptureServer,
  startCaptureServer,
} from '../../test-support/capture-server';
import { type TestDb, openTestDb } from '../../test-support/test-db';
import { channels } from '../shared/ipc-contract';
import { type Registrar, registerIpc } from './ipc';

type Handler = (event: unknown, input?: unknown) => unknown;

let testDb: TestDb;
let capture: CaptureServer;
const handlers = new Map<string, Handler>();

const call = (channel: string, input?: unknown) => {
  const handler = handlers.get(channel);
  if (!handler) throw new Error(`no handler for ${channel}`);
  return handler(null, input) as Promise<never>;
};

beforeAll(async () => {
  testDb = await openTestDb();
  registerIpc({
    ipcMain: {
      handle: (channel: string, handler: Handler) =>
        handlers.set(channel, handler),
    } as Registrar,
    db: () => testDb.db,
    dbStatus: () => ({ status: 'up', configPath: '' }),
  });
});

afterAll(async () => {
  await testDb?.drop();
});

beforeEach(async () => {
  capture = await startCaptureServer();
});

afterEach(async () => {
  await capture.close();
});

const sendInput = (clientRequestId: string, text: string) => ({
  clientRequestId,
  method: 'POST',
  url: `${capture.url}/`,
  queryRows: [],
  headerRows: [],
  body: { type: 'text', text },
});

test('a request body read back from MongoDB leaves main as plain bytes, as the response body does (code review, 8)', async () => {
  capture.respondWith({ status: 200, body: Buffer.from('response') });
  const sent = await call(channels.send, sendInput('plain-bytes', 'request'));
  const { send } = sent as unknown as { send: { _id: string } };

  const opened = (await call(channels.getCall, send._id)) as unknown as {
    call: {
      send: { request: { body: Uint8Array } };
      completion: { response: { body: Uint8Array } };
    };
  };

  expect(Buffer.isBuffer(opened.call.completion.response.body)).toBe(false);
  expect(Buffer.isBuffer(opened.call.send.request.body)).toBe(false);
  expect(Buffer.from(opened.call.send.request.body).toString()).toBe('request');
});

test('a cancel during a large request body says nothing was sent, not an unexpected error (code review, 4)', async () => {
  const sending = call(
    channels.send,
    sendInput('cancel-large', 'a'.repeat(5 * 1024 * 1024)),
  );
  call(channels.cancel, 'cancel-large');

  expect(await sending).toMatchObject({
    ok: false,
    error: { kind: 'cancelled' },
  });
  expect(capture.requests).toHaveLength(0);
});

// Plan phase 6: the parts of a stored multipart body are listed in main, a page at a time.
test('describeBody lists the parts of a stored 17 MiB multipart body', async () => {
  const file = new Uint8Array(17 * 1024 * 1024).fill(0x5a);
  const sent = (await call(channels.send, {
    ...sendInput('describe-large', ''),
    body: {
      type: 'multipart',
      parts: [
        { kind: 'field', name: 'note', value: 'zażółć' },
        {
          kind: 'file',
          name: 'upload',
          filename: 'big.bin',
          contentType: 'application/octet-stream',
          bytes: file,
        },
        { kind: 'field', name: 'after', value: 'x' },
      ],
    },
  })) as unknown as {
    ok: boolean;
    send: {
      request: {
        headers: [string, string][];
        body: { fileId: string; length: number };
      };
    };
  };
  expect(sent.ok).toBe(true);
  const { fileId } = sent.send.request.body;
  const boundary = /boundary=(.+)$/.exec(
    sent.send.request.headers.at(-2)?.[1] ?? '',
  )?.[1];

  const described = await call(channels.describeBody, { fileId, boundary });

  expect(described).toEqual({
    ok: true,
    parts: [
      expect.objectContaining({
        name: 'note',
        length: Buffer.byteLength('zażółć'),
      }),
      expect.objectContaining({
        name: 'upload',
        filename: 'big.bin',
        contentType: 'application/octet-stream',
        length: file.length,
      }),
      expect.objectContaining({ name: 'after', length: 1 }),
    ],
  });
});

test('describeBody reports a missing file, and a body that is not multipart, as messages', async () => {
  expect(
    await call(channels.describeBody, {
      fileId: 'no-such-file',
      boundary: 'B',
    }),
  ).toEqual({ ok: false, message: expect.stringContaining('no-such-file') });

  const sent = (await call(
    channels.send,
    sendInput('describe-text', 'a'.repeat(2 * 1024 * 1024)),
  )) as unknown as { send: { request: { body: { fileId: string } } } };
  expect(
    await call(channels.describeBody, {
      fileId: sent.send.request.body.fileId,
      boundary: 'B',
    }),
  ).toEqual({ ok: false, message: expect.stringContaining('boundary') });
});

test('describeBody refuses input that is not a file id and a boundary', async () => {
  expect(await call(channels.describeBody, { fileId: '' })).toMatchObject({
    ok: false,
  });
});

// Review R2: a send names the saved request its form came from; main records the link only while it still exists.
test('a send records its saved request while it exists, and is sent without the link once it is deleted', async () => {
  const saved = (await call(channels.saveSavedRequest, {
    name: 'R2',
    request: {
      method: 'GET',
      url: `${capture.url}/r2`,
      queryRows: [],
      headerRows: [],
    },
  })) as unknown as { ok: true; id: string };
  expect(saved.ok).toBe(true);

  const first = (await call(channels.send, {
    clientRequestId: 'r2-linked',
    method: 'GET',
    url: `${capture.url}/r2`,
    queryRows: [],
    headerRows: [],
    savedRequestId: saved.id,
  })) as unknown as { ok: true; send: { savedRequestId?: string } };
  expect(first.send.savedRequestId).toBe(saved.id);

  await call(channels.deleteSavedRequest, saved.id);
  const second = (await call(channels.send, {
    clientRequestId: 'r2-deleted',
    method: 'GET',
    url: `${capture.url}/r2`,
    queryRows: [],
    headerRows: [],
    savedRequestId: saved.id,
  })) as unknown as { ok: boolean; send: object };
  expect(second.ok).toBe(true);
  expect(second.send).not.toHaveProperty('savedRequestId');
  expect(capture.requests).toHaveLength(2);
});

// Second code review, #3: the lookups made before a send is recorded report a driver failure as the database being
// unavailable, as the send path does (T1.6), not as an unexpected error.
test('a driver failure while loading the environment for a send reports the database unavailable', async () => {
  const { MongoError } = await import('mongodb');
  const failing = {
    collection: () => ({
      findOne: async () => {
        throw new MongoError('connection lost');
      },
    }),
  } as unknown as import('mongodb').Db;
  const local = new Map<string, Handler>();
  registerIpc({
    ipcMain: {
      handle: (channel: string, handler: Handler) =>
        local.set(channel, handler),
    } as Registrar,
    db: () => failing,
    dbStatus: () => ({ status: 'up', configPath: '' }),
  });
  const result = await local.get(channels.send)?.(null, {
    clientRequestId: 'db-lost',
    method: 'GET',
    url: '/orders',
    queryRows: [],
    headerRows: [],
    environmentId: 'env-1',
  });
  expect(result).toMatchObject({
    ok: false,
    error: { kind: 'database-unavailable' },
  });
  expect(capture.requests).toHaveLength(0);
});

// history-grouping, phase 4: listRequestGroups answers like listCalls when the database is down or a query fails,
// and refuses input that is not { splitByAuth: boolean }.
test('request groups: empty while the database is down, a message when the query fails, a refusal for bad input', async () => {
  const register = (
    db: () => import('mongodb').Db | undefined,
    status: 'up' | 'down',
  ) => {
    const local = new Map<string, Handler>();
    registerIpc({
      ipcMain: {
        handle: (channel: string, handler: Handler) =>
          local.set(channel, handler),
      } as Registrar,
      db,
      dbStatus: () => ({ status, configPath: '' }),
    });
    return (input: unknown) =>
      local.get(channels.listRequestGroups)?.(null, input);
  };

  const down = register(() => undefined, 'down');
  expect(await down({ splitByAuth: false })).toEqual({ ok: true, groups: [] });

  const { MongoError } = await import('mongodb');
  const failing = {
    collection: () => ({
      find: () => {
        throw new MongoError('connection lost');
      },
    }),
  } as unknown as import('mongodb').Db;
  const lost = register(() => failing, 'up');
  expect(await lost({ splitByAuth: true })).toEqual({
    ok: false,
    message: expect.stringContaining('connection lost'),
  });

  expect(
    await call(channels.listRequestGroups, { splitByAuth: 'yes' }),
  ).toMatchObject({ ok: false });
  expect(
    await call(channels.listRequestGroups, { splitByAuth: false }),
  ).toMatchObject({ ok: true });
});

// environment-aware-history, phase 4: the environment is an id string, or absent for every call.
test('list operations refuse an environment that is not an id string', async () => {
  for (const [channel, input] of [
    [channels.listCalls, { environmentId: 5 }],
    [channels.listCalls, { environmentId: '' }],
    [channels.listResponses, { method: 'GET', path: '/', environmentId: 5 }],
    [channels.listRequestGroups, { splitByAuth: false, environmentId: null }],
  ] as const) {
    expect(await call(channel, input)).toMatchObject({ ok: false });
  }
  expect(await call(channels.listCalls, undefined)).toMatchObject({
    ok: true,
  });
  expect(
    await call(channels.listCalls, { environmentId: 'env-1' }),
  ).toMatchObject({ ok: true });
});

// saved-last-response, phase 1: the newest call sent from a saved request, with its bodies as plain bytes; a replay
// keeps the link, so it is the newest; refusals and the database being down answer as getCall does.
test('getLatestCall answers the newest call sent from a saved request, a replay included', async () => {
  capture.respondWith({ status: 200, body: Buffer.from('latest') });
  const saved = (await call(channels.saveSavedRequest, {
    name: 'Latest',
    request: {
      method: 'GET',
      url: `${capture.url}/latest`,
      queryRows: [],
      headerRows: [],
    },
  })) as unknown as { ok: true; id: string };
  expect(
    await call(channels.getLatestCall, { savedRequestId: saved.id }),
  ).toEqual({ ok: true, call: null });

  const sent = (await call(channels.send, {
    clientRequestId: 'latest-1',
    method: 'GET',
    url: `${capture.url}/latest`,
    queryRows: [],
    headerRows: [],
    savedRequestId: saved.id,
  })) as unknown as { ok: true; send: { _id: string } };
  const replayed = (await call(channels.replay, {
    clientRequestId: 'latest-2',
    sendId: sent.send._id,
  })) as unknown as { ok: true; send: { _id: string } };

  const latest = (await call(channels.getLatestCall, {
    savedRequestId: saved.id,
  })) as unknown as {
    ok: true;
    call: {
      state: string;
      send: { _id: string };
      completion: { response: { body: Uint8Array } };
    };
  };
  expect(latest.call.send._id).toBe(replayed.send._id);
  expect(latest.call.state).toBe('completed');
  expect(Buffer.isBuffer(latest.call.completion.response.body)).toBe(false);
  expect(Buffer.from(latest.call.completion.response.body).toString()).toBe(
    'latest',
  );
  expect(
    await call(channels.getLatestCall, {
      savedRequestId: saved.id,
      environmentId: 'no-such-environment',
    }),
  ).toEqual({ ok: true, call: null });
  // A call still in its undo window is passed over: the send before the replay is the newest then.
  const excluding = (await call(channels.getLatestCall, {
    savedRequestId: saved.id,
    excludeIds: [replayed.send._id],
  })) as unknown as { call: { send: { _id: string } } };
  expect(excluding.call.send._id).toBe(sent.send._id);
});

test('getLatestCall refuses input that is not a saved request id, and says when the database is not running', async () => {
  for (const input of [
    undefined,
    {},
    { savedRequestId: '' },
    { savedRequestId: 5 },
    { savedRequestId: 'a', environmentId: '' },
    { savedRequestId: 'a', extra: true },
    { savedRequestId: 'a', excludeIds: 'x' },
    { savedRequestId: 'a', excludeIds: [''] },
    { savedRequestId: 'a', excludeIds: Array.from({ length: 501 }, () => 'x') },
  ]) {
    expect(await call(channels.getLatestCall, input)).toMatchObject({
      ok: false,
    });
  }
  const local = new Map<string, Handler>();
  registerIpc({
    ipcMain: {
      handle: (channel: string, handler: Handler) =>
        local.set(channel, handler),
    } as Registrar,
    db: () => undefined,
    dbStatus: () => ({ status: 'down', configPath: '' }),
  });
  expect(
    await local.get(channels.getLatestCall)?.(null, { savedRequestId: 'a' }),
  ).toEqual({ ok: false, message: 'Database not running' });
});

// saved-request-drafts, phase 1: a draft through the operations, returned beside the saved request; the open setting.
test('a saved request draft is kept, returned with the saved request, and removed; the open request is kept', async () => {
  const saved = (await call(channels.saveSavedRequest, {
    name: 'Drafted',
    request: { method: 'GET', url: '/drafted', queryRows: [], headerRows: [] },
  })) as unknown as { ok: true; id: string };
  const opened = async () =>
    (
      (await call(channels.getSavedRequest, saved.id)) as unknown as {
        savedRequest: { name: string; draft: unknown };
      }
    ).savedRequest;
  expect((await opened()).draft).toBeNull();

  const draft = {
    name: 'Drafted, edited',
    request: {
      method: 'POST',
      url: '/drafted?x=1',
      queryRows: [],
      headerRows: [['X-A', '1']],
      body: { type: 'text', text: 'edited' },
    },
    folderId: null,
  };
  expect(
    await call(channels.saveSavedRequestDraft, { id: saved.id, ...draft }),
  ).toEqual({ ok: true });
  expect(await opened()).toMatchObject({ name: 'Drafted', draft });

  expect(await call(channels.deleteSavedRequestDraft, saved.id)).toEqual({
    ok: true,
  });
  expect((await opened()).draft).toBeNull();

  expect(
    await call(channels.saveSavedRequestDraft, { id: 'no-such', ...draft }),
  ).toEqual({ ok: false, message: 'That saved request no longer exists' });
  for (const bad of [
    undefined,
    { id: saved.id },
    { id: '', ...draft },
    { id: saved.id, ...draft, extra: 1 },
  ]) {
    expect(await call(channels.saveSavedRequestDraft, bad)).toMatchObject({
      ok: false,
    });
  }

  expect(await call(channels.setOpenSavedRequest, saved.id)).toEqual({
    ok: true,
  });
  expect(await call(channels.getOpenSavedRequest)).toEqual({
    ok: true,
    id: saved.id,
  });
  expect(await call(channels.setOpenSavedRequest, null)).toEqual({ ok: true });
  expect(await call(channels.getOpenSavedRequest)).toEqual({
    ok: true,
    id: null,
  });
  expect(await call(channels.setOpenSavedRequest, '')).toMatchObject({
    ok: false,
  });
});

// saved-request-drafts, code review: a draft that cannot be read does not stop its saved request from opening.
test('a saved request opens without its draft when the draft cannot be read', async () => {
  const saved = (await call(channels.saveSavedRequest, {
    name: 'Broken draft',
    request: { method: 'GET', url: '/broken', queryRows: [], headerRows: [] },
  })) as unknown as { ok: true; id: string };
  await testDb.db
    .collection('savedRequestDrafts')
    .insertOne({ _id: saved.id as never, schemaVersion: 99 });
  expect(await call(channels.getSavedRequest, saved.id)).toMatchObject({
    ok: true,
    savedRequest: { name: 'Broken draft', draft: null },
  });
});

// follow-redirects, phase 2: the switch travels through the send operation and is kept by a saved request.
test('the send operation follows redirects unless the form switched them off; a saved request keeps the switch', async () => {
  capture.respondBy(({ url }) =>
    url === '/hop'
      ? { status: 302, headers: { location: '/landed' } }
      : { status: 200 },
  );
  const form = {
    method: 'GET',
    url: `${capture.url}/hop`,
    queryRows: [],
    headerRows: [],
  };
  const followed = (await call(channels.send, {
    clientRequestId: 'follow-on',
    ...form,
  })) as unknown as {
    send: { followRedirects?: boolean };
    completion: { response: { status: number }; redirects?: unknown[] };
  };
  expect(followed.completion.response.status).toBe(200);
  expect(followed.completion.redirects).toHaveLength(1);
  expect(followed.send).not.toHaveProperty('followRedirects');

  const kept = (await call(channels.send, {
    clientRequestId: 'follow-off',
    ...form,
    followRedirects: false,
  })) as unknown as {
    send: { followRedirects?: boolean };
    completion: { response: { status: number } };
  };
  expect(kept.completion.response.status).toBe(302);
  expect(kept.send.followRedirects).toBe(false);

  const saved = (await call(channels.saveSavedRequest, {
    name: 'No follow',
    request: { ...form, followRedirects: false },
  })) as unknown as { id: string };
  expect(
    (
      (await call(channels.getSavedRequest, saved.id)) as unknown as {
        savedRequest: { request: { followRedirects?: boolean } };
      }
    ).savedRequest.request.followRedirects,
  ).toBe(false);
});
