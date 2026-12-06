// Renderer: request form, response view, history list, database status.
// Request and response bodies are untrusted input: rendered as text only, never as HTML (AGENTS.md).
import { monaco, setModel, useBodyEditor } from './monaco';
import { BodyTextEditor } from './request/body-text-editor';
import { RequestBar } from './request/request-bar';
import { SaveBar } from './request/save-bar';
import {
  DetectedNotice,
  EditBanner,
  NotSentPanel,
  TemplateNotice,
} from './request/form-origin';
import {
  type Baseline,
  belongsToCopy,
  callOrigin,
  changedParts,
  type FormOrigin,
  type ResultFrom,
  statusOf,
} from './request/form-state';
import {
  Component,
  type ErrorInfo,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  CompletionDoc,
  StoredBody,
  StoredFile,
} from '../core/call-schema';
import {
  type BodyFormatter,
  type BodyKind,
  bodyKind,
  createFormatter,
} from '../core/body-format';
import { toCurl } from '../core/curl';
import { pigeon } from './api';
import { formFromCall } from '../core/form-from-call';
import {
  type Part,
  type PartSummary,
  createPartScanner,
  multipartBoundary,
} from '../core/multipart';
import { type Auth, authOf } from '../core/headers';
import { requestKeyOf } from '../core/request-key';
import { byStatus } from '../core/status';
import {
  type ParsedSpec,
  groupOperations,
  parseOpenApi,
} from '../core/openapi';
import { type ParsedWsdl, groupPorts, parseWsdl } from '../core/wsdl';
import { composeUrl, isPath } from '../core/url';
import { type BodyInput, buildWireRequest } from '../core/wire';
import {
  BODY_PAGE_BYTES,
  type MutationResult,
  type FacetOption,
  type SearchQuery,
  type SearchResult,
  type StatusOption,
  type TemplateSource,
  type GetTemplateResult,
  type RequestForm,
  type SavedRequestFolder,
  type SavedRequestListing,
  type EnvironmentView,
  type SaveEnvironmentInput,
  type CallDetail,
  type CallView,
  type DbStatusView,
  type RequestGroup,
  type SendInput,
  type SendResult,
} from '../shared/ipc-contract';

type Row = [string, string];
type Method = SendInput['method'];
// What the form holds; never an environment or saved-request id, which the send adds (code review #10).
type Form = RequestForm;
type Opened = Exclude<CallDetail, { state: 'unreadable' }>;
type CurlOutcome = { command: string; copied: boolean } | { error: string };

const EMPTY_FORM: Form = {
  method: 'GET',
  url: '',
  queryRows: [],
  headerRows: [],
};
// A file row before a file is picked. A picked file always has a name (File.name).
const noFilePicked = (part: Part) =>
  part.kind === 'file' && part.filename === '' && part.bytes.length === 0;
const nonEmpty = (rows: Row[]) => rows.filter(([name]) => name.trim() !== '');
// Nameless rows are ignored, as the form has always done for query and header rows.
const requestOf = (form: Form) => ({
  ...form,
  queryRows: nonEmpty(form.queryRows),
  headerRows: nonEmpty(form.headerRows),
  ...(form.body?.type === 'form'
    ? { body: { type: 'form' as const, rows: nonEmpty(form.body.rows) } }
    : {}),
  ...(form.body?.type === 'multipart'
    ? {
        body: {
          ...form.body,
          parts: form.body.parts.filter(
            (part) => part.name.trim() !== '' && !noFilePicked(part),
          ),
        },
      }
    : {}),
});
const errorText = (error: unknown) =>
  String((error as Error)?.message ?? error);

// What the status line shows: the database's state, or that the server itself did not answer (stopped, or restarted
// with a new token, so this tab's cookie is refused). Code review 2026-11-20, finding 1.
type StatusView = DbStatusView | { status: 'unreachable'; message: string };

// Builds the command and tries the clipboard; the command stays selectable if the clipboard fails.
async function exportCurl(
  request: () => Parameters<typeof toCurl>[0],
): Promise<CurlOutcome> {
  let command: string;
  try {
    command = toCurl(request());
  } catch (error) {
    return { error: errorText(error) };
  }
  try {
    await navigator.clipboard.writeText(command);
    return { command, copied: true };
  } catch {
    return { command, copied: false };
  }
}

const STATUS_POLL_MS = 2000;
// The Undo window after a delete, as in the design (author 2026-11-11).
const UNDO_WINDOW_MS = 8000;
const HISTORY_POLL_MS = 500;
// ignoreBOM keeps a byte order mark on screen: dropping one would hide bytes the record holds.
const textDecoder = () => new TextDecoder('utf-8', { ignoreBOM: true });

/**
 * A status selection as one comparable text. Not `join`: `['']` (No response only) would join to `''`, the same as no
 * selection (history-status-filter).
 */
const statusKeyOf = (statuses: readonly string[]) => JSON.stringify(statuses);

