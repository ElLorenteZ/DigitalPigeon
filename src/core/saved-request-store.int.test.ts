// Saved requests against a real MongoDB (plan.md, phase 3): every body type reads back as saved, content over the
// inline limit goes to the `bodies` bucket, and no saved-request operation touches a call document (T1.1).
import { createHash, randomBytes } from 'node:crypto';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from 'vitest';
import { type TestDb, openTestDb } from '../../test-support/test-db';
import { createCallStore } from './call-store';
import {
  InvalidSavedRequestError,
  createSavedRequestStore,
} from './saved-request-store';
import type { BodyInput, WireInput } from './wire';

let testDb: TestDb;

beforeAll(async () => {
  testDb = await openTestDb();
});

afterAll(async () => {
  await testDb?.drop();
});

beforeEach(async () => {
  await testDb.db.collection('savedRequests').deleteMany({});
  await testDb.db.collection('savedRequestFolders').deleteMany({});
  await testDb.db.collection('savedRequestDrafts').deleteMany({});
  await testDb.db.collection('settings').deleteMany({});
});

const store = () => createSavedRequestStore(testDb.db);
const MIB = 1024 * 1024;

const form = (body?: BodyInput): WireInput => ({
  method: 'POST',
  url: '/orders?x=1',
  queryRows: [['q', 'two words']],
  headerRows: [
    ['Authorization', 'Bearer t'],
    ['X-D', '1'],
    ['X-D', '2'],
  ],
  ...(body ? { body } : {}),
});

const file = (name: string, bytes: Uint8Array<ArrayBuffer>) => ({
  kind: 'file' as const,
  name,
  filename: `${name}.bin`,
  contentType: 'application/octet-stream',
  bytes,
});

// Large values are compared by length and SHA-256: a failing toEqual prints the whole value, and at 17 MiB that
// exhausts the worker's heap instead of failing (archive/multipart-with-file-copies/record.md §4).
const digest = (bytes: Uint8Array | string) => ({
  length: typeof bytes === 'string' ? bytes.length : bytes.length,
  sha256: createHash('sha256').update(bytes).digest('hex'),
});

const rawDoc = (id: string) =>
  testDb.db.collection('savedRequests').findOne({ _id: id as never });

describe('a saved request reads back as it was saved', () => {
  test.each<[string, BodyInput | undefined]>([
    ['no body', undefined],
    ['the None type', { type: 'none' }],
    ['JSON', { type: 'json', text: '{"a":"zażółć"}' }],
    ['XML', { type: 'xml', text: '<a>ż</a>' }],
    [
      'text with a byte order mark and CRLF',
      { type: 'text', text: '\uFEFFline 1\r\nline 2' },
    ],
    [
      'form rows',
      {
        type: 'form',
        rows: [
          ['a b', 'ż&='],
          ['a b', 'dup'],
        ],
      },
    ],
    [
      'multipart with a field, a small file and a boundary carried from Edit',
      {
        type: 'multipart',
        boundary: '----dpcarried',
        parts: [
          { kind: 'field', name: 'note', value: 'zażółć' },
          file('small', new Uint8Array([0, 13, 10, 255])),
        ],
      },
    ],
  ])('%s', async (_label, body) => {
    const saved = await store().create({
      name: 'Get order',
      request: form(body),
    });
    expect(await store().get(saved.id)).toEqual({
      id: saved.id,
      name: 'Get order',
      request: form(body),
      folderId: null,
    });
  });

  test('a 17 MiB text body is stored as a file, and the document stays small', async () => {
    const text = 'a'.repeat(17 * MIB);
    const saved = await store().create({
      name: 'big text',
      request: form({ type: 'text', text }),
    });
    const raw = await rawDoc(saved.id);
    expect(JSON.stringify(raw).length).toBeLessThan(64 * 1024);
    const read = (await store().get(saved.id))?.request.body;
    expect(read?.type).toBe('text');
    expect(digest(read && 'text' in read ? read.text : '')).toEqual(
      digest(text),
    );
  });

  test('a 17 MiB file part is stored as a file, and reads back byte for byte', async () => {
    const bytes = new Uint8Array(randomBytes(17 * MIB));
    const saved = await store().create({
      name: 'big file',
      request: form({ type: 'multipart', parts: [file('big', bytes)] }),
    });
    const raw = await rawDoc(saved.id);
    expect(JSON.stringify(raw).length).toBeLessThan(64 * 1024);
    const read = (await store().get(saved.id))?.request.body;
    const part = read?.type === 'multipart' ? read.parts[0] : undefined;
    expect(part?.kind === 'file' && part.filename).toBe('big.bin');
    expect(
      digest(part?.kind === 'file' ? part.bytes : new Uint8Array()),
    ).toEqual(digest(bytes));
    expect(part?.kind === 'file' && part.bytes.constructor.name).toBe(
      'Uint8Array',
    );
  });

  test('inline content is capped at 1 MiB in total: the second of two 600 KiB files goes to a file', async () => {
    const first = new Uint8Array(600 * 1024).fill(1);
    const second = new Uint8Array(600 * 1024).fill(2);
    const saved = await store().create({
      name: 'two files',
      request: form({
        type: 'multipart',
        parts: [file('first', first), file('second', second)],
      }),
    });
    const raw = (await rawDoc(saved.id)) as unknown as {
      request: { body: { parts: { bytes: unknown }[] } };
    };
    const [a, b] = raw.request.body.parts;
    expect(a?.bytes).not.toHaveProperty('fileId');
    expect(b?.bytes).toHaveProperty('fileId');
    expect((await store().get(saved.id))?.request.body).toEqual({
      type: 'multipart',
      parts: [file('first', first), file('second', second)],
    });
  });
});

