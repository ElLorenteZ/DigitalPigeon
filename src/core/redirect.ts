// follow-redirects: the next request of a redirect, built from the request just sent (as written on the wire), the
// response status and its Location. Pure, so each rule is tested on its own (src/core/redirect.test.ts).
import type { WireRequest } from './wire';

/** The statuses that are followed. 300 and 304 are not redirects to follow. */
export const REDIRECT_STATUSES: ReadonlySet<number> = new Set([
  301, 302, 303, 307, 308,
]);

/** Sent to one origin only: dropped when a redirect leads to another, and not restored after (as browsers do). */
const CREDENTIALS = new Set(['authorization', 'cookie', 'proxy-authorization']);
/**
 * Typed headers whose names read as secrets (X-Api-Key, X-Auth-Token, Api-Key, X-Session-Id, …) are dropped across
 * origins too (code review). A name pattern, so it can miss a secret named otherwise.
 */
const SECRET_NAME =
  /auth|token|api[-_]?key|secret|session|password|credential/i;
/** They describe the body, so they go with it. */
const BODY_HEADERS = new Set(['content-type', 'content-length']);

/**
 * The request a redirect leads to, or null when there is none to follow: a status that is not a redirect, or a
 * Location that does not resolve against the current URL, or resolves to a scheme other than http(s).
 *
 * - 303 becomes GET (HEAD stays HEAD); 301 and 302 after POST become GET; otherwise the method is kept. A request
 *   that becomes GET, or was GET or HEAD, sends no body and none of its headers.
 * - `host` names the new URL's host; credentials are dropped when the origin (scheme, host, port) changes.
 */
export function nextHop(
  wire: WireRequest,
  status: number,
  location: string,
): WireRequest | null {
  if (!REDIRECT_STATUSES.has(status) || location.trim() === '') return null;
  let next: URL;
  try {
    next = new URL(location, wire.url);
  } catch {
    return null;
  }
  if (next.protocol !== 'http:' && next.protocol !== 'https:') return null;

  const method =
    (status === 303 && wire.method !== 'HEAD') ||
    ((status === 301 || status === 302) && wire.method === 'POST')
      ? 'GET'
      : wire.method;
  // 303 and a method changed to GET drop the body; otherwise it is sent again, a GET's too (code review).
  const keepsBody =
    status !== 303 && method === wire.method && wire.body !== null;
  const sameOrigin = next.origin === new URL(wire.url).origin;
  // The fragment is never sent (wire.ts): the hop records the URL that goes on the wire (code review).
  next.hash = '';

  const headers: [string, string][] = wire.headers.flatMap(
    ([name, value]): [string, string][] => {
      const lower = name.toLowerCase();
      // A typed Host stays while the origin does (a virtual host on an IP); another origin is named by its URL.
      if (lower === 'host') return [[name, sameOrigin ? value : next.host]];
      if (!sameOrigin && (CREDENTIALS.has(lower) || SECRET_NAME.test(name))) {
        return [];
      }
      if (!keepsBody && BODY_HEADERS.has(lower)) return [];
      return [[name, value]];
    },
  );
  return {
    method,
    url: next.href,
    headers,
    body: keepsBody ? wire.body : null,
  };
}
