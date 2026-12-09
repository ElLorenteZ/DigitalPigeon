// Short texts that name a call and its outcome, shared by the response views, History and search.
import type { Auth } from '../../core/headers';
import type { CallView } from '../../shared/ipc-contract';

export type ReadableCall = Exclude<CallView, { state: 'unreadable' }>;

// A call's id as screen 02's breadcrumb writes it: the first 8 and the last 4 characters (#672e04b1…c3a9). The
// Recorded chip and the edit banner use the same form, so one call reads the same everywhere.
export const shortId = (id: string) =>
  id.length > 12 ? `${id.slice(0, 8)}…${id.slice(-4)}` : id;

// A long header value shown as its start and end, as the design's Authorization chip does.
export const abbreviate = (value: string) =>
  value.length > 24 ? `${value.slice(0, 12)}…${value.slice(-4)}` : value;

// How a split by auth is named: the header and the start and end of its value, or "no auth".
export const authLabel = (auth: Auth | null) =>
  auth ? `${auth.header}: ${abbreviate(auth.value)}` : 'no auth';

// Authorization schemes named before the credential; any other first word is part of the secret.
const SCHEME =
  /^(Bearer|Basic|Digest|Token|Negotiate|NTLM|Hawk|AWS4-HMAC-SHA256)\s+/i;
// The fewest characters a credential has before its last four are shown.
const TAIL_FROM = 12;

// The auth a split strip keeps, as screen 09 writes it: a known scheme, or "Cookie", then "…" and the credential's
// last four characters ("Bearer …a91f"). The strip is on screen beside other work, so it never shows a credential
// whole: a short one (under 12 characters) shows no characters, and a cookie header shows none of its first pairs.
export const authKey = (auth: Auth | null) => {
  if (!auth) return 'no auth';
  const scheme =
    auth.header === 'Cookie' ? null : (SCHEME.exec(auth.value)?.[0] ?? null);
  const credential = scheme ? auth.value.slice(scheme.length) : auth.value;
  const tail = credential.length >= TAIL_FROM ? credential.slice(-4) : '';
  const prefix =
    auth.header === 'Cookie' ? 'Cookie ' : scheme ? `${scheme.trim()} ` : '';
  return `${prefix}…${tail}`;
};

// Where a call went, for the outside notice: the host, or, for an address with no host, the address without its query,
// fragment and user info, which can hold keys or a password (code review 2, item 5; code review 3, item 1).
export const sentTo = (url: string) => {
  let host = '';
  try {
    host = new URL(url).host;
  } catch {
    // Not an absolute address: shown without its query below.
  }
  return host || (url.split(/[?#]/, 1)[0] ?? '').replace(/^[^/]*@/, '');
};

export function codeText(call: ReadableCall): string {
  if (call.state === 'in-flight') return '…';
  if (call.state === 'interrupted' || !call.completion) return '—';
  return 'error' in call.completion
    ? 'ERR'
    : String(call.completion.response.status);
}

export function outcomeClass(call: ReadableCall): string {
  if (call.state !== 'completed' || !call.completion) return 'faint';
  if ('error' in call.completion) return 'err';
  return statusClass(call.completion.response.status);
}

export const durationText = (call: ReadableCall) => {
  if (call.state === 'in-flight') return 'in flight';
  if (call.state === 'interrupted' || !call.completion) return 'interrupted';
  return msText(call.completion.durationMs);
};

// A duration as the strip and the response header write it: milliseconds below one second, seconds from there.
// Rounded before the unit is chosen, so 999.7 ms reads "1.0 s", not "1000 ms" (code review 3, item 2).
export const msText = (ms: number) =>
  Math.round(ms) >= 1000
    ? `${(ms / 1000).toFixed(1)} s`
    : `${Math.round(ms)} ms`;

export const statusClass = (status: number) =>
  status >= 500
    ? 'err'
    : status >= 400
      ? 'warn'
      : status >= 300 || status < 200
        ? 'info'
        : 'ok';

export const statusLabel = (status: number) =>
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