describe('the list', () => {
  test('by name, with each entry’s method and URL; names may repeat (plan revision 2, W2)', async () => {
    const b = await store().create({ name: 'b', request: form() });
    const a2 = await store().create({
      name: 'a',
      request: { ...form(), method: 'GET', url: 'https://x.test/2' },
    });
    const a1 = await store().create({
      name: 'a',
      request: { ...form(), method: 'GET', url: 'https://x.test/1' },
    });
    expect(await store().list()).toEqual([
      {
        id: a1.id,
        name: 'a',
        method: 'GET',
        url: 'https://x.test/1',
        folderId: null,
      },
      {
        id: a2.id,
        name: 'a',
        method: 'GET',
        url: 'https://x.test/2',
        folderId: null,
      },
      {
        id: b.id,
        name: 'b',
        method: 'POST',
        url: '/orders?x=1',
        folderId: null,
      },
    ]);
  });

  test('a blank name is refused, and nothing is stored', async () => {
    await expect(
      store().create({ name: '  ', request: form() }),
    ).rejects.toThrow(InvalidSavedRequestError);
    expect(await store().list()).toEqual([]);
  });
});

describe('saving over and deleting', () => {
  test('update replaces the name and the request', async () => {
    const saved = await store().create({ name: 'old', request: form() });
    const changed = { ...form({ type: 'json', text: '{}' }), method: 'PUT' };
    expect(
      await store().update(saved.id, { name: 'new', request: changed }),
    ).toEqual({
      id: saved.id,
      name: 'new',
    });
    expect(await store().get(saved.id)).toEqual({
      id: saved.id,
      name: 'new',
      request: changed,
      folderId: null,
    });
  });

  test('an unknown id updates nothing, and deleting it reports false', async () => {
    expect(
      await store().update('no-such-id', { name: 'x', request: form() }),
    ).toBeNull();
    expect(await store().delete('no-such-id')).toBe(false);
  });

  test('delete removes it from get and from the list', async () => {
    const saved = await store().create({ name: 'gone', request: form() });
    expect(await store().delete(saved.id)).toBe(true);
    expect(await store().get(saved.id)).toBeNull();
    expect(await store().list()).toEqual([]);
  });
});

