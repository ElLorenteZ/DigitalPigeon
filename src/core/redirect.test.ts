// follow-redirects, phase 1: the next request of a redirect, from the request just sent, the status and the Location.
import { describe, expect, test } from 'vitest';
import { REDIRECT_STATUSES, nextHop } from './redirect';
import type { WireRequest } from './wire';

const body = new Uint8Array([1, 2, 3]);
const request = (method: string, withBody = true): WireRequest => ({
  method,
  url: 'http://a.test:8080/start?x=1',
  headers: [
    ['host', 'a.test:8080'],
    ['connection', 'keep-alive'],
    ['Authorization', 'Bearer t'],
    ['Cookie', 'c=1'],
    ['Proxy-Authorization', 'Basic p'],
    ['X-Trace', '7'],
    ...(withBody
      ? ([
          ['content-type', 'application/json'],
          ['content-length', '3'],
        ] as [string, string][])
      : []),
  ],
  body: withBody ? body : null,
});
const names = (hop: WireRequest | null) =>
  hop?.headers.map(([name]) => name.toLowerCase()) ?? [];

describe('nextHop', () => {
  test('the redirect statuses are 301, 302, 303, 307 and 308', () => {
    expect([...REDIRECT_STATUSES].sort()).toEqual([301, 302, 303, 307, 308]);
    expect(nextHop(request('GET'), 200, '/next')).toBeNull();
    expect(nextHop(request('GET'), 304, '/next')).toBeNull();
  });

  test.each<[number, string, string, boolean]>([
    // status, method sent, method followed, body kept
    [303, 'POST', 'GET', false],
    [303, 'PUT', 'GET', false],
    [303, 'GET', 'GET', false],
    [303, 'HEAD', 'HEAD', false],
    [301, 'POST', 'GET', false],
    [302, 'POST', 'GET', false],
    [301, 'PUT', 'PUT', true],
    [302, 'DELETE', 'DELETE', true],
    [307, 'POST', 'POST', true],
    [308, 'PUT', 'PUT', true],
    [307, 'GET', 'GET', false],
  ])(
    '%i after %s follows with %s (body kept: %s)',
    (status, sent, followed, kept) => {
      const sentRequest = request(sent, sent !== 'GET' && sent !== 'HEAD');
      const hop = nextHop(sentRequest, status, '/next');
      expect(hop?.method).toBe(followed);
      if (kept) {
        expect(hop?.body).toBe(body);
        expect(names(hop)).toContain('content-length');
      } else {
        expect(hop?.body).toBeNull();
        expect(names(hop)).not.toContain('content-type');
        expect(names(hop)).not.toContain('content-length');
      }
    },
  );

  test('a relative Location resolves against the current URL, and host follows it', () => {
    const hop = nextHop(request('GET', false), 302, 'next?y=2');
    expect(hop?.url).toBe('http://a.test:8080/next?y=2');
    expect(hop?.headers[0]).toEqual(['host', 'a.test:8080']);
    const other = nextHop(request('GET', false), 302, 'https://b.test/z');
    expect(other?.url).toBe('https://b.test/z');
    expect(other?.headers.find(([n]) => n === 'host')).toEqual([
      'host',
      'b.test',
    ]);
  });

  test('credentials are kept on the same origin and dropped on another, where other headers stay', () => {
    expect(names(nextHop(request('GET', false), 302, '/same'))).toEqual(
      expect.arrayContaining([
        'authorization',
        'cookie',
        'proxy-authorization',
        'x-trace',
      ]),
    );
    for (const location of [
      'http://b.test:8080/x',
      'https://a.test:8080/x',
      'http://a.test:9090/x',
    ]) {
      const hop = names(nextHop(request('GET', false), 302, location));
      expect(hop).not.toContain('authorization');
      expect(hop).not.toContain('cookie');
      expect(hop).not.toContain('proxy-authorization');
      expect(hop).toContain('x-trace');
    }
  });

  test('credentials dropped on the way stay dropped when a later hop returns to the first origin', () => {
    const away = nextHop(request('GET', false), 302, 'http://b.test/x');
    const back = away && nextHop(away, 302, 'http://a.test:8080/y');
    expect(names(back)).not.toContain('authorization');
  });

  test('a Location that does not resolve, or not to http(s), is not followed', () => {
    expect(nextHop(request('GET', false), 302, 'http://[bad')).toBeNull();
    expect(
      nextHop(request('GET', false), 302, 'file:///etc/passwd'),
    ).toBeNull();
    expect(
      nextHop(request('GET', false), 302, 'javascript:alert(1)'),
    ).toBeNull();
    expect(nextHop(request('GET', false), 302, '')).toBeNull();
  });

  // Code review of follow-redirects.
  test('a typed Host is kept on the same origin, and set from the new URL on another', () => {
    const typed: WireRequest = {
      ...request('GET', false),
      headers: [
        ['host', 'api.example.com'],
        ['connection', 'keep-alive'],
      ],
    };
    expect(nextHop(typed, 301, '/app/')?.headers[0]).toEqual([
      'host',
      'api.example.com',
    ]);
    expect(nextHop(typed, 301, 'http://b.test/')?.headers[0]).toEqual([
      'host',
      'b.test',
    ]);
  });

  test('307 and 308 keep a GET body; 303 drops it', () => {
    const get = { ...request('GET', true) };
    for (const status of [307, 308]) {
      const hop = nextHop(get, status, '/v2');
      expect(hop?.body).toBe(body);
      expect(names(hop)).toContain('content-length');
    }
    expect(nextHop(get, 303, '/v2')?.body).toBeNull();
  });

  test('headers named like credentials are dropped across origins too', () => {
    const typed: WireRequest = {
      ...request('GET', false),
      headers: [
        ['host', 'a.test:8080'],
        ['X-Api-Key', 's1'],
        ['X-Auth-Token', 's2'],
        ['Api-Key', 's3'],
        ['X-Session-Id', 's4'],
        ['X-Trace', '7'],
      ],
    };
    expect(names(nextHop(typed, 302, 'http://evil.test/'))).toEqual([
      'host',
      'x-trace',
    ]);
    expect(names(nextHop(typed, 302, '/same'))).toContain('x-api-key');
  });

  test('a hop records its URL without the fragment, which is never sent', () => {
    expect(nextHop(request('GET', false), 302, '/page#section')?.url).toBe(
      'http://a.test:8080/page',
    );
  });
});
