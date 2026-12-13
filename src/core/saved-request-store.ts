// Saved requests: the form's content under a name, editable and deletable, filed in at most one folder of one level
// (ADR 0004, superseding ADR 0001's flat list). Separate from the insert-only call collections: nothing here writes a send or a completion (T1.1).
// Body text and file bytes stay in the document while their total is at most 1 MiB; the rest go to the `bodies`
// bucket, as call bodies do, so a document stays far below MongoDB's 16 MB. Saving over a request or deleting it
// leaves its files in the bucket for slice 7 to find (plan.md, Out of scope).
import { randomUUID } from 'node:crypto';
import type { Db } from 'mongodb';
import { z } from 'zod';
import { INLINE_BODY_LIMIT, createBodyStore } from './body-store';
import { StoredFileSchema } from './call-schema';
import type { Folder } from './folder';
import type { BodyInput, WireInput } from './wire';

export class InvalidSavedRequestError extends Error {}

export interface SavedRequest {
  id: string;
  name: string;
  request: WireInput;
  /** `null` when in no folder, or when its folder no longer exists (code review CR1). */
  folderId: string | null;
}

/**
 * Unsaved edits of a saved request (saved-request-drafts): the name as typed, the request in the shape Save sends, and
 * the folder only when the select was changed (`null`: no folder).
 */
export interface SavedRequestDraft {
  name: string;
  request: WireInput;
  folderId?: string | null;
}

export interface SavedRequestListing {
  id: string;
  name: string;
  method: string;
  url: string;
  /** `null` when in no folder, or when its folder no longer exists. */
  folderId: string | null;
}

/** Test seams for interleavings a real run hits only by chance (code review CR2; third code review S1, S2). */
export interface SavedRequestStoreHooks {
  /** After a listing has read the folders, before it reads the saved requests. */
  afterFolderRead?: () => Promise<void>;
  /** After a save has checked that its folder exists, before it writes. */
  afterFolderCheck?: () => Promise<void>;
  /** After a folder delete has removed the folder's requests, before it removes the folder. */
  afterFolderRequestsDeleted?: () => Promise<void>;
}

const RowsSchema = z.array(z.tuple([z.string(), z.string()]));
/** Bytes in the document, or a reference to a file in the `bodies` bucket. */
const ContentSchema = z.union([z.instanceof(Uint8Array), StoredFileSchema]);
type Content = z.infer<typeof ContentSchema>;

const SavedBodySchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('none') }),
  z.strictObject({
    type: z.enum(['json', 'xml', 'text']),
    /** The text as UTF-8. */
    text: ContentSchema,
  }),
  z.strictObject({ type: z.literal('form'), rows: RowsSchema }),
  z.strictObject({
    type: z.literal('multipart'),
    boundary: z.string().optional(),
    parts: z.array(
      z.discriminatedUnion('kind', [
        z.strictObject({
          kind: z.literal('field'),
          name: z.string(),
          value: z.string(),
        }),
        z.strictObject({
          kind: z.literal('file'),
          name: z.string(),
          filename: z.string(),
          contentType: z.string(),
          bytes: ContentSchema,
        }),
      ]),
    ),
  }),
]);
type SavedBody = z.infer<typeof SavedBodySchema>;

const SavedRequestDocSchema = z.strictObject({
  _id: z.string().min(1),
  schemaVersion: z.literal(1),
  name: z.string().min(1),
  request: z.strictObject({
    method: z.string().min(1),
    url: z.string(),
    queryRows: RowsSchema,
    headerRows: RowsSchema,
    body: SavedBodySchema.optional(),
    /** Stored only when off (follow-redirects). */
    followRedirects: z.literal(false).optional(),
  }),
  /** The folder it is filed in (ADR 0004). Absent: in no folder. */
  folderId: z.string().min(1).optional(),
  updatedAt: z.date(),
});
type SavedRequestDoc = z.infer<typeof SavedRequestDocSchema>;

const DraftDocSchema = z.strictObject({
  /** The saved request's id: one draft per saved request. */
  _id: z.string().min(1),
  schemaVersion: z.literal(1),
  name: z.string(),
  request: SavedRequestDocSchema.shape.request,
  folderId: z.string().min(1).nullable().optional(),
  updatedAt: z.date(),
});
type DraftDoc = z.infer<typeof DraftDocSchema>;