// ADR 0004: one level of folders; a saved request is in at most one folder, or none (saved-request-folders, phase 1).
describe('folders', () => {
  const folderOf = async (id: string) =>
    (await store().list()).find((s) => s.id === id)?.folderId;

  test('a folder is created with a trimmed name and listed by name', async () => {
    const b = await store().createFolder('  billing ');
    const a = await store().createFolder('accounts');
    expect(await store().listFolders()).toEqual([
      { id: a.id, name: 'accounts' },
      { id: b.id, name: 'billing' },
    ]);
  });

  test('a blank folder name is refused', async () => {
    await expect(store().createFolder('   ')).rejects.toThrow(
      InvalidSavedRequestError,
    );
    expect(await store().listFolders()).toEqual([]);
  });

  test('a folder name already in use, ignoring case, is refused', async () => {
    await store().createFolder('Orders');
    await expect(store().createFolder(' orders ')).rejects.toThrow(
      InvalidSavedRequestError,
    );
    expect(await store().listFolders()).toHaveLength(1);
  });

  test('a request created in a folder is listed in it', async () => {
    const f = await store().createFolder('orders');
    const saved = await store().create({
      name: 'one',
      request: form(),
      folderId: f.id,
    });
    expect(await folderOf(saved.id)).toBe(f.id);
  });

  test('update moves a request to another folder, and null takes it out of any folder', async () => {
    const a = await store().createFolder('a');
    const b = await store().createFolder('b');
    const saved = await store().create({
      name: 'one',
      request: form(),
      folderId: a.id,
    });
    await store().update(saved.id, {
      name: 'one',
      request: form(),
      folderId: b.id,
    });
    expect(await folderOf(saved.id)).toBe(b.id);
    await store().update(saved.id, {
      name: 'one',
      request: form(),
      folderId: null,
    });
    expect(await folderOf(saved.id)).toBeNull();
  });

  test('update without a folderId keeps the folder', async () => {
    const f = await store().createFolder('orders');
    const saved = await store().create({
      name: 'one',
      request: form(),
      folderId: f.id,
    });
    await store().update(saved.id, { name: 'renamed', request: form() });
    expect(await folderOf(saved.id)).toBe(f.id);
  });

  test('an unknown folder is refused on create and on update, and nothing changes', async () => {
    await expect(
      store().create({ name: 'x', request: form(), folderId: 'no-such' }),
    ).rejects.toThrow(InvalidSavedRequestError);
    expect(await store().list()).toEqual([]);
    const f = await store().createFolder('orders');
    const saved = await store().create({
      name: 'one',
      request: form(),
      folderId: f.id,
    });
    await expect(
      store().update(saved.id, {
        name: 'changed',
        request: form(),
        folderId: 'no-such',
      }),
    ).rejects.toThrow(InvalidSavedRequestError);
    expect((await store().get(saved.id))?.name).toBe('one');
    expect(await folderOf(saved.id)).toBe(f.id);
  });

  test('a request whose folder no longer exists is listed in no folder', async () => {
    const f = await store().createFolder('orders');
    const saved = await store().create({
      name: 'one',
      request: form(),
      folderId: f.id,
    });
    await testDb.db
      .collection('savedRequestFolders')
      .deleteOne({ _id: f.id as never });
    expect(await folderOf(saved.id)).toBeNull();
  });

  test('T2.2 — a stored v1 document without folderId still opens, in no folder', async () => {
    await testDb.db.collection('savedRequests').insertOne({
      _id: 'old' as never,
      schemaVersion: 1,
      name: 'from before folders',
      request: { method: 'GET', url: '/x', queryRows: [], headerRows: [] },
      updatedAt: new Date(),
    });
    expect((await store().get('old'))?.name).toBe('from before folders');
    expect(await folderOf('old')).toBeNull();
  });
});

// T1.1 — saved requests are mutable; calls are not. No saved-request operation may write a call document.
test('T1.1 — creating, saving over and deleting saved requests leaves every call document unchanged', async () => {
  const calls = createCallStore(testDb.db);
  await calls.insertSend({
    _id: 't11-send',
    schemaVersion: 1,
    sentAt: new Date('2026-11-01T00:00:00Z'),
    savedRequestId: 'will-be-the-same',
    request: {
      method: 'GET',
      url: 'https://a.test/x',
      headers: [['host', 'a.test']],
      body: null,
    },
  });
  await calls.insertCompletion({
    _id: 't11-completion',
    schemaVersion: 1,
    sendId: 't11-send',
    completedAt: new Date('2026-11-01T00:00:01Z'),
    durationMs: 5,
    response: { status: 200, headers: [], body: new Uint8Array([1]) },
  });
  const snapshot = async () => ({
    sends: await testDb.db
      .collection('sends')
      .find()
      .sort({ _id: 1 })
      .toArray(),
    completions: await testDb.db
      .collection('completions')
      .find()
      .sort({ _id: 1 })
      .toArray(),
  });
  const before = await snapshot();

  const saved = await store().create({ name: 'x', request: form() });
  await store().update(saved.id, {
    name: 'y',
    request: form({
      type: 'multipart',
      parts: [file('f', new Uint8Array(2 * MIB))],
    }),
  });
  await store().delete(saved.id);

  expect(await snapshot()).toEqual(before);
});

