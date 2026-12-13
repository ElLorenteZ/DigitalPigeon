// What the request header shows about the form (context/changes/request-header-bar/plan.md).
import type { CompletionDoc, SendDoc } from '../../core/call-schema';
import { isPath } from '../../core/url';
import type { RequestForm } from '../../shared/ipc-contract';

export type Row = [string, string];

// A file row before a file is picked. A picked file always has a name (File.name).
export const noFilePicked = (part: BodyPart) =>
  part.kind === 'file' && part.filename === '' && part.bytes.length === 0;
const nonEmpty = (rows: Row[]) => rows.filter(([name]) => name.trim() !== '');
// Nameless rows are ignored, as the form has always done for query and header rows. What Send, Save and curl use.
export const requestOf = (form: RequestForm) => ({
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

/** The URL as screen 01 draws it: the environment's base dimmed before a path, the path bright, the query violet. */
export interface UrlRuns {
  /** The selected environment's baseUrl, without trailing slashes; only before a path. Not part of the field's text. */
  base?: string;
  /** After a base: the leading slashes past the first, which composeUrl drops. Drawn faint. */
  extra?: string;
  path: string;
  /** From the first `?` to the end. */
  query?: string;
}

export function urlRuns(
  url: string,
  environment: { baseUrl: string } | undefined,
): UrlRuns {
  const at = url.indexOf('?');
  const typed = at === -1 ? url : url.slice(0, at);
  const based = environment !== undefined && isPath(url);
  // composeUrl drops every leading slash and joins with one; the ones it drops are drawn as their own run, so the
  // drawn text stays the input's text, caret for caret (code review of request-header-bar, nit 4).
  const extra = based ? (/^\/(\/+)/.exec(typed)?.[1] ?? '') : '';
  return {
    ...(based ? { base: environment.baseUrl.replace(/\/+$/, '') } : {}),
    ...(extra === '' ? {} : { extra }),
    path: typed.slice(extra.length),
    ...(at === -1 ? {} : { query: url.slice(at) }),
  };
}

/** A saved request as opened or last saved: what "Unsaved changes" compares against. */
export interface Baseline {
  name: string;
  /** null: "No folder". */
  folderId: string | null;
  request: RequestForm;
}

/** The save bar and the form now. */
export interface Current extends Baseline {
  /** The folder select was changed since the open or the save; only then does Save send a folder. */
  folderChosen: boolean;
}

export type Part =
  | 'name'
  | 'folder'
  | 'method'
  | 'URL'
  | 'query'
  | 'headers'
  | 'body'
  | 'redirects';

const sameRows = (a: readonly Row[], b: readonly Row[]) =>
  a.length === b.length &&
  a.every(([name, value], i) => b[i]?.[0] === name && b[i]?.[1] === value);

const sameBytes = (a: Uint8Array, b: Uint8Array) =>
  a.length === b.length && a.every((byte, i) => byte === b[i]);

type Body = NonNullable<RequestForm['body']>;
type BodyPart = Extract<Body, { type: 'multipart' }>['parts'][number];

function samePart(a: BodyPart, b: BodyPart) {
  if (a.kind !== b.kind || a.name !== b.name) return false;
  if (a.kind === 'field') return a.value === (b as typeof a).value;
  const other = b as typeof a;
  return (
    a.filename === other.filename &&
    a.contentType === other.contentType &&
    sameBytes(a.bytes, other.bytes)
  );
}

function sameBody(left: RequestForm['body'], right: RequestForm['body']) {
  const a: Body = left ?? { type: 'none' };
  const b: Body = right ?? { type: 'none' };
  if (a.type !== b.type) return false;
  switch (a.type) {
    case 'none':
      return true;
    case 'json':
    case 'xml':
    case 'text':
      return a.text === (b as { text: string }).text;
    case 'form':
      return sameRows(a.rows, (b as { rows: Row[] }).rows);
    case 'multipart': {
      const other = b as typeof a;
      return (
        a.boundary === other.boundary &&
        a.parts.length === other.parts.length &&
        a.parts.every((part, i) => samePart(part, other.parts[i] as BodyPart))
      );
    }
  }
}

/**
 * The parts of a saved request that differ from what was opened or saved, in the order the save bar names them:
 * "Unsaved changes · body" (screen 06). A name is compared trimmed, as the store saves it; a folder only when the
 * select was changed, as Save sends it only then (plan.md, revision 2).
 */
export function changedParts(baseline: Baseline, current: Current): Part[] {
  const a = baseline.request;
  const b = current.request;
  const changed: [Part, boolean][] = [
    ['name', baseline.name.trim() !== current.name.trim()],
    ['folder', current.folderChosen && baseline.folderId !== current.folderId],
    ['method', a.method !== b.method],
    ['URL', a.url !== b.url],
    ['query', !sameRows(a.queryRows, b.queryRows)],
    ['headers', !sameRows(a.headerRows, b.headerRows)],
    ['body', !sameBody(a.body, b.body)],
    // follow-redirects: absent reads as on.
    ['redirects', (a.followRedirects ?? true) !== (b.followRedirects ?? true)],
  ];
  return changed.filter(([, differs]) => differs).map(([part]) => part);
}

// Where an unlinked form came from, and the texts the banner and notices build from it (request-header-bar, phases
// 3 and 4; moved here from form-origin.tsx with unit cases, review F2).

/** The call an Edit copy was made from, as the banner names it. */
export interface CallOrigin {
  kind: 'call';
  sendId: string;
  method: string;
  path: string;
  /** The status code, or what happened instead. */
  status: string;
  sentAt: Date;
  /** Taken when the Edit happened; a replay started after it may show its response under the copy. */
  seq: number;
}

/** The template a form was opened from (screen 11, "Opened from a template"). */
export interface TemplateOrigin {
  kind: 'template';
  sourceName: string;
  directory: string;
  method: string;
  path: string;
  /** Set when the source is not known (the sidebar's list does not hold the template yet): the template's own name. */
  templateName?: string;
}

export type FormOrigin = CallOrigin | TemplateOrigin;

/** "Orders API / orders / POST /orders": source, directory and request, empty parts left out (revision 2, R8). */
export const templateTrail = (origin: TemplateOrigin) =>
  [
    origin.templateName === undefined
      ? origin.sourceName
      : `template ${origin.templateName}`,
    origin.directory,
    `${origin.method} ${origin.path}`,
  ]
    .filter((part) => part.trim() !== '')
    .join(' / ');

/** The recorded URL's path and query, or the URL as recorded when it does not parse (plan revision 2, R6). */
export function pathOf(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return url;
  }
}

/**
 * The status slot: the response's code; for a call with no response, its error code or what the call record says
 * happened to it (plan revision 2, R6).
 */
export function statusOf(
  /** A completion, or History's summary of one: only the status code or error code is read. */
  completion:
    | { response: { status: number } }
    | { error: { code: string } }
    | null,
  state: 'completed' | 'in-flight' | 'interrupted',
): string {
  if (completion && 'response' in completion) {
    return String(completion.response.status);
  }
  if (completion && 'error' in completion) return completion.error.code;
  return state === 'in-flight' ? 'in flight' : 'interrupted';
}

export function callOrigin(
  send: SendDoc,
  completion: CompletionDoc | null,
  state: 'completed' | 'in-flight' | 'interrupted',
  seq: number,
): CallOrigin {
  return {
    kind: 'call',
    sendId: send._id,
    method: send.request.method,
    path: pathOf(send.request.url),
    status: statusOf(completion, state),
    sentAt: send.sentAt,
    seq,
  };
}

/** Where a Send or Replay came from, taken when it starts (plan revision 3, Q1). */
export type ResultFrom = { form: number } | { replay: number };

/**
 * Whether the response on hand is the Edit copy's: a Send from the copy's form, or a Replay started after the Edit
 * (author: "Show replay result, keep banner"; any call's replay, confirmed in the second code review).
 */
export function belongsToCopy(
  from: ResultFrom | null,
  origin: CallOrigin,
  identity: number,
): boolean {
  if (!from) return false;
  return 'form' in from ? from.form === identity : from.replay > origin.seq;
}

/** When the copied call was sent: the time for today, the date and time otherwise (fourth code review, nit 5). */
export function sentText(sent: Date, now: Date): string {
  return sent.toDateString() === now.toDateString()
    ? sent.toLocaleTimeString()
    : sent.toLocaleString();
}
