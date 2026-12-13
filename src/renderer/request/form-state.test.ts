// What the request header shows about the form: the URL drawn in runs (screen 01) and, later, which parts of a
// saved request differ from what was saved (context/changes/request-header-bar/plan.md, phases 1 and 2).
import { describe, expect, it } from 'vitest';
import type { RequestForm } from '../../shared/ipc-contract';
import type { CompletionDoc, SendDoc } from '../../core/call-schema';
import {
  belongsToCopy,
  callOrigin,
  changedParts,
  pathOf,
  sentText,
  statusOf,
  templateTrail,
  urlRuns,
} from './form-state';

const local = { baseUrl: 'http://localhost:8080/' };

describe('urlRuns', () => {
  it.each([
    ['empty', '', undefined, { path: '' }],
    [
      'a full URL has no dimmed base, whatever environment is selected',
      'https://api.example.test/v1/health',
      local,
      { path: 'https://api.example.test/v1/health' },
    ],
    [
      'a full URL with a query',
      'https://api.example.test/orders?dryRun=false',
      undefined,
      { path: 'https://api.example.test/orders', query: '?dryRun=false' },
    ],
    [
      "a path is drawn after the environment's base, without its trailing slash",
      '/api/orders',
      local,
      { base: 'http://localhost:8080', path: '/api/orders' },
    ],
    [
      'a path with a query, under an environment',
      '/api/orders?dryRun=false',
      local,
      {
        base: 'http://localhost:8080',
        path: '/api/orders',
        query: '?dryRun=false',
      },
    ],
    [
      'leading slashes past the first, which composeUrl drops, are their own run after a base',
      '///orders',
      local,
      { base: 'http://localhost:8080', extra: '//', path: '/orders' },
    ],
    [
      'a path with no environment selected has no base',
      '/api/orders',
      undefined,
      { path: '/api/orders' },
    ],
    [
      'a base with a path of its own',
      '/v1',
      { baseUrl: 'https://h.example.test/api/' },
      { base: 'https://h.example.test/api', path: '/v1' },
    ],
    [
      'the query runs from the first ? to the end, fragment included',
      '/a?x=1?y#top',
      undefined,
      { path: '/a', query: '?x=1?y#top' },
    ],
    ['a lone ? is a query', '/a?', undefined, { path: '/a', query: '?' }],
    [
      'text that is neither a path nor a full URL is drawn as typed',
      'localhost:8080/x',
      local,
      { path: 'localhost:8080/x' },
    ],
  ])('%s', (_name, url, environment, expected) => {
    expect(urlRuns(url, environment)).toEqual(expected);
  });
});

const saved: RequestForm = {
  method: 'POST',
  url: '/api/orders',
  queryRows: [['dryRun', 'false']],
  headerRows: [['Accept', 'application/json']],
  body: { type: 'json', text: '{"a":1}' },
};
const baseline = { name: 'Create order', folderId: 'f1', request: saved };
const unchanged = {
  name: 'Create order',
  folderId: 'f1',
  folderChosen: false,
  request: saved,
};
const file = (bytes: number[]) => ({
  kind: 'file' as const,
  name: 'upload',
  filename: 'a.bin',
  contentType: 'application/octet-stream',
  bytes: new Uint8Array(bytes),
});
const withParts = (bytes: number[]): RequestForm => ({
  ...saved,
  body: { type: 'multipart', parts: [file(bytes)] },
});

describe('changedParts', () => {
  it('names nothing for the form as saved', () => {
    expect(changedParts(baseline, unchanged)).toEqual([]);
  });

  it.each([
    ['name', { name: 'Create order (express)' }],
    ['method', { request: { ...saved, method: 'PUT' as const } }],
    ['URL', { request: { ...saved, url: '/api/orders/1' } }],
    ['query', { request: { ...saved, queryRows: [] } }],
    [
      'headers',
      {
        request: {
          ...saved,
          headerRows: [['Accept', 'text/xml']] as [string, string][],
        },
      },
    ],
    [
      'body',
      { request: { ...saved, body: { type: 'json' as const, text: '{}' } } },
    ],
  ])('names %s alone when only it changed', (part, change) => {
    expect(changedParts(baseline, { ...unchanged, ...change })).toEqual([part]);
  });

  // follow-redirects: the switch is part of what Save stores; absent reads as on.
  it('names redirects when the switch changed, and not for absent against on', () => {
    expect(
      changedParts(baseline, {
        ...unchanged,
        request: { ...saved, followRedirects: false },
      }),
    ).toEqual(['redirects']);
    expect(
      changedParts(baseline, {
        ...unchanged,
        request: { ...saved, followRedirects: true },
      }),
    ).toEqual([]);
  });

  it('names several parts in the order the bar reads', () => {
    expect(
      changedParts(baseline, {
        ...unchanged,
        name: 'Other',
        folderId: 'f2',
        folderChosen: true,
        request: {
          ...saved,
          url: '/x',
          body: { type: 'text', text: 'hi' },
          method: 'GET',
        },
      }),
    ).toEqual(['name', 'folder', 'method', 'URL', 'body']);
  });

  it('names nothing once a changed value is typed back', () => {
    expect(
      changedParts(baseline, {
        ...unchanged,
        request: { ...saved, url: '/api/orders' },
      }),
    ).toEqual([]);
  });

  it('ignores spaces around the name, as the store trims it', () => {
    expect(
      changedParts(baseline, { ...unchanged, name: ' Create order ' }),
    ).toEqual([]);
  });

  it('names the folder only when it was chosen and differs', () => {
    expect(changedParts(baseline, { ...unchanged, folderId: null })).toEqual(
      [],
    );
    expect(
      changedParts(baseline, { ...unchanged, folderChosen: true }),
    ).toEqual([]);
    expect(
      changedParts(baseline, {
        ...unchanged,
        folderId: null,
        folderChosen: true,
      }),
    ).toEqual(['folder']);
  });

  it('names the body when its type changes and the text stays', () => {
    expect(
      changedParts(baseline, {
        ...unchanged,
        request: { ...saved, body: { type: 'text', text: '{"a":1}' } },
      }),
    ).toEqual(['body']);
  });

  it('reads no body and a None body as the same', () => {
    const { body: _, ...noBody } = saved;
    expect(
      changedParts(
        { ...baseline, request: noBody },
        { ...unchanged, request: { ...saved, body: { type: 'none' } } },
      ),
    ).toEqual([]);
  });

  it('compares file parts by their bytes', () => {
    const base = { ...baseline, request: withParts([1, 2, 3]) };
    expect(
      changedParts(base, { ...unchanged, request: withParts([1, 2, 3]) }),
    ).toEqual([]);
    expect(
      changedParts(base, { ...unchanged, request: withParts([1, 2, 4]) }),
    ).toEqual(['body']);
    expect(
      changedParts(base, { ...unchanged, request: withParts([1, 2]) }),
    ).toEqual(['body']);
  });
});