export function App() {
  const [status, setStatus] = useState<StatusView | null>(null);
  // History for the environment and the statuses it was fetched for ('' = All), so a list for one environment or
  // selection is never shown under another (environment-aware-history, history-status-filter; T2.10). `mark` moves
  // whenever the environment's calls change, whatever statuses are selected.
  const [historyList, setHistoryList] = useState<{
    environmentId: string;
    statuses: string;
    calls: CallView[];
    mark: string;
  }>({ environmentId: '', statuses: statusKeyOf([]), calls: [], mark: '' });
  // The History status filter (history-status-filter): codes sorted, '' (No response) last; empty keeps every call.
  const [statuses, setStatusSelection] = useState<string[]>([]);
  const setStatuses = useCallback(
    (next: string[]) => setStatusSelection([...new Set(next)].sort(byStatus)),
    [],
  );
  const statusKey = statusKeyOf(statuses);
  const currentStatuses = useRef(statuses);
  currentStatuses.current = statuses;
  const [result, setResult] = useState<SendResult | null>(null);
  // Where the latest Send or Replay came from, set when it starts (request-header-bar, revision 3): a Send from a form
  // identity, or a Replay with a sequence number. Only one runs at a time (Send gives way to Cancel while in flight).
  const [resultFrom, setResultFrom] = useState<ResultFrom | null>(null);
  // Read by a save that finishes after an await (second code review, 1).
  const resultFromRef = useRef(resultFrom);
  resultFromRef.current = resultFrom;
  // Where an unlinked form came from: the call an Edit copied (request-header-bar, phase 3). Cleared by every other
  // replacement of the form.
  const [origin, setOrigin] = useState<FormOrigin | null>(null);
  const originRef = useRef(origin);
  originRef.current = origin;
  // Orders Edits and Replays, so a replay started after an Edit can be told from one started before.
  const originSeq = useRef(0);
  // The environment a full URL was recorded under, when the select moved to it (screen 11; request-header-bar, phase
  // 4). Cleared at the next send, a form replacement, or the user changing the select (revision 2, R5).
  // The environment's id: the notice shows only while the select still shows it, under its current name (second code
  // review, nit 3).
  const [detected, setDetected] = useState<string | null>(null);
  // Slice 7: the responses to the request of the result shown, and the one picked from them (null: the latest).
  // A response picked from the strip, tagged with the result it was picked under: a pick never outlives its result
  // (code review of responses-strip, 1 and 4).
  const [pickedFor, setPickedFor] = useState<Picked | null>(null);
  // Slice 8: calls deleted but still inside their Undo window are held here, hidden everywhere, and only deleted in
  // the store when their timer ends (author 2026-11-11: "held in the app"). A tab closed inside the window deletes
  // nothing: the call stays.
  const [held, setHeld] = useState<ReadonlySet<string>>(new Set());
  const holdTimers = useRef(new Map<string, number>());
  // One toast per pending delete, and one per failed delete (code review of delete-with-undo, 4).
  const [deleteToasts, setDeleteToasts] = useState<
    { sendId: string; label: string; error?: string }[]
  >([]);
  const dropToast = (sendId: string) =>
    setDeleteToasts((current) => current.filter((t) => t.sendId !== sendId));
  const [inFlightId, setInFlightId] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [form, setForm] = useState<Form>(EMPTY_FORM);
  const [formCurl, setFormCurl] = useState<CurlOutcome | null>(null);
  const [opened, setOpened] = useState<Opened | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);
  const [openedCurl, setOpenedCurl] = useState<CurlOutcome | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [editLoading, setEditLoading] = useState(false);
  const [environments, setEnvironments] = useState<EnvironmentView[]>([]);
  const [environmentId, setEnvironmentId] = useState<string | null>(null);
  const [environmentsError, setEnvironmentsError] = useState<string | null>(
    null,
  );
  const environment = environments.find((e) => e.id === environmentId);
  // The select's value now, for code that runs after an await (environment-aware-history).
  const currentEnvironment = useRef(environmentId);
  currentEnvironment.current = environmentId;
  // Loaded: the list on hand was fetched for the environment and statuses selected now.
  const historyLoaded =
    historyList.environmentId === (environmentId ?? '') &&
    historyList.statuses === statusKey;
  const history = historyLoaded ? historyList.calls : [];
  // The shell (slice 6): which list the sidebar shows, whether the main area shows the request or an opened call, and
  // whether the environments editor is open under the title bar.
  const [sidebarTab, setSidebarTab] = useState<
    'templates' | 'saved' | 'history'
  >('history');
  // Slice 10: templates imported from specs, and the import dialog.
  const [templateSources, setTemplateSources] = useState<TemplateSource[]>([]);
  const [templatesError, setTemplatesError] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importOutcome, setImportOutcome] = useState<string | null>(null);
  const [view, setView] = useState<'workspace' | 'call' | 'results'>(
    'workspace',
  );
  // Where "Back" goes from an opened call: the request, or the search results it was opened from (slice 9).
  const [callReturn, setCallReturn] = useState<'workspace' | 'results'>(
    'workspace',
  );
  // Slice 9: History search. Active while the filters are open or any text or filter is set.
  const [searchText, setSearchText] = useState('');
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  // Search's environment follows the select until the user chooses in the environment facet or removes its chip; any
  // select change and Clear return to following (environment-aware-history). Kept out of `filters`, which turn search on.
  const [searchFollowsSelect, setSearchFollowsSelect] = useState(true);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [searchResult, setSearchResult] = useState<SearchResult | null>(null);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  // Bumped when a delete or a resend lands, so lists that History's newest rows do not change are fetched again (code
  // review of history-search, 1).
  const [dataVersion, setDataVersion] = useState(0);
  const [resendState, setResendState] = useState<{
    busy: boolean;
    error: string | null;
  }>({ busy: false, error: null });
  const searchActive =
    filtersOpen || searchText.trim() !== '' || hasFilters(filters);
  const [environmentsOpen, setEnvironmentsOpen] = useState(false);
  const choiceSaves = useRef<Promise<void>>(Promise.resolve());
  const [savedRequests, setSavedRequests] = useState<SavedRequestListing[]>([]);
  const [folders, setFolders] = useState<SavedRequestFolder[]>([]);
  // The folder the Save buttons file the form into (ADR 0004); null is "No folder".
  const [formFolderId, setFormFolderId] = useState<string | null>(null);
  // The latest rendered value, read by refreshSaved after its request returns (third code review, S5).
  const formFolderIdRef = useRef(formFolderId);
  formFolderIdRef.current = formFolderId;
  // Whether the folder select was changed since the form was opened or saved. Only then does Save send a folder for an
  // existing saved request, so a move made elsewhere is not undone by an unrelated Save (code review CR1).
  const [folderChosen, setFolderChosen] = useState(false);
  const folderChosenRef = useRef(folderChosen);
  folderChosenRef.current = folderChosen;
  // Counts Folder select changes, so a save can tell whether the select changed while it was in flight (fourth code
  // review, T1).
  const folderChoices = useRef(0);
  const [folderError, setFolderError] = useState<string | null>(null);
  const [savedError, setSavedError] = useState<string | null>(null);
  // The saved request the form came from, and the name the Save buttons use (slice 5).
  const [formLink, setFormLink] = useState<{ id: string; name: string } | null>(
    null,
  );
  const formLinkRef = useRef(formLink);
  formLinkRef.current = formLink;
  const [savedName, setSavedName] = useState('');
  // The name field now, for a save that finishes after an await.
  const savedNameRef = useRef(savedName);
  savedNameRef.current = savedName;
  // The saved request as opened or last saved, for "Unsaved changes" (request-header-bar, phase 2). Set with the
  // link and cleared wherever the link is: a form that edits no saved request has nothing to be unsaved against.
  const [baseline, setBaseline] = useState<Baseline | null>(null);

  // Whether the list is current: a call's saved request is called deleted only when a loaded list lacks it (#4).
  const [savedListLoaded, setSavedListLoaded] = useState(false);
  // Kept apart from save and delete errors, so a later successful load clears it (second code review, 10).
  const [savedListError, setSavedListError] = useState<string | null>(null);
  // Resolves the ids of the saved requests now listed, or null when the list could not be loaded.
  const refreshSaved = useCallback(async (): Promise<Set<string> | null> => {
    let listed: Awaited<ReturnType<typeof pigeon.listSavedRequests>>;
    try {
      listed = await pigeon.listSavedRequests();
    } catch (error) {
      listed = { ok: false, message: errorText(error) };
    }
    setSavedListLoaded(listed.ok);
    setSavedListError(listed.ok ? null : listed.message);
    if (listed.ok) {
      setSavedRequests(listed.savedRequests);
      setFolders(listed.folders);
      // A folder deleted since it was chosen is no longer offered: the select falls back to "No folder", and that
      // fallback is not a choice, so Save leaves an existing request where it is (second code review, 1).
      // The check reads the current folder through a ref, so no state is set inside another state's updater (third
      // code review, S5).
      // An open saved request whose select was not changed shows the folder the list has it in, so a move made
      // elsewhere shows here too (fourth code review, T2).
      const ids = new Set(listed.folders.map((f) => f.id));
      const current = formFolderIdRef.current;
      const link = formLinkRef.current;
      const linked = link
        ? listed.savedRequests.find((r) => r.id === link.id)
        : undefined;
      if (linked && !folderChosenRef.current) {
        if (linked.folderId !== current) setFormFolderId(linked.folderId);
      } else if (current !== null && !ids.has(current)) {
        // A chosen folder that is gone: an open saved request shows the folder it is still in, a new form "No folder"
        // (fifth code review, U5).
        setFormFolderId(linked ? linked.folderId : null);
        setFolderChosen(false);
      }
      return new Set(listed.savedRequests.map((r) => r.id));
    }
    return null;
  }, []);

  // The list and the one shown as active at startup. A choice made since is kept while it still exists.
  const refreshEnvironments = useCallback(async (keepChoice: boolean) => {
    let listed: Awaited<ReturnType<typeof pigeon.listEnvironments>>;
    try {
      listed = await pigeon.listEnvironments();
    } catch (error) {
      listed = { ok: false, message: errorText(error) };
    }
    if (!listed.ok) {
      setEnvironmentsError(listed.message);
      return;
    }
    setEnvironments(listed.environments);
    setEnvironmentId((current) =>
      keepChoice &&
      (current === null || listed.environments.some((e) => e.id === current))
        ? current
        : listed.activeId,
    );
  }, []);
  // A result from an environment action: the reason on failure, and the list read again either way.
  // A call the server does not answer counts as a failure with its reason (code review 2026-11-20, finding 2).
  const afterEnvironmentChange = async (call: Promise<MutationResult>) => {
    const done = await call.catch(
      (error: unknown): MutationResult => ({
        ok: false,
        message: errorText(error),
      }),
    );
    setEnvironmentsError(done.ok ? null : done.message);
    await refreshEnvironments(true);
    return done.ok;
  };

  // Never rejects: a failure is shown above the list (review #3).
  const refreshHistory = useCallback(async () => {
    try {
      const asked = currentEnvironment.current;
      const askedStatuses = currentStatuses.current;
      const listed = await pigeon.listCalls({
        ...(asked === null ? {} : { environmentId: asked }),
        ...(askedStatuses.length === 0 ? {} : { statuses: askedStatuses }),
      });
      // A list for an environment or a selection no longer chosen is dropped; the change fetches its own.
      if (
        currentEnvironment.current !== asked ||
        statusKeyOf(currentStatuses.current) !== statusKeyOf(askedStatuses)
      ) {
        return;
      }
      if (listed.ok) {
        setHistoryList({
          environmentId: asked ?? '',
          statuses: statusKeyOf(askedStatuses),
          calls: listed.calls,
          mark: listed.mark,
        });
        setHistoryError(null);
      } else {
        setHistoryError(listed.message);
      }
    } catch (error) {
      setHistoryError(String((error as Error)?.message ?? error));
    }
  }, []);

  useEffect(() => {
    let active = true;
    const poll = async () => {
      let next: StatusView;
      try {
        next = await pigeon.dbStatus();
      } catch (error) {
        next = { status: 'unreachable', message: errorText(error) };
      }
      if (active) setStatus(next);
    };
    void poll();
    const timer = setInterval(poll, STATUS_POLL_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  // Again whenever the select changes: History shows the selected environment's calls, or every call for All.
  useEffect(() => {
    if (status?.status === 'up') void refreshHistory();
  }, [status?.status, refreshHistory, environmentId, statusKey]);

  useEffect(() => {
    if (status?.status === 'up') void refreshEnvironments(false);
  }, [status?.status, refreshEnvironments]);

  useEffect(() => {
    if (status?.status === 'up') void refreshSaved();
  }, [status?.status, refreshSaved]);

  const refreshTemplates = useCallback(async () => {
    try {
      const listed = await pigeon.listTemplates();
      if (listed.ok) {
        setTemplateSources(listed.sources);
        setTemplatesError(null);
      } else {
        setTemplatesError(listed.message);
      }
    } catch (error) {
      setTemplatesError(errorText(error));
    }
  }, []);
  useEffect(() => {
    if (status?.status === 'up') void refreshTemplates();
  }, [status?.status, refreshTemplates]);

  // The send document is inserted in main shortly after Send is pressed; re-fetch while the send
  // is in flight so its row appears as "in flight".
  useEffect(() => {
    if (!inFlightId) return;
    const timer = setInterval(() => void refreshHistory(), HISTORY_POLL_MS);
    return () => clearInterval(timer);
  }, [inFlightId, refreshHistory]);

  // Send and Replay differ only in what they ask main to do.
  const run = async (
    invoke: (clientRequestId: string) => Promise<SendResult>,
    from: { form: number } | { replay: number },
  ) => {
    endPendingEdit();
    const clientRequestId = crypto.randomUUID();
    setInFlightId(clientRequestId);
    setResultFrom(from);
    setDetected(null);
    setResult(null);
    // An Edit made while this runs puts a copy in place of the form it ran for; its result is no response of the copy
    // or of whatever the copy becomes, so it is not shown (third code review, 1). It is recorded in History as always.
    const editsAtStart = originSeq.current;
    const land = (landed: SendResult) => {
      if (originSeq.current === editsAtStart) setResult(landed);
    };
    try {
      land(await invoke(clientRequestId));
    } catch (error) {
      // A rejected invoke is shown, not swallowed (review #2).
      land({
        ok: false,
        error: { kind: 'unexpected', message: errorText(error) },
      });
    } finally {
      setInFlightId(null);
      await refreshHistory();
      // A send changes what the filtered views list even when the History list it filters does not (environment-aware-
      // history, A3): every view keyed on historyMark refetches.
      setDataVersion((v) => v + 1);
    }
  };

  // The latest Edit decides what the form loads: reading a stored body takes one IPC call per page, and an
  // earlier read finishing later must not replace it (plan.md, phase 6; T2.10). Opening a call also ends a
  // pending Edit, so its result or error never lands under another call.
  // A change to the form or a send also ends it, so a slow read never replaces what was typed meanwhile (code
  // review, 2).
  const latestEdit = useRef(0);
  // The same for opening a saved request: a change to the form, a send or an Edit ends a pending open (code review #2).
  const latestSavedOpen = useRef(0);
  // Bumped whenever the form is replaced (New, an open, an Edit), not when it is typed in. A save that finishes after
  // the form was replaced does not link the new form to what it saved (code review #1).
  const formIdentity = useRef(0);
  const endPendingEdit = () => {
    latestEdit.current += 1;
    latestSavedOpen.current += 1;
    setEditLoading(false);
  };
  const changeForm = (next: Form) => {
    endPendingEdit();
    setForm(next);
  };
  // Opening something over an Edit copy: the response under the copy (a replay's) is no response of what opens
  // (fourth code review, nit 2). Other forms keep the previous response, as before this change.
  const leaveCopy = () => {
    if (originRef.current?.kind === 'call') {
      setResult(null);
      setPickedFor(null);
    }
  };
  const editCall = async (
    send: Opened['send'],
    completion: Opened['completion'],
    state: Opened['state'],
  ) => {
    const { request } = send;
    latestSavedOpen.current += 1;
    const thisEdit = ++latestEdit.current;
    let storedBody: Uint8Array | undefined;
    if (
      request.body &&
      'fileId' in request.body &&
      isMultipart(request.headers)
    ) {
      setEditError(null);
      setEditLoading(true);
      try {
        storedBody = await readWholeBody(request.body);
      } catch (error) {
        if (thisEdit !== latestEdit.current) return;
        setEditLoading(false);
        setEditError(errorText(error));
        return;
      }
      if (thisEdit !== latestEdit.current) return;
      setEditLoading(false);
    }
    let loaded: ReturnType<typeof formFromCall>;
    try {
      // A call sent against an environment loads its path (plan revision 2, W1).
      loaded = formFromCall(request, {
        storedBody,
        ...(send.environment ? { environment: send.environment } : {}),
      });
    } catch (error) {
      setEditError(errorText(error));
      return;
    }
    setEditError(null);
    // Edit of a call is unlinked: Save then creates a new saved request (author, 2026-11-10).
    formIdentity.current += 1;
    // The banner names the call; the response area shows "Not sent yet" until a response belongs to the copy
    // (screen 10). A send still in flight from the form before keeps its own origin, so it does not fill it.
    setOrigin(callOrigin(send, completion, state, ++originSeq.current));
    setDetected(null);
    setResult(null);
    setPickedFor(null);
    setFormLink(null);
    setBaseline(null);
    setFormFolderId(null);
    setFolderChosen(false);
    setSavedName('');
    setForm({ ...loaded, method: loaded.method as Method });
    setFormCurl(null);
    showRequest();
  };

  // A template opens into the form unlinked, as Edit of a call does (roadmap M2 decision).
  // The latest open or form change wins, as for saved requests (T2.10; code review of openapi-import, 3).
  const openTemplate = async (id: string) => {
    endPendingEdit();
    const thisOpen = ++latestSavedOpen.current;
    const got = await pigeon.getTemplate(id).catch(
      (error: unknown): GetTemplateResult => ({
        ok: false,
        message: errorText(error),
      }),
    );
    if (thisOpen !== latestSavedOpen.current) return;
    if (!got.ok || !got.template) {
      setTemplatesError(
        got.ok ? 'That template no longer exists' : got.message,
      );
      return;
    }
    setTemplatesError(null);
    formIdentity.current += 1;
    leaveCopy();
    // The notice names the template's source, from the list the sidebar shows (A3); the template's name otherwise.
    const listed = templateSources
      .flatMap((source) => source.templates.map((t) => ({ source, t })))
      .find(({ t }) => t.id === id);
    setOrigin(
      listed
        ? {
            kind: 'template',
            sourceName: listed.source.name,
            directory: listed.t.directory,
            method: listed.t.method,
            path: listed.t.path,
          }
        : {
            kind: 'template',
            sourceName: '',
            directory: '',
            method: got.template.request.method,
            path: got.template.request.url,
            templateName: got.template.name,
          },
    );
    setDetected(null);
    setFormLink(null);
    setBaseline(null);
    setFormFolderId(null);
    setFolderChosen(false);
    setSavedName('');
    setForm({
      ...got.template.request,
      method: got.template.request.method as Method,
    });
    setFormCurl(null);
    showRequest();
  };

  // Saved requests (slice 5). The latest open decides what the form holds, whichever answer arrives last (T2.10).
  const openSaved = async (id: string) => {
    endPendingEdit();
    const thisOpen = ++latestSavedOpen.current;
    let got: Awaited<ReturnType<typeof pigeon.getSavedRequest>>;
    try {
      got = await pigeon.getSavedRequest(id);
    } catch (error) {
      got = { ok: false, message: errorText(error) };
    }
    if (thisOpen !== latestSavedOpen.current) return;
    if (!got.ok || !got.savedRequest) {
      setSavedError(
        got.ok ? 'That saved request no longer exists' : got.message,
      );
      // The error shows in the workspace's saved bar (code review of workspace-shell, 3).
      setView('workspace');
      return;
    }
    const { savedRequest } = got;
    setSavedError(null);
    formIdentity.current += 1;
    leaveCopy();
    setOrigin(null);
    setDetected(null);
    setForm({ ...savedRequest.request });
    setFormLink({ id: savedRequest.id, name: savedRequest.name });
    // The form and the baseline come from the same saved request, so an opened request shows nothing unsaved (Q4).
    setBaseline({
      name: savedRequest.name,
      folderId: savedRequest.folderId,
      // Compared as Save stores it, as the form side is (third code review, nit 3).
      request: requestOf(savedRequest.request),
    });
    setFormFolderId(savedRequest.folderId);
    setFolderChosen(false);
    // A folder made elsewhere since the list was loaded has no option yet: load it, so the select shows it (second code
    // review, 8).
    if (
      savedRequest.folderId !== null &&
      !folders.some((f) => f.id === savedRequest.folderId)
    ) {
      void refreshSaved();
    }
    setSavedName(savedRequest.name);
    setFormCurl(null);
    showRequest();
  };
  // One save at a time: Save and Save as new are unavailable while one is in flight (second code review, 1).
  const [saving, setSaving] = useState(false);
  const saveForm = async (asNew: boolean) => {
    const identity = formIdentity.current;
    const choice = folderChoices.current;
    const submittedName = savedName;
    const submittedRequest = requestOf(form);
    // A new saved request is filed where the select says; an existing one only when the select was changed (CR1).
    const sendsFolder = !formLink || asNew || folderChosen;
    setSaving(true);
    const done = await pigeon
      .saveSavedRequest({
        ...(formLink && !asNew ? { id: formLink.id } : {}),
        name: submittedName,
        request: submittedRequest,
        ...(sendsFolder ? { folderId: formFolderId } : {}),
      })
      .catch((error: unknown) => ({
        ok: false as const,
        message: errorText(error),
      }))
      .finally(() => setSaving(false));
    if (!done.ok) {
      setSavedError(done.message);
      // The chosen folder may be gone: reloading drops it from the select (plan revision 2).
      await refreshSaved();
      return;
    }
    setSavedError(null);
    if (identity === formIdentity.current) {
      setFormLink({ id: done.id, name: done.name });
      // A form that is now linked is no longer an unlinked copy: the banner, the chip, the template notice and "Not sent
      // yet" go (code review of request-header-bar, 1; author: "Save ends the copy display").
      // A response held back while the copy showed "Not sent yet" is not this saved request's either: it goes too
      // (second code review, 1).
      // A replay's response is not the saved request's either, whichever call it replayed (third code review, nit 2).
      const from = resultFromRef.current;
      if (
        originRef.current?.kind === 'call' &&
        !(from && 'form' in from && from.form === identity)
      ) {
        setResult(null);
        setPickedFor(null);
      }
      setOrigin(null);
      // What was saved is what "Unsaved changes" now compares against. The store trims the name; the field shows the
      // stored name unless it was typed in while the save was in flight (plan revision 3, Q3).
      setBaseline((current) => ({
        name: done.name,
        folderId: sendsFolder ? formFolderId : (current?.folderId ?? null),
        request: submittedRequest,
      }));
      if (savedNameRef.current === submittedName) setSavedName(done.name);
      // A folder chosen while the save was in flight stays chosen, so the next Save sends it (T1).
      if (choice === folderChoices.current) setFolderChosen(false);
    }
    await refreshSaved();
  };
  const newForm = () => {
    setView('workspace');
    formIdentity.current += 1;
    setOrigin(null);
    setDetected(null);
    changeForm(EMPTY_FORM);
    setFormLink(null);
    setBaseline(null);
    setFormFolderId(null);
    setFolderChosen(false);
    setSavedName('');
    setFormCurl(null);
  };
  const renameFolder = async (id: string, name: string): Promise<boolean> => {
    const done = await pigeon
      .renameSavedRequestFolder({ id, name })
      .catch((error: unknown) => ({
        ok: false as const,
        message: errorText(error),
      }));
    setFolderError(done.ok ? null : done.message);
    await refreshSaved();
    return done.ok;
  };
  // Deletes the folder and its saved requests; the list asked first, naming how many (author: "Delete them too").
  const deleteFolder = async (id: string) => {
    const done = await pigeon
      .deleteSavedRequestFolder(id)
      .catch((error: unknown) => ({
        ok: false as const,
        message: errorText(error),
      }));
    setFolderError(done.ok ? null : done.message);
    // The form no longer edits a saved request that went with the folder. Which ones went is read from the list after
    // the delete, not from this tab's copy, which may be out of date (second code review, 7).
    const listed = await refreshSaved();
    if (done.ok && listed) {
      const link = formLinkRef.current;
      setFormLink((current) =>
        current && !listed.has(current.id) ? null : current,
      );
      // The baseline goes with the link it was taken for (plan, phase 2; review F1).
      if (link && !listed.has(link.id)) setBaseline(null);
    }
  };
  const createFolder = async (name: string): Promise<boolean> => {
    const done = await pigeon
      .createSavedRequestFolder(name)
      .catch((error: unknown) => ({
        ok: false as const,
        message: errorText(error),
      }));
    setFolderError(done.ok ? null : done.message);
    await refreshSaved();
    return done.ok;
  };
  const deleteSaved = async (id: string) => {
    const done = await pigeon
      .deleteSavedRequest(id)
      .catch((error: unknown) => ({
        ok: false as const,
        message: errorText(error),
      }));
    setSavedError(done.ok ? null : done.message);
    if (!done.ok) setView('workspace');
    // The form no longer edits a saved request that is gone.
    if (done.ok) {
      setFormLink((current) => (current?.id === id ? null : current));
      if (formLinkRef.current?.id === id) setBaseline(null);
    }
    await refreshSaved();
  };

  // The latest click decides what is open, whichever answer arrives last.
  const latestOpen = useRef(0);
  const openCall = async (sendId: string) => {
    const thisOpen = ++latestOpen.current;
    endPendingEdit();
    // From the call view the way back stays as it was (code review of history-search, 3).
    if (view !== 'call') {
      setCallReturn(view === 'results' ? 'results' : 'workspace');
    }
    setView('call');
    setOpenedCurl(null);
    setEditError(null);
    setOpenError(null);
    try {
      const got = await pigeon.getCall(sendId);
      if (thisOpen !== latestOpen.current) return;
      if (!got.ok) {
        setOpened(null);
        setOpenError(got.message);
      } else if (!got.call || got.call.state === 'unreadable') {
        setOpened(null);
        setOpenError(got.call ? got.call.error : 'Call not found');
      } else {
        setOpened(got.call);
      }
    } catch (error) {
      if (thisOpen !== latestOpen.current) return;
      setOpened(null);
      setOpenError(errorText(error));
    }
  };

  // The panel renders below the history list, which can be longer than the window: without this, a
  // click on a row appears to do nothing (found in the author's packaged-app check).
  const openedRegion = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (opened || openError) {
      openedRegion.current?.scrollIntoView({ block: 'start' });
    }
  }, [opened, openError]);

  // The panel's Replay and Edit act on the form and the result, which sit above the history list.
  const requestRegion = useRef<HTMLDivElement>(null);
  // The workspace is display:none until the view change commits, so the scroll waits for it (code review of
  // workspace-shell, 2).
  const [requestScroll, setRequestScroll] = useState(0);
  const showRequest = () => {
    setView('workspace');
    setRequestScroll((n) => n + 1);
  };
  useLayoutEffect(() => {
    if (requestScroll > 0) {
      requestRegion.current?.scrollIntoView({ block: 'start' });
    }
  }, [requestScroll]);
  const resultRegion = useRef<HTMLDivElement>(null);

  const canSend = status?.status === 'up';
  const notHeld = (call: CallView) =>
    call.state === 'unreadable' || !held.has(call.send._id);
  const shownHistory = history.filter(notHeld);

  // The strips refresh when History changes: a send, a replay or a completion lands there first (slice 7).
  // The server's mark ignores the status selection, so the views below refetch whatever is selected
  // (history-status-filter).
  const historyMark = `${dataVersion}:${historyList.mark}`;
  // "Split by auth" narrows both strips to the calls sent with the same auth (history-grouping).
  const [splitPreference, setSplitPreference] = usePreference(
    'dp.splitByAuth',
    ['false', 'true'],
    'false',
  );
  const splitByAuth = splitPreference === 'true';
  const resultAuth = result?.ok
    ? (authOf(result.send.request.headers) ?? null)
    : null;
  const resultKey = result?.ok
    ? {
        ...requestKeyOf(
          result.send.request.method as Method,
          result.send.request.url,
        ),
        ...(splitByAuth ? { auth: resultAuth?.value ?? '' } : {}),
      }
    : null;
  // The strips and groups follow the select: only calls recorded under the selected environment (environment-aware-
  // history). Absent for All.
  const inSelected = environmentId === null ? {} : { environmentId };
  const responsesList = useResponses(
    resultKey && { ...resultKey, ...inSelected },
    historyMark,
  );
  // The call on screen when it is not recorded under the selected environment: the strip leaves it out and says so.
  const resultOutside =
    result?.ok && environment && result.send.environment?.id !== environment.id
      ? environment.name
      : undefined;
  const responses = responsesList.calls.filter(notHeld);
  // Again when the responses strip first appears: it loads after the result and pushes the body down (slice 7).
  const hasResponses = responses.length > 0;
  useEffect(() => {
    if (result) resultRegion.current?.scrollIntoView({ block: 'nearest' });
  }, [result, hasResponses]);
  // History grouped by request, the default, or by day; kept in this browser (history-grouping).
  const [grouping, setGrouping] = usePreference(
    'dp.history.grouping',
    ['request', 'day'],
    'request',
  );
  const groupsList = useRequestGroups(
    grouping === 'request',
    splitByAuth,
    environmentId,
    statuses,
    historyMark,
  );
  // The options of the History status filter: the statuses of the environment's calls, with counts.
  // Not fetched while a search runs: the search's own status facet is shown then (code review 6).
  const statusCodes = useStatusCodes(!searchActive, environmentId, historyMark);
  // One group is expanded at a time; its calls are listed as a strip's are, tagged with its key (T2.10).
  const [expandedGroup, setExpandedGroup] = useState<{
    method: Method;
    path: string;
    auth?: string;
  } | null>(null);
  const expandedText = expandedGroup ? groupKeyText(expandedGroup) : '';
  const expandedOpen =
    expandedGroup !== null &&
    grouping === 'request' &&
    (groupsList.groups ?? []).some(
      (g) => groupText(g, splitByAuth) === expandedText,
    );
  // Filtered on the server like the group's count, before the responses limit (code review 3).
  const expandedList = useResponses(
    expandedOpen
      ? {
          ...expandedGroup,
          ...inSelected,
          ...(statuses.length === 0 ? {} : { statuses }),
        }
      : null,
    historyMark,
  );
  const openedAuth = opened
    ? (authOf(opened.send.request.headers) ?? null)
    : null;
  const openedKey = opened
    ? {
        ...requestKeyOf(
          opened.send.request.method as Method,
          opened.send.request.url,
        ),
        ...(splitByAuth ? { auth: openedAuth?.value ?? '' } : {}),
      }
    : null;
  const otherList = useResponses(
    openedKey && { ...openedKey, ...inSelected },
    historyMark,
  );
  const picked =
    result?.ok && pickedFor?.resultId === result.send._id ? pickedFor : null;

  const unhold = (sendId: string) =>
    setHeld((current) => {
      const next = new Set(current);
      next.delete(sendId);
      return next;
    });
  // Hides the call at once and deletes it in the store after the Undo window (slice 8).
  const deleteLater = (call: {
    state: ReadableCall['state'];
    send: { _id: string; request: { method: string; url: string } };
  }) => {
    const sendId = call.send._id;
    if (holdTimers.current.has(sendId) || call.state === 'in-flight') return;
    const label = `${call.send.request.method} ${requestKeyOf(call.send.request.method, call.send.request.url).path}`;
    setHeld((current) => new Set(current).add(sendId));
    setDeleteToasts((current) => [
      ...current.filter((t) => t.sendId !== sendId),
      { sendId, label },
    ]);
    if (opened?.send._id === sendId) {
      setOpened(null);
      // Only the call view leaves; the results stay (code review of history-search, 2).
      if (view === 'call') setView(callReturn);
    }
    if (pickedFor?.sendId === sendId) setPickedFor(null);
    const timer = window.setTimeout(() => {
      holdTimers.current.delete(sendId);
      // The window has passed: Undo is no longer offered (code review of delete-with-undo, 5).
      dropToast(sendId);
      void (async () => {
        const done = await pigeon.deleteCall(sendId).catch(
          (error: unknown): MutationResult => ({
            ok: false,
            message: errorText(error),
          }),
        );
        if (!done.ok) {
          unhold(sendId);
          setDeleteToasts((current) => [
            ...current,
            { sendId, label, error: done.message },
          ]);
          return;
        }
        await refreshHistory();
        setDataVersion((v) => v + 1);
        unhold(sendId);
      })();
    }, UNDO_WINDOW_MS);
    holdTimers.current.set(sendId, timer);
  };
  const undoDelete = (sendId: string) => {
    const timer = holdTimers.current.get(sendId);
    if (timer === undefined) return;
    window.clearTimeout(timer);
    holdTimers.current.delete(sendId);
    unhold(sendId);
    dropToast(sendId);
  };

  const searchFilters: Filters = searchFollowsSelect
    ? {
        ...filters,
        environmentIds: environmentId === null ? [] : [environmentId],
      }
    : filters;
  const changeSearchFilters = (next: Filters) => {
    const sameEnvironment =
      next.environmentIds.join('\n') ===
      searchFilters.environmentIds.join('\n');
    if (searchFollowsSelect && sameEnvironment) {
      setFilters({ ...next, environmentIds: [] });
    } else {
      setSearchFollowsSelect(false);
      setFilters(next);
    }
  };
  useEffect(() => {
    setSearchFollowsSelect(true);
    setFilters((current) =>
      current.environmentIds.length === 0
        ? current
        : { ...current, environmentIds: [] },
    );
  }, [environmentId]);
  // Slice 9: the search runs 250 ms after the last change, and again whenever History changes.
  const searchKey = JSON.stringify([
    searchText.trim(),
    searchFilters,
    statuses,
  ]);
  // Folder names and which folder each saved request is in: a change re-runs an active search, so the Folder facet and
  // its results follow folder creates, renames, deletes and moves (third code review, S4).
  // Built only when the list changes, not on every render (fourth code review, T5).
  const folderKey = useMemo(
    () =>
      JSON.stringify([folders, savedRequests.map((r) => [r.id, r.folderId])]),
    [folders, savedRequests],
  );
  useEffect(() => {
    if (!searchActive) {
      setSearchResult(null);
      setSelected(new Set());
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      pigeon
        .searchCalls(queryOf(searchText, searchFilters, statuses))
        .then((found) => {
          if (active) setSearchResult(found);
        })
        .catch((error: unknown) => {
          if (active) setSearchResult({ ok: false, message: errorText(error) });
        });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [searchActive, searchKey, historyMark, folderKey]);
  // Turning the search on shows its results; turning it off returns to the request.
  useEffect(() => {
    if (searchActive) {
      setView((current) => (current === 'workspace' ? 'results' : current));
    } else {
      setView((current) => (current === 'results' ? 'workspace' : current));
      setCallReturn('workspace');
    }
  }, [searchActive]);
  const clearSearch = () => {
    setSearchText('');
    setFilters(NO_FILTERS);
    setSearchFollowsSelect(true);
    setFiltersOpen(false);
    setSelected(new Set());
  };
  // Resend is a replay: each creates a new record, one after the other (slice 9).
  const resendCalls = async (sendIds: string[]) => {
    if (resendState.busy) return;
    setResendState({ busy: true, error: null });
    const failures: string[] = [];
    for (const sendId of sendIds) {
      try {
        const done = await pigeon.replay({
          clientRequestId: crypto.randomUUID(),
          sendId,
        });
        if (!done.ok) failures.push(done.error.message);
      } catch (error) {
        failures.push(errorText(error));
      }
    }
    setSelected(new Set());
    setResendState({
      busy: false,
      error:
        failures.length === 0
          ? null
          : `${failures.length} of ${sendIds.length} could not be resent: ${failures[0]}`,
    });
    await refreshHistory();
    setDataVersion((v) => v + 1);
  };

  const editFromResults = async (sendId: string) => {
    const got = await pigeon.getCall(sendId).catch(() => null);
    if (got?.ok && got.call && got.call.state !== 'unreadable') {
      await editCall(got.call.send, got.call.completion, got.call.state);
    }
  };

  // Picking a response loads its completion; the latest is the result itself.
  const latestPick = useRef(0);
  const pickResponse = async (sendId: string) => {
    if (!result?.ok) return;
    const resultId = result.send._id;
    const thisPick = ++latestPick.current;
    if (sendId === resultId) {
      setPickedFor(null);
      return;
    }
    setPickedFor({ resultId, sendId, completion: null, state: 'loading' });
    let next: Picked;
    try {
      const got = await pigeon.getCall(sendId);
      const call = got.ok ? got.call : null;
      next =
        call && call.state !== 'unreadable'
          ? {
              resultId,
              sendId,
              completion: call.completion ?? null,
              state: call.state,
            }
          : {
              resultId,
              sendId,
              completion: null,
              state: 'failed',
              message: !got.ok
                ? got.message
                : call
                  ? call.error
                  : 'Call not found',
            };
    } catch (error) {
      next = {
        resultId,
        sendId,
        completion: null,
        state: 'failed',
        message: errorText(error),
      };
    }
    if (thisPick === latestPick.current) setPickedFor(next);
  };

  const inFlight = inFlightId !== null;
  // An Edit copy shows "Not sent yet" until a response belongs to it: one sent from this form, or a replay started
  // after the Edit (author: "Show replay result, keep banner"; plan revision 3).
  const notSent =
    origin?.kind === 'call' &&
    !belongsToCopy(resultFrom, origin, formIdentity.current);
  // The banner's status follows the call while History lists it, so a copy of a call in flight shows how it ended
  // (second code review, nit 6); the status taken at Edit otherwise.
  const copiedCall =
    origin?.kind === 'call'
      ? history.find(
          (c): c is ReadableCall =>
            c.state !== 'unreadable' && c.send._id === origin.sendId,
        )
      : undefined;
  const bannerStatus =
    origin?.kind !== 'call'
      ? ''
      : copiedCall
        ? statusOf(copiedCall.completion, copiedCall.state)
        : origin.status;
  const detectedName =
    detected !== null && detected === environmentId
      ? environments.find((e) => e.id === detected)?.name
      : undefined;

  // environment-aware-history: a full URL recorded under an environment moves the select to it, as a choice would, unless
  // the select was changed while the send was in flight (the user's choice wins; state after an await, slice 5).
  const followDetected = (
    sent: SendResult,
    url: string,
    sentWith: string | null,
    sentFrom: number,
  ) => {
    if (!sent.ok || isPath(url)) return;
    const detected = sent.send.environment?.id;
    if (
      detected === undefined ||
      detected === sentWith ||
      currentEnvironment.current !== sentWith ||
      !environments.some((e) => e.id === detected)
    ) {
      return;
    }
    // The notice describes the form that sent; a form put in its place meanwhile did not (code review, 2). The select
    // still moves, as it did before the notice existed.
    if (sentFrom === formIdentity.current) {
      setDetected(detected);
    }
    chooseEnvironment(detected);
  };

  const chooseEnvironment = (id: string | null) => {
    setEnvironmentId(id);
    // Only what the select shows at the next start; a send names its environment itself (B1). Saved one after
    // another, so the last choice is the one stored (code review #5).
    choiceSaves.current = choiceSaves.current.then(async () => {
      // A failure is shown and does not stop later choices (second code review, 5).
      try {
        const done = await pigeon.setActiveEnvironment(id);
        setEnvironmentsError(done.ok ? null : done.message);
      } catch (error) {
        setEnvironmentsError(errorText(error));
      }
    });
  };

  return (
    <div className="app">
      <header className="title-bar">
        <div className="brand">
          <Logo />
          <h1>DigitalPigeon</h1>
        </div>
        <span className="spacer" />
        <select
          aria-label="Environment"
          className="environment-select"
          value={environmentId ?? ''}
          onChange={(e) => {
            // A choice by the user ends the notice; the move made by followDetected does not (revision 2, R5).
            setDetected(null);
            chooseEnvironment(e.target.value || null);
          }}
        >
          <option value="">All</option>
          {environments.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name} — {e.baseUrl}
            </option>
          ))}
        </select>
        <button
          type="button"
          aria-expanded={environmentsOpen}
          onClick={() => setEnvironmentsOpen((open) => !open)}
        >
          Environments
        </button>
      </header>
      {environmentsError ? (
        // Outside the editor, so a failed choice in the title bar shows with the editor closed (code review of
        // workspace-shell, 1).
        <p
          data-testid="environments-error"
          role="alert"
          className="error environments-error"
        >
          {environmentsError}
        </p>
      ) : null}
      {environmentsOpen ? (
        <div className="environments-panel">
          <EnvironmentsEditor
            environments={environments}
            onSave={(input) =>
              afterEnvironmentChange(pigeon.saveEnvironment(input))
            }
            onDelete={(id) =>
              afterEnvironmentChange(pigeon.deleteEnvironment(id))
            }
          />
        </div>
      ) : null}
      <div className="body">
        <aside className="sidebar">
          <div role="tablist" aria-label="Sidebar" className="sidebar-tabs">
            <button
              type="button"
              role="tab"
              id="tab-templates"
              aria-selected={sidebarTab === 'templates'}
              aria-controls="panel-templates"
              onClick={() => setSidebarTab('templates')}
            >
              Templates
            </button>
            <button
              type="button"
              role="tab"
              id="tab-saved"
              aria-selected={sidebarTab === 'saved'}
              aria-controls="panel-saved"
              onClick={() => setSidebarTab('saved')}
            >
              Saved
            </button>
            <button
              type="button"
              role="tab"
              id="tab-history"
              aria-selected={sidebarTab === 'history'}
              aria-controls="panel-history"
              onClick={() => setSidebarTab('history')}
            >
              History
            </button>
          </div>
          <div
            role="tabpanel"
            id="panel-templates"
            aria-labelledby="tab-templates"
            className="sidebar-panel"
            hidden={sidebarTab !== 'templates'}
          >
            <TemplatesTree
              sources={templateSources}
              error={templatesError}
              outcome={importOutcome}
              onImport={() => {
                setImportOutcome(null);
                setImportOpen(true);
              }}
              onOpen={(id) => void openTemplate(id)}
            />
          </div>
          <div
            role="tabpanel"
            id="panel-saved"
            aria-labelledby="tab-saved"
            className="sidebar-panel"
            hidden={sidebarTab !== 'saved'}
          >
            <SavedRequestList
              savedRequests={savedRequests}
              folders={folders}
              folderError={folderError}
              onClearFolderError={() => setFolderError(null)}
              onCreateFolder={createFolder}
              onRenameFolder={renameFolder}
              onDeleteFolder={deleteFolder}
              onOpen={(id) => void openSaved(id)}
              onDelete={(id) => void deleteSaved(id)}
            />
          </div>
          <div
            role="tabpanel"
            id="panel-history"
            aria-labelledby="tab-history"
            className="sidebar-panel"
            hidden={sidebarTab !== 'history'}
          >
            <div className="search-box">
              <input
                type="search"
                aria-label="Search history"
                placeholder="Search URL, body or header…"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
              />
              {searchActive ? null : (
                <button type="button" onClick={() => setFiltersOpen(true)}>
                  Filters
                </button>
              )}
            </div>
            {/* While a search runs, its status facet: counts under the text and the other filters. */}
            <StatusFilter
              options={
                searchActive
                  ? searchResult?.ok
                    ? searchResult.facets.status
                    : null
                  : statusCodes.options
              }
              error={
                searchActive
                  ? searchResult && !searchResult.ok
                    ? searchResult.message
                    : null
                  : statusCodes.error
              }
              selected={statuses}
              onChange={setStatuses}
            />
            {searchActive ? (
              <SearchFilters
                filters={searchFilters}
                facets={searchResult?.ok ? searchResult.facets : null}
                savedRequests={savedRequests}
                folders={folders}
                showResults={view !== 'results'}
                onChange={changeSearchFilters}
                onShowResults={() => setView('results')}
                onClear={clearSearch}
              />
            ) : (
              <HistoryList
                calls={shownHistory}
                loaded={historyLoaded}
                statusFiltered={statuses.length > 0}
                error={historyError}
                onOpen={(sendId) => void openCall(sendId)}
                onDelete={deleteLater}
                grouping={grouping}
                onGrouping={setGrouping}
                splitByAuth={splitByAuth}
                onSplitByAuth={(on) =>
                  setSplitPreference(on ? 'true' : 'false')
                }
                groups={groupsList}
                expandedText={expandedOpen ? expandedText : ''}
                expandedCalls={expandedList.calls.filter(
                  (c): c is ReadableCall =>
                    c.state !== 'unreadable' && notHeld(c),
                )}
                expandedError={expandedList.error}
                onExpand={(g) =>
                  setExpandedGroup((current) => {
                    const next = {
                      method: g.method as Method,
                      path: g.path,
                      ...(splitByAuth ? { auth: g.auth?.value ?? '' } : {}),
                    };
                    return current &&
                      groupKeyText(current) === groupKeyText(next)
                      ? null
                      : next;
                  })
                }
              />
            )}
          </div>
        </aside>
        <main className="main">
          <div className="workspace" hidden={view !== 'workspace'}>
            {opened ? (
              <button
                type="button"
                className="back"
                onClick={() => setView('call')}
              >
                <span aria-hidden="true">←</span> Back to the call
              </button>
            ) : null}
            <div ref={requestRegion} className="request">
              {origin?.kind === 'call' ? (
                <EditBanner
                  origin={origin}
                  status={bannerStatus}
                  onOpen={() => void openCall(origin.sendId)}
                />
              ) : null}
              <SaveBar
                name={savedName}
                unlinkedCopy={origin?.kind === 'call'}
                link={formLink}
                folders={folders}
                folderId={formFolderId}
                unsaved={
                  formLink && baseline
                    ? changedParts(baseline, {
                        name: savedName,
                        folderId: formFolderId,
                        folderChosen,
                        // Compared as Save stores it: nameless rows and unpicked files are not saved (requestOf).
                        request: requestOf(form),
                      })
                    : []
                }
                onFolder={(id) => {
                  folderChoices.current += 1;
                  setFormFolderId(id);
                  setFolderChosen(true);
                }}
                saving={saving}
                error={savedError ?? savedListError}
                onName={setSavedName}
                onSave={() => void saveForm(false)}
                onSaveAsNew={() => void saveForm(true)}
                onNew={newForm}
              />
              <RequestForm
                form={form}
                replaced={formIdentity.current}
                environment={environment}
                notice={
                  <>
                    {origin?.kind === 'template' ? (
                      <TemplateNotice origin={origin} />
                    ) : null}
                    {detectedName === undefined ? null : (
                      <DetectedNotice name={detectedName} />
                    )}
                  </>
                }
                onChange={changeForm}
                canSend={canSend}
                inFlight={inFlight}
                onSend={() =>
                  run(
                    async (clientRequestId) => {
                      const request = requestOf(form);
                      const sentWith = environmentId;
                      const sentFrom = formIdentity.current;
                      const sent = await pigeon.send({
                        clientRequestId,
                        ...request,
                        environmentId,
                        ...(formLink ? { savedRequestId: formLink.id } : {}),
                      });
                      followDetected(sent, request.url, sentWith, sentFrom);
                      return sent;
                    },
                    { form: formIdentity.current },
                  )
                }
                onCancel={() => inFlightId && pigeon.cancel(inFlightId)}
                onCopyCurl={async () =>
                  setFormCurl(
                    await exportCurl(() => {
                      const request = requestOf(form);
                      return buildWireRequest({
                        ...request,
                        url: composeUrl(request.url, environment),
                      });
                    }),
                  )
                }
              />
              <CurlView testId="form-curl" outcome={formCurl} />
            </div>
            <div ref={resultRegion}>
              {notSent ? (
                <NotSentPanel />
              ) : (
                <ResultView
                  result={result}
                  picked={picked}
                  deleted={result?.ok === true && held.has(result.send._id)}
                  strip={
                    responsesList.error ? (
                      <p data-testid="responses-error" className="error">
                        Responses to this request could not be loaded:{' '}
                        {responsesList.error}
                      </p>
                    ) : result?.ok &&
                      (responses.length > 0 || resultOutside !== undefined) ? (
                      <ResponsesStrip
                        calls={responses}
                        selectedId={picked?.sendId ?? result.send._id}
                        onPick={(id) => void pickResponse(id)}
                        onDelete={deleteLater}
                        splitByAuth={splitByAuth}
                        auth={resultAuth}
                        outside={resultOutside}
                        onSplitByAuth={(on) =>
                          setSplitPreference(on ? 'true' : 'false')
                        }
                      />
                    ) : null
                  }
                />
              )}
            </div>
          </div>
          {view === 'results' && searchActive ? (
            <SearchResults
              result={searchResult}
              filters={searchFilters}
              text={searchText}
              hidden={held}
              selected={selected}
              onSelect={setSelected}
              onOpen={(sendId) => void openCall(sendId)}
              onResend={(ids) => void resendCalls(ids)}
              resendBusy={resendState.busy}
              resendError={resendState.error}
              onEdit={(sendId) => void editFromResults(sendId)}
              onDelete={(calls) => {
                for (const call of calls) deleteLater(call);
                setSelected(new Set());
              }}
              onClear={clearSearch}
            />
          ) : null}
          {/* The scroll on open targets the whole view, so the way back stays on screen above the call. */}
          <div
            ref={openedRegion}
            className="call-view"
            hidden={view !== 'call'}
          >
            <button
              type="button"
              className="back"
              onClick={() => setView(callReturn)}
            >
              <span aria-hidden="true">←</span>{' '}
              {callReturn === 'results'
                ? 'Back to the results'
                : 'Back to the request'}
            </button>
            <div>
              {openError ? (
                <p data-testid="open-error" className="error">
                  Could not open the call: {openError}
                </p>
              ) : null}
              {opened ? (
                <CallPanel
                  call={opened}
                  canReplay={canSend && !inFlight}
                  curl={openedCurl}
                  editError={editError}
                  editLoading={editLoading}
                  savedRequests={savedRequests}
                  savedListLoaded={savedListLoaded}
                  otherResponses={otherList.calls.filter(
                    (c): c is ReadableCall =>
                      c.state !== 'unreadable' &&
                      c.send._id !== opened.send._id &&
                      !held.has(c.send._id),
                  )}
                  otherAuth={splitByAuth ? openedAuth : undefined}
                  onDelete={() => deleteLater(opened)}
                  onOpenResponse={(id) => void openCall(id)}
                  onReplay={() => {
                    showRequest();
                    void run(
                      (clientRequestId) =>
                        pigeon.replay({
                          clientRequestId,
                          sendId: opened.send._id,
                        }),
                      { replay: ++originSeq.current },
                    );
                  }}
                  onEdit={() =>
                    void editCall(opened.send, opened.completion, opened.state)
                  }
                  onCopyCurl={async () =>
                    setOpenedCurl(await exportCurl(() => opened.send.request))
                  }
                />
              ) : null}
            </div>
          </div>
        </main>
      </div>
      {importOpen ? (
        <ImportDialog
          existingNames={templateSources.map(
            (source) => `${source.kind}:${source.name}`,
          )}
          onRefresh={refreshTemplates}
          onCancel={() => setImportOpen(false)}
          onImported={async (outcome) => {
            setImportOutcome(outcome);
            setImportOpen(false);
            setSidebarTab('templates');
            await refreshTemplates();
          }}
        />
      ) : null}
      {deleteToasts.length > 0 ? (
        <div className="toasts">
          {deleteToasts.map((t) => (
            <div
              key={`${t.sendId}:${t.error ? 'error' : 'held'}`}
              role="status"
              aria-label="Deleted"
              className="toast"
            >
              {t.error ? (
                <>
                  <span className="error">
                    Could not delete {t.label}: {t.error}
                  </span>
                  <button type="button" onClick={() => dropToast(t.sendId)}>
                    Dismiss
                  </button>
                </>
              ) : (
                <>
                  <span>
                    Call deleted · <code>{t.label}</code>
                  </span>
                  <button
                    type="button"
                    className="undo"
                    onClick={() => undoDelete(t.sendId)}
                  >
                    Undo
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
      ) : null}
      <footer className="status-bar">
        <StatusBar status={status} />
        <span className="note">
          Every send is kept as its own immutable record
        </span>
        <span className="spacer" />
        <span className="version">v0.1 · M1</span>
      </footer>
    </div>
  );
}

function Logo() {
  // Logo Small from the design (Pencil component UWrNk), drawn on a 512 grid.
  return (
    <svg
      className="logo"
      viewBox="0 0 512 512"
      width="24"
      height="24"
      role="img"
      aria-label="DigitalPigeon logo"
    >
      <path
        d="M112 16h288a96 96 0 0 1 96 96v288a96 96 0 0 1-96 96h-288a96 96 0 0 1-96-96v-288a96 96 0 0 1 96-96z"
        fill="#0E1A2B"
      />
      <g
        fill="none"
        stroke="#3DDC97"
        strokeWidth="19"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <path d="M392 200l-24 0 0 16 24 24 0 48-48 48-112 0-48-48-80 0 0-32 80 0 48-48 64 0 24-24 0-24 16-16 24 0 16 16 0 24z" />
        <path
          d="M248 256l64 0 32 32 0 16m-128-8l88 0m-32 40l0 32m32-32l0 20 12 12m-212-96l-40 0m328-72l40 0"
          strokeOpacity="0.85"
        />
      </g>
      <path
        d="M263 368h18a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-18a3 3 0 0 1-3-3v-8a3 3 0 0 1 3-3z m48 0h18a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-18a3 3 0 0 1-3-3v-8a3 3 0 0 1 3-3z"
        fill="#3DDC97"
      />
      <path
        d="M339 172a9 9 0 1 0 18 0 9 9 0 1 0-18 0z m-99 84a8 8 0 1 0 16 0 8 8 0 1 0-16 0z m96 48a8 8 0 1 0 16 0 8 8 0 1 0-16 0z m-40-8a8 8 0 1 0 16 0 8 8 0 1 0-16 0z m-240-24a8 8 0 1 0 16 0 8 8 0 1 0-16 0z m368-72a8 8 0 1 0 16 0 8 8 0 1 0-16 0z"
        fill="#0E1A2B"
        stroke="#3DDC97"
        strokeWidth="19"
      />
    </svg>
  );
}

function StatusBar({ status }: { status: StatusView | null }) {
  if (!status) return <p data-testid="db-status">Database: checking…</p>;
  if (status.status === 'unreachable') {
    return (
      <p
        data-testid="db-status"
        data-status="unreachable"
        className="status status-down"
      >
        Database: unknown — the server did not answer ({status.message}). If it
        was stopped or restarted, run npm start again.
      </p>
    );
  }
  const text = {
    connecting: 'connecting…',
    up: `up (${status.database ?? ''})`,
    down: 'not running — start it with docker compose up -d',
    'not-configured': `not configured — ${status.detail ?? status.configPath}`,
  }[status.status];
  return (
    <p
      data-testid="db-status"
      data-status={status.status}
      className={`status status-${status.status}`}
    >
      Database: {text}
    </p>
  );
}

function RowsEditor({
  label,
  rows,
  onChange,
}: {
  label: string;
  rows: Row[];
  onChange: (rows: Row[]) => void;
}) {
  const update = (index: number, column: 0 | 1, value: string) =>
    onChange(
      rows.map((row, i) =>
        i === index ? (column === 0 ? [value, row[1]] : [row[0], value]) : row,
      ),
    );
  return (
    <fieldset>
      <legend>{label}</legend>
      {rows.map((row, index) => (
        <div key={index} className="row">
          <input
            aria-label={`${label} name ${index + 1}`}
            value={row[0]}
            onChange={(e) => update(index, 0, e.target.value)}
          />
          <input
            aria-label={`${label} value ${index + 1}`}
            value={row[1]}
            onChange={(e) => update(index, 1, e.target.value)}
          />
          <button
            type="button"
            onClick={() => onChange(rows.filter((_, i) => i !== index))}
          >
            Remove
          </button>
        </div>
      ))}
      <button type="button" onClick={() => onChange([...rows, ['', '']])}>
        Add {label.toLowerCase()}
      </button>
    </fieldset>
  );
}

const BODY_TYPES = [
  ['none', 'None'],
  ['json', 'JSON'],
  ['xml', 'XML'],
  ['text', 'Text'],
  ['form', 'Form'],
  ['multipart', 'Multipart'],
] as const;

// JSON, XML and Text share one text box, so changing between them keeps what was typed.
function bodyOfType(type: BodyInput['type'], current: BodyInput): BodyInput {
  if (type === 'none') return { type };
  if (type === 'form') {
    return current.type === 'form' ? current : { type, rows: [] };
  }
  if (type === 'multipart') {
    return current.type === 'multipart' ? current : { type, parts: [] };
  }
  return { type, text: 'text' in current ? current.text : '' };
}

// The body type sits on the request's tab row, as screen 01 draws it. Pressed buttons, not radios: an arrow key on a
// radio changes the type, and the body with it (code review of workspace-shell, 4). It stays rendered on the other
// tabs and is hidden, so its state can be read while the form is out of view (e2e/multipart-edit-failures.spec.ts).
function BodyTypePicker({
  body,
  hidden,
  onChange,
}: {
  body: BodyInput;
  hidden: boolean;
  onChange: (body: BodyInput) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Body type"
      className="segment body-type"
      hidden={hidden}
    >
      {BODY_TYPES.map(([type, label]) => (
        <button
          key={type}
          type="button"
          data-type={type}
          aria-pressed={body.type === type}
          onClick={() => {
            if (body.type !== type) onChange(bodyOfType(type, body));
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function BodyEditor({
  body,
  replaced,
  onChange,
}: {
  body: BodyInput;
  replaced: number;
  onChange: (body: BodyInput) => void;
}) {
  return (
    <fieldset className="body-editor-fields" aria-label="Body">
      {'text' in body ? (
        <BodyTextEditor
          text={body.text}
          language={body.type === 'text' ? 'plaintext' : body.type}
          replaced={replaced}
          onText={(text) => onChange({ ...body, text })}
        />
      ) : null}
      {body.type === 'form' ? (
        <RowsEditor
          label="Form field"
          rows={body.rows}
          onChange={(rows) => onChange({ type: 'form', rows })}
        />
      ) : null}
      {body.type === 'multipart' ? (
        <PartsEditor
          parts={body.parts}
          onChange={(parts) => onChange({ ...body, parts })}
        />
      ) : null}
    </fieldset>
  );
}

const sizeText = (bytes: number) =>
  bytes < 1024
    ? `${bytes} B`
    : bytes < 1024 * 1024
      ? `${(bytes / 1024).toFixed(1)} KiB`
      : `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;

// Text fields and files, in order. A file is read whole when it is picked, so the part holds its bytes and
// the request no longer depends on the file (plan.md, phase 5).
// Row ids live outside React state: a row keeps its id while it exists, so a file read that finishes after
// rows were added or removed still lands in its own row, and each file input stays with its part (code
// review, 1 and 7).
let nextPartRowId = 1;

function PartsEditor({
  parts,
  onChange,
}: {
  parts: Part[];
  onChange: (parts: Part[]) => void;
}) {
  const ids = useRef<number[]>([]);
  // Parts replaced from outside (Edit, switching body type) get fresh rows.
  if (ids.current.length !== parts.length) {
    ids.current = parts.map(() => nextPartRowId++);
  }
  // The latest parts and onChange, for a read that finishes after later renders: onChange carries the
  // latest form, so a read never reverts what was typed while it ran.
  const latest = useRef({ parts, onChange });
  latest.current = { parts, onChange };

  // Read failures by row id, shown beside the file input.
  const [readErrors, setReadErrors] = useState<Map<number, string>>(new Map());
  const setError = (id: number, message: string | undefined) =>
    setReadErrors((current) => {
      const next = new Map(current);
      if (message === undefined) next.delete(id);
      else next.set(id, message);
      return next;
    });

  const changeRow = (id: number, change: (part: Part) => Part) => {
    const index = ids.current.indexOf(id);
    if (index === -1) return; // removed while a file was read
    const { parts: current, onChange: apply } = latest.current;
    apply(current.map((part, i) => (i === index ? change(part) : part)));
  };

  const pick = async (id: number, file: File | undefined) => {
    if (!file) return;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      setError(id, undefined);
      changeRow(id, (part) => ({
        kind: 'file',
        name: part.name,
        filename: file.name,
        contentType: file.type,
        bytes,
      }));
    } catch (error) {
      setError(id, `Could not read ${file.name}: ${errorText(error)}`);
      changeRow(id, (part) => ({
        kind: 'file',
        name: part.name,
        filename: '',
        contentType: '',
        bytes: new Uint8Array(),
      }));
    }
  };

  const add = (part: Part) => {
    ids.current = [...ids.current, nextPartRowId++];
    onChange([...parts, part]);
  };

  return (
    <fieldset>
      <legend>Parts</legend>
      {parts.map((part, index) => {
        const n = index + 1;
        const id = ids.current[index] ?? -1;
        return (
          <div key={id} className="row">
            <input
              aria-label={`Part name ${n}`}
              value={part.name}
              onChange={(e) => {
                const name = e.target.value;
                changeRow(id, (p) => ({ ...p, name }));
              }}
            />
            {part.kind === 'field' ? (
              <input
                aria-label={`Part value ${n}`}
                value={part.value}
                onChange={(e) => {
                  const value = e.target.value;
                  changeRow(id, (p) =>
                    p.kind === 'field' ? { ...p, value } : p,
                  );
                }}
              />
            ) : (
              <>
                <input
                  // A part whose file changed from outside (Edit) gets a fresh input, not the last one picked.
                  key={`${part.filename}:${part.bytes.length}`}
                  type="file"
                  aria-label={`Part file ${n}`}
                  onChange={(e) => void pick(id, e.target.files?.[0])}
                />
                <span data-testid={`part-file-${n}`}>
                  {noFilePicked(part)
                    ? 'No file'
                    : `${part.filename} · ${part.contentType || 'application/octet-stream'} · ${sizeText(part.bytes.length)}`}
                </span>
                {readErrors.has(id) ? (
                  <span role="alert">{readErrors.get(id)}</span>
                ) : null}
              </>
            )}
            <button
              type="button"
              onClick={() => {
                ids.current = ids.current.filter((_, i) => i !== index);
                setError(id, undefined);
                onChange(parts.filter((_, i) => i !== index));
              }}
            >
              Remove
            </button>
          </div>
        );
      })}
      <button
        type="button"
        onClick={() => add({ kind: 'field', name: '', value: '' })}
      >
        Add field
      </button>
      <button
        type="button"
        onClick={() =>
          add({
            kind: 'file',
            name: '',
            filename: '',
            contentType: '',
            bytes: new Uint8Array(),
          })
        }
      >
        Add file
      </button>
    </fieldset>
  );
}

// Saved requests under their folders, by name, with "No folder" last (ADR 0004). Names may repeat within a folder;
// method and URL tell entries apart (plan revision 2, W2). Folder names are unique, since a heading shows only the name.
function SavedRequestList({
  savedRequests,
  folders,
  folderError,
  onClearFolderError,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onOpen,
  onDelete,
}: {
  savedRequests: SavedRequestListing[];
  folders: SavedRequestFolder[];
  folderError: string | null;
  /** A folder error belongs to the action that failed; Cancel or a new action clears it (code review CR10). */
  onClearFolderError: () => void;
  /** Resolves true when created; on false the reason shows and the name stays typed. */
  onCreateFolder: (name: string) => Promise<boolean>;
  /** Resolves true when renamed; on false the reason shows and the field stays open. */
  onRenameFolder: (id: string, name: string) => Promise<boolean>;
  onDeleteFolder: (id: string) => Promise<void>;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const [newFolder, setNewFolder] = useState('');
  // One create at a time, so a quick second Enter cannot send the same name twice (code review CR3; the store's unique
  // index is the guard, this keeps the user from meeting it).
  const [creating, setCreating] = useState(false);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(
    null,
  );
  // One rename at a time, as for create: a quick second Enter does not send the rename twice (third code review, S8).
  const [renameBusy, setRenameBusy] = useState(false);
  // The folder whose Delete was pressed: nothing is deleted until the confirmation's own button (no window.confirm).
  const [confirming, setConfirming] = useState<string | null>(null);
  const groups: { key: string; name: string; items: SavedRequestListing[] }[] =
    [
      ...folders.map((f) => ({
        key: f.id,
        name: f.name,
        items: savedRequests.filter((s) => s.folderId === f.id),
      })),
      {
        key: '',
        name: 'No folder',
        items: savedRequests.filter((s) => s.folderId === null),
      },
    ];
  return (
    <section className="saved">
      <div className="title-row">
        <h2>Saved requests</h2>
        <span className="count">{savedRequests.length} saved</span>
      </div>
      <form
        className="new-folder"
        onSubmit={(e) => {
          e.preventDefault();
          if (creating) return;
          setCreating(true);
          void onCreateFolder(newFolder)
            .then((ok) => {
              if (ok) setNewFolder('');
            })
            .finally(() => setCreating(false));
        }}
      >
        <input
          aria-label="New folder name"
          placeholder="New folder"
          value={newFolder}
          onChange={(e) => {
            onClearFolderError();
            setNewFolder(e.target.value);
          }}
        />
        <button type="submit" disabled={creating}>
          Add folder
        </button>
      </form>
      {folderError ? (
        <p role="alert" className="error" data-testid="folder-error">
          {folderError}
        </p>
      ) : null}
      <div data-testid="saved-requests">
        {groups.map((g) =>
          // "No folder" is shown only when something is in it, or when there are no folders at all.
          g.key === '' && g.items.length === 0 && folders.length > 0 ? null : (
            <section
              key={g.key || 'none'}
              className="saved-folder"
              aria-label={g.name}
              data-testid="saved-folder"
            >
              {g.key === '' ? (
                folders.length > 0 ? (
                  <h3>{g.name}</h3>
                ) : null
              ) : renaming?.id === g.key ? (
                <form
                  className="folder-head"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (renameBusy) return;
                    setRenameBusy(true);
                    void onRenameFolder(g.key, renaming.name)
                      .then((ok) => {
                        if (ok) setRenaming(null);
                      })
                      .finally(() => setRenameBusy(false));
                  }}
                >
                  <input
                    aria-label={`Folder name for ${g.name}`}
                    value={renaming.name}
                    onChange={(e) => {
                      // As in the new-folder field, typing clears a stale message (fifth code review, U6).
                      onClearFolderError();
                      setRenaming({ id: g.key, name: e.target.value });
                    }}
                  />
                  <button type="submit" disabled={renameBusy}>
                    Save name
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClearFolderError();
                      setRenaming(null);
                    }}
                  >
                    Cancel
                  </button>
                </form>
              ) : (
                <div className="folder-head">
                  <h3>{g.name}</h3>
                  <button
                    type="button"
                    onClick={() => {
                      onClearFolderError();
                      setConfirming(null);
                      setRenaming({ id: g.key, name: g.name });
                    }}
                  >
                    Rename
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClearFolderError();
                      setRenaming(null);
                      setConfirming(g.key);
                    }}
                  >
                    Delete folder
                  </button>
                </div>
              )}
              {confirming === g.key ? (
                <div
                  role="group"
                  aria-label="Confirm delete"
                  className="folder-confirm"
                  data-testid="folder-confirm"
                >
                  <span>
                    {g.items.length === 0
                      ? `Delete folder ${g.name}?`
                      : `Delete folder ${g.name} and its ${g.items.length} saved request${
                          g.items.length === 1 ? '' : 's'
                        }?`}
                  </span>
                  <button
                    type="button"
                    className="danger"
                    onClick={() => {
                      setConfirming(null);
                      void onDeleteFolder(g.key);
                    }}
                  >
                    Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClearFolderError();
                      setConfirming(null);
                    }}
                  >
                    Cancel
                  </button>
                </div>
              ) : null}
              <ol className="saved-list">
                {g.items.map((s) => (
                  <li key={s.id} className="row">
                    <button type="button" onClick={() => onOpen(s.id)}>
                      {s.name} — {s.method} {s.url}
                    </button>
                    <button type="button" onClick={() => onDelete(s.id)}>
                      Delete
                    </button>
                  </li>
                ))}
              </ol>
            </section>
          ),
        )}
      </div>
    </section>
  );
}

// Saved environments, editable in place, and a row to add one (slice 5). Rows are listed by name; names may repeat.
function EnvironmentsEditor({
  environments,
  onSave,
  onDelete,
}: {
  environments: EnvironmentView[];
  /** Resolves true when saved; on false the reason is shown and the fields keep what was typed. */
  onSave: (input: SaveEnvironmentInput) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
}) {
  const [drafts, setDrafts] = useState<
    Record<string, { name: string; baseUrl: string }>
  >({});
  const [newName, setNewName] = useState('');
  const [newBaseUrl, setNewBaseUrl] = useState('');
  const draftOf = (e: EnvironmentView) => drafts[e.id] ?? e;
  const setDraft = (id: string, draft: { name: string; baseUrl: string }) =>
    setDrafts((current) => ({ ...current, [id]: draft }));
  const dropDraft = (id: string) =>
    setDrafts(({ [id]: _dropped, ...rest }) => rest);

  return (
    <section data-testid="environments">
      <h2>Environments</h2>
      <ol>
        {environments.map((e, index) => {
          const n = index + 1;
          const draft = draftOf(e);
          return (
            <li key={e.id} className="row">
              <input
                aria-label={`Environment name ${n}`}
                value={draft.name}
                onChange={(ev) =>
                  setDraft(e.id, { ...draft, name: ev.target.value })
                }
              />
              <input
                aria-label={`Environment base address ${n}`}
                value={draft.baseUrl}
                onChange={(ev) =>
                  setDraft(e.id, { ...draft, baseUrl: ev.target.value })
                }
              />
              <button
                type="button"
                aria-label={`Save environment ${n}`}
                onClick={async () => {
                  if (await onSave({ id: e.id, ...draft })) {
                    // Only the draft that was saved; one typed during the save stays.
                    setDrafts(({ [e.id]: current, ...rest }) =>
                      current === draft || current === undefined
                        ? rest
                        : { ...rest, [e.id]: current },
                    );
                  }
                }}
              >
                Save
              </button>
              <button
                type="button"
                aria-label={`Delete environment ${n}`}
                onClick={async () => {
                  if (await onDelete(e.id)) dropDraft(e.id);
                }}
              >
                Delete
              </button>
            </li>
          );
        })}
      </ol>
      <div className="row">
        <input
          aria-label="New environment name"
          placeholder="Name"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
        />
        <input
          aria-label="New environment base address"
          placeholder="https://…"
          value={newBaseUrl}
          onChange={(e) => setNewBaseUrl(e.target.value)}
        />
        <button
          type="button"
          onClick={async () => {
            const saved = { name: newName, baseUrl: newBaseUrl };
            // Cleared only if unchanged since: typing during the save is kept (async state, slice 4 CR1/CR2).
            if (await onSave(saved)) {
              setNewName((current) => (current === saved.name ? '' : current));
              setNewBaseUrl((current) =>
                current === saved.baseUrl ? '' : current,
              );
            }
          }}
        >
          Add environment
        </button>
      </div>
    </section>
  );
}

function RequestForm({
  form,
  replaced,
  environment,
  notice,
  onChange,
  canSend,
  inFlight,
  onSend,
  onCancel,
  onCopyCurl,
}: {
  form: Form;
  /** formIdentity: changes when the form is replaced, not when it is typed in. */
  replaced: number;
  /** The environment the select shows: its base is drawn before a path URL. */
  environment: { baseUrl: string } | undefined;
  /** Shown under the request bar: where the form came from, or where its last send was recorded (screen 11). */
  notice: ReactNode;
  onChange: (form: Form) => void;
  canSend: boolean;
  inFlight: boolean;
  onSend: () => void;
  onCancel: () => void;
  onCopyCurl: () => void;
}) {
  // Screen 01 opens on Body. Panels stay mounted while hidden, so what was typed and the editor survive a switch.
  const [tab, setTab] = useState<'query' | 'headers' | 'body'>('body');
  const body = form.body ?? { type: 'none' };
  const tabs = [
    ['query', 'Query', String(form.queryRows.length)],
    ['headers', 'Headers', String(form.headerRows.length)],
    ['body', 'Body', BODY_TYPES.find(([t]) => t === body.type)?.[1] ?? ''],
  ] as const;
  return (
    <form
      className="request-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!inFlight) onSend();
      }}
    >
      <RequestBar
        method={form.method}
        url={form.url}
        environment={environment}
        onMethod={(method) => onChange({ ...form, method })}
        onUrl={(url) => onChange({ ...form, url })}
        canSend={canSend}
        inFlight={inFlight}
        onCancel={onCancel}
        onCopyCurl={onCopyCurl}
      />
      {notice}
      <div className="tab-row">
        <div role="tablist" aria-label="Request" className="tabs">
          {tabs.map(([id, label, count]) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`request-tab-${id}`}
              aria-selected={tab === id}
              aria-controls={`request-panel-${id}`}
              onClick={() => setTab(id)}
            >
              {label} <span className="count">{count}</span>
            </button>
          ))}
        </div>
        <BodyTypePicker
          body={body}
          hidden={tab !== 'body'}
          onChange={(next) => onChange({ ...form, body: next })}
        />
      </div>
      <div
        role="tabpanel"
        id="request-panel-query"
        aria-label="Query"
        hidden={tab !== 'query'}
      >
        <RowsEditor
          label="Query"
          rows={form.queryRows}
          onChange={(queryRows) => onChange({ ...form, queryRows })}
        />
      </div>
      <div
        role="tabpanel"
        id="request-panel-headers"
        aria-label="Headers"
        hidden={tab !== 'headers'}
      >
        <RowsEditor
          label="Header"
          rows={form.headerRows}
          onChange={(headerRows) => onChange({ ...form, headerRows })}
        />
      </div>
      <div
        role="tabpanel"
        id="request-panel-body"
        aria-label="Body"
        hidden={tab !== 'body'}
      >
        <BodyEditor
          body={body}
          replaced={replaced}
          onChange={(next) => onChange({ ...form, body: next })}
        />
      </div>
    </form>
  );
}

function CurlView({
  testId,
  outcome,
}: {
  testId: string;
  outcome: CurlOutcome | null;
}) {
  if (!outcome) return null;
  if ('error' in outcome) {
    return (
      <p data-testid={`${testId}-error`} className="error">
        Cannot export as curl: {outcome.error}
      </p>
    );
  }
  return (
    <div>
      <p>{outcome.copied ? 'Copied.' : 'Select the command to copy it:'}</p>
      <pre data-testid={testId}>{outcome.command}</pre>
    </div>
  );
}

// Everything here is rendered as text: request and response content is untrusted (AGENTS.md).
const boundaryOf = (headers: readonly (readonly [string, string])[]) =>
  multipartBoundary(
    headers.find(([name]) => name.toLowerCase() === 'content-type')?.[1] ?? '',
  );
const isMultipart = (headers: readonly (readonly [string, string])[]) =>
  boundaryOf(headers) !== undefined;

// A stored body, whole, for Edit. Page by page through readBody; a short or failed read is an error.
async function readWholeBody(body: StoredFile): Promise<Uint8Array> {
  const whole = new Uint8Array(body.length);
  let offset = 0;
  while (offset < body.length) {
    const got = await pigeon.readBody({
      fileId: body.fileId,
      offset,
      length: Math.min(BODY_PAGE_BYTES, body.length - offset),
    });
    if (!got.ok) throw new Error(got.message);
    if (got.bytes.length === 0) {
      throw new Error(`The stored body ${body.fileId} ends early`);
    }
    whole.set(got.bytes, offset);
    offset += got.bytes.length;
  }
  return whole;
}

type PartsOutcome =
  | { state: 'loading' }
  | { state: 'listed'; parts: PartSummary[] }
  | { state: 'failed'; message: string };

function scanInline(bytes: Uint8Array, boundary: string): PartsOutcome {
  try {
    const scanner = createPartScanner(boundary);
    return {
      state: 'listed',
      parts: [...scanner.push(bytes), ...scanner.end()],
    };
  } catch (error) {
    return { state: 'failed', message: errorText(error) };
  }
}

// One line per part, above the raw body. An inline body is scanned here; a stored one is listed by main,
// which reads it a page at a time (describeBody).
function PartsList({
  body,
  headers,
}: {
  body: StoredBody;
  headers: [string, string][];
}) {
  const boundary = boundaryOf(headers) ?? '';
  const fileId = 'fileId' in body ? body.fileId : null;
  const inline = useMemo(
    () => ('fileId' in body ? null : scanInline(body, boundary)),
    [body, boundary],
  );
  const [stored, setStored] = useState<PartsOutcome>({ state: 'loading' });
  useEffect(() => {
    if (fileId === null) return;
    let current = true;
    setStored({ state: 'loading' });
    pigeon
      .describeBody({ fileId, boundary })
      .then(
        (got): PartsOutcome =>
          got.ok
            ? { state: 'listed', parts: got.parts }
            : { state: 'failed', message: got.message },
        (error: unknown): PartsOutcome => ({
          state: 'failed',
          message: errorText(error),
        }),
      )
      .then((outcome) => {
        if (current) setStored(outcome);
      });
    return () => {
      current = false;
    };
  }, [fileId, boundary]);

  const outcome = inline ?? stored;
  return (
    <section data-testid="call-request-parts">
      <h4>Parts</h4>
      {outcome.state === 'loading' ? <p>Listing parts…</p> : null}
      {outcome.state === 'failed' ? (
        <p className="error">Could not list the parts: {outcome.message}</p>
      ) : null}
      {outcome.state === 'listed' ? (
        <ol>
          {outcome.parts.map((part, index) => (
            <li key={index}>
              {part.filename === undefined
                ? `${part.name} · text · ${sizeText(part.length)}`
                : `${part.name} · ${part.filename} · ${part.contentType ?? 'no type'} · ${sizeText(part.length)}`}
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}

function CallPanel({
  call,
  canReplay,
  curl,
  editError,
  editLoading,
  savedRequests,
  savedListLoaded,
  otherResponses,
  otherAuth,
  onOpenResponse,
  onDelete,
  onReplay,
  onEdit,
  onCopyCurl,
}: {
  call: Opened;
  canReplay: boolean;
  curl: CurlOutcome | null;
  editError: string | null;
  editLoading: boolean;
  savedRequests: SavedRequestListing[];
  savedListLoaded: boolean;
  otherResponses: ReadableCall[];
  /** Set when the other responses are split by auth: the auth they share, `null` for none. */
  otherAuth?: Auth | null;
  onOpenResponse: (sendId: string) => void;
  onDelete: () => void;
  onReplay: () => void;
  onEdit: () => void;
  onCopyCurl: () => void;
}) {
  const { method, url, headers, body } = call.send.request;
  const response =
    call.completion && 'response' in call.completion
      ? call.completion.response
      : null;
  const auth = authOf(headers);
  return (
    <section
      data-testid="call-panel"
      data-state={call.state}
      className="call-record"
    >
      <div className="call-top">
        <div className="call-title">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <span>History</span>
            <span aria-hidden="true">›</span>
            <h2>Call</h2>
            <code>#{shortId(call.send._id)}</code>
          </nav>
          <p data-testid="call-request-line" className="call-request-line">
            <span className={`method-text method-${method.toLowerCase()}`}>
              {method}
            </span>{' '}
            <span className="call-url">{url}</span>
            <span className="call-sent">
              {' '}
              · sent {call.send.sentAt.toLocaleString()}
            </span>
          </p>
        </div>
        <div className="call-actions">
          <button
            type="button"
            className="secondary danger"
            onClick={onDelete}
            disabled={call.state === 'in-flight'}
          >
            Delete
          </button>
          <button type="button" className="secondary" onClick={onCopyCurl}>
            Copy call as curl
          </button>
          <button type="button" className="secondary" onClick={onEdit}>
            Edit
          </button>
          <button
            type="button"
            className="primary"
            onClick={onReplay}
            disabled={!canReplay}
          >
            Replay
          </button>
        </div>
      </div>
      <div className="chips">
        {response ? (
          <span className={`status-pill ${statusClass(response.status)}`}>
            {statusLabel(response.status)}
          </span>
        ) : null}
        <span className="chip" data-testid="call-state">
          {stateText(call.state)}
        </span>
        {call.completion ? (
          <span className="chip mono">
            {Math.round(call.completion.durationMs)} ms
          </span>
        ) : null}
        {call.send.environment ? (
          <span className="chip" data-testid="call-environment">
            Environment: {call.send.environment.name} —{' '}
            {call.send.environment.baseUrl}
          </span>
        ) : null}
        {call.send.savedRequestId ? (
          <span className="chip" data-testid="call-saved-request">
            {(() => {
              const source = savedRequests.find(
                (s) => s.id === call.send.savedRequestId,
              );
              if (source) return `From saved request: ${source.name}`;
              return savedListLoaded
                ? 'From a deleted saved request'
                : 'From a saved request';
            })()}
          </span>
        ) : null}
        {auth ? (
          <span className="chip mono">
            {auth.header}: {abbreviate(auth.value)}
          </span>
        ) : null}
      </div>
      {otherResponses.length > 0 ? (
        <div data-testid="other-responses" className="other-responses">
          <span className="label">
            Other responses to {method} {requestKeyOf(method, url).path}
            {otherAuth === undefined ? null : ` · ${authLabel(otherAuth)}`}
          </span>
          {otherResponses.map((other) => (
            <ResponseChip
              key={other.send._id}
              call={other}
              onClick={() => onOpenResponse(other.send._id)}
            />
          ))}
        </div>
      ) : null}
      {editLoading ? (
        <p data-testid="call-edit-status">Loading the call into the form…</p>
      ) : null}
      {editError ? (
        <p data-testid="call-edit-error" className="error">
          Cannot edit this call: {editError}
        </p>
      ) : null}
      <CurlView testId="call-curl" outcome={curl} />
      <p className="immutable-note">
        Replaying or editing never changes this record — each send creates a new
        entry in History.
      </p>
      <div className="call-columns">
        <div className="call-column">
          <div className="column-head">
            <h3>Request as sent</h3>
            <span className="mono faint">
              sent {call.send.sentAt.toLocaleTimeString()}
            </span>
          </div>
          <p className="label">Headers · {headers.length}</p>
          <HeaderTable testId="call-request-headers" headers={headers} />
          <p className="label">Body</p>
          {body && isMultipart(headers) ? (
            <PartsList body={body} headers={headers} />
          ) : null}
          {body ? (
            <BodyText
              testId="call-request-body"
              body={body}
              headers={headers}
            />
          ) : (
            <p className="empty">No body was sent with this request</p>
          )}
        </div>
        <div className="call-column">
          {call.completion ? (
            <>
              <div className="column-head">
                <h3>Response</h3>
                <span className="mono faint" data-testid="call-completed-at">
                  completed {call.completion.completedAt.toLocaleString()}
                </span>
              </div>
              <CompletionView
                key={call.completion._id}
                completion={call.completion}
                heading={false}
              />
            </>
          ) : (
            <p className="empty">No response was recorded</p>
          )}
        </div>
      </div>
    </section>
  );
}

const shortId = (id: string) =>
  id.length > 12 ? `${id.slice(0, 6)}…${id.slice(-4)}` : id;

// A long header value shown as its start and end, as the design's Authorization chip does.
const abbreviate = (value: string) =>
  value.length > 24 ? `${value.slice(0, 12)}…${value.slice(-4)}` : value;

function stateText(state: Opened['state']): string {
  if (state === 'in-flight') return 'In flight';
  if (state === 'interrupted') return 'Interrupted: no response was recorded';
  return 'Completed';
}

function ResultView({
  result,
  picked,
  deleted,
  strip,
}: {
  result: SendResult | null;
  /** The response on screen is held for deletion (code review of delete-with-undo, 2). */
  deleted: boolean;
  /** A response picked from the strip, while it loads and after. */
  picked: Picked | null;
  strip: ReactNode;
}) {
  if (!result) return null;
  if (!result.ok) {
    return (
      <section data-testid="result" className="error">
        <p>
          {result.error.kind === 'not-recorded'
            ? 'Response received but NOT recorded'
            : 'Not sent'}
          : {result.error.message}
        </p>
        {result.completion ? (
          <CompletionView
            key={result.completion._id}
            completion={result.completion}
          />
        ) : null}
      </section>
    );
  }
  const shown = picked ? picked.completion : result.completion;
  if (deleted && !picked) {
    return (
      <section data-testid="result">
        {strip}
        <p className="empty">This response was deleted. Undo keeps it.</p>
      </section>
    );
  }
  return (
    <section data-testid="result">
      {shown ? (
        <CompletionView key={shown._id} completion={shown} strip={strip} />
      ) : (
        <>
          {strip}
          {picked ? (
            <p className="empty" data-testid="picked-state">
              {pickedText(picked)}
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}

type Picked = {
  resultId: string;
  sendId: string;
  completion: CompletionDoc | null;
  state: 'loading' | 'failed' | ReadableCall['state'];
  message?: string;
};

// What the response area says for a picked call with no completion to show (code review of responses-strip, 3).
function pickedText(picked: Picked): string {
  if (picked.state === 'loading') return 'Loading the response…';
  if (picked.state === 'in-flight') return 'In flight: no response yet';
  if (picked.state === 'failed') {
    return `The response could not be loaded: ${picked.message ?? ''}`;
  }
  return 'No response was recorded for this call';
}

// The responses to one request, tagged with it: a list for another request, or for an earlier failure, is never
// returned for this one (code review of responses-strip, 2 and 7).
function useResponses(
  key: {
    method: Method;
    path: string;
    auth?: string;
    environmentId?: string;
    /** Only an expanded History group passes these; the strips never do (history-status-filter). */
    statuses?: string[];
  } | null,
  refresh: string,
): { calls: CallView[]; error: string | null } {
  const text = key
    ? `${key.method} ${key.path}${key.auth === undefined ? '' : `\n${key.auth}`}\n@${key.environmentId ?? ''}\n#${statusKeyOf(key.statuses ?? [])}`
    : '';
  const [state, setState] = useState<{
    key: string;
    calls: CallView[];
    error: string | null;
  }>({ key: '', calls: [], error: null });
  useEffect(() => {
    if (!key) return;
    let active = true;
    pigeon
      .listResponses(key)
      .then((listed) => {
        if (!active) return;
        setState(
          listed.ok
            ? { key: text, calls: listed.calls, error: null }
            : { key: text, calls: [], error: listed.message },
        );
      })
      .catch((error: unknown) => {
        if (active) setState({ key: text, calls: [], error: errorText(error) });
      });
    return () => {
      active = false;
    };
    // `key` is a new object on each render; its text identifies it.
  }, [text, refresh]);
  return state.key === text && key
    ? { calls: state.calls, error: state.error }
    : { calls: [], error: null };
}

// History grouped by request (history-grouping), tagged with the split it was asked for: a list fetched with the other
// split is never shown. Refetched when History changes, as the strips are.
type RequestGroupsState = {
  groups: RequestGroup[] | null;
  error: string | null;
};
// The statuses the selected environment's calls were answered with (history-status-filter), tagged with the
// environment they were listed for, like the request groups.
function useStatusCodes(
  enabled: boolean,
  environmentId: string | null,
  refresh: string,
): { options: StatusOption[] | null; error: string | null } {
  const text = enabled ? `@${environmentId ?? ''}` : '';
  const [state, setState] = useState<{
    key: string | null;
    options: StatusOption[] | null;
    error: string | null;
  }>({ key: null, options: null, error: null });
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    pigeon
      .listStatusCodes(environmentId === null ? undefined : { environmentId })
      .then((listed) => {
        if (!active) return;
        setState(
          listed.ok
            ? { key: text, options: listed.options, error: null }
            : { key: text, options: null, error: listed.message },
        );
      })
      .catch((error: unknown) => {
        if (active) {
          setState({ key: text, options: null, error: errorText(error) });
        }
      });
    return () => {
      active = false;
    };
    // `text` stands for `enabled` and `environmentId`.
  }, [text, refresh]);
  return state.key === text && enabled
    ? { options: state.options, error: state.error }
    : { options: null, error: null };
}

function useRequestGroups(
  enabled: boolean,
  splitByAuth: boolean,
  environmentId: string | null,
  statuses: string[],
  refresh: string,
): RequestGroupsState {
  const statusKey = statusKeyOf(statuses);
  const text = enabled
    ? `${splitByAuth}\n@${environmentId ?? ''}\n#${statusKey}`
    : '';
  const [state, setState] = useState<{
    key: string;
    groups: RequestGroup[] | null;
    error: string | null;
  }>({ key: '', groups: null, error: null });
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    pigeon
      .listRequestGroups({
        splitByAuth,
        ...(environmentId === null ? {} : { environmentId }),
        ...(statuses.length === 0 ? {} : { statuses }),
      })
      .then((listed) => {
        if (!active) return;
        setState(
          listed.ok
            ? { key: text, groups: listed.groups, error: null }
            : { key: text, groups: null, error: listed.message },
        );
      })
      .catch((error: unknown) => {
        if (active) {
          setState({ key: text, groups: null, error: errorText(error) });
        }
      });
    return () => {
      active = false;
    };
    // `text` stands for `enabled`, `splitByAuth`, `environmentId` and `statuses`.
  }, [text, refresh]);
  return state.key === text && enabled
    ? { groups: state.groups, error: state.error }
    : { groups: null, error: null };
}

// The text that names a group's key: method, path and, when split, the auth value.
const groupKeyText = (key: { method: string; path: string; auth?: string }) =>
  `${key.method} ${key.path}${key.auth === undefined ? '' : `\n${key.auth}`}`;
const groupText = (g: RequestGroup, splitByAuth: boolean) =>
  groupKeyText({
    method: g.method,
    path: g.path,
    ...(splitByAuth ? { auth: g.auth?.value ?? '' } : {}),
  });

// A view preference kept in this browser (history-grouping). localStorage can be blocked or empty: every read and write
// is guarded, and a stored value that is not one of `allowed` reads as the default.
function usePreference<T extends string>(
  key: string,
  allowed: readonly T[],
  fallback: T,
): [T, (next: T) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const stored = localStorage.getItem(key);
      return allowed.find((a) => a === stored) ?? fallback;
    } catch {
      return fallback;
    }
  });
  const set = useCallback(
    (next: T) => {
      setValue(next);
      try {
        localStorage.setItem(key, next);
      } catch {
        // Kept for this page only.
      }
    },
    [key],
  );
  return [value, set];
}

// How a split by auth is named: the header and the start and end of its value, or "no auth".
const authLabel = (auth: Auth | null) =>
  auth ? `${auth.header}: ${abbreviate(auth.value)}` : 'no auth';

// "Responses to this request" (screen 01): one chip per response, newest first, the one shown pressed. "Split by auth"
// keeps the responses sent with this call's auth (history-grouping).
function ResponsesStrip({
  calls,
  selectedId,
  onPick,
  onDelete,
  splitByAuth,
  auth,
  outside,
  onSplitByAuth,
}: {
  calls: CallView[];
  selectedId: string;
  onPick: (sendId: string) => void;
  onDelete: (call: ReadableCall) => void;
  splitByAuth: boolean;
  auth: Auth | null;
  /** The selected environment's name when the call on screen is not recorded under it (environment-aware-history). */
  outside?: string | undefined;
  onSplitByAuth: (on: boolean) => void;
}) {
  const readable = calls.filter(
    (c): c is ReadableCall => c.state !== 'unreadable',
  );
  return (
    <div data-testid="responses-strip" className="responses-strip">
      <span className="strip-label">
        <strong>Responses to this request</strong>
        <span>
          {readable.length} kept
          {splitByAuth ? ` · ${authLabel(auth)}` : ''}
          {outside === undefined
            ? ''
            : ` · ${outside} — this call is not in ${outside}`}
        </span>
      </span>
      <button
        type="button"
        className="strip-toggle"
        aria-pressed={splitByAuth}
        onClick={() => onSplitByAuth(!splitByAuth)}
      >
        Split by auth
      </button>
      {readable.map((call) => (
        <span key={call.send._id} className="chip-group">
          <ResponseChip
            call={call}
            pressed={call.send._id === selectedId}
            onClick={() => onPick(call.send._id)}
          />
          <button
            type="button"
            className="chip-delete"
            aria-label={`Delete response ${codeText(call)} ${call.send.sentAt.toLocaleTimeString()}`}
            disabled={call.state === 'in-flight'}
            onClick={() => onDelete(call)}
          >
            ×
          </button>
        </span>
      ))}
    </div>
  );
}

function ResponseChip({
  call,
  pressed,
  onClick,
}: {
  call: ReadableCall;
  pressed?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="response-chip"
      aria-pressed={pressed}
      onClick={onClick}
    >
      <span className={`dot ${outcomeClass(call)}`} aria-hidden="true" />
      <span className={`code ${outcomeClass(call)}`}>{codeText(call)}</span>
      <span className="time">{call.send.sentAt.toLocaleTimeString()}</span>
      <span className="duration">{durationText(call)}</span>
    </button>
  );
}

// The response as screen 01 shows it: a header row with the status pill, duration, size and when it was recorded, then
// Body and Headers tabs. Panels stay mounted, so the body editor keeps its place across a switch.
function CompletionView({
  completion,
  heading = true,
  strip = null,
}: {
  completion: CompletionDoc;
  /** The responses strip, under the header (slice 7). */
  strip?: ReactNode;
  /** The call record names the column itself, so it leaves this heading out. */
  heading?: boolean;
}) {
  const [tab, setTab] = useState<'body' | 'headers'>('body');
  const duration = `${Math.round(completion.durationMs)} ms`;
  if ('error' in completion) {
    return (
      <div className="response">
        <div className="response-header">
          {heading ? <h2>Response</h2> : null}
          <span className="status-pill err">{completion.error.code}</span>
        </div>
        {strip}
        <p data-testid="response-error">
          {completion.error.code}: {completion.error.message} ({duration})
        </p>
      </div>
    );
  }
  const { status, headers, body } = completion.response;
  return (
    <div className="response">
      <div className="response-header">
        {heading ? <h2>Response</h2> : null}
        <span
          data-testid="response-status"
          className={`status-pill ${statusClass(status)}`}
        >
          {statusLabel(status)}
          <span className="sr-only"> · {duration}</span>
        </span>
        <span className="meta">{duration}</span>
        <span className="meta">{sizeText(body.length)}</span>
        <span className="spacer" />
        <span className="recorded-chip">
          Recorded · {completion.completedAt.toLocaleString()}
        </span>
      </div>
      {strip}
      <div role="tablist" aria-label="Response" className="tabs">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'body'}
          onClick={() => setTab('body')}
        >
          Body
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'headers'}
          onClick={() => setTab('headers')}
        >
          Headers <span className="count">{headers.length}</span>
        </button>
      </div>
      <div
        role="tabpanel"
        aria-label="Response headers"
        hidden={tab !== 'headers'}
      >
        <HeaderTable testId="response-headers" headers={headers} />
      </div>
      <div role="tabpanel" aria-label="Response body" hidden={tab !== 'body'}>
        <BodyText testId="response-body" body={body} headers={headers} />
      </div>
    </div>
  );
}

const statusClass = (status: number) =>
  status >= 500
    ? 'err'
    : status >= 400
      ? 'warn'
      : status >= 300
        ? 'info'
        : 'ok';

const statusLabel = (status: number) =>
  STATUS_TEXT[status] ? `${status} ${STATUS_TEXT[status]}` : String(status);

const STATUS_TEXT: Record<number, string> = {
  200: 'OK',
  201: 'Created',
  202: 'Accepted',
  204: 'No Content',
  301: 'Moved Permanently',
  302: 'Found',
  304: 'Not Modified',
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
  422: 'Unprocessable Content',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
  502: 'Bad Gateway',
  503: 'Service Unavailable',
  504: 'Gateway Timeout',
};

// Headers as the design's key/value table: names in the accent colour, values beside them, in mono.
function HeaderTable({
  testId,
  headers,
}: {
  testId: string;
  headers: [string, string][];
}) {
  return (
    <dl data-testid={testId} className="header-table">
      {headers.map(([name, value], index) => (
        <div key={index}>
          <dt>
            {name}
            <span className="sr-only">: </span>
          </dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

// A body in its document is shown whole; one in a file is shown a page at a time.
function BodyText({
  testId,
  body,
  headers,
}: {
  testId: string;
  body: StoredBody;
  headers: Row[];
}) {
  return (
    // Keyed per body: a body that failed to show must not leave its error on the next call opened in the same place
    // (code review, finding 1).
    <BodyBoundary key={bodyKey(body)} testId={testId}>
      {'fileId' in body ? (
        // One instance per file: an answer for a body no longer shown reaches an unmounted instance.
        <PagedBodyText
          key={body.fileId}
          testId={testId}
          file={body}
          kind={bodyKind(headers)}
        />
      ) : (
        <InlineBodyText testId={testId} bytes={body} kind={bodyKind(headers)} />
      )}
    </BodyBoundary>
  );
}

// A stored body is identified by its file; an inline one by its bytes, which a call opened again receives anew.
const inlineBodyKeys = new WeakMap<Uint8Array, string>();
let inlineBodiesSeen = 0;
function bodyKey(body: StoredBody): string {
  if ('fileId' in body) return `file:${body.fileId}`;
  let key = inlineBodyKeys.get(body);
  if (!key) {
    inlineBodiesSeen += 1;
    key = `inline:${inlineBodiesSeen}`;
    inlineBodyKeys.set(body, key);
  }
  return key;
}

// A body that cannot be shown stays inside its own area, so the form, the panel and History keep working.
class BodyBoundary extends Component<
  { testId: string; children: ReactNode },
  { error: string | null }
> {
  state = { error: null as string | null };

  static getDerivedStateFromError(error: unknown) {
    return { error: errorText(error) };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error('Could not show the body', error, info.componentStack);
  }

  render() {
    return this.state.error === null ? (
      this.props.children
    ) : (
      <p data-testid={`${this.props.testId}-error`} className="error">
        Could not show the body: {this.state.error}
      </p>
    );
  }
}

type View = 'pretty' | 'raw';

// Memoized: the status poll re-renders the app every 2 s, and this can hold 1 MiB.
function InlineBodyText({
  testId,
  bytes,
  kind,
}: {
  testId: string;
  bytes: Uint8Array;
  kind: BodyKind;
}) {
  // Pretty is the default for each body shown; a choice made on one body does not carry to the next.
  const [choice, setChoice] = useState({ bytes, view: 'pretty' as View });
  const view = choice.bytes === bytes ? choice.view : 'pretty';
  const setView = (next: View) => setChoice({ bytes, view: next });
  const text = useMemo(() => textDecoder().decode(bytes), [bytes]);
  const shown = useMemo(() => {
    if (kind === 'raw' || view === 'raw') return text;
    const formatter = createFormatter(kind);
    return formatter.push(text) + formatter.end();
  }, [text, kind, view]);
  return (
    <div>
      <BodyViewLabel
        testId={testId}
        kind={kind}
        view={view}
        bom={text.startsWith('\uFEFF')}
        onChange={setView}
      />
      <MonacoBody
        testId={testId}
        text={shown}
        language={languageOf(kind)}
        loadedChars={text.length}
      />
    </div>
  );
}

const languageOf = (kind: BodyKind) => (kind === 'raw' ? 'plaintext' : kind);

// Monaco takes a leading byte order mark out of the text it draws (plan.md), so the label says it is there.
const BOM_NOTE =
  'The recorded text starts with a byte order mark (U+FEFF), which is not drawn.';

// Pretty is a display of the recorded text; Raw is the recorded text itself. A raw-kind body has no switch, and
// shows the byte order mark note on its own when it has one.
function BodyViewLabel({
  testId,
  kind,
  view,
  bom,
  onChange,
}: {
  testId: string;
  kind: BodyKind;
  view: View;
  bom: boolean;
  onChange: (view: View) => void;
}) {
  if (kind === 'raw') {
    return bom ? (
      <p data-testid={`${testId}-view`} data-view="raw">
        {BOM_NOTE}
      </p>
    ) : null;
  }
  return (
    <div className="row body-view">
      <span data-testid={`${testId}-view`} data-view={view}>
        {view === 'pretty'
          ? 'Pretty-printed for reading; Raw shows the recorded text.'
          : 'Raw: the recorded text.'}
        {bom ? ` ${BOM_NOTE}` : null}
      </span>
      <button
        type="button"
        aria-pressed={view === 'pretty'}
        onClick={() => onChange('pretty')}
      >
        Pretty
      </button>
      <button
        type="button"
        aria-pressed={view === 'raw'}
        onClick={() => onChange('raw')}
      >
        Raw
      </button>
    </div>
  );
}

function MonacoBody({
  testId,
  text,
  language,
  loadedChars,
}: {
  testId: string;
  text: string;
  language: string;
  loadedChars: number;
}) {
  const host = useRef<HTMLDivElement>(null);
  // The model is set by the effect below, which runs after the editor's own effect on every mount, StrictMode's
  // second one included; setting it in onCreate as well built every model twice (code review, finding 6).
  const editor = useBodyEditor(host);

  useEffect(() => {
    if (editor.current) setModel(editor.current, text, language);
  }, [editor, text, language]);

  return (
    <div
      ref={host}
      className="body-editor"
      data-testid={testId}
      data-loaded-chars={loadedChars}
    />
  );
}

// Appends text at the end of the model as an edit: pages are never joined into one string, which would meet V8's
// limit of 536,870,888 characters (plan.md).
function appendToModel(model: monaco.editor.ITextModel, text: string) {
  if (text === '') return;
  const line = model.getLineCount();
  const column = model.getLineMaxColumn(line);
  model.applyEdits([
    { range: new monaco.Range(line, column, line, column), text },
  ]);
}

function PagedBodyText({
  testId,
  file,
  kind,
}: {
  testId: string;
  file: StoredFile;
  kind: BodyKind;
}) {
  // Decoded pages, kept so a switch between Pretty and Raw can rebuild the model from them.
  const pages = useRef<string[]>([]);
  const [loadedChars, setLoadedChars] = useState(0);
  const [bom, setBom] = useState(false);
  const [view, setViewState] = useState<View>('pretty');
  const viewRef = useRef<View>('pretty');
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [loaded, setLoaded] = useState(0);
  // Refs, not state: a double click happens before the next render.
  const busy = useRef(false);
  const shown = useRef(true);
  const offset = useRef(0);
  // Streaming, so a character split across two pages decodes correctly.
  const decoder = useRef(textDecoder());
  // The formatter for the model being shown; it carries its state from one page to the next.
  const formatter = useRef<BodyFormatter | null>(null);
  // A page ending in CR is held back by that CR until the next page: appended as two edits, a CR and the LF that
  // follows it would show as two line breaks.
  const heldCR = useRef('');
  const host = useRef<HTMLDivElement>(null);

  const complete = () => offset.current >= file.length;
  const formatterFor = (shownView: View) =>
    kind === 'raw' || shownView === 'raw' ? null : createFormatter(kind);
  const shownText = (page: string, last: boolean) => {
    const current = formatter.current;
    const text =
      heldCR.current +
      (current ? current.push(page) + (last ? current.end() : '') : page);
    heldCR.current = !last && text.endsWith('\r') ? '\r' : '';
    return heldCR.current ? text.slice(0, -1) : text;
  };

  // A new model, with every page loaded so far appended through a new formatter.
  const rebuild = (
    target: monaco.editor.IStandaloneCodeEditor,
    shownView: View,
  ) => {
    setModel(target, '', languageOf(kind));
    formatter.current = formatterFor(shownView);
    heldCR.current = '';
    const model = target.getModel() as monaco.editor.ITextModel;
    pages.current.forEach((page, index) => {
      appendToModel(
        model,
        shownText(page, complete() && index === pages.current.length - 1),
      );
    });
  };

  const editor = useBodyEditor(host, (created) =>
    rebuild(created, viewRef.current),
  );

  // A click handler: an error here reaches no error boundary, so it is shown in the body area like a failed read
  // (code review, finding 2).
  const setView = (next: View) => {
    viewRef.current = next;
    setViewState(next);
    if (!editor.current) return;
    try {
      rebuild(editor.current, next);
      setError(null);
    } catch (caught) {
      setError(`Could not show the body: ${errorText(caught)}`);
    }
  };

  const readNext = useCallback(async () => {
    if (busy.current || offset.current >= file.length) return;
    busy.current = true;
    setReading(true);
    setError(null);
    let failure: string | null = null;
    try {
      const got = await pigeon.readBody({
        fileId: file.fileId,
        offset: offset.current,
        length: BODY_PAGE_BYTES,
      });
      if (!shown.current) return;
      if (!got.ok) {
        failure = got.message;
      } else if (got.bytes.length === 0) {
        failure = 'The stored body ended before its recorded length';
      } else {
        offset.current += got.bytes.length;
        const last = offset.current >= file.length;
        const text = decoder.current.decode(got.bytes, { stream: !last });
        if (pages.current.length === 0 && text.startsWith('\uFEFF'))
          setBom(true);
        pages.current.push(text);
        // Inside the try: an edit that throws is reported like a failed read.
        const model = editor.current?.getModel();
        if (model) appendToModel(model, shownText(text, last));
        setLoadedChars((count) => count + text.length);
        setLoaded(offset.current);
      }
    } catch (caught) {
      failure = errorText(caught);
    } finally {
      busy.current = false;
    }
    if (!shown.current) return;
    setReading(false);
    setError(failure === null ? null : `Could not read the body: ${failure}`);
  }, [file.fileId, file.length]);

  useEffect(() => {
    shown.current = true;
    void readNext();
    return () => {
      shown.current = false;
    };
  }, [readNext]);

  const remaining = file.length - loaded;
  return (
    <div>
      <BodyViewLabel
        testId={testId}
        kind={kind}
        view={view}
        bom={bom}
        onChange={setView}
      />
      <div
        ref={host}
        className="body-editor"
        data-testid={testId}
        data-loaded-chars={loadedChars}
      />
      {error ? (
        <p data-testid={`${testId}-error`} className="error">
          {error}
        </p>
      ) : null}
      {remaining > 0 ? (
        <p>
          <span data-testid={`${testId}-remaining`} data-remaining={remaining}>
            {remaining.toLocaleString()} of {file.length.toLocaleString()} bytes
            not loaded
          </span>{' '}
          <button
            type="button"
            disabled={reading}
            onClick={() => void readNext()}
          >
            Load more
          </button>
        </p>
      ) : null}
    </div>
  );
}

// The History status filter (history-status-filter): a combo box whose list holds the statuses present, with counts.
// Several can be selected; none keeps every call. A selected status missing from the options stays listed with 0.
function StatusFilter({
  options,
  error,
  selected,
  onChange,
}: {
  options: StatusOption[] | null;
  error: string | null;
  selected: string[];
  onChange: (next: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [active, setActive] = useState(0);
  const listId = useId();
  const labelOf = (value: string) => (value === '' ? 'No response' : value);
  const all = [
    ...(options ?? []),
    ...selected
      .filter((v) => !(options ?? []).some((o) => o.value === v))
      .map((v) => ({ value: v, label: labelOf(v), count: 0 })),
  ].sort((a, b) => byStatus(a.value, b.value));
  const query = text.trim().toLowerCase();
  const shown = all.filter((o) => o.label.toLowerCase().includes(query));
  const activeIndex = Math.min(active, shown.length - 1);
  const toggle = (value: string) =>
    onChange(
      selected.includes(value)
        ? selected.filter((v) => v !== value)
        : [...selected, value],
    );
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setActive(0);
      } else {
        const step = e.key === 'ArrowDown' ? 1 : -1;
        setActive(Math.max(0, Math.min(shown.length - 1, activeIndex + step)));
      }
    } else if (open && (e.key === 'Enter' || (e.key === ' ' && text === ''))) {
      // Space toggles only while nothing is typed, so "No response" can be typed (code review 4).
      const option = shown[activeIndex];
      if (option) {
        e.preventDefault();
        toggle(option.value);
        setText('');
      }
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      close();
    }
  };
  // Text typed to narrow the list goes with it, so the next opening lists every status.
  const close = () => {
    setOpen(false);
    setText('');
  };
  const optionId = (value: string) => `${listId}-${value || 'none'}`;
  const activeOption = open ? shown[activeIndex] : undefined;
  return (
    <div
      className="status-filter"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          close();
        }
      }}
    >
      <div className="status-field">
        {selected.map((value) => (
          <span key={value || 'none'} className="status-chip">
            {labelOf(value)}
            <button
              type="button"
              aria-label={`Remove status ${labelOf(value)}`}
              onClick={() => toggle(value)}
            >
              ×
            </button>
          </span>
        ))}
        <input
          type="text"
          role="combobox"
          aria-label="Filter by status"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={
            activeOption ? optionId(activeOption.value) : undefined
          }
          placeholder={selected.length === 0 ? 'All statuses' : 'Add status…'}
          value={text}
          onClick={() => setOpen(true)}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
        />
        {selected.length > 0 ? (
          <button
            type="button"
            className="status-clear"
            aria-label="Clear status filter"
            onClick={() => onChange([])}
          >
            ×
          </button>
        ) : null}
      </div>
      {open ? (
        <ul
          id={listId}
          role="listbox"
          aria-label="Statuses"
          aria-multiselectable="true"
          className="status-options"
        >
          {shown.map((o, i) => (
            <li
              key={o.value || 'none'}
              id={optionId(o.value)}
              role="option"
              aria-selected={selected.includes(o.value)}
              aria-label={`${o.label} · ${o.count} ${o.count === 1 ? 'call' : 'calls'}`}
              className={i === activeIndex ? 'active' : undefined}
              // Keeps the focus in the field, so the list stays open for the next choice.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                toggle(o.value);
                setActive(i);
              }}
            >
              <span className="status-check" aria-hidden="true">
                {selected.includes(o.value) ? '✓' : ''}
              </span>
              <span className="status-label">{o.label}</span>
              <span className="status-count">{o.count}</span>
            </li>
          ))}
          {shown.length === 0 ? (
            <li className="empty" aria-hidden="true">
              {options === null && !error ? 'Loading…' : 'No matching status'}
            </li>
          ) : null}
        </ul>
      ) : null}
      {error ? (
        <p data-testid="status-filter-error" className="error">
          Statuses could not be loaded: {error}
        </p>
      ) : null}
    </div>
  );
}

