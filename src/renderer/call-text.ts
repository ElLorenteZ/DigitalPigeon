import type { Auth } from '../core/headers';
import { multipartBoundary } from '../core/multipart';
import type { CallView } from '../shared/ipc-contract';

// ignoreBOM keeps a byte order mark on screen: dropping one would hide bytes the record holds.
export const textDecoder = () => new TextDecoder('utf-8', { ignoreBOM: true });

export const boundaryOf = (headers: readonly (readonly [string, string])[]) =>
  multipartBoundary(
    headers.find(([name]) => name.toLowerCase() === 'content-type')?.[1] ?? '',
  );
export const isMultipart = (headers: readonly (readonly [string, string])[]) =>
  boundaryOf(headers) !== undefined;

// A long header value shown as its start and end, as the design's Authorization chip does.
export const abbreviate = (value: string) =>
  value.length > 24 ? `${value.slice(0, 12)}…${value.slice(-4)}` : value;

// How a split by auth is named: the header and the start and end of its value, or "no auth".
export const authLabel = (auth: Auth | null) =>
  auth ? `${auth.header}: ${abbreviate(auth.value)}` : 'no auth';

export type ReadableCall = Exclude<CallView, { state: 'unreadable' }>;

const parsedUrl = (url: string) => {
  try {
    return new URL(url);
  } catch {
    return null;
  }
};
export const pathOf = (url: string) => {
  const u = parsedUrl(url);
  return u ? `${u.pathname}${u.search}` : url;
};
export const hostOf = (url: string) => parsedUrl(url)?.host ?? '';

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
  const ms = call.completion.durationMs;
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms)} ms`;
};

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

// A record id as the breadcrumb and the Recorded chip show it: 6 + 4 characters (request-header-bar kept this until
// slice 5).
export const shortId = (id: string) =>
  id.length > 12 ? `${id.slice(0, 6)}…${id.slice(-4)}` : id;
