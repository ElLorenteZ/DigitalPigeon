// The operations: validate input with the contract, call the core, validate output. Registered through `handle`,
// which the local HTTP server (src/server/http.ts) provides; integration tests pass a stand-in.
// Handlers return results rather than rejecting, so the UI always has something to show.
import type { Db } from 'mongodb';
import { z } from 'zod';
import type { CompletionDoc, SendDoc, StoredBody } from '../core/call-schema';
import { type Call, createCallStore } from '../core/call-store';
import { createTemplateStore } from '../core/template-store';
import {
  CallNotReplayableError,
  DatabaseUnavailableError,
  type RecordedCall,
  ResponseNotRecordedError,
  SendCancelledError,
  type SendOptions,
  replayCall,
  sendAndRecord,
} from '../core/send';
import {
  EnvironmentNotFoundError,
  createEnvironmentStore,
  resolveEnvironment,
} from '../core/environment-store';
import { createPartScanner } from '../core/multipart';
import { createSavedRequestStore } from '../core/saved-request-store';
import { InvalidPathError, NoActiveEnvironmentError } from '../core/url';
import { MongoError } from 'mongodb';
import { InvalidBodyError, InvalidHeaderError } from '../core/wire';
import {
  type CallView,
  CancelInputSchema,
  type DbStatusView,
  DbStatusViewSchema,
  type GetCallResult,
  GetCallInputSchema,
  GetCallResultSchema,
  GetLatestCallInputSchema,
  type ListCallsResult,
  ListCallsInputSchema,
  ListCallsResultSchema,
  type ListHistoryResult,
  ListHistoryResultSchema,
  type ListStatusCodesResult,
  ListStatusCodesInputSchema,
  ListStatusCodesResultSchema,
  ListRequestGroupsInputSchema,
  type ListRequestGroupsResult,
  ListRequestGroupsResultSchema,
  ListResponsesInputSchema,
  type SearchResult,
  type ImportResult,
  ImportOpenApiInputSchema,
  ImportWsdlInputSchema,
  type ListTemplatesResult,
  ListTemplatesResultSchema,
  type GetTemplateResult,
  GetTemplateResultSchema,
  GetTemplateInputSchema,
  SearchQuerySchema,
  SearchResultSchema,
  BODY_PAGE_BYTES,
  ActiveEnvironmentInputSchema,
  type GetSavedRequestResult,
  GetSavedRequestResultSchema,
  type ListSavedRequestsResult,
  ListSavedRequestsResultSchema,
  FolderNameSchema,
  RenameSavedRequestFolderInputSchema,
  SaveSavedRequestInputSchema,
  SaveSavedRequestDraftInputSchema,
  GetOpenSavedRequestResultSchema,
  type GetOpenSavedRequestResult,
  OpenSavedRequestSchema,
  type SaveSavedRequestResult,
  SaveSavedRequestResultSchema,
  DescribeBodyInputSchema,
  IdSchema,
  type MutationResult,
  type ListEnvironmentsResult,
  ListEnvironmentsResultSchema,
  SaveEnvironmentInputSchema,
  type DescribeBodyResult,
  DescribeBodyResultSchema,
  ReadBodyInputSchema,
  type ReadBodyResult,
  ReadBodyResultSchema,
  ReplayInputSchema,
  SendInputSchema,
  type SendResult,
  SendResultSchema,
  channels,
} from '../shared/ipc-contract';

const HISTORY_LIMIT = 200;
const SWEEP_EVERY_MS = 60 * 60 * 1000;
const SWEEP_AGE_MS = 24 * 60 * 60 * 1000;

/** Where operations are registered: one handler per channel, called with an unused event and the raw input. */
export interface Registrar {
  handle(
    channel: string,
    handler: (event: unknown, raw?: unknown) => unknown,
  ): void;
}

export interface IpcDeps {
  ipcMain: Registrar;
  /** The database to record in, when status is `up`. */
  db: () => Db | undefined;
  dbStatus: () => DbStatusView;
}

type CallStore = ReturnType<typeof createCallStore>;

export const message = (error: unknown) =>
  String((error as Error)?.message ?? error);

// Structured clone would turn a Buffer into a Uint8Array anyway; copy explicitly so the contract
// holds in main as well as in the renderer.
const plainBody = (body: StoredBody): StoredBody =>
  'fileId' in body ? body : new Uint8Array(body);