// saved-request-folders, phase 2: rename, and delete together with the folder's saved requests (author: "Delete them
// too"). Deleting is irreversible, so the boundary is tested on both sides: what is in the folder goes, nothing else.
describe('renaming and deleting folders', () => {
  test('rename trims the name and keeps the folder’s requests in it', async () => {
    const f = await store().createFolder('orders');
    const saved = await store().create({
      name: 'one',
      request: form(),
      folderId: f.id,
    });
    expect(await store().renameFolder(f.id, '  Orders v2 ')).toBe(true);
    expect(await store().listFolders()).toEqual([
      { id: f.id, name: 'Orders v2' },
    ]);
    expect(
      (await store().list()).find((s) => s.id === saved.id)?.folderId,
    ).toBe(f.id);
  });

  test('rename to a blank name or to another folder’s name, ignoring case, is refused', async () => {
    const a = await store().createFolder('a');
    await store().createFolder('B');
    await expect(store().renameFolder(a.id, ' ')).rejects.toThrow(
      InvalidSavedRequestError,
    );
    await expect(store().renameFolder(a.id, 'b')).rejects.toThrow(
      InvalidSavedRequestError,
    );
    expect((await store().listFolders()).map((f) => f.name)).toEqual([
      'a',
      'B',
    ]);
  });

  test('renaming a folder to its own name in another case is allowed', async () => {
    const a = await store().createFolder('orders');
    await expect(store().renameFolder(a.id, 'Orders')).resolves.toBe(true);
    expect((await store().listFolders())[0]?.name).toBe('Orders');
  });

  test('renaming an unknown folder reports false', async () => {
    expect(await store().renameFolder('no-such', 'x')).toBe(false);
  });

  test('delete removes the folder and exactly its saved requests; requests in another folder or in none remain', async () => {
    const gone = await store().createFolder('gone');
    const kept = await store().createFolder('kept');
    const g1 = await store().create({
      name: 'g1',
      request: form(),
      folderId: gone.id,
    });
    const g2 = await store().create({
      name: 'g2',
      request: form(),
      folderId: gone.id,
    });
    const k = await store().create({
      name: 'k',
      request: form(),
      folderId: kept.id,
    });
    const loose = await store().create({ name: 'loose', request: form() });

    expect(await store().deleteFolder(gone.id)).toEqual({
      deleted: true,
      savedRequests: 2,
    });
    expect(await store().listFolders()).toEqual([
      { id: kept.id, name: 'kept' },
    ]);
    expect((await store().list()).map((s) => s.id).sort()).toEqual(
      [k.id, loose.id].sort(),
    );
    expect(await store().get(g1.id)).toBeNull();
    expect(await store().get(g2.id)).toBeNull();
  });

  test('deleting an empty folder removes only the folder', async () => {
    const empty = await store().createFolder('empty');
    const loose = await store().create({ name: 'loose', request: form() });
    expect(await store().deleteFolder(empty.id)).toEqual({
      deleted: true,
      savedRequests: 0,
    });
    expect((await store().list()).map((s) => s.id)).toEqual([loose.id]);
  });

  test('deleting an unknown folder deletes nothing and reports false', async () => {
    const loose = await store().create({ name: 'loose', request: form() });
    expect(await store().deleteFolder('no-such')).toEqual({
      deleted: false,
      savedRequests: 0,
    });
    expect((await store().list()).map((s) => s.id)).toEqual([loose.id]);
  });

  test('deleting a folder leaves every call document unchanged, including calls sent from its requests', async () => {
    const f = await store().createFolder('with calls');
    const saved = await store().create({
      name: 'sent',
      request: form(),
      folderId: f.id,
    });
    const calls = createCallStore(testDb.db);
    await calls.insertSend({
      _id: 'folder-delete-send',
      schemaVersion: 1,
      sentAt: new Date('2026-11-01T00:00:00Z'),
      savedRequestId: saved.id,
      request: {
        method: 'GET',
        url: 'https://a.test/x',
        headers: [['host', 'a.test']],
        body: null,
      },
    });
    const snapshot = async () => ({
      sends: await testDb.db.collection('sends').find().toArray(),
      completions: await testDb.db.collection('completions').find().toArray(),
    });
    const before = await snapshot();
    await store().deleteFolder(f.id);
    expect(await snapshot()).toEqual(before);
  });
});

