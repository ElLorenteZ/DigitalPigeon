// The live refused-header mark must agree with Send: same filtering (requestOf), same checks (core/wire).
import { describe, expect, it } from 'vitest';
import {
  InvalidBodyError,
  InvalidHeaderError,
  buildWireRequest,
} from '../../core/wire';
import type { Part } from '../../core/multipart';
import type { RequestForm } from '../../shared/ipc-contract';
import { requestOf } from './form-state';
import { refusedHeaders } from './header-check';

type Row = [string, string];

const form = (headerRows: Row[], body?: RequestForm['body']): RequestForm => ({
  method: 'POST',
  url: 'http://127.0.0.1/',
  queryRows: [],
  headerRows,
  ...(body ? { body } : {}),
});

const textPart = (name: string, value = 'v'): Part => ({
  kind: 'field',
  name,
  value,
});
const filePart = (name: string, bytes = 3): Part => ({
  kind: 'file',
  name,
  filename: bytes ? 'a.txt' : '',
  contentType: 'text/plain',
  bytes: new Uint8Array(bytes),
});
const multipart = (...parts: Part[]): RequestForm['body'] => ({
  type: 'multipart',
  parts,
});
const json: RequestForm['body'] = { type: 'json', text: '{}' };

const indexes = (f: RequestForm) => refusedHeaders(f).map((r) => r.index);

describe('refusedHeaders', () => {
  it.each([
    'Transfer-Encoding',
    'transfer-encoding',
    'Keep-Alive',
    'UPGRADE',
    'expect',
  ])('refuses %s, whatever the value, as a name the sender sets', (name) => {
    expect(refusedHeaders(form([[name, 'x']]))).toEqual([
      expect.objectContaining({ index: 0, name, senderOnly: true }),
    ]);
  });

  it.each([
    ['a name with a space', ['X Bad', 'v']],
    ['a name with a colon', ['X:Bad', 'v']],
    ['a value with é', ['X-Note', 'é']],
    ['a value with CR', ['X-Note', 'a\rb']],
    ['a value with LF', ['X-Note', 'a\nb']],
    [
      'a Connection value that is not a token list',
      ['Connection', 'close, "x"'],
    ],
  ] as [string, Row][])('refuses %s, not as a sender-only name', (_, row) => {
    expect(refusedHeaders(form([row]))).toEqual([
      expect.objectContaining({ index: 0, name: row[0], senderOnly: false }),
    ]);
  });

  it.each([
    ['Connection', 'keep-alive, close'],
    ['Host', 'example.test'],
    ['Content-Length', '12'],
    ['Content-Type', 'application/json'],
    ['X-Fine', ' padded\t'],
  ] as Row[])('lets %s through', (name, value) => {
    expect(refusedHeaders(form([[name, value]], json))).toEqual([]);
  });

  it('skips nameless rows, as Send does, even with a bad value', () => {
    expect(
      refusedHeaders(
        form([
          ['', 'é'],
          ['  ', 'a\nb'],
        ]),
      ),
    ).toEqual([]);
  });

  it('reports every refused row at its displayed index, nameless rows counted', () => {
    expect(
      indexes(
        form([
          ['Expect', '100-continue'],
          ['', ''],
          ['X-Ok', '1'],
          ['Upgrade', 'h2c'],
        ]),
      ),
    ).toEqual([0, 3]);
  });

  it('carries the message Send would report', () => {
    const [refused] = refusedHeaders(form([['Keep-Alive', '5']]));
    expect(refused?.message).toBe(
      new InvalidHeaderError(
        'Keep-Alive',
        'the HTTP client cannot send this header',
      ).message,
    );
  });

  it('refuses a typed Content-Type with a multipart body that has a part', () => {
    expect(
      refusedHeaders(
        form(
          [
            ['X-Ok', '1'],
            ['content-type', 'multipart/form-data'],
          ],
          multipart(textPart('a')),
        ),
      ),
    ).toEqual([
      expect.objectContaining({
        index: 1,
        name: 'content-type',
        senderOnly: false,
      }),
    ]);
  });

  it.each([
    ['no parts', multipart()],
    ['only an unnamed part', multipart(textPart(''))],
    ['only an unpicked file part', multipart(filePart('upload', 0))],
  ])(
    'lets a typed Content-Type through with a multipart body of %s: Send drops the parts and sends no body',
    (_, body) => {
      expect(
        refusedHeaders(form([['Content-Type', 'text/plain']], body)),
      ).toEqual([]);
    },
  );
});