const completedAt = new Date('2026-12-06T10:00:00Z');
const base = {
  _id: 'c1',
  schemaVersion: 1 as const,
  sendId: 's1',
  completedAt,
  durationMs: 12,
};
const responded = (status: number): CompletionDoc => ({
  ...base,
  response: {
    status,
    headers: [],
    body: { inline: new Uint8Array(), length: 0 },
  } as never,
});
const failed = (
  code: 'timeout' | 'cancelled' | 'network' | 'invalid-request' | 'storage',
): CompletionDoc => ({ ...base, error: { code, message: 'x' } });

describe('pathOf', () => {
  it.each([
    [
      'a full URL: path and query',
      'https://api.example.test/api/orders/1287?notify=true',
      '/api/orders/1287?notify=true',
    ],
    ['a full URL with no path', 'https://api.example.test', '/'],
    ['the fragment is left out', 'https://h.test/a?b=1#top', '/a?b=1'],
    [
      'a URL that does not parse is shown as recorded',
      '/orders?x=1',
      '/orders?x=1',
    ],
  ])('%s', (_name, url, expected) => {
    expect(pathOf(url)).toBe(expected);
  });
});

describe('statusOf', () => {
  it('names the response status code', () => {
    expect(statusOf(responded(404), 'completed')).toBe('404');
  });
  it.each([
    'timeout',
    'cancelled',
    'network',
    'invalid-request',
    'storage',
  ] as const)('names the error code %s for a call with no response', (code) => {
    expect(statusOf(failed(code), 'completed')).toBe(code);
  });
  it('says "in flight" for a call with no completion yet', () => {
    expect(statusOf(null, 'in-flight')).toBe('in flight');
  });
  it('says "interrupted" for a call that will never complete', () => {
    expect(statusOf(null, 'interrupted')).toBe('interrupted');
  });
});

describe('templateTrail', () => {
  const origin = {
    kind: 'template' as const,
    sourceName: 'Orders API',
    directory: 'orders',
    method: 'POST',
    path: '/orders',
  };
  it('joins source, directory and request with " / "', () => {
    expect(templateTrail(origin)).toBe('Orders API / orders / POST /orders');
  });
  it('leaves out an empty directory', () => {
    expect(templateTrail({ ...origin, directory: '' })).toBe(
      'Orders API / POST /orders',
    );
  });
  it('names the template itself, not a source, when the source is not known', () => {
    expect(
      templateTrail({
        ...origin,
        sourceName: '',
        directory: '',
        templateName: 'Create order',
      }),
    ).toBe('template Create order / POST /orders');
  });
});

describe('callOrigin', () => {
  it('names the call by id, method, path, status and time', () => {
    const sentAt = new Date('2026-12-06T09:59:59Z');
    const send = {
      _id: 'send-1',
      schemaVersion: 1,
      sentAt,
      request: {
        method: 'GET',
        url: 'https://api.example.test/api/orders/1287',
        headers: [],
        body: null,
      },
    } as SendDoc;
    expect(callOrigin(send, responded(200), 'completed', 7)).toEqual({
      kind: 'call',
      sendId: 'send-1',
      method: 'GET',
      path: '/api/orders/1287',
      status: '200',
      sentAt,
      seq: 7,
    });
  });
});

describe('belongsToCopy', () => {
  const copy = {
    kind: 'call' as const,
    sendId: 'a',
    method: 'GET',
    path: '/a',
    status: '200',
    sentAt: new Date(0),
    seq: 5,
  };
  it.each([
    ['nothing started yet', null, false],
    ['a Send from this form', { form: 3 }, true],
    ['a Send from the form before', { form: 2 }, false],
    ['a Replay started after the Edit', { replay: 6 }, true],
    ['a Replay started before the Edit', { replay: 4 }, false],
  ] as const)('%s', (_name, from, expected) => {
    expect(belongsToCopy(from, copy, 3)).toBe(expected);
  });
});

describe('sentText', () => {
  const now = new Date(2026, 11, 6, 15, 0, 0);
  it('is the time alone for a call sent today', () => {
    const sent = new Date(2026, 11, 6, 14, 29, 10);
    expect(sentText(sent, now)).toBe(sent.toLocaleTimeString());
  });
  it('carries the date for a call sent on another day', () => {
    const sent = new Date(2026, 11, 5, 14, 29, 10);
    expect(sentText(sent, now)).toBe(sent.toLocaleString());
  });
});