const OpenSettingSchema = z.strictObject({
  _id: z.literal('open-saved-request'),
  savedRequestId: z.string().min(1).nullable(),
});
type OpenSetting = z.infer<typeof OpenSettingSchema>;

const checkedName = (name: string) => {
  const trimmed = name.trim();
  if (trimmed === '') {
    throw new InvalidSavedRequestError('Give the saved request a name');
  }
  return trimmed;
};

const FolderDocSchema = z.strictObject({
  _id: z.string().min(1),
  schemaVersion: z.literal(1),
  name: z.string().min(1),
  createdAt: z.date(),
});
type FolderDoc = z.infer<typeof FolderDocSchema>;

const checkedFolderName = (name: string) => {
  const trimmed = name.trim();
  if (trimmed === '') {
    throw new InvalidSavedRequestError('Give the folder a name');
  }
  return trimmed;
};

// MongoDB's duplicate-key error, raised by the unique folder-name index.
const isDuplicateKey = (error: unknown) =>
  typeof error === 'object' &&
  error !== null &&
  (error as { code?: unknown }).code === 11000;

const folderGone = () =>
  new InvalidSavedRequestError('That folder no longer exists');

const sharedName = () =>
  new InvalidSavedRequestError(
    'Two folders have the same name, ignoring case. Rename one of them, then try again.',
  );

// The folder-name index, created once per database: the server builds a store per operation (second code review, 3).
// A failed creation is forgotten, so the next folder write tries again.
const nameIndexes = new WeakMap<Db, Promise<unknown>>();
// Strength 2 ignores case and keeps accents.
const NAME_COLLATION = { locale: 'en', strength: 2 } as const;

