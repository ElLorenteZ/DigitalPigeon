// The request's JSON, XML or Text body, typed in Monaco (screen 01, "Request Body Editor"). The form keeps the text;
// the editor shows it and writes back only what the user types, so an unchanged body is sent and saved exactly as it
// was loaded (context/changes/body-code-editor/plan.md, phase 3; author: "Keep bytes until edited").
import { useEffect, useRef, useState } from 'react';
import { monaco, useBodyEditor } from '../monaco';
import { fromEditor, type OpenedBody, toEditor } from './body-text';

const LINE_BREAK_NOTE: Record<
  NonNullable<OpenedBody['changesOnEdit']>,
  string
> = {
  mixed:
    'This body mixes CRLF and LF line breaks. Editing it writes every line break as LF.',
  cr: 'This body has a carriage return without a line feed. Editing it writes every line break as LF.',
};

export function BodyTextEditor({
  text,
  language,
  replaced,
  onText,
}: {
  text: string;
  /** A Monaco language id: json, xml or plaintext. */
  language: string;
  /** Changes when the form's body is replaced (New, an open, an Edit), not when it is typed in. */
  replaced: number;
  onText: (text: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const editor = useBodyEditor(host, () => {}, {
    readOnly: false,
    ariaLabel: 'Body text',
  });
  // Read by the model's listener and by a rebuild, so neither holds a stale form, callback or language.
  const latest = useRef({ text, onText, language });
  latest.current = { text, onText, language };
  const [opened, setOpened] = useState<OpenedBody>(() => toEditor(text));

  // The model is built from the form's text when the body is replaced, never from a keystroke or a type switch, so
  // typing and switching keep the cursor and the undo stack. Runs after the editor's own effect on every mount,
  // StrictMode's second one included. The line-break type is set here, not detected by Monaco, which detects mixed
  // and lone-CR text inconsistently (spike-editable-monaco.md). setEOL stays off the undo stack, and the listener is
  // attached after it, so building the model writes nothing back. After the first edit the line breaks are already
  // written in one type, so the note is cleared (code review, 2026-12-04).
  useEffect(() => {
    const instance = editor.current;
    if (!instance) return;
    const body = toEditor(latest.current.text);
    const model = monaco.editor.createModel(body.text, latest.current.language);
    model.setEOL(
      body.eol === 'CRLF'
        ? monaco.editor.EndOfLineSequence.CRLF
        : monaco.editor.EndOfLineSequence.LF,
    );
    const previous = instance.getModel();
    instance.setModel(model);
    previous?.dispose();
    setOpened(body);
    const listener = model.onDidChangeContent(() => {
      latest.current.onText(fromEditor(model.getValue(), body));
      setOpened((current) =>
        current.changesOnEdit ? { ...current, changesOnEdit: null } : current,
      );
    });
    return () => listener.dispose();
  }, [editor, replaced]);

  // A type switch (JSON, XML, Text) changes only the highlighting; the model, cursor and undo stack stay (code review,
  // 2026-12-04).
  useEffect(() => {
    const model = editor.current?.getModel();
    if (model) monaco.editor.setModelLanguage(model, language);
  }, [editor, language]);

  return (
    <>
      <div
        ref={host}
        className="body-editor request-body-editor"
        data-testid="request-body-editor"
      />
      {opened.changesOnEdit ? (
        <p
          className="note body-line-break-note"
          data-testid="body-line-break-note"
        >
          {LINE_BREAK_NOTE[opened.changesOnEdit]}
        </p>
      ) : null}
    </>
  );
}