// saved-request-folders, review fixes CR1–CR7 (/code-review, 2026-11-30). Interleavings that a real run hits only by
// chance are produced with the store's test hooks.
describe('folders under concurrent changes', () => {
  test('CR1 — get returns the folder a request is in, and null when in none or when its folder is gone', async () => {
    const f = await store().createFolder('orders');
    const filed = await store().create({
      name: 'filed',
      request: form(),
      folderId: f.id,
    });
    const loose = await store().create({ name: 'loose', request: form() });
    expect((await store().get(filed.id))?.folderId).toBe(f.id);
    expect((await store().get(loose.id))?.folderId).toBeNull();
    await testDb.db
      .collection('savedRequestFolders')
      .deleteOne({ _id: f.id as never });
    expect((await store().get(filed.id))?.folderId).toBeNull();
  });

  test('CR2 — a listing names only folders it also returns, even when a folder goes between its reads', async () => {
    const f = await store().createFolder('vanishing');
    await store().create({ name: 'in it', request: form(), folderId: f.id });
    const hooked = createSavedRequestStore(testDb.db, {
      afterFolderRead: async () => {
        await testDb.db
          .collection('savedRequestFolders')
          .deleteOne({ _id: f.id as never });
      },
    });
    const { savedRequests, folders } = await hooked.listing();
    const known = new Set(folders.map((x) => x.id));
    expect(
      savedRequests.filter(
        (s) => s.folderId !== null && !known.has(s.folderId),
      ),
    ).toEqual([]);
  });

  test('CR3 — two creates of the same name at once store one folder', async () => {
    const results = await Promise.allSettled([
      store().createFolder('Auth'),
      store().createFolder('auth'),
      store().createFolder(' AUTH '),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    for (const r of results) {
      if (r.status === 'rejected') {
        expect(r.reason).toBeInstanceOf(InvalidSavedRequestError);
      }
    }
    expect(await store().listFolders()).toHaveLength(1);
  });

  test('CR3 — two renames to the same name at once leave the names unique', async () => {
    const a = await store().createFolder('a');
    const b = await store().createFolder('b');
    await Promise.allSettled([
      store().renameFolder(a.id, 'Same'),
      store().renameFolder(b.id, 'same'),
    ]);
    const names = (await store().listFolders()).map((x) =>
      x.name.toLowerCase(),
    );
    expect(new Set(names).size).toBe(names.length);
  });

  // Third code review, S1/S2 (author: "Simplify", 2026-12-01): a save that races a folder delete is not undone or
  // reported as failed. The request is kept and reads as in no folder, the rule for every request whose folder is gone.
  test('S1/S2 — a save filing into a folder deleted during the save succeeds, and the request reads as in no folder', async () => {
    const f = await store().createFolder('going');
    const g = await store().createFolder('going too');
    const existing = await store().create({
      name: 'existing',
      request: form(),
    });
    // Each save's folder is deleted after the save has checked it and before it writes.
    let target = f.id;
    const hooked = createSavedRequestStore(testDb.db, {
      afterFolderCheck: async () => {
        await store().deleteFolder(target);
      },
    });
    const created = await hooked.create({
      name: 'new',
      request: form(),
      folderId: f.id,
    });
    target = g.id;
    await expect(
      hooked.update(existing.id, {
        name: 'existing, edited',
        request: form(),
        folderId: g.id,
      }),
    ).resolves.toEqual({ id: existing.id, name: 'existing, edited' });
    const fresh = await store().get(created.id);
    expect(fresh?.name).toBe('new');
    expect(fresh?.folderId).toBeNull();
    const edited = await store().get(existing.id);
    expect(edited?.name).toBe('existing, edited');
    expect(edited?.folderId).toBeNull();
    const { savedRequests } = await store().listing();
    expect(
      savedRequests.filter((s) => s.id === created.id || s.id === existing.id),
    ).toEqual([
      expect.objectContaining({ id: existing.id, folderId: null }),
      expect.objectContaining({ id: created.id, folderId: null }),
    ]);
  });

  // A request filed into the folder between the delete's two steps was not in the count the confirmation showed: it
  // is kept, and reads as in no folder (second code review, 2; simplified after S1/S2).
  test('R2 — a request created or moved into a folder between its delete steps survives, in no folder', async () => {
    const f = await store().createFolder('mid-delete');
    const existing = await store().create({
      name: 'existing',
      request: form(),
    });
    let late = '';
    const hooked = createSavedRequestStore(testDb.db, {
      afterFolderRequestsDeleted: async () => {
        late = (
          await store().create({
            name: 'late',
            request: form(),
            folderId: f.id,
          })
        ).id;
        await store().update(existing.id, {
          name: 'existing',
          request: form(),
          folderId: f.id,
        });
      },
    });
    expect(await hooked.deleteFolder(f.id)).toEqual({
      deleted: true,
      savedRequests: 0,
    });
    for (const id of [late, existing.id]) {
      const after = await store().get(id);
      expect(after).not.toBeNull();
      expect(after?.folderId).toBeNull();
    }
    expect(
      (await store().listing()).savedRequests.map((s) => s.folderId),
    ).toEqual([null, null]);
  });

  // Second code review, 3: the index is created once per database, not once per store (the server builds a store
  // per operation).
  test('R3 — the folder-name index is created once across stores on the same database', async () => {
    const spy = vi.spyOn(
      testDb.db.collection('savedRequestFolders').constructor.prototype,
      'createIndex',
    );
    try {
      await createSavedRequestStore(testDb.db).createFolder('one');
      await createSavedRequestStore(testDb.db).createFolder('two');
      await createSavedRequestStore(testDb.db).renameFolder(
        (await store().listFolders())[0]!.id,
        'three',
      );
      expect(spy.mock.calls.length).toBeLessThanOrEqual(1);
    } finally {
      spy.mockRestore();
    }
  });

  // Third code review, S6, and fourth, T3: folders stored before the unique index existed may share a name ignoring
  // case. The index then cannot be built. A create says why and names Rename; a rename still works, checked against the
  // other names, so the clash is resolved without deleting a folder and its saved requests.
  test('T3 — when stored folders share a name ignoring case, create says to rename one, and a rename resolves it', async () => {
    const own = await openTestDb();
    try {
      await own.db.collection('savedRequestFolders').insertMany([
        {
          _id: 'one' as never,
          schemaVersion: 1,
          name: 'Auth',
          createdAt: new Date(),
        },
        {
          _id: 'two' as never,
          schemaVersion: 1,
          name: 'auth',
          createdAt: new Date(),
        },
      ]);
      const s = createSavedRequestStore(own.db);
      await expect(s.createFolder('other')).rejects.toThrow(
        new InvalidSavedRequestError(
          'Two folders have the same name, ignoring case. Rename one of them, then try again.',
        ),
      );
      await expect(s.renameFolder('one', 'AUTH')).rejects.toThrow(
        new InvalidSavedRequestError('A folder named "AUTH" already exists'),
      );
      await expect(s.renameFolder('one', 'Auth old')).resolves.toBe(true);
      await expect(s.createFolder('other')).resolves.toMatchObject({
        name: 'other',
      });
      expect((await s.listFolders()).map((f) => f.name)).toEqual([
        'auth',
        'Auth old',
        'other',
      ]);
      await expect(s.createFolder('AUTH OLD')).rejects.toThrow(
        InvalidSavedRequestError,
      );
    } finally {
      await own.drop();
    }
  });

  test('CR5 — renaming a folder that is gone reports false, even to a name in use', async () => {
    const gone = await store().createFolder('gone');
    await store().createFolder('taken');
    await store().deleteFolder(gone.id);
    await expect(store().renameFolder(gone.id, 'taken')).resolves.toBe(false);
  });

  test('CR6/CR7 — folderOfSavedRequests maps each filed request to its folder, and a gone folder to none', async () => {
    const a = await store().createFolder('a');
    const b = await store().createFolder('b');
    const inA = await store().create({
      name: 'x',
      request: form(),
      folderId: a.id,
    });
    const inB = await store().create({
      name: 'y',
      request: form(),
      folderId: b.id,
    });
    const loose = await store().create({ name: 'z', request: form() });
    await testDb.db
      .collection('savedRequestFolders')
      .deleteOne({ _id: b.id as never });
    const map = await store().folderOfSavedRequests();
    expect(map.get(inA.id)).toEqual({ id: a.id, name: 'a' });
    expect(map.get(inB.id) ?? null).toBeNull();
    expect(map.get(loose.id) ?? null).toBeNull();
  });
});

// saved-request-drafts, phase 1: one draft of unsaved edits per saved request, its body stored as a saved request's
// is; Save over the request, deleting it and deleting its folder remove the draft. The open saved request is a setting.
describe('drafts', () => {
  const draftOf = (name: string, body?: BodyInput) => ({
    name,
    request: { ...form(body), url: '/orders?draft=1' },
  });

  test('a draft is saved and read back, with its folder choice; a later save replaces it', async () => {
    const s = store();
    const folder = await s.createFolder('Drafted');
    const { id } = await s.create({ name: 'Original', request: form() });
    expect(await s.getDraft(id)).toBeNull();

    expect(
      await s.saveDraft(id, { ...draftOf(' Edited '), folderId: folder.id }),
    ).toBe(true);
    expect(await s.getDraft(id)).toEqual({
      ...draftOf(' Edited '),
      folderId: folder.id,
    });
    await s.saveDraft(id, draftOf('Edited again'));
    expect(await s.getDraft(id)).toEqual(draftOf('Edited again'));
    // The saved request itself is unchanged.
    expect((await s.get(id))?.name).toBe('Original');
  });

  test('a draft body over 1 MiB is stored as a file and reads back', async () => {
    const s = store();
    const { id } = await s.create({ name: 'Big', request: form() });
    const big = 'd'.repeat(MIB + 5);
    await s.saveDraft(id, draftOf('Big', { type: 'text', text: big }));
    const draft = await s.getDraft(id);
    const body = draft?.request.body;
    expect(digest(body?.type === 'text' ? body.text : '')).toEqual(digest(big));
  });

  test("a draft's stored body is removed when the draft is rewritten or deleted (second code review)", async () => {
    const s = store();
    const files = () => testDb.db.collection('bodies.files').countDocuments();
    const { id } = await s.create({ name: 'Big edits', request: form() });
    const before = await files();
    await s.saveDraft(
      id,
      draftOf('one', { type: 'text', text: 'a'.repeat(MIB + 1) }),
    );
    await s.saveDraft(
      id,
      draftOf('two', { type: 'text', text: 'b'.repeat(MIB + 1) }),
    );
    expect(await files()).toBe(before + 1);
    await s.deleteDraft(id);
    expect(await files()).toBe(before);
    await s.saveDraft(
      id,
      draftOf('three', { type: 'text', text: 'c'.repeat(MIB + 1) }),
    );
    await s.update(id, { name: 'Big edits', request: form() });
    expect(await files()).toBe(before);
  });

  test('a draft for an unknown saved request is refused, and nothing is stored', async () => {
    expect(await store().saveDraft('no-such', draftOf('X'))).toBe(false);
    expect(
      await testDb.db.collection('savedRequestDrafts').countDocuments(),
    ).toBe(0);
  });

  test('deleteDraft, Save over the request, deleting it and deleting its folder remove the draft', async () => {
    const s = store();
    const folder = await s.createFolder('Gone with drafts');
    const ids = await Promise.all(
      ['one', 'two', 'three', 'four'].map(
        async (name) =>
          (
            await s.create({
              name,
              request: form(),
              ...(name === 'four' ? { folderId: folder.id } : {}),
            })
          ).id,
      ),
    );
    for (const id of ids) await s.saveDraft(id, draftOf('draft'));
    const [one, two, three, four] = ids as [string, string, string, string];

    await s.deleteDraft(one);
    await s.update(two, { name: 'two saved', request: form() });
    await s.delete(three);
    await s.deleteFolder(folder.id);

    for (const id of ids) expect(await s.getDraft(id)).toBeNull();
    expect(
      await testDb.db.collection('savedRequestDrafts').countDocuments(),
    ).toBe(0);
    void four;
  });

  test('a draft whose folder was deleted reads back without a folder choice (code review)', async () => {
    const s = store();
    const folder = await s.createFolder('Chosen then gone');
    const { id } = await s.create({ name: 'Stays', request: form() });
    await s.saveDraft(id, { ...draftOf('Stays'), folderId: folder.id });
    await s.deleteFolder(folder.id);
    expect(await s.getDraft(id)).toEqual(draftOf('Stays'));
  });

  test('the open saved request is kept, and reads as none once it is deleted', async () => {
    const s = store();
    const { id } = await s.create({ name: 'Open me', request: form() });
    expect(await s.getOpen()).toBeNull();
    await s.setOpen(id);
    expect(await s.getOpen()).toBe(id);
    await s.setOpen(null);
    expect(await s.getOpen()).toBeNull();
    await s.setOpen(id);
    await s.delete(id);
    expect(await s.getOpen()).toBeNull();
  });
});