export function createSavedRequestStore(
  db: Db,
  hooks: SavedRequestStoreHooks = {},
) {
  const saved = db.collection<SavedRequestDoc>('savedRequests');
  const folders = db.collection<FolderDoc>('savedRequestFolders');
  const drafts = db.collection<DraftDoc>('savedRequestDrafts');
  const settings = db.collection<OpenSetting>('settings');
  // Folder names are unique ignoring case (author, 2026-11-30). The index makes that hold when two creates or renames
  // run at once (code review CR3); strength 2 ignores case and keeps accents.
  const ensureNameIndex = () => {
    let created = nameIndexes.get(db);
    if (!created) {
      created = folders
        .createIndex(
          { name: 1 },
          {
            name: 'name_case_insensitive',
            unique: true,
            collation: NAME_COLLATION,
          },
        )
        .catch((error: unknown) => {
          nameIndexes.delete(db);
          // Folders stored before the index existed share a name ignoring case (third code review, S6).
          if (isDuplicateKey(error)) throw sharedName();
          throw error;
        });
      nameIndexes.set(db, created);
    }
    return created;
  };
  const taken = (name: string) =>
    new InvalidSavedRequestError(`A folder named "${name}" already exists`);

  const listFolders = async (): Promise<Folder[]> =>
    (await folders.find({}).toArray())
      .map((doc) => ({ id: doc._id, name: doc.name }))
      .sort((a, b) => a.name.localeCompare(b.name));

  const folderExists = async (folderId: string) =>
    (await folders.findOne({ _id: folderId }, { projection: { _id: 1 } })) !==
    null;

  // A folder id the caller chose must name a folder that exists (unknown: refused, nothing written).
  const checkedFolderId = async (folderId: string) => {
    if (!(await folderExists(folderId))) throw folderGone();
    await hooks.afterFolderCheck?.();
    return folderId;
  };

  // One read of the folders, then the requests, so every folder a listing names is in the folders it returns (CR2).
  const listing = async (): Promise<{
    savedRequests: SavedRequestListing[];
    folders: Folder[];
  }> => {
    const known = await listFolders();
    await hooks.afterFolderRead?.();
    const existing = new Set(known.map((f) => f.id));
    const savedRequests = (
      await saved
        .find(
          {},
          {
            projection: {
              name: 1,
              'request.method': 1,
              'request.url': 1,
              folderId: 1,
            },
          },
        )
        .sort({ name: 1, 'request.url': 1 })
        .toArray()
    ).map((doc) => ({
      id: doc._id,
      name: doc.name,
      method: doc.request.method,
      url: doc.request.url,
      folderId:
        doc.folderId && existing.has(doc.folderId) ? doc.folderId : null,
    }));
    return { savedRequests, folders: known };
  };
  const bodies = createBodyStore(db);

  // Writes content in order, inline while the document's total stays within the limit.
  const storer = () => {
    let inline = 0;
    return async (bytes: Uint8Array<ArrayBuffer>): Promise<Content> => {
      if (inline + bytes.length <= INLINE_BODY_LIMIT) {
        inline += bytes.length;
        return bytes;
      }
      return bodies.writeBytes(bytes);
    };
  };

  const storedBody = async (body: BodyInput): Promise<SavedBody> => {
    const store = storer();
    switch (body.type) {
      case 'none':
      case 'form':
        return body;
      case 'json':
      case 'xml':
      case 'text':
        return {
          type: body.type,
          text: await store(new TextEncoder().encode(body.text)),
        };
      case 'multipart': {
        const parts: Extract<SavedBody, { type: 'multipart' }>['parts'] = [];
        for (const part of body.parts) {
          parts.push(
            part.kind === 'field'
              ? part
              : { ...part, bytes: await store(part.bytes) },
          );
        }
        return {
          type: 'multipart',
          ...(body.boundary === undefined ? {} : { boundary: body.boundary }),
          parts,
        };
      }
    }
  };

  // A copy, so the driver's Buffer is not handed on: the renderer has no Buffer (ipc-contract.ts).
  const bytesOf = async (content: Content): Promise<Uint8Array<ArrayBuffer>> =>
    'fileId' in content
      ? bodies.readAll(content)
      : new Uint8Array(content as Uint8Array);

  const loadedBody = async (body: SavedBody): Promise<BodyInput> => {
    switch (body.type) {
      case 'none':
      case 'form':
        return body;
      case 'json':
      case 'xml':
      case 'text':
        return {
          type: body.type,
          text: new TextDecoder('utf-8', { ignoreBOM: true }).decode(
            await bytesOf(body.text),
          ),
        };
      case 'multipart': {
        const parts = [];
        for (const part of body.parts) {
          parts.push(
            part.kind === 'field'
              ? part
              : { ...part, bytes: await bytesOf(part.bytes) },
          );
        }
        return {
          type: 'multipart',
          ...(body.boundary === undefined ? {} : { boundary: body.boundary }),
          parts,
        };
      }
    }
  };

  const storedRequest = async ({
    method,
    url,
    queryRows,
    headerRows,
    body,
    followRedirects,
  }: WireInput): Promise<SavedRequestDoc['request']> => ({
    method,
    url,
    queryRows,
    headerRows,
    ...(body ? { body: await storedBody(body) } : {}),
    ...(followRedirects === false ? { followRedirects: false as const } : {}),
  });

  // The body files a stored draft refers to (a text body or file parts over the inline limit).
  const draftFiles = (doc: DraftDoc | null): string[] => {
    const body = doc?.request.body;
    if (!body) return [];
    if (body.type === 'multipart') {
      return body.parts.flatMap((part) =>
        part.kind === 'file' && 'fileId' in part.bytes
          ? [part.bytes.fileId]
          : [],
      );
    }
    return 'text' in body &&
      typeof body.text === 'object' &&
      'fileId' in body.text
      ? [body.text.fileId]
      : [];
  };
  const removeFiles = async (fileIds: string[]) => {
    for (const fileId of fileIds)
      await bodies.remove(fileId).catch(() => undefined);
  };
  // Deletes a draft and its body files: each write stores the body anew, so a rewritten or dropped draft's files go
  // with it (saved-request-drafts, second code review).
  const dropDraft = async (id: string) => {
    const old = await drafts.findOne({ _id: id });
    await drafts.deleteOne({ _id: id });
    await removeFiles(
      draftFiles(old ? (DraftDocSchema.safeParse(old).data ?? null) : null),
    );
  };

  return {
    /** By name; entries sharing a name keep the order of their URL. */
    list: async (): Promise<SavedRequestListing[]> =>
      (await listing()).savedRequests,

    listing,

    /**
     * Each filed saved request's folder now, from one read of the folders and the requests' `folderId` only; a request
     * whose folder is gone is left out (code review CR6, CR7). Search uses it for the Folder facet.
     */
    folderOfSavedRequests: async (): Promise<Map<string, Folder>> => {
      const byId = new Map((await listFolders()).map((f) => [f.id, f]));
      const map = new Map<string, Folder>();
      for (const doc of await saved
        .find({ folderId: { $exists: true } }, { projection: { folderId: 1 } })
        .toArray()) {
        const folder = doc.folderId ? byId.get(doc.folderId) : undefined;
        if (folder) map.set(doc._id, folder);
      }
      return map;
    },

    listFolders,

    /** False when there is no such folder. */
    renameFolder: async (id: string, name: string): Promise<boolean> => {
      const checked = checkedFolderName(name);
      // A folder that is gone is reported as gone, whatever the name (CR5).
      if (!(await folderExists(id))) return false;
      // The unique index decides a clash, with its own collation: no read-then-check that could compare differently
      // or race (second code review, 4 and 5). When stored names already clash the index cannot be built, and rename is
      // how the clash is resolved without deleting a folder's saved requests: the name is then checked by a query with
      // the index's collation (fourth code review, T3).
      try {
        await ensureNameIndex();
      } catch (error) {
        if (!(error instanceof InvalidSavedRequestError)) throw error;
        const clash = await folders.findOne(
          { _id: { $ne: id }, name: checked },
          { collation: NAME_COLLATION, projection: { _id: 1 } },
        );
        if (clash) throw taken(checked);
      }
      // One write for both paths (fifth code review, U8).
      try {
        const { matchedCount } = await folders.updateOne(
          { _id: id },
          { $set: { name: checked } },
        );
        return matchedCount === 1;
      } catch (error) {
        if (isDuplicateKey(error)) throw taken(checked);
        throw error;
      }
    },

    /**
     * Deletes the folder and the saved requests filed in it (author: "Delete them too"). Requests go first: a failure
     * in between leaves an empty folder, never requests filed under a folder that is gone. Their body files are left
     * for the orphan sweep, as for a single delete. Calls are not touched.
     */
    deleteFolder: async (
      id: string,
    ): Promise<{ deleted: boolean; savedRequests: number }> => {
      if (!(await folderExists(id))) {
        return { deleted: false, savedRequests: 0 };
      }
      const filed = (
        await saved.find({ folderId: id }, { projection: { _id: 1 } }).toArray()
      ).map((doc) => doc._id);
      const { deletedCount } = await saved.deleteMany({ folderId: id });
      // The drafts of the requests that went (saved-request-drafts). A request moved out between the two reads keeps
      // its draft.
      const gone: string[] = [];
      for (const requestId of filed) {
        if (
          !(await saved.findOne({ _id: requestId }, { projection: { _id: 1 } }))
        ) {
          gone.push(requestId);
        }
      }
      for (const requestId of gone) await dropDraft(requestId);
      await hooks.afterFolderRequestsDeleted?.();
      const removed = await folders.deleteOne({ _id: id });
      // A request filed into this folder after the requests were deleted was not in the count the confirmation showed:
      // it stays, and reads as in no folder because the folder is gone (third code review, S1 and S2: "Simplify").
      return {
        deleted: removed.deletedCount === 1,
        savedRequests: deletedCount,
      };
    },

    createFolder: async (name: string): Promise<Folder> => {
      const checked = checkedFolderName(name);
      await ensureNameIndex();
      const doc = FolderDocSchema.parse({
        _id: randomUUID(),
        schemaVersion: 1,
        name: checked,
        createdAt: new Date(),
      });
      try {
        await folders.insertOne(doc);
      } catch (error) {
        if (isDuplicateKey(error)) throw taken(checked);
        throw error;
      }
      return { id: doc._id, name: doc.name };
    },

    get: async (id: string): Promise<SavedRequest | null> => {
      const raw = await saved.findOne({ _id: id }, { promoteBuffers: true });
      if (!raw) return null;
      const doc = SavedRequestDocSchema.parse(raw);
      const { body, ...request } = doc.request;
      return {
        id: doc._id,
        name: doc.name,
        request: {
          ...request,
          ...(body ? { body: await loadedBody(body) } : {}),
        },
        folderId:
          doc.folderId && (await folderExists(doc.folderId))
            ? doc.folderId
            : null,
      };
    },

    create: async (input: {
      name: string;
      request: WireInput;
      /** A folder id, or `null`/absent for no folder. */
      folderId?: string | null;
    }) => {
      const name = checkedName(input.name);
      const folderId = input.folderId
        ? await checkedFolderId(input.folderId)
        : undefined;
      const doc = SavedRequestDocSchema.parse({
        _id: randomUUID(),
        schemaVersion: 1,
        name,
        request: await storedRequest(input.request),
        ...(folderId ? { folderId } : {}),
        updatedAt: new Date(),
      });
      // A folder deleted after the check above leaves the request in no folder: it is kept, and the save succeeds (S1).
      await saved.insertOne(doc);
      return { id: doc._id, name };
    },

    update: async (
      id: string,
      input: {
        name: string;
        request: WireInput;
        /** An id files it there; `null` takes it out of any folder; absent keeps its folder. */
        folderId?: string | null;
      },
    ): Promise<{ id: string; name: string } | null> => {
      const name = checkedName(input.name);
      if (!(await saved.findOne({ _id: id }, { projection: { _id: 1 } }))) {
        return null;
      }
      const folderId = input.folderId
        ? await checkedFolderId(input.folderId)
        : input.folderId;
      const request = SavedRequestDocSchema.shape.request.parse(
        await storedRequest(input.request),
      );
      const { matchedCount } = await saved.updateOne(
        { _id: id },
        {
          $set: {
            name,
            request,
            updatedAt: new Date(),
            ...(folderId ? { folderId } : {}),
          },
          ...(folderId === null ? { $unset: { folderId: true as const } } : {}),
        },
      );
      // What was unsaved is saved now: its draft goes (saved-request-drafts).
      if (matchedCount === 1) await dropDraft(id);
      // A folder deleted after the check above leaves the request in no folder; the edit is kept and reported (S2).
      return matchedCount === 1 ? { id, name } : null;
    },

    /** Whether it still exists, without reading its content. */
    exists: async (id: string): Promise<boolean> =>
      (await saved.findOne({ _id: id }, { projection: { _id: 1 } })) !== null,

    delete: async (id: string): Promise<boolean> => {
      const { deletedCount } = await saved.deleteOne({ _id: id });
      await dropDraft(id);
      return deletedCount === 1;
    },

    /** False when the saved request does not exist; nothing is stored then. Its body is stored as Save stores one. */
    saveDraft: async (
      id: string,
      draft: SavedRequestDraft,
    ): Promise<boolean> => {
      if (!(await saved.findOne({ _id: id }, { projection: { _id: 1 } }))) {
        return false;
      }
      const doc = DraftDocSchema.parse({
        _id: id,
        schemaVersion: 1,
        name: draft.name,
        request: await storedRequest(draft.request),
        ...(draft.folderId === undefined ? {} : { folderId: draft.folderId }),
        updatedAt: new Date(),
      });
      const old = await drafts.findOne({ _id: id });
      await drafts.replaceOne({ _id: id }, doc, { upsert: true });
      const kept = new Set(draftFiles(doc));
      await removeFiles(
        draftFiles(
          old ? (DraftDocSchema.safeParse(old).data ?? null) : null,
        ).filter((fileId) => !kept.has(fileId)),
      );
      return true;
    },

    getDraft: async (id: string): Promise<SavedRequestDraft | null> => {
      const raw = await drafts.findOne({ _id: id }, { promoteBuffers: true });
      if (!raw) return null;
      const doc = DraftDocSchema.parse(raw);
      const { body, ...request } = doc.request;
      return {
        name: doc.name,
        request: {
          ...request,
          ...(body ? { body: await loadedBody(body) } : {}),
        },
        // A folder deleted since the draft was written is no choice any more: the select shows the request's own
        // folder, as get() does for a missing one (code review).
        ...(doc.folderId === undefined ||
        (doc.folderId !== null && !(await folderExists(doc.folderId)))
          ? {}
          : { folderId: doc.folderId }),
      };
    },

    deleteDraft: async (id: string): Promise<void> => {
      await dropDraft(id);
    },

    /** The saved request open in the form, reopened after a reload; null when none, or when it was deleted. */
    getOpen: async (): Promise<string | null> => {
      const raw = await settings.findOne({ _id: 'open-saved-request' });
      const id = raw ? OpenSettingSchema.parse(raw).savedRequestId : null;
      if (id === null) return null;
      return (await saved.findOne({ _id: id }, { projection: { _id: 1 } }))
        ? id
        : null;
    },

    setOpen: async (id: string | null): Promise<void> => {
      await settings.updateOne(
        { _id: 'open-saved-request' },
        { $set: { savedRequestId: id } },
        { upsert: true },
      );
    },
  };
}