// A row per call, as the design's History Row: method badge, path with host and time, status with duration. Rows group
// under the day they were sent. The visible text is split up, so the row's accessible name keeps the whole call.
function HistoryList({
  calls,
  loaded,
  statusFiltered,
  error,
  onOpen,
  onDelete,
  grouping,
  onGrouping,
  splitByAuth,
  onSplitByAuth,
  groups,
  expandedText,
  expandedCalls,
  expandedError,
  onExpand,
}: {
  calls: CallView[];
  /** The day list was fetched for the environment and statuses selected now. */
  loaded: boolean;
  /** A status is selected in the History status filter. */
  statusFiltered: boolean;
  error: string | null;
  onOpen: (sendId: string) => void;
  onDelete: (call: ReadableCall) => void;
  grouping: 'request' | 'day';
  onGrouping: (grouping: 'request' | 'day') => void;
  splitByAuth: boolean;
  onSplitByAuth: (on: boolean) => void;
  groups: RequestGroupsState;
  /** The expanded group's key text; `''` when none is expanded. */
  expandedText: string;
  expandedCalls: ReadableCall[];
  expandedError: string | null;
  onExpand: (group: RequestGroup) => void;
}) {
  const byRequest = grouping === 'request';
  // One group per day, in the order days first appear; today is computed once per render (code review of
  // workspace-shell, 5 and 9).
  const today = startOfDay(new Date());
  const days = new Map<string, CallView[]>();
  for (const call of calls) {
    const day =
      call.state === 'unreadable'
        ? 'Unreadable'
        : dayLabel(call.send.sentAt, today);
    days.set(day, [...(days.get(day) ?? []), call]);
  }
  // By request, the count is all of history; by day, the calls loaded (history-grouping).
  const count = byRequest
    ? (groups.groups ?? []).reduce((sum, g) => sum + g.count, 0)
    : calls.length;
  const shownError = byRequest ? (groups.error ?? error) : error;
  // An expanded group's first call is brought into view when its calls arrive (T2.9).
  const firstExpanded = useRef<HTMLLIElement>(null);
  const expandedShown = expandedCalls.length > 0 ? expandedText : '';
  useEffect(() => {
    if (expandedShown) {
      firstExpanded.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [expandedShown]);
  return (
    <section className="history">
      <div className="title-row">
        <h2>History</h2>
        <span className="count" data-testid="history-count">
          {count} {count === 1 ? 'call' : 'calls'}
        </span>
      </div>
      <div className="history-controls" data-testid="history-controls">
        <div className="segment" role="group" aria-label="Group history by">
          <button
            type="button"
            aria-pressed={byRequest}
            onClick={() => onGrouping('request')}
          >
            By request
          </button>
          <button
            type="button"
            aria-pressed={!byRequest}
            onClick={() => onGrouping('day')}
          >
            By day
          </button>
        </div>
        {byRequest ? (
          <button
            type="button"
            className="strip-toggle"
            aria-pressed={splitByAuth}
            onClick={() => onSplitByAuth(!splitByAuth)}
          >
            Split by auth
          </button>
        ) : null}
      </div>
      {shownError ? (
        <p data-testid="history-error" className="error">
          History could not be loaded: {shownError}
        </p>
      ) : null}
      {/* Only once the list for this selection is on hand, so a refetch never shows it (history-status-filter). */}
      {statusFiltered &&
      !shownError &&
      (byRequest
        ? groups.groups !== null && groups.groups.length === 0
        : loaded && calls.length === 0) ? (
        <p data-testid="history-status-empty" className="empty">
          No calls with the selected status
        </p>
      ) : null}
      {byRequest ? (
        <ol data-testid="history-groups" className="history-list">
          {(groups.groups ?? []).map((g) => {
            const text = groupText(g, splitByAuth);
            const expanded = text === expandedText;
            const callCount = `${g.count} ${g.count === 1 ? 'call' : 'calls'}`;
            const auth = splitByAuth ? ` · ${authLabel(g.auth)}` : '';
            return (
              <li key={text} className="request-group">
                <button
                  type="button"
                  className="history-row"
                  aria-expanded={expanded}
                  aria-label={`${g.method} ${g.path}${auth} — ${callCount}`}
                  onClick={() => onExpand(g)}
                >
                  <MethodBadge method={g.method} />
                  <span className="row-info">
                    <span className="path">{g.path}</span>
                    <span className="meta">
                      {callCount} · {g.latest.send.sentAt.toLocaleTimeString()}
                    </span>
                    {/* The auth on a line of its own, so a long value is cut short rather than wrapped. */}
                    {splitByAuth ? (
                      <span className="meta">{authLabel(g.auth)}</span>
                    ) : null}
                  </span>
                  <span className="result">
                    <span className={`code ${outcomeClass(g.latest)}`}>
                      {codeText(g.latest)}
                    </span>
                  </span>
                  <span className="group-chevron" aria-hidden="true">
                    {expanded ? '▾' : '▸'}
                  </span>
                </button>
                {expanded && expandedError ? (
                  <p data-testid="group-error" className="error">
                    Calls of this request could not be loaded: {expandedError}
                  </p>
                ) : null}
                {expanded && !expandedError ? (
                  <ol className="group-calls">
                    {expandedCalls.map((call, i) => (
                      <HistoryRow
                        key={call.send._id}
                        call={call}
                        itemRef={i === 0 ? firstExpanded : undefined}
                        onOpen={onOpen}
                        onDelete={onDelete}
                      />
                    ))}
                  </ol>
                ) : null}
              </li>
            );
          })}
        </ol>
      ) : (
        <ol data-testid="history" className="history-list">
          {[...days].map(([day, dayCalls]) => [
            <li key={`day-${day}`} className="day" aria-hidden="true">
              {day}
            </li>,
            ...dayCalls.map((call) =>
              call.state === 'unreadable' ? (
                <li key={call.id} data-state="unreadable">
                  Unreadable record {call.id}: {call.error}
                </li>
              ) : (
                <HistoryRow
                  key={call.send._id}
                  call={call}
                  onOpen={onOpen}
                  onDelete={onDelete}
                />
              ),
            ),
          ])}
        </ol>
      )}
    </section>
  );
}

// One call in History, by day or inside an expanded request group.
function HistoryRow({
  call,
  itemRef,
  onOpen,
  onDelete,
}: {
  call: ReadableCall;
  itemRef?: Ref<HTMLLIElement>;
  onOpen: (sendId: string) => void;
  onDelete: (call: ReadableCall) => void;
}) {
  return (
    <li ref={itemRef} data-state={call.state}>
      <button
        type="button"
        className="history-row"
        aria-label={`${call.send.request.method} ${call.send.request.url} — ${outcome(call)} · ${call.send.sentAt.toLocaleString()}`}
        onClick={() => onOpen(call.send._id)}
      >
        <MethodBadge method={call.send.request.method} />
        <span className="row-info">
          <span className="path">{pathOf(call.send.request.url)}</span>
          <span className="meta">
            {hostOf(call.send.request.url)} ·{' '}
            {call.send.sentAt.toLocaleTimeString()}
          </span>
        </span>
        <span className="result">
          <span className={`code ${outcomeClass(call)}`}>{codeText(call)}</span>
          <span className="duration">{durationText(call)}</span>
        </span>
      </button>
      <button
        type="button"
        className="row-delete"
        aria-label={`Delete ${call.send.request.method} ${call.send.request.url}`}
        disabled={call.state === 'in-flight'}
        onClick={() => onDelete(call)}
      >
        ×
      </button>
    </li>
  );
}

type ReadableCall = Exclude<CallView, { state: 'unreadable' }>;

function MethodBadge({ method }: { method: string }) {
  return (
    <span className={`method-badge method-${method.toLowerCase()}`}>
      {method}
    </span>
  );
}

const startOfDay = (d: Date) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

const dayLabel = (date: Date, today: number) => {
  const days = Math.round((today - startOfDay(date)) / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return date.toLocaleDateString();
};

const parsedUrl = (url: string) => {
  try {
    return new URL(url);
  } catch {
    return null;
  }
};
const pathOf = (url: string) => {
  const u = parsedUrl(url);
  return u ? `${u.pathname}${u.search}` : url;
};
const hostOf = (url: string) => parsedUrl(url)?.host ?? '';

function codeText(call: ReadableCall): string {
  if (call.state === 'in-flight') return '…';
  if (call.state === 'interrupted' || !call.completion) return '—';
  return 'error' in call.completion
    ? 'ERR'
    : String(call.completion.response.status);
}

function outcomeClass(call: ReadableCall): string {
  if (call.state !== 'completed' || !call.completion) return 'faint';
  if ('error' in call.completion) return 'err';
  return statusClass(call.completion.response.status);
}

const durationText = (call: ReadableCall) => {
  if (call.state === 'in-flight') return 'in flight';
  if (call.state === 'interrupted' || !call.completion) return 'interrupted';
  const ms = call.completion.durationMs;
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms)} ms`;
};

function outcome(call: Exclude<CallView, { state: 'unreadable' }>): string {
  if (call.state === 'in-flight') return 'in flight';
  if (call.state === 'interrupted' || !call.completion) return 'interrupted';
  return 'error' in call.completion
    ? call.completion.error.code
    : String(call.completion.response.status);
}

// Slice 9: the History search's filters. `""` in a list means "none".
interface Filters {
  methods: string[];
  environmentIds: string[];
  auths: string[];
  savedRequestIds: string[];
  /** Folders of saved requests (ADR 0004); '' is "No folder". */
  folderIds: string[];
  /** yyyy-mm-dd from the date inputs, or ''. */
  from: string;
  to: string;
}

const NO_FILTERS: Filters = {
  methods: [],
  environmentIds: [],
  auths: [],
  savedRequestIds: [],
  folderIds: [],
  from: '',
  to: '',
};

const hasFilters = (f: Filters) =>
  f.methods.length > 0 ||
  f.environmentIds.length > 0 ||
  f.auths.length > 0 ||
  f.savedRequestIds.length > 0 ||
  f.folderIds.length > 0 ||
  f.from !== '' ||
  f.to !== '';

function queryOf(
  text: string,
  f: Filters,
  statuses: string[] = [],
): SearchQuery {
  return {
    ...(text.trim() === '' ? {} : { text: text.trim() }),
    ...(f.methods.length ? { methods: f.methods as Method[] } : {}),
    ...(f.environmentIds.length ? { environmentIds: f.environmentIds } : {}),
    ...(f.auths.length ? { auths: f.auths } : {}),
    ...(f.savedRequestIds.length ? { savedRequestIds: f.savedRequestIds } : {}),
    ...(f.folderIds.length ? { folderIds: f.folderIds } : {}),
    // history-status-filter: the History status filter, kept outside `f` so Clear all leaves it.
    ...(statuses.length ? { statuses } : {}),
    // Whole local days, inclusive.
    // A date the input holds but Date cannot represent is left out (code review of history-search, 7).
    ...isoOrNothing('from', `${f.from}T00:00:00`, f.from),
    ...isoOrNothing('to', `${f.to}T23:59:59.999`, f.to),
  };
}

function isoOrNothing(
  key: 'from' | 'to',
  local: string,
  raw: string,
): Partial<Record<'from' | 'to', string>> {
  if (!raw) return {};
  const date = new Date(local);
  return Number.isNaN(date.getTime()) ? {} : { [key]: date.toISOString() };
}

type FacetKey =
  | 'methods'
  | 'environmentIds'
  | 'auths'
  | 'savedRequestIds'
  | 'folderIds';

// A long header value shown as its start and end.
const shortAuth = (value: string) =>
  value.length > 22 ? `${value.slice(0, 10)}…${value.slice(-4)}` : value;

function SearchFilters({
  filters,
  facets,
  savedRequests,
  folders,
  showResults,
  onChange,
  onShowResults,
  onClear,
}: {
  filters: Filters;
  facets: Extract<SearchResult, { ok: true }>['facets'] | null;
  savedRequests: SavedRequestListing[];
  folders: SavedRequestFolder[];
  showResults: boolean;
  onChange: (filters: Filters) => void;
  onShowResults: () => void;
  onClear: () => void;
}) {
  const toggle = (key: FacetKey, value: string, on: boolean) =>
    onChange({
      ...filters,
      [key]: on
        ? [...filters[key], value]
        : filters[key].filter((v) => v !== value),
    });
  const savedName = (id: string) =>
    savedRequests.find((s) => s.id === id)?.name ?? 'Deleted saved request';
  const section = (
    title: string,
    key: FacetKey,
    options: FacetOption[] | undefined,
    label: (o: FacetOption) => ReactNode,
  ) => (
    <fieldset className="facet">
      <legend>{title}</legend>
      <div role="group" aria-label={title}>
        {(options ?? [])
          .filter((o) => o.count > 0 || filters[key].includes(o.value))
          .map((o) => (
            <label key={o.value} className="facet-option">
              <input
                type="checkbox"
                checked={filters[key].includes(o.value)}
                onChange={(e) => toggle(key, o.value, e.target.checked)}
              />
              <span className="facet-label">{label(o)}</span>
              <span className="count">{o.count}</span>
            </label>
          ))}
      </div>
    </fieldset>
  );
  const chips: { key: FacetKey; value: string; text: string }[] = [
    ...filters.methods.map((v) => ({
      key: 'methods' as const,
      value: v,
      text: `Method ${v}`,
    })),
    ...filters.environmentIds.map((v) => ({
      key: 'environmentIds' as const,
      value: v,
      text: `Env ${facets?.environment.find((o) => o.value === v)?.label ?? v}`,
    })),
    ...filters.auths.map((v) => ({
      key: 'auths' as const,
      value: v,
      text: `Auth ${v === '' ? 'none' : shortAuth(v)}`,
    })),
    ...filters.savedRequestIds.map((v) => ({
      key: 'savedRequestIds' as const,
      value: v,
      text: `Saved ${v === '' ? 'none' : savedName(v)}`,
    })),
    ...filters.folderIds.map((v) => ({
      key: 'folderIds' as const,
      value: v,
      text: `Folder ${
        v === ''
          ? 'none'
          : // From the folder list, not the facet: a folder with no calls in the result has no option (T4).
            (folders.find((f) => f.id === v)?.name ?? 'Deleted folder')
      }`,
    })),
  ];
  return (
    <section className="search-filters">
      <div className="filter-chips">
        {chips.map((c) => (
          <span key={`${c.key}:${c.value}`} className="filter-chip">
            {c.text}
            <button
              type="button"
              aria-label={`Remove ${c.text}`}
              onClick={() => toggle(c.key, c.value, false)}
            >
              ×
            </button>
          </span>
        ))}
        <span className="spacer" />
        <button type="button" className="link" onClick={onClear}>
          Clear all
        </button>
      </div>
      {showResults ? (
        <button type="button" onClick={onShowResults}>
          Show results
        </button>
      ) : null}
      {section('Method', 'methods', facets?.method, (o) => (
        <MethodBadge method={o.value} />
      ))}
      {section(
        'Environment',
        'environmentIds',
        facets?.environment,
        (o) => o.label,
      )}
      {section('Auth header', 'auths', facets?.auth, (o) => (
        <span className={o.value === '' ? undefined : 'mono'} title={o.value}>
          {o.value === ''
            ? 'No auth header'
            : `${o.detail ? `${o.detail}: ` : ''}${shortAuth(o.value)}`}
        </span>
      ))}
      {section('Saved request', 'savedRequestIds', facets?.savedRequest, (o) =>
        o.value === '' ? 'No saved request' : savedName(o.value),
      )}
      {section('Folder', 'folderIds', facets?.folder, (o) => o.label)}
      <fieldset className="facet">
        <legend>Sent</legend>
        <div className="date-range">
          <label>
            From
            <input
              type="date"
              value={filters.from}
              onChange={(e) => onChange({ ...filters, from: e.target.value })}
            />
          </label>
          <label>
            To
            <input
              type="date"
              value={filters.to}
              onChange={(e) => onChange({ ...filters, to: e.target.value })}
            />
          </label>
        </div>
      </fieldset>
    </section>
  );
}

// Screen 04: the calls that match, as a table; resend or delete one or a selection.
function SearchResults({
  result,
  filters,
  text,
  hidden,
  selected,
  onSelect,
  onOpen,
  onResend,
  resendBusy,
  resendError,
  onEdit,
  onDelete,
  onClear,
}: {
  result: SearchResult | null;
  filters: Filters;
  text: string;
  hidden: ReadonlySet<string>;
  selected: ReadonlySet<string>;
  onSelect: (ids: ReadonlySet<string>) => void;
  onOpen: (sendId: string) => void;
  onResend: (sendIds: string[]) => void;
  resendBusy: boolean;
  resendError: string | null;
  onEdit: (sendId: string) => void;
  onDelete: (calls: ReadableCall[]) => void;
  onClear: () => void;
}) {
  const calls = (result?.ok ? result.calls : []).filter(
    (c): c is ReadableCall =>
      c.state !== 'unreadable' && !hidden.has(c.send._id),
  );
  // In-flight calls cannot be resent or deleted, as their row buttons say (code review of history-search, 4).
  const chosen = calls.filter(
    (c) => selected.has(c.send._id) && c.state !== 'in-flight',
  );
  const facetLabel = (
    key: 'environment' | 'auth' | 'savedRequest',
    value: string,
  ) =>
    (result?.ok
      ? result.facets[key].find((o) => o.value === value)?.label
      : undefined) ?? value;
  const summary = [
    filters.methods.join(' or '),
    filters.environmentIds
      .map((v) => facetLabel('environment', v))
      .join(' or '),
    filters.auths
      .map((v) => {
        if (v === '') return 'no auth header';
        const header = result?.ok
          ? result.facets.auth.find((o) => o.value === v)?.detail
          : undefined;
        return `${header ?? 'auth'}: ${shortAuth(v)}`;
      })
      .join(' or '),
    filters.savedRequestIds.length
      ? `${filters.savedRequestIds.length} saved request(s)`
      : '',
    filters.folderIds.length ? `${filters.folderIds.length} folder(s)` : '',
    filters.from || filters.to
      ? `sent ${filters.from || '…'} – ${filters.to || '…'}`
      : '',
    text.trim() ? `contains “${text.trim()}”` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const toggle = (id: string, on: boolean) => {
    const next = new Set(selected);
    if (on) next.add(id);
    else next.delete(id);
    onSelect(next);
  };
  const heldCount = result?.ok
    ? result.calls.filter(
        (c) => c.state !== 'unreadable' && hidden.has(c.send._id),
      ).length
    : 0;
  return (
    <section data-testid="search-results" className="search-results">
      <div className="results-head">
        <div>
          <h2>
            {!result
              ? 'Searching…'
              : !result.ok
                ? 'The search failed'
                : calls.length === 0
                  ? 'No calls match'
                  : `${result.total - heldCount} ${result.total - heldCount === 1 ? 'call matches' : 'calls match'}`}
          </h2>
          <p className="summary">
            {result && !result.ok ? (
              <span className="error">{result.message}</span>
            ) : (
              summary
            )}
            {resendError ? (
              <span className="error" role="alert">
                {' '}
                {resendError}
              </span>
            ) : null}
          </p>
        </div>
        <span className="spacer" />
        {chosen.length > 0 ? (
          <>
            <span className="muted">{chosen.length} selected</span>
            <button
              type="button"
              className="secondary"
              disabled={resendBusy}
              onClick={() => onResend(chosen.map((c) => c.send._id))}
            >
              Resend {chosen.length}
            </button>
            <button
              type="button"
              className="secondary danger"
              onClick={() => onDelete(chosen)}
            >
              Delete {chosen.length}
            </button>
          </>
        ) : null}
      </div>
      {result?.ok && calls.length === 0 ? (
        <div className="empty">
          <p>Nothing in History matches these filters.</p>
          <button type="button" onClick={onClear}>
            Clear filters
          </button>
        </div>
      ) : (
        <div className="results-scroll">
          <table className="results-table">
            <thead>
              <tr>
                <th aria-label="Selected" />
                <th>Method</th>
                <th>URL</th>
                <th>Environment</th>
                <th>Auth header</th>
                <th>Status</th>
                <th>Duration</th>
                <th>Sent</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {calls.map((call) => {
                const { method, url, headers } = call.send.request;
                const auth = authOf(headers);
                const id = call.send._id;
                return (
                  <tr
                    key={id}
                    className={selected.has(id) ? 'selected' : undefined}
                  >
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`Select ${method} ${url}`}
                        checked={selected.has(id)}
                        onChange={(e) => toggle(id, e.target.checked)}
                      />
                    </td>
                    <td>
                      <MethodBadge method={method} />
                    </td>
                    <td className="url-cell">
                      <button
                        type="button"
                        className="link"
                        onClick={() => onOpen(id)}
                      >
                        <span className="faint">{hostOf(url)}</span>
                        {pathOf(url)}
                      </button>
                    </td>
                    <td>{call.send.environment?.name ?? '—'}</td>
                    <td className="mono">
                      {auth && auth.value !== ''
                        ? `${auth.header}: ${shortAuth(auth.value)}`
                        : '—'}
                    </td>
                    <td className={`mono ${outcomeClass(call)}`}>
                      {codeText(call)}
                    </td>
                    <td className="mono faint">{durationText(call)}</td>
                    <td>{call.send.sentAt.toLocaleString()}</td>
                    <td className="row-actions">
                      <button
                        type="button"
                        onClick={() => onResend([id])}
                        disabled={call.state === 'in-flight'}
                      >
                        Resend
                      </button>
                      <button type="button" onClick={() => onEdit(id)}>
                        Edit
                      </button>
                      <button
                        type="button"
                        className="danger"
                        aria-label={`Delete ${method} ${url}`}
                        disabled={call.state === 'in-flight'}
                        onClick={() => onDelete([call])}
                      >
                        ×
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="note">
        Resend creates a new call; the original stays untouched. Bodies stored
        as files (over 1 MiB) are not searched.
      </p>
    </section>
  );
}

// Slice 10: the Templates tab: source → directory → template, as screen 05's tree.
function TemplatesTree({
  sources,
  error,
  outcome,
  onImport,
  onOpen,
}: {
  sources: TemplateSource[];
  error: string | null;
  outcome: string | null;
  onImport: () => void;
  onOpen: (id: string) => void;
}) {
  const total = sources.reduce((n, s) => n + s.templates.length, 0);
  return (
    <section className="templates" data-testid="templates-tree">
      <div className="title-row">
        <h2>Templates</h2>
        <span className="count">
          {total} in {sources.length}{' '}
          {sources.length === 1 ? 'source' : 'sources'}
        </span>
      </div>
      <div className="templates-actions">
        <button type="button" onClick={onImport}>
          Import OpenAPI / WSDL
        </button>
      </div>
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      {outcome ? (
        <p className="muted import-outcome" data-testid="import-outcome">
          {outcome}
        </p>
      ) : null}
      {sources.length === 0 ? (
        <p className="empty">
          No templates yet. Import an OpenAPI JSON file to make one per
          operation.
        </p>
      ) : null}
      <ul className="tree">
        {sources.map((source) => {
          const directories = new Map<string, typeof source.templates>();
          for (const t of source.templates) {
            const group = directories.get(t.directory);
            if (group) group.push(t);
            else directories.set(t.directory, [t]);
          }
          return (
            <li key={source.id}>
              <details open>
                <summary>
                  <span className="source-name">{source.name}</span>
                  <span className="count">{source.templates.length}</span>
                </summary>
                <ul>
                  {[...directories].map(([directory, templates]) => (
                    <li key={directory}>
                      <details open>
                        <summary>
                          <span>{directory}</span>
                          <span className="count">{templates.length}</span>
                        </summary>
                        <ul>
                          {templates.map((t) => (
                            <li key={t.id}>
                              <button
                                type="button"
                                className="template-row"
                                aria-label={`${t.badge} ${t.path} — ${t.name}`}
                                onClick={() => onOpen(t.id)}
                              >
                                <MethodBadge method={t.badge} />
                                <span className="path">{t.path}</span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      </details>
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// Screen 05: choose a spec, preview its directories, and generate one template per operation.
function ImportDialog({
  existingNames,
  onCancel,
  onImported,
  onRefresh,
}: {
  /** Sources already imported: the same title re-imports in place (slice 11). */
  existingNames: string[];
  onCancel: () => void;
  onImported: (outcome: string) => Promise<void>;
  onRefresh: () => Promise<void>;
}) {
  // Slice 12: the dialog reads OpenAPI JSON or WSDL.
  const [kind, setKind] = useState<'openapi' | 'wsdl'>('openapi');
  const [file, setFile] = useState<{
    name: string;
    text: string;
    spec: ParsedSpec | null;
    wsdl: ParsedWsdl | null;
    error: string | null;
  } | null>(null);
  const [grouping, setGrouping] = useState<'tag' | 'path'>('tag');
  const [useEnvironment, setUseEnvironment] = useState(true);
  const [busy, setBusy] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const groups: Map<string, { method: string }[]> | null = file?.spec
    ? groupOperations(file.spec.operations, grouping)
    : file?.wsdl
      ? wsdlGroups(file.wsdl)
      : null;
  const count = groups
    ? [...groups.values()].reduce((n, ops) => n + ops.length, 0)
    : 0;
  const parsedTitle = file?.spec?.titled
    ? file.spec.title
    : file?.wsdl?.titled
      ? file.wsdl.title
      : null;
  const reimport =
    parsedTitle !== null && existingNames.includes(`${kind}:${parsedTitle}`);

  // The latest file picked wins, whichever read finishes last (code review of openapi-import, 6).
  const latestPick = useRef(0);
  const choose = async (picked: File | undefined) => {
    if (!picked) return;
    const thisPick = ++latestPick.current;
    setImportError(null);
    const text = await picked.text().catch(() => null);
    if (thisPick !== latestPick.current) return;
    if (text === null) {
      setFile({
        name: picked.name,
        text: '',
        spec: null,
        wsdl: null,
        error: 'The file could not be read',
      });
      return;
    }
    try {
      setFile(
        kind === 'wsdl'
          ? {
              name: picked.name,
              text,
              spec: null,
              wsdl: parseWsdl(text),
              error: null,
            }
          : {
              name: picked.name,
              text,
              spec: parseOpenApi(text),
              wsdl: null,
              error: null,
            },
      );
    } catch (error) {
      setFile({
        name: picked.name,
        text,
        spec: null,
        wsdl: null,
        error: errorText(error),
      });
    }
  };

  const generate = async () => {
    if ((!file?.spec && !file?.wsdl) || busy) return;
    setBusy(true);
    const mode = reimport ? ('reimport' as const) : ('new' as const);
    const done = await (
      file.wsdl
        ? pigeon.importWsdl({ text: file.text, filename: file.name, mode })
        : pigeon.importOpenApi({
            text: file.text,
            filename: file.name,
            grouping,
            useEnvironment,
            mode,
          })
    ).catch((error: unknown) => ({
      ok: false as const,
      message: errorText(error),
    }));
    setBusy(false);
    if (!done.ok) {
      setImportError(done.message);
      // The list was stale: another source has this title. Refresh it, so the dialog offers the re-import.
      if (/already imported/.test(done.message)) await onRefresh();
      return;
    }
    await onImported(
      done.reimported
        ? `${done.added} added · ${done.updated} updated · ${done.removed} removed`
        : `${done.added} ${done.added === 1 ? 'template' : 'templates'} added`,
    );
  };

  return (
    <div className="dialog-backdrop">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Import templates"
        className="dialog"
      >
        <h2>Import templates</h2>
        <p className="muted">
          One template per operation, filed into directories. A template is
          never sent by itself — every send of it is kept in History.
        </p>
        <p className="label">Source</p>
        <div className="segment" role="group" aria-label="Source">
          {(
            [
              ['openapi', 'OpenAPI JSON'],
              ['wsdl', 'WSDL'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={kind === value}
              onClick={() => {
                if (kind === value) return;
                // A read still in flight belongs to the other kind (code review of wsdl-import, 6).
                latestPick.current += 1;
                setKind(value);
                setFile(null);
                setImportError(null);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="label">File</p>
        <div className={`file-box${file?.spec || file?.wsdl ? ' chosen' : ''}`}>
          <div className="file-info">
            <span className="mono">{file?.name ?? 'No file chosen'}</span>
            {file?.spec ? (
              <span className="muted">
                OpenAPI {file.spec.openapi} · {file.spec.title}
                {file.spec.version ? ` v${file.spec.version}` : ''} · {count}{' '}
                operations
                {file.spec.servers[0]
                  ? ` · servers: ${file.spec.servers[0]}`
                  : ''}
              </span>
            ) : null}
            {file?.wsdl ? (
              <span className="muted">
                WSDL · {file.wsdl.title} · {file.wsdl.ports.length} ports ·{' '}
                {count} operations
              </span>
            ) : null}
            {file?.error ? (
              <span className="error" role="alert">
                {file.error}
              </span>
            ) : null}
          </div>
          <label className="file-button">
            Choose file…
            <input
              type="file"
              aria-label="Spec file"
              accept={
                kind === 'wsdl'
                  ? '.wsdl,.xml,text/xml,application/xml'
                  : '.json,application/json'
              }
              onChange={(e) => void choose(e.target.files?.[0])}
            />
          </label>
        </div>
        {kind === 'openapi' ? (
          <>
            <p className="label">Group into directories by</p>
            <div
              className="segment"
              role="group"
              aria-label="Group into directories by"
            >
              <button
                type="button"
                aria-pressed={grouping === 'tag'}
                onClick={() => setGrouping('tag')}
              >
                Tag
              </button>
              <button
                type="button"
                aria-pressed={grouping === 'path'}
                onClick={() => setGrouping('path')}
              >
                Path segment
              </button>
            </div>
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={useEnvironment}
                onChange={(e) => setUseEnvironment(e.target.checked)}
              />
              Use the active environment's baseUrl instead of the spec's server
              URL
            </label>
          </>
        ) : (
          <p className="muted">
            Filed by port. Each template is a POST to its port's address, with
            the SOAP headers and an envelope.
          </p>
        )}
        {groups ? (
          <>
            <p className="label">
              Preview — {count} templates in {groups.size} directories
            </p>
            <div className="import-preview" data-testid="import-preview">
              {[...groups].map(([directory, ops]) => (
                <div key={directory} className="preview-dir">
                  <span className="mono">
                    {directory}/ <span className="count">{ops.length}</span>
                  </span>
                  <span className="badges">
                    {ops.map((op, i) => (
                      <MethodBadge key={i} method={op.method} />
                    ))}
                  </span>
                </div>
              ))}
            </div>
          </>
        ) : null}
        {reimport ? (
          <p className="reimport-note">
            Re-imports “{parsedTitle}”: its templates are updated in place, new
            operations are added and gone ones removed. History is not touched.
          </p>
        ) : null}
        {importError ? (
          <p className="error" role="alert">
            {importError}
          </p>
        ) : null}
        <div className="dialog-footer">
          <span className="muted">
            Re-importing updates templates in place; History is never touched.
          </span>
          <span className="spacer" />
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            className="primary"
            disabled={(!file?.spec && !file?.wsdl) || count === 0 || busy}
            onClick={() => void generate()}
          >
            {reimport ? 'Update' : 'Generate'} {count} templates
          </button>
        </div>
      </div>
    </div>
  );
}

// WSDL operations by port, by the store's rule (groupPorts in src/core/wsdl.ts).
function wsdlGroups(wsdl: ParsedWsdl): Map<string, { method: string }[]> {
  return new Map(
    [...groupPorts(wsdl)].map(([directory, port]) => [
      directory,
      port.operations.map(() => ({ method: 'SOAP' })),
    ]),
  );
}