describe('refusedHeaders, several causes at once', () => {
  it('reports a multipart Content-Type row with a bad value once, for its value', () => {
    const refused = refusedHeaders(
      form([['Content-Type', 'x/\u00e9']], multipart(textPart('a'))),
    );
    expect(refused).toHaveLength(1);
    expect(refused[0]?.message).toMatch(/printable ASCII/);
  });

  it('marks a multipart Content-Type row next to another refused row', () => {
    expect(
      indexes(
        form(
          [
            ['Expect', '100-continue'],
            ['Content-Type', 'x/y'],
          ],
          multipart(textPart('a')),
        ),
      ),
    ).toEqual([0, 1]);
  });

  it('marks a multipart Content-Type row with the header reason when a file part also cannot be sent', () => {
    const badType: Part = {
      ...filePart('f'),
      contentType: 'text/\u00e9',
    } as Part;
    const [refused] = refusedHeaders(
      form([['Content-Type', 'x/y']], multipart(badType)),
    );
    expect(refused).toEqual(
      expect.objectContaining({ index: 0, senderOnly: false }),
    );
    expect(refused?.message).toMatch(/Content-Type header/);
  });
});

describe('refusedHeaders, code review fixes', () => {
  // Code review 2026-12-08: Send refuses HEAD with a body first, so blaming Content-Type would send the author to the
  // wrong fix.
  it('does not mark a multipart Content-Type on HEAD, where Send refuses the body instead', () => {
    expect(
      refusedHeaders({
        ...form([['Content-Type', 'x/y']], multipart(textPart('a'))),
        method: 'HEAD',
      }),
    ).toEqual([]);
  });

  // Code review 2026-12-08: the check runs on every render, so a query row core cannot encode must not throw.
  it('does not throw for a query row with a lone surrogate, and still marks the Content-Type row', () => {
    const typed: RequestForm = {
      ...form([['Content-Type', 'x/y']], multipart(textPart('a'))),
      queryRows: [['q', '\uD83D']],
    };
    expect(indexes(typed)).toEqual([0]);
  });
});

// Every case above, and the form as typed, through what Send runs. Only header causes count: a body cause (HEAD with
// a body, a non-printable file part content type) is not a header refusal and no fixture has one.
describe('agrees with buildWireRequest(requestOf(form))', () => {
  const sendRefuses = (f: RequestForm) => {
    try {
      buildWireRequest(requestOf(f));
      return false;
    } catch (error) {
      if (
        error instanceof InvalidHeaderError ||
        error instanceof InvalidBodyError
      )
        return true;
      throw error;
    }
  };
  const forms: [string, RequestForm][] = [
    ['transfer-encoding', form([['Transfer-Encoding', 'chunked']])],
    ['expect', form([['Expect', '100-continue']], json)],
    ['non-token name', form([['X Bad', 'v']])],
    ['non-ASCII value', form([['X-Note', 'é']])],
    ['bad Connection', form([['Connection', 'close, "x"']])],
    ['good Connection', form([['Connection', 'close']])],
    [
      'Host and Content-Length',
      form([
        ['Host', 'h.test'],
        ['Content-Length', '1'],
      ]),
    ],
    ['nameless bad row', form([['', 'é']])],
    [
      'Content-Type with JSON',
      form([['Content-Type', 'application/json']], json),
    ],
    [
      'Content-Type with a multipart part',
      form([['Content-Type', 'x/y']], multipart(textPart('a'))),
    ],
    [
      'Content-Type with a multipart file part',
      form([['Content-Type', 'x/y']], multipart(filePart('f'))),
    ],
    [
      'Content-Type with no parts',
      form([['Content-Type', 'x/y']], multipart()),
    ],
    [
      'Content-Type with an unnamed part',
      form([['Content-Type', 'x/y']], multipart(textPart(' '))),
    ],
    [
      'Content-Type with an unpicked file part',
      form([['Content-Type', 'x/y']], multipart(filePart('f', 0))),
    ],
    ['no headers', form([])],
  ];
  it.each(forms)('%s', (_, f) => {
    expect(refusedHeaders(f).length > 0).toBe(sendRefuses(f));
  });
});