const plainBytes = (completion: CompletionDoc): CompletionDoc =>
  'response' in completion
    ? {
        ...completion,
        response: {
          ...completion.response,
          body: plainBody(completion.response.body),
        },
      }
    : completion;

const plainSend = (send: SendDoc): SendDoc => ({
  ...send,
  request: {
    ...send.request,
    body: send.request.body && plainBody(send.request.body),
  },
});

// History rows never carry bodies: listCalls projects them out (review #9).
const toView = (call: Call): CallView =>
  call.state === 'unreadable'
    ? call
    : {
        ...call,
        completion:
          call.completion &&
          'response' in call.completion &&
          'body' in call.completion.response
            ? {
                ...call.completion,
                response: {
                  status: call.completion.response.status,
                  headers: call.completion.response.headers,
                },
              }
            : call.completion,
      };

// An opened call keeps its bodies. getCall always reads with them; the plain copies keep the contract.
const toDetail = (call: Call): unknown =>
  call.state === 'unreadable'
    ? call
    : {
        ...call,
        send: plainSend(call.send as SendDoc),
        completion:
          call.completion && plainBytes(call.completion as CompletionDoc),
      };

export function registerIpc({ ipcMain, db, dbStatus }: IpcDeps): void {
  const controllers = new Map<string, AbortController>();
  const inFlightSendIds = new Set<string>();
  // One store per connected database, so index creation runs once, not on every call (review #8).
  const stores = new WeakMap<Db, CallStore>();
  const storeFor = (database: Db): CallStore => {
    let store = stores.get(database);
    if (!store) {
      store = createCallStore(database);
      stores.set(database, store);
    }
    return store;
  };

  // Send and replay share everything after their first step: cancel, in-flight tracking and the
  // mapping of failures to results.
  const recorded = async (
    clientRequestId: string,
    run: (database: Db, options: SendOptions) => Promise<RecordedCall>,
  ): Promise<SendResult> => {
    const database = db();
    if (!database || dbStatus().status !== 'up') {
      return {
        ok: false,
        error: {
          kind: 'database-unavailable',
          message: 'Database not running',
        },
      };
    }

    const controller = new AbortController();
    controllers.set(clientRequestId, controller);
    let sendId: string | undefined;
    try {
      const call = await run(database, {
        signal: controller.signal,
        onSent: (send) => {
          sendId = send._id;
          inFlightSendIds.add(send._id);
        },
      });
      return SendResultSchema.parse({
        ok: true,
        send: plainSend(call.send),
        completion: plainBytes(call.completion),
      });
    } catch (error) {
      if (error instanceof ResponseNotRecordedError) {
        return SendResultSchema.parse({
          ok: false,
          error: {
            kind: 'not-recorded',
            message: 'Response received but not recorded',
          },
          completion: plainBytes(error.completion),
        });
      }
      if (
        error instanceof InvalidHeaderError ||
        error instanceof InvalidBodyError ||
        error instanceof CallNotReplayableError ||
        error instanceof NoActiveEnvironmentError ||
        error instanceof InvalidPathError ||
        error instanceof EnvironmentNotFoundError
      ) {
        return {
          ok: false,
          error: { kind: 'invalid-input', message: error.message },
        };
      }
      if (error instanceof SendCancelledError) {
        return {
          ok: false,
          error: { kind: 'cancelled', message: error.message },
        };
      }
      if (error instanceof DatabaseUnavailableError) {
        return {
          ok: false,
          error: { kind: 'database-unavailable', message: error.message },
        };
      }
      return {
        ok: false,
        error: { kind: 'unexpected', message: message(error) },
      };
    } finally {
      controllers.delete(clientRequestId);
      if (sendId) inFlightSendIds.delete(sendId);
    }
  };

  const invalidInput = (error: z.ZodError): SendResult => ({
    ok: false,
    error: { kind: 'invalid-input', message: z.prettifyError(error) },
  });

  ipcMain.handle(
    channels.send,
    async (_event, raw: unknown): Promise<SendResult> => {
      const parsed = SendInputSchema.safeParse(raw);
      if (!parsed.success) return invalidInput(parsed.error);
      const {
        clientRequestId,
        environmentId,
        savedRequestId,
        followRedirects,
        ...input
      } = parsed.data;
      return recorded(clientRequestId, async (database, options) => {
        // Loaded by the id the select showed, from the store: never a baseUrl from the renderer (plan revision 2, B1).
        // A saved request deleted since the form opened it is not linked: the call records what happened (review R2).
        const [environment, linked] = await Promise.all([
          resolveEnvironment(
            createEnvironmentStore(database),
            environmentId ?? null,
            input.url,
          ),
          savedRequestId === undefined
            ? false
            : createSavedRequestStore(database).exists(savedRequestId),
        ]).catch((cause: unknown) => {
          // Before anything is recorded, a driver failure is the database being unavailable, as in sendAndRecord
          // (second code review, 3).
          throw cause instanceof MongoError
            ? new DatabaseUnavailableError(cause)
            : cause;
        });
        return sendAndRecord(storeFor(database), input, {
          ...options,
          ...(environment ? { environment } : {}),
          ...(linked ? { savedRequestId } : {}),
          ...(followRedirects === false ? { followRedirects } : {}),
        });
      });
    },
  );

  ipcMain.handle(
    channels.replay,
    async (_event, raw: unknown): Promise<SendResult> => {
      const parsed = ReplayInputSchema.safeParse(raw);
      if (!parsed.success) return invalidInput(parsed.error);
      const { clientRequestId, sendId } = parsed.data;
      return recorded(clientRequestId, (database, options) =>
        replayCall(storeFor(database), sendId, options),
      );
    },
  );

  ipcMain.handle(
    channels.getCall,
    async (_event, raw: unknown): Promise<GetCallResult> => {
      const sendId = GetCallInputSchema.safeParse(raw);
      if (!sendId.success) {
        return { ok: false, message: z.prettifyError(sendId.error) };
      }
      const database = db();
      if (!database || dbStatus().status !== 'up') {
        return { ok: false, message: 'Database not running' };
      }
      try {
        const call = await storeFor(database).getCall(
          sendId.data,
          inFlightSendIds,
        );
        return GetCallResultSchema.parse({
          ok: true,
          call: call && toDetail(call),
        });
      } catch (error) {
        return { ok: false, message: message(error) };
      }
    },
  );

  // saved-last-response: the call a saved request shows when it is opened, answered as getCall answers.
  ipcMain.handle(
    channels.getLatestCall,
    async (_event, raw: unknown): Promise<GetCallResult> => {
      const input = GetLatestCallInputSchema.safeParse(raw);
      if (!input.success) {
        return { ok: false, message: z.prettifyError(input.error) };
      }
      const database = db();
      if (!database || dbStatus().status !== 'up') {
        return { ok: false, message: 'Database not running' };
      }
      try {
        const call = await storeFor(database).getLatestCall(
          input.data.savedRequestId,
          input.data.environmentId,
          inFlightSendIds,
          input.data.excludeIds,
        );
        return GetCallResultSchema.parse({
          ok: true,
          call: call && toDetail(call),
        });
      } catch (error) {
        return { ok: false, message: message(error) };
      }
    },
  );

  // Only the `bodies` bucket, and at most one page per read: the schema holds the limit.
  ipcMain.handle(
    channels.readBody,
    async (_event, raw: unknown): Promise<ReadBodyResult> => {
      const range = ReadBodyInputSchema.safeParse(raw);
      if (!range.success) {
        return { ok: false, message: z.prettifyError(range.error) };
      }
      const database = db();
      if (!database || dbStatus().status !== 'up') {
        return { ok: false, message: 'Database not running' };
      }
      try {
        const bytes = await storeFor(database).bodies.readRange(range.data);
        return ReadBodyResultSchema.parse({ ok: true, bytes });
      } catch (error) {
        return { ok: false, message: message(error) };
      }
    },
  );

  // Only the `bodies` bucket. Read a page at a time into the scanner, so main holds one page, not the body.
  ipcMain.handle(
    channels.describeBody,
    async (_event, raw: unknown): Promise<DescribeBodyResult> => {
      const input = DescribeBodyInputSchema.safeParse(raw);
      if (!input.success) {
        return { ok: false, message: z.prettifyError(input.error) };
      }
      const database = db();
      if (!database || dbStatus().status !== 'up') {
        return { ok: false, message: 'Database not running' };
      }
      try {
        const { bodies } = storeFor(database);
        const scanner = createPartScanner(input.data.boundary);
        const parts = [];
        for (let offset = 0; ; offset += BODY_PAGE_BYTES) {
          const page = await bodies.readRange({
            fileId: input.data.fileId,
            offset,
            length: BODY_PAGE_BYTES,
          });
          parts.push(...scanner.push(page));
          if (page.length < BODY_PAGE_BYTES) break;
        }
        parts.push(...scanner.end());
        return DescribeBodyResultSchema.parse({ ok: true, parts });
      } catch (error) {
        return { ok: false, message: message(error) };
      }
    },
  );

  // Environments and saved requests (slice 5). Each handler validates its input, needs the database, and returns a
  // result, never a rejection, like the others here.
  const withStore =
    <Store>(create: (database: Db) => Store) =>
    async <T>(
      run: (store: Store) => Promise<T>,
    ): Promise<T | { ok: false; message: string }> => {
      const database = db();
      if (!database || dbStatus().status !== 'up') {
        return { ok: false, message: 'Database not running' };
      }
      try {
        return await run(create(database));
      } catch (error) {
        return { ok: false, message: message(error) };
      }
    };
  const withEnvironments = withStore(createEnvironmentStore);
  const withSaved = withStore(createSavedRequestStore);
  // An open answers with the saved request and its draft together (saved-request-drafts): one round trip.
  const withDraft = async (
    store: ReturnType<typeof createSavedRequestStore>,
    id: string,
  ) => {
    const savedRequest = await store.get(id);
    if (!savedRequest) return null;
    // A draft that cannot be read (a bad document, a missing body file) does not stop the request from opening (code
    // review): it opens as stored.
    const draft = await store.getDraft(id).catch(() => null);
    return { ...savedRequest, draft };
  };

  ipcMain.handle(
    channels.listEnvironments,
    async (): Promise<ListEnvironmentsResult> =>
      withEnvironments(async (store) => {
        const [environments, active] = await Promise.all([
          store.list(),
          store.getActive(),
        ]);
        return ListEnvironmentsResultSchema.parse({
          ok: true,
          environments,
          activeId: active?.id ?? null,
        });
      }),
  );

  ipcMain.handle(
    channels.saveEnvironment,
    async (_event, raw: unknown): Promise<MutationResult> => {
      const input = SaveEnvironmentInputSchema.safeParse(raw);
      if (!input.success) {
        return { ok: false, message: z.prettifyError(input.error) };
      }
      const { id, ...fields } = input.data;
      return withEnvironments(async (store) => {
        if (id === undefined) await store.create(fields);
        else if (!(await store.update(id, fields))) {
          return { ok: false, message: 'That environment no longer exists' };
        }
        return { ok: true };
      });
    },
  );

  ipcMain.handle(
    channels.deleteEnvironment,
    async (_event, raw: unknown): Promise<MutationResult> => {
      const id = IdSchema.safeParse(raw);
      if (!id.success) return { ok: false, message: z.prettifyError(id.error) };
      return withEnvironments(async (store) => {
        await store.delete(id.data);
        return { ok: true };
      });
    },
  );

  ipcMain.handle(
    channels.setActiveEnvironment,
    async (_event, raw: unknown): Promise<MutationResult> => {
      const id = ActiveEnvironmentInputSchema.safeParse(raw);
      if (!id.success) return { ok: false, message: z.prettifyError(id.error) };
      return withEnvironments(async (store) => {
        await store.setActive(id.data);
        return { ok: true };
      });
    },
  );

  ipcMain.handle(
    channels.listSavedRequests,
    async (): Promise<ListSavedRequestsResult> =>
      // One read of the folders for both lists, so no request names a folder the list lacks (code review CR2).
      withSaved(async (store) =>
        ListSavedRequestsResultSchema.parse({
          ok: true,
          ...(await store.listing()),
        }),
      ),
  );

  ipcMain.handle(
    channels.getSavedRequest,
    async (_event, raw: unknown): Promise<GetSavedRequestResult> => {
      const id = IdSchema.safeParse(raw);
      if (!id.success) return { ok: false, message: z.prettifyError(id.error) };
      return withSaved(async (store) =>
        GetSavedRequestResultSchema.parse({
          ok: true,
          savedRequest: await withDraft(store, id.data),
        }),
      );
    },
  );

  ipcMain.handle(
    channels.saveSavedRequest,
    async (_event, raw: unknown): Promise<SaveSavedRequestResult> => {
      const input = SaveSavedRequestInputSchema.safeParse(raw);
      if (!input.success) {
        return { ok: false, message: z.prettifyError(input.error) };
      }
      const { id, ...fields } = input.data;
      return withSaved(async (store) => {
        const saved =
          id === undefined
            ? await store.create(fields)
            : await store.update(id, fields);
        return saved
          ? SaveSavedRequestResultSchema.parse({ ok: true, ...saved })
          : { ok: false, message: 'That saved request no longer exists' };
      });
    },
  );

  ipcMain.handle(
    channels.createSavedRequestFolder,
    async (_event, raw: unknown): Promise<MutationResult> => {
      const name = FolderNameSchema.safeParse(raw);
      if (!name.success) {
        return { ok: false, message: z.prettifyError(name.error) };
      }
      return withSaved(async (store) => {
        await store.createFolder(name.data);
        return { ok: true };
      });
    },
  );

  ipcMain.handle(
    channels.renameSavedRequestFolder,
    async (_event, raw: unknown): Promise<MutationResult> => {
      const input = RenameSavedRequestFolderInputSchema.safeParse(raw);
      if (!input.success) {
        return { ok: false, message: z.prettifyError(input.error) };
      }
      return withSaved(async (store) =>
        (await store.renameFolder(input.data.id, input.data.name))
          ? { ok: true }
          : { ok: false, message: 'That folder no longer exists' },
      );
    },
  );

  ipcMain.handle(
    channels.deleteSavedRequestFolder,
    async (_event, raw: unknown): Promise<MutationResult> => {
      const id = IdSchema.safeParse(raw);
      if (!id.success) return { ok: false, message: z.prettifyError(id.error) };
      // Deleting a folder that is already gone leaves what was asked for: no such folder (as deleteSavedRequest).
      return withSaved(async (store) => {
        await store.deleteFolder(id.data);
        return { ok: true };
      });
    },
  );

  // saved-request-drafts: a saved request's unsaved edits, and the saved request open in the form.
  ipcMain.handle(
    channels.saveSavedRequestDraft,
    async (_event, raw: unknown): Promise<MutationResult> => {
      const input = SaveSavedRequestDraftInputSchema.safeParse(raw);
      if (!input.success) {
        return { ok: false, message: z.prettifyError(input.error) };
      }
      const { id, ...draft } = input.data;
      return withSaved(async (store) =>
        (await store.saveDraft(id, draft))
          ? { ok: true }
          : { ok: false, message: 'That saved request no longer exists' },
      );
    },
  );

  ipcMain.handle(
    channels.deleteSavedRequestDraft,
    async (_event, raw: unknown): Promise<MutationResult> => {
      const id = IdSchema.safeParse(raw);
      if (!id.success) return { ok: false, message: z.prettifyError(id.error) };
      return withSaved(async (store) => {
        await store.deleteDraft(id.data);
        return { ok: true };
      });
    },
  );

  ipcMain.handle(
    channels.getOpenSavedRequest,
    async (): Promise<GetOpenSavedRequestResult> =>
      withSaved(async (store) =>
        GetOpenSavedRequestResultSchema.parse({
          ok: true,
          id: await store.getOpen(),
        }),
      ),
  );

  ipcMain.handle(
    channels.setOpenSavedRequest,
    async (_event, raw: unknown): Promise<MutationResult> => {
      const id = OpenSavedRequestSchema.safeParse(raw ?? null);
      if (!id.success) return { ok: false, message: z.prettifyError(id.error) };
      return withSaved(async (store) => {
        await store.setOpen(id.data);
        return { ok: true };
      });
    },
  );

  ipcMain.handle(
    channels.deleteSavedRequest,
    async (_event, raw: unknown): Promise<MutationResult> => {
      const id = IdSchema.safeParse(raw);
      if (!id.success) return { ok: false, message: z.prettifyError(id.error) };
      return withSaved(async (store) => {
        await store.delete(id.data);
        return { ok: true };
      });
    },
  );

  ipcMain.handle(channels.cancel, (_event, raw: unknown): void => {
    const { clientRequestId } = CancelInputSchema.parse({
      clientRequestId: raw,
    });
    controllers.get(clientRequestId)?.abort();
  });

  // A database that drops between heartbeats makes the query fail; that becomes a message, not a
  // rejected invoke (review #3).
  ipcMain.handle(
    channels.listCalls,
    async (_event, raw: unknown): Promise<ListHistoryResult> => {
      const input = ListCallsInputSchema.safeParse(raw);
      if (!input.success) {
        return { ok: false, message: z.prettifyError(input.error) };
      }
      const database = db();
      if (!database || dbStatus().status !== 'up')
        return { ok: true, calls: [], mark: '' };
      try {
        const environmentId = input.data?.environmentId;
        const inEnvironment =
          environmentId === undefined ? {} : { environmentId };
        const store = storeFor(database);
        // The mark ignores the status selection, so the views keyed on History refetch whatever is selected
        // (history-status-filter).
        const [calls, mark] = await Promise.all([
          store.listCalls(HISTORY_LIMIT, inFlightSendIds, {
            ...inEnvironment,
            statuses: input.data?.statuses,
          }),
          store.historyMark(inFlightSendIds, inEnvironment),
        ]);
        return ListHistoryResultSchema.parse({
          ok: true,
          calls: calls.map(toView),
          mark,
        });
      } catch (error) {
        return { ok: false, message: message(error) };
      }
    },
  );

  // History grouped by request (history-grouping): every call, grouped in the store; the same database-down and
  // failure handling as listCalls.
  ipcMain.handle(
    channels.listRequestGroups,
    async (_event, raw: unknown): Promise<ListRequestGroupsResult> => {
      const input = ListRequestGroupsInputSchema.safeParse(raw);
      if (!input.success) {
        return { ok: false, message: z.prettifyError(input.error) };
      }
      const database = db();
      if (!database || dbStatus().status !== 'up') {
        return { ok: true, groups: [] };
      }
      try {
        const groups = await storeFor(database).listRequestGroups(
          inFlightSendIds,
          input.data,
        );
        return ListRequestGroupsResultSchema.parse({
          ok: true,
          groups: groups.map((g) => ({ ...g, latest: toView(g.latest) })),
        });
      } catch (error) {
        return { ok: false, message: message(error) };
      }
    },
  );

  // The statuses the environment's calls were answered with, for the History status filter (history-status-filter).
  ipcMain.handle(
    channels.listStatusCodes,
    async (_event, raw: unknown): Promise<ListStatusCodesResult> => {
      const input = ListStatusCodesInputSchema.safeParse(raw);
      if (!input.success) {
        return { ok: false, message: z.prettifyError(input.error) };
      }
      const database = db();
      if (!database || dbStatus().status !== 'up') {
        return { ok: true, options: [] };
      }
      try {
        const options = await storeFor(database).listStatusCodes(
          inFlightSendIds,
          input.data ?? {},
        );
        return ListStatusCodesResultSchema.parse({ ok: true, options });
      } catch (error) {
        return { ok: false, message: message(error) };
      }
    },
  );

  // Slice 8: the UI has already held the call for Undo; this deletes it for good, then sweeps body files nothing
  // refers to (T3.9). A call still in flight here is refused.
  let lastSweep = 0;
  ipcMain.handle(
    channels.deleteCall,
    async (_event, raw: unknown): Promise<MutationResult> => {
      const sendId = GetCallInputSchema.safeParse(raw);
      if (!sendId.success) {
        return { ok: false, message: z.prettifyError(sendId.error) };
      }
      if (inFlightSendIds.has(sendId.data)) {
        return { ok: false, message: 'A call in flight cannot be deleted' };
      }
      const database = db();
      if (!database || dbStatus().status !== 'up') {
        return { ok: false, message: 'Database not running' };
      }
      try {
        const store = storeFor(database);
        const { deleted } = await store.deleteCall(sendId.data);
        if (!deleted) return { ok: false, message: 'Call not found' };
        // At most once an hour, and only for data older than a day: an upload can run long before its file document
        // exists (code review of delete-with-undo, 8 and 9).
        if (Date.now() - lastSweep >= SWEEP_EVERY_MS) {
          lastSweep = Date.now();
          await store
            .sweepOrphanBodies(new Date(Date.now() - SWEEP_AGE_MS))
            .catch(() => undefined);
        }
        return { ok: true };
      } catch (error) {
        return { ok: false, message: message(error) };
      }
    },
  );

  // Slice 10: request templates from imported specs. An invalid spec stores nothing and says why.
  ipcMain.handle(
    channels.importOpenApi,
    async (_event, raw: unknown): Promise<ImportResult> => {
      const input = ImportOpenApiInputSchema.safeParse(raw);
      if (!input.success) {
        return { ok: false, message: z.prettifyError(input.error) };
      }
      const database = db();
      if (!database || dbStatus().status !== 'up') {
        return { ok: false, message: 'Database not running' };
      }
      try {
        const done = await createTemplateStore(database).importOpenApi(
          input.data,
        );
        return { ok: true, ...done };
      } catch (error) {
        return { ok: false, message: message(error) };
      }
    },
  );

  ipcMain.handle(
    channels.importWsdl,
    async (_event, raw: unknown): Promise<ImportResult> => {
      const input = ImportWsdlInputSchema.safeParse(raw);
      if (!input.success) {
        return { ok: false, message: z.prettifyError(input.error) };
      }
      const database = db();
      if (!database || dbStatus().status !== 'up') {
        return { ok: false, message: 'Database not running' };
      }
      try {
        const done = await createTemplateStore(database).importWsdl(input.data);
        return { ok: true, ...done };
      } catch (error) {
        return { ok: false, message: message(error) };
      }
    },
  );

  ipcMain.handle(
    channels.listTemplates,
    async (): Promise<ListTemplatesResult> => {
      const database = db();
      if (!database || dbStatus().status !== 'up') {
        return { ok: true, sources: [] };
      }
      try {
        return ListTemplatesResultSchema.parse({
          ok: true,
          sources: await createTemplateStore(database).list(),
        });
      } catch (error) {
        return { ok: false, message: message(error) };
      }
    },
  );

  ipcMain.handle(
    channels.getTemplate,
    async (_event, raw: unknown): Promise<GetTemplateResult> => {
      const id = GetTemplateInputSchema.safeParse(raw);
      if (!id.success) {
        return { ok: false, message: z.prettifyError(id.error) };
      }
      const database = db();
      if (!database || dbStatus().status !== 'up') {
        return { ok: false, message: 'Database not running' };
      }
      try {
        return GetTemplateResultSchema.parse({
          ok: true,
          template: await createTemplateStore(database).get(id.data),
        });
      } catch (error) {
        return { ok: false, message: message(error) };
      }
    },
  );

  ipcMain.handle(
    channels.searchCalls,
    async (_event, raw: unknown): Promise<SearchResult> => {
      const query = SearchQuerySchema.safeParse(raw ?? {});
      if (!query.success) {
        return { ok: false, message: z.prettifyError(query.error) };
      }
      const database = db();
      if (!database || dbStatus().status !== 'up') {
        return { ok: false, message: 'Database not running' };
      }
      try {
        // Each saved request's folder now, read once per search: a call's folder follows its saved request (ADR 0004).
        // The store applies the gone-folder rule once (code review CR6, CR7).
        // Started before the calls are read, and awaited alongside them (second code review, 6).
        const folderOfSaved =
          createSavedRequestStore(database).folderOfSavedRequests();
        // searchCalls awaits it; if the call scan fails first, its rejection is still handled here, so it cannot end
        // the server as an unhandled rejection (fifth code review, U3). The search reports the scan's error.
        folderOfSaved.catch(() => {});
        const found = await storeFor(database).searchCalls(
          query.data,
          inFlightSendIds,
          folderOfSaved,
        );
        return SearchResultSchema.parse({
          ok: true,
          ...found,
          calls: found.calls.map(toView),
        });
      } catch (error) {
        return { ok: false, message: message(error) };
      }
    },
  );

  ipcMain.handle(
    channels.listResponses,
    async (_event, raw: unknown): Promise<ListCallsResult> => {
      const input = ListResponsesInputSchema.safeParse(raw);
      if (!input.success) {
        return { ok: false, message: z.prettifyError(input.error) };
      }
      const database = db();
      if (!database || dbStatus().status !== 'up') {
        return { ok: true, calls: [] };
      }
      try {
        const calls = await storeFor(database).listResponses(
          input.data.method,
          input.data.path,
          inFlightSendIds,
          input.data.auth,
          input.data.environmentId,
          input.data.statuses,
        );
        return ListCallsResultSchema.parse({
          ok: true,
          calls: calls.map(toView),
        });
      } catch (error) {
        return { ok: false, message: message(error) };
      }
    },
  );

  ipcMain.handle(
    channels.dbStatus,
    (): DbStatusView => DbStatusViewSchema.parse(dbStatus()),
  );
}
