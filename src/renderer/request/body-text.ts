// The form holds a request body exactly as it was loaded or typed. Monaco's model drops a leading byte order mark and
// keeps one line-break type (archive/editor-and-formatting/record.md, Surprises), so the editor is given a text it can
// hold, and an edit is written back in the body's own form where that form has one type of line break
// (context/changes/body-code-editor/plan.md, phase 2; author: "Keep bytes until edited").

const BOM = '\uFEFF';

/** What the editor opens with, and how an edit is written back to the form. */
export interface OpenedBody {
  /** The text the model is created from: the held text without a leading BOM. */
  text: string;
  /** The model's line-break type, set by the editor rather than detected by Monaco. */
  eol: 'LF' | 'CRLF';
  /** A leading BOM the model cannot hold; put back on every write. */
  bom: boolean;
  /** Set when the first edit will rewrite line breaks as LF: CRLF and LF both occur, or a CR stands alone. */
  changesOnEdit: null | 'mixed' | 'cr';
}

export function toEditor(held: string): OpenedBody {
  const bom = held.startsWith(BOM);
  const text = bom ? held.slice(BOM.length) : held;
  const crlf = (text.match(/\r\n/g) ?? []).length;
  const lf = (text.match(/(?<!\r)\n/g) ?? []).length;
  const cr = /\r(?!\n)/.test(text);
  const changesOnEdit = cr ? 'cr' : crlf > 0 && lf > 0 ? 'mixed' : null;
  const eol = crlf > 0 && lf === 0 && !cr ? 'CRLF' : 'LF';
  return { text, eol, bom, changesOnEdit };
}

/**
 * The string the form holds after an edit: the BOM put back, every line break written as the body's type. An emptied
 * editor is an empty body: the model never shows the BOM, so a BOM left alone would be invisible and impossible to
 * remove (code review, 2026-12-04).
 */
export function fromEditor(editorText: string, opened: OpenedBody): string {
  if (editorText === '') return '';
  const text = editorText.replace(
    /\r\n|\r|\n/g,
    opened.eol === 'CRLF' ? '\r\n' : '\n',
  );
  return opened.bom ? BOM + text : text;
}
