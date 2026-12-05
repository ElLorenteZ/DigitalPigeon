// The form keeps a typed or loaded body exactly; the editor's model cannot hold a leading byte order mark and keeps one
// line-break type (context/changes/body-code-editor/plan.md, phase 2). These cases fix what the editor is given and
// what the form holds after an edit.
import { describe, expect, it } from 'vitest';
import { fromEditor, toEditor } from './body-text';

const BOM = '\uFEFF';

describe('toEditor', () => {
  it.each([
    ['empty', '', { text: '', eol: 'LF', bom: false, changesOnEdit: null }],
    [
      'no line break',
      'abc',
      { text: 'abc', eol: 'LF', bom: false, changesOnEdit: null },
    ],
    [
      'LF only',
      'a\nb\n',
      { text: 'a\nb\n', eol: 'LF', bom: false, changesOnEdit: null },
    ],
    [
      'CRLF only',
      'a\r\nb',
      { text: 'a\r\nb', eol: 'CRLF', bom: false, changesOnEdit: null },
    ],
    [
      'CRLF only, trailing',
      'a\r\nb\r\n',
      { text: 'a\r\nb\r\n', eol: 'CRLF', bom: false, changesOnEdit: null },
    ],
    [
      'mixed CRLF and LF',
      'a\r\nb\nc',
      { text: 'a\r\nb\nc', eol: 'LF', bom: false, changesOnEdit: 'mixed' },
    ],
    [
      'lone CR',
      'a\rb',
      { text: 'a\rb', eol: 'LF', bom: false, changesOnEdit: 'cr' },
    ],
    [
      'lone CR beside CRLF',
      'a\r\nb\rc',
      { text: 'a\r\nb\rc', eol: 'LF', bom: false, changesOnEdit: 'cr' },
    ],
    [
      'leading BOM',
      `${BOM}abc`,
      { text: 'abc', eol: 'LF', bom: true, changesOnEdit: null },
    ],
    [
      'leading BOM, CRLF',
      `${BOM}a\r\nb`,
      { text: 'a\r\nb', eol: 'CRLF', bom: true, changesOnEdit: null },
    ],
    [
      'leading BOM, mixed',
      `${BOM}a\r\nb\nc`,
      { text: 'a\r\nb\nc', eol: 'LF', bom: true, changesOnEdit: 'mixed' },
    ],
    [
      'BOM not at the start stays text',
      `a${BOM}b`,
      { text: `a${BOM}b`, eol: 'LF', bom: false, changesOnEdit: null },
    ],
    [
      'only a BOM',
      BOM,
      { text: '', eol: 'LF', bom: true, changesOnEdit: null },
    ],
  ])('%s', (_name, held, expected) => {
    expect(toEditor(held)).toEqual(expected);
  });
});

describe('fromEditor', () => {
  // Code review 2026-12-04: with the BOM put back unconditionally, emptying the editor left a lone BOM in the form,
  // and Send posted 3 bytes the user could neither see nor remove.
  it('writes an emptied body as empty, without the BOM', () => {
    expect(fromEditor('', toEditor(`${BOM}abc`))).toBe('');
  });

  it('puts a leading BOM back', () => {
    expect(fromEditor('abcd', toEditor(`${BOM}abc`))).toBe(`${BOM}abcd`);
  });

  it('writes line breaks as CRLF for a CRLF body, whatever the editor reports', () => {
    expect(fromEditor('a\nb\nx', toEditor('a\r\nb'))).toBe('a\r\nb\r\nx');
    expect(fromEditor('a\r\nb\r\nx', toEditor('a\r\nb'))).toBe('a\r\nb\r\nx');
  });

  it('writes line breaks as LF for an LF body', () => {
    expect(fromEditor('a\r\nb', toEditor('a\nb'))).toBe('a\nb');
  });

  it('writes a mixed body as LF once edited', () => {
    expect(fromEditor('a\nb\nc\nx', toEditor('a\r\nb\nc'))).toBe('a\nb\nc\nx');
  });

  it('writes a lone-CR body as LF once edited', () => {
    expect(fromEditor('a\r\nb\r\nx', toEditor('a\rb'))).toBe('a\nb\nx');
  });

  it.each([
    ['LF only', 'a\nb\n'],
    ['CRLF only', 'a\r\nb\r\n'],
    ['no line break', 'abc'],
    ['leading BOM', `${BOM}abc`],
    ['leading BOM, CRLF', `${BOM}a\r\nb`],
    ['empty', ''],
  ])('round-trips %s unchanged', (_name, held) => {
    const opened = toEditor(held);
    expect(fromEditor(opened.text, opened)).toBe(held);
  });
});
