// follow-redirects, phase 1: a send and a replay follow redirects on the wire, or not, and record each hop. Two capture
// servers stand for two origins; each hop is compared with what the server received (T1.3 for hops).
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from 'vitest';
import {
  type CaptureServer,
  startCaptureServer,
} from '../../test-support/capture-server';
import { type TestDb, openTestDb } from '../../test-support/test-db';
import { createCallStore } from './call-store';
import { replayCall, sendAndRecord } from './send';

let testDb: TestDb;
let a: CaptureServer;
let b: CaptureServer;

beforeAll(async () => {
  testDb = await openTestDb();
});
afterAll(async () => {
  await testDb?.drop();
});
beforeEach(async () => {
  a = await startCaptureServer();
  b = await startCaptureServer();
});
afterEach(async () => {
  await a.close();
  await b.close();
});

const pairs = (raw: string[]) =>
  raw.flatMap((v, i) =>
    i % 2 === 0 ? [[v, raw[i + 1] ?? ''] as [string, string]] : [],
  );
const names = (raw: string[]) => pairs(raw).map(([name]) => name.toLowerCase());
const text = (value: unknown) =>
  value instanceof Uint8Array ? Buffer.from(value).toString() : '';
const redirect = (location: string, status = 302) => ({
  status,
  headers: { location },
});
const ok = (body: string) => ({ status: 200, body: Buffer.from(body) });

const input = (method: string, path: string, body?: string) => ({
  method,
  url: `${a.url}${path}`,
  queryRows: [] as [string, string][],
  headerRows: [['Authorization', 'Bearer t']] as [string, string][],
  ...(body === undefined
    ? {}
    : { body: { type: 'text' as const, text: body } }),
});

describe('a send follows redirects and records the hops', () => {
  test('a chain across two origins: the first request exact, each hop as received, the final response', async () => {
    a.respondBy(({ url }) =>
      url === '/start' ? redirect('/two') : redirect(`${b.url}/three`),
    );
    b.respondWith(ok('done'));
    const store = createCallStore(testDb.db);
    const call = await sendAndRecord(store, input('GET', '/start'));

    expect(call.send.request.url).toBe(`${a.url}/start`);
    expect(pairs(a.requests[0]?.rawHeaders ?? [])).toEqual(
      call.send.request.headers,
    );
    const { completion } = call;
    expect('response' in completion && completion.response.status).toBe(200);
    expect('response' in completion && text(completion.response.body)).toBe(
      'done',
    );
    expect(
      completion.redirects?.map((h) => [h.status, h.method, h.url]),
    ).toEqual([
      [302, 'GET', `${a.url}/two`],
      [302, 'GET', `${b.url}/three`],
    ]);
    // Each hop's recorded headers are what that server received.
    expect(completion.redirects?.[0]?.headers).toEqual(
      pairs(a.requests[1]?.rawHeaders ?? []),
    );
    expect(completion.redirects?.[1]?.headers).toEqual(
      pairs(b.requests[0]?.rawHeaders ?? []),
    );
    // Authorization went to the first origin only.
    expect(names(a.requests[1]?.rawHeaders ?? [])).toContain('authorization');
    expect(names(b.requests[0]?.rawHeaders ?? [])).not.toContain(
      'authorization',
    );
    // The stored call reads back with its hops.
    const read = await store.getCall(call.send._id, new Set());
    expect(
      read && read.state !== 'unreadable' && read.completion?.redirects,
    ).toHaveLength(2);
  });

  test('with the switch off the 3xx is the response, nothing else is sent, and the send records the switch', async () => {
    a.respondWith(redirect('/elsewhere'));
    const store = createCallStore(testDb.db);
    const call = await sendAndRecord(store, input('GET', '/start'), {
      followRedirects: false,
    });
    expect(a.requests).toHaveLength(1);
    expect(call.send.followRedirects).toBe(false);
    const { completion } = call;
    expect('response' in completion && completion.response.status).toBe(302);
    expect(completion.redirects).toBeUndefined();
  });

  test('10 hops are followed; the 11th redirect is recorded as the response', async () => {
    a.respondBy(({ url }) => redirect(`${url}x`));
    const store = createCallStore(testDb.db);
    const call = await sendAndRecord(store, input('GET', '/loop'));
    expect(a.requests).toHaveLength(11);
    expect(call.completion.redirects).toHaveLength(10);
    const { completion } = call;
    expect('response' in completion && completion.response.status).toBe(302);
  });

  test('303 after POST is followed as GET without the body; 307 sends the body again', async () => {
    a.respondBy(({ url }) =>
      url === '/see-other'
        ? redirect('/got', 303)
        : url === '/temporary'
          ? redirect('/kept', 307)
          : ok('ok'),
    );
    const store = createCallStore(testDb.db);
    const seeOther = await sendAndRecord(
      store,
      input('POST', '/see-other', '{"a":1}'),
    );
    expect(a.requests[1]?.method).toBe('GET');
    expect(a.requests[1]?.body.length).toBe(0);
    expect(names(a.requests[1]?.rawHeaders ?? [])).not.toContain(
      'content-length',
    );
    expect(seeOther.completion.redirects?.[0]?.sentBody).toBe(false);

    const temporary = await sendAndRecord(
      store,
      input('POST', '/temporary', '{"b":2}'),
    );
    expect(a.requests[3]?.method).toBe('POST');
    expect(a.requests[3]?.body.toString()).toBe('{"b":2}');
    expect(temporary.completion.redirects?.[0]?.sentBody).toBe(true);
  });

  test('a hop that fails is recorded as the error, with the hops before it', async () => {
    const closed = await startCaptureServer();
    const gone = closed.url;
    await closed.close();
    a.respondWith(redirect(`${gone}/nowhere`));
    const store = createCallStore(testDb.db);
    const call = await sendAndRecord(store, input('GET', '/start'));
    const { completion } = call;
    expect('error' in completion && completion.error.code).toBe('network');
    expect(completion.redirects?.map((h) => h.url)).toEqual([
      `${gone}/nowhere`,
    ]);
  });
});

describe('a replay follows again, as the call recorded', () => {
  test('a followed call is replayed from its first request and follows again', async () => {
    a.respondBy(({ url }) => (url === '/start' ? redirect('/end') : ok('end')));
    const store = createCallStore(testDb.db);
    const original = await sendAndRecord(store, input('GET', '/start'));
    const replay = await replayCall(store, original.send._id);
    expect(replay.send.request.url).toBe(`${a.url}/start`);
    expect(replay.completion.redirects).toHaveLength(1);
    expect(a.requests.map((r) => r.url)).toEqual([
      '/start',
      '/end',
      '/start',
      '/end',
    ]);
  });

  test('a call recorded with the switch off is replayed without following', async () => {
    a.respondWith(redirect('/end'));
    const store = createCallStore(testDb.db);
    const original = await sendAndRecord(store, input('GET', '/start'), {
      followRedirects: false,
    });
    const replay = await replayCall(store, original.send._id);
    expect(replay.send.followRedirects).toBe(false);
    expect(a.requests.map((r) => r.url)).toEqual(['/start', '/start']);
  });
});
