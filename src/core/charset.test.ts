import { describe, expect, test } from 'vitest';
import { htmlCharset } from './charset';

const bytes = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0));
const html = (contentType: string | null, body: string | Uint8Array) =>
  htmlCharset(
    contentType === null ? [] : [['Content-Type', contentType]],
    typeof body === 'string' ? bytes(body) : body,
  );

describe('htmlCharset', () => {
  test('with nothing declared, the body is UTF-8', () => {
    expect(html('text/html', '<p>x</p>')).toEqual({
      encoding: 'utf-8',
      source: 'default',
      unknown: null,
    });
    expect(html(null, '')).toEqual({
      encoding: 'utf-8',
      source: 'default',
      unknown: null,
    });
  });

  test('the Content-Type charset parameter, quoted or not, in any case', () => {
    expect(html('text/html; charset=windows-1252', '')).toMatchObject({
      encoding: 'windows-1252',
      source: 'header',
    });
    expect(html('text/html;CHARSET="Shift_JIS"', '')).toMatchObject({
      encoding: 'shift_jis',
      source: 'header',
    });
    expect(html('text/html; foo=bar; charset = euc-kr ', '')).toMatchObject({
      encoding: 'euc-kr',
      source: 'header',
    });
  });

  test('labels resolve as browsers resolve them: iso-8859-1 is windows-1252', () => {
    expect(html('text/html; charset=iso-8859-1', '').encoding).toBe(
      'windows-1252',
    );
  });

  test('a <meta charset> or http-equiv Content-Type within the first 1024 bytes, when the header names none', () => {
    expect(
      html('text/html', '<html><head><meta charset="shift_jis">'),
    ).toMatchObject({
      encoding: 'shift_jis',
      source: 'meta',
    });
    expect(html('text/html', '<META CHARSET=gbk>')).toMatchObject({
      encoding: 'gbk',
      source: 'meta',
    });
    expect(
      html(
        'text/html',
        '<meta http-equiv="Content-Type" content="text/html; charset=windows-1252">',
      ),
    ).toMatchObject({ encoding: 'windows-1252', source: 'meta' });
  });

  test('a <meta> beyond the first 1024 bytes is not read', () => {
    const late = `${' '.repeat(1024)}<meta charset="shift_jis">`;
    expect(html('text/html', late)).toMatchObject({
      encoding: 'utf-8',
      source: 'default',
    });
  });

  test('a <meta> declaring UTF-16 means UTF-8, as browsers read it', () => {
    expect(html('text/html', '<meta charset="utf-16">')).toMatchObject({
      encoding: 'utf-8',
      source: 'meta',
    });
  });

  test('the header wins over a <meta>', () => {
    expect(
      html('text/html; charset=euc-kr', '<meta charset="shift_jis">'),
    ).toMatchObject({
      encoding: 'euc-kr',
      source: 'header',
    });
  });

  test('a byte order mark wins over the header and the <meta>', () => {
    const utf8 = Uint8Array.of(
      0xef,
      0xbb,
      0xbf,
      ...bytes('<meta charset="gbk">'),
    );
    expect(html('text/html; charset=windows-1252', utf8)).toEqual({
      encoding: 'utf-8',
      source: 'bom',
      unknown: null,
    });
    expect(
      html(
        'text/html; charset=windows-1252',
        Uint8Array.of(0xff, 0xfe, 0x3c, 0),
      ),
    ).toMatchObject({
      encoding: 'utf-16le',
      source: 'bom',
    });
    expect(html('text/html', Uint8Array.of(0xfe, 0xff, 0, 0x3c))).toMatchObject(
      {
        encoding: 'utf-16be',
        source: 'bom',
      },
    );
  });

  test('a declared label no decoder knows is reported, and the body is read as UTF-8', () => {
    expect(html('text/html; charset=bogus', '')).toEqual({
      encoding: 'utf-8',
      source: 'default',
      unknown: 'bogus',
    });
    expect(html('text/html', '<meta charset="no-such">')).toEqual({
      encoding: 'utf-8',
      source: 'default',
      unknown: 'no-such',
    });
  });

  test('an unknown header label is reported, and a known <meta> is still used, as browsers do (code review)', () => {
    expect(
      html('text/html; charset=latin-9x', '<meta charset="windows-1252">'),
    ).toEqual({
      encoding: 'windows-1252',
      source: 'meta',
      unknown: 'latin-9x',
    });
  });

  test('a <meta> inside a comment is not read (code review)', () => {
    expect(
      html('text/html', '<!-- <meta charset="koi8-r"> --><p>x</p>'),
    ).toMatchObject({
      encoding: 'utf-8',
      source: 'default',
    });
  });

  test('charset= inside content counts only with http-equiv="Content-Type", in either attribute order (code review)', () => {
    expect(
      html(
        'text/html',
        '<meta name="description" content="use charset=koi8-r">',
      ),
    ).toMatchObject({ encoding: 'utf-8', source: 'default' });
    expect(
      html(
        'text/html',
        "<meta content='text/html; charset=gbk' HTTP-EQUIV=content-type>",
      ),
    ).toMatchObject({ encoding: 'gbk', source: 'meta' });
  });

  test('a <meta> declaring x-user-defined means windows-1252, as browsers read it (code review)', () => {
    expect(html('text/html', '<meta charset="x-user-defined">')).toMatchObject({
      encoding: 'windows-1252',
      source: 'meta',
    });
  });
});
