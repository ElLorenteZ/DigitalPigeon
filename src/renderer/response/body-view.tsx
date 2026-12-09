// The body views: a body in its document is shown whole, one in a file a page at a time, both in a read-only Monaco
// editor. Bodies are untrusted input and are shown as text only (AGENTS.md).
import {
  Component,
  type ErrorInfo,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import type { StoredBody, StoredFile } from '../../core/call-schema';
import {
  type BodyFormatter,
  type BodyKind,
  bodyKind,
  createFormatter,
} from '../../core/body-format';
import { BODY_PAGE_BYTES } from '../../shared/ipc-contract';
import { pigeon } from '../api';
import { monaco, setModel, useBodyEditor } from '../monaco';
import type { Row } from '../request/form-state';
import { errorText, sizeText } from '../text';

// ignoreBOM keeps a byte order mark in the decoded text: dropping one would hide bytes the record holds.
const textDecoder = () => new TextDecoder('utf-8', { ignoreBOM: true });

// A body in its document is shown whole; one in a file is shown a page at a time.
export function BodyText({
  testId,
  body,
  headers,
  controls = null,
}: {
  testId: string;
  body: StoredBody;
  headers: Row[];
  /** Where the Pretty / Raw switch is drawn, such as the response tab row; beside the body when absent. */
  controls?: HTMLElement | null;
}) {
  return (
    // Keyed per body: a body that failed to show must not leave its error on the next call opened in the same place
    // (code review, finding 1).
    <BodyBoundary key={bodyKey(body)} testId={testId}>
      {'fileId' in body ? (
        // One instance per file: an answer for a body no longer shown reaches an unmounted instance.
        <PagedBodyText
          key={body.fileId}
          testId={testId}
          file={body}
          kind={bodyKind(headers)}
          controls={controls}
        />
      ) : (
        <InlineBodyText
          testId={testId}
          bytes={body}
          kind={bodyKind(headers)}
          controls={controls}
        />
      )}
    </BodyBoundary>
  );
}

// A stored body is identified by its file; an inline one by its bytes, which a call opened again receives anew.
const inlineBodyKeys = new WeakMap<Uint8Array, string>();
let inlineBodiesSeen = 0;
function bodyKey(body: StoredBody): string {
  if ('fileId' in body) return `file:${body.fileId}`;
  let key = inlineBodyKeys.get(body);
  if (!key) {
    inlineBodiesSeen += 1;
    key = `inline:${inlineBodiesSeen}`;
    inlineBodyKeys.set(body, key);
  }
  return key;
}

// A body that cannot be shown stays inside its own area, so the form, the panel and History keep working.
class BodyBoundary extends Component<
  { testId: string; children: ReactNode },
  { error: string | null }
> {
  state = { error: null as string | null };

  static getDerivedStateFromError(error: unknown) {
    return { error: errorText(error) };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error('Could not show the body', error, info.componentStack);
  }

  render() {
    return this.state.error === null ? (
      this.props.children
    ) : (
      <p data-testid={`${this.props.testId}-error`} className="error">
        Could not show the body: {this.state.error}
      </p>
    );
  }
}

type View = 'pretty' | 'raw';

// The decoded and formatted text are memoized (useMemo): the status poll re-renders the app every 2 s, and this can
// hold 1 MiB. The component itself re-renders.
function InlineBodyText({
  testId,
  bytes,
  kind,
  controls,
}: {
  testId: string;
  bytes: Uint8Array;
  kind: BodyKind;
  controls: HTMLElement | null;
}) {
  // Pretty is the default for each body shown; a choice made on one body does not carry to the next.
  const [choice, setChoice] = useState({ bytes, view: 'pretty' as View });
  const view = choice.bytes === bytes ? choice.view : 'pretty';
  const setView = (next: View) => setChoice({ bytes, view: next });
  const text = useMemo(() => textDecoder().decode(bytes), [bytes]);
  const shown = useMemo(() => {
    if (kind === 'raw' || view === 'raw') return text;
    const formatter = createFormatter(kind);
    return formatter.push(text) + formatter.end();
  }, [text, kind, view]);
  return (
    <div>
      <BodyViewLabel
        testId={testId}
        kind={kind}
        view={view}
        onChange={setView}
        controls={controls}
      />
      <BomNote testId={testId} bom={text.startsWith('\uFEFF')} />
      <MonacoBody
        testId={testId}
        text={shown}
        language={languageOf(kind)}
        loadedChars={text.length}
      />
    </div>
  );
}

const languageOf = (kind: BodyKind) => (kind === 'raw' ? 'plaintext' : kind);

// Monaco takes a leading byte order mark out of the text it draws (plan.md), so the label says it is there.
const BOM_NOTE =
  'The recorded text starts with a byte order mark (U+FEFF), which is not drawn.';

// Stays above the body wherever the switch is drawn, for every kind of body.
function BomNote({ testId, bom }: { testId: string; bom: boolean }) {
  return bom ? (
    <p data-testid={`${testId}-bom`} className="body-note">
      {BOM_NOTE}
    </p>
  ) : null;
}

// Pretty is a display of the recorded text; Raw is the recorded text itself. A raw-kind body has no switch. With
// `controls` (the response tab row, screens 01 and 02) the switch is drawn there and its sentence is read out only.
function BodyViewLabel({
  testId,
  kind,
  view,
  onChange,
  controls,
}: {
  testId: string;
  kind: BodyKind;
  view: View;
  onChange: (view: View) => void;
  controls: HTMLElement | null;
}) {
  if (kind === 'raw') return null;
  const label = (
    <div className="row body-view">
      <span
        data-testid={`${testId}-view`}
        data-view={view}
        className={controls ? 'sr-only' : undefined}
      >
        {view === 'pretty'
          ? 'Pretty-printed for reading; Raw shows the recorded text.'
          : 'Raw: the recorded text.'}
      </span>
      <button
        type="button"
        aria-pressed={view === 'pretty'}
        onClick={() => onChange('pretty')}
      >
        Pretty
      </button>
      <button
        type="button"
        aria-pressed={view === 'raw'}
        onClick={() => onChange('raw')}
      >
        Raw
      </button>
    </div>
  );
  return controls ? createPortal(label, controls) : label;
}

function MonacoBody({
  testId,
  text,
  language,
  loadedChars,
}: {
  testId: string;
  text: string;
  language: string;
  loadedChars: number;
}) {
  const host = useRef<HTMLDivElement>(null);
  // The model is set by the effect below, which runs after the editor's own effect on every mount, StrictMode's
  // second one included; setting it in onCreate as well built every model twice (code review, finding 6).
  const editor = useBodyEditor(host);

  useEffect(() => {
    if (editor.current) setModel(editor.current, text, language);
  }, [editor, text, language]);

  return (
    <div
      ref={host}
      className="body-editor"
      data-testid={testId}
      data-loaded-chars={loadedChars}
    />
  );
}

// Appends text at the end of the model as an edit: pages are never joined into one string, which would meet V8's
// limit of 536,870,888 characters (plan.md).
function appendToModel(model: monaco.editor.ITextModel, text: string) {
  if (text === '') return;
  const line = model.getLineCount();
  const column = model.getLineMaxColumn(line);
  model.applyEdits([
    { range: new monaco.Range(line, column, line, column), text },
  ]);
}

function PagedBodyText({
  testId,
  file,
  kind,
  controls,
}: {
  testId: string;
  file: StoredFile;
  kind: BodyKind;
  controls: HTMLElement | null;
}) {
  // Decoded pages, kept so a switch between Pretty and Raw can rebuild the model from them.
  const pages = useRef<string[]>([]);
  const [loadedChars, setLoadedChars] = useState(0);
  const [bom, setBom] = useState(false);
  const [view, setViewState] = useState<View>('pretty');
  const viewRef = useRef<View>('pretty');
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [loaded, setLoaded] = useState(0);
  // Refs, not state: a double click happens before the next render.
  const busy = useRef(false);
  const shown = useRef(true);
  const offset = useRef(0);
  // Streaming, so a character split across two pages decodes correctly.
  const decoder = useRef(textDecoder());
  // The formatter for the model being shown; it carries its state from one page to the next.
  const formatter = useRef<BodyFormatter | null>(null);
  // A page ending in CR is held back by that CR until the next page: appended as two edits, a CR and the LF that
  // follows it would show as two line breaks.
  const heldCR = useRef('');
  const host = useRef<HTMLDivElement>(null);

  const complete = () => offset.current >= file.length;
  const formatterFor = (shownView: View) =>
    kind === 'raw' || shownView === 'raw' ? null : createFormatter(kind);
  const shownText = (page: string, last: boolean) => {
    const current = formatter.current;
    const text =
      heldCR.current +
      (current ? current.push(page) + (last ? current.end() : '') : page);
    heldCR.current = !last && text.endsWith('\r') ? '\r' : '';
    return heldCR.current ? text.slice(0, -1) : text;
  };

  // A new model, with every page loaded so far appended through a new formatter.
  const rebuild = (
    target: monaco.editor.IStandaloneCodeEditor,
    shownView: View,
  ) => {
    setModel(target, '', languageOf(kind));
    formatter.current = formatterFor(shownView);
    heldCR.current = '';
    const model = target.getModel() as monaco.editor.ITextModel;
    pages.current.forEach((page, index) => {
      appendToModel(
        model,
        shownText(page, complete() && index === pages.current.length - 1),
      );
    });
  };

  const editor = useBodyEditor(host, (created) =>
    rebuild(created, viewRef.current),
  );

  // A click handler: an error here reaches no error boundary, so it is shown in the body area like a failed read
  // (code review, finding 2).
  const setView = (next: View) => {
    viewRef.current = next;
    setViewState(next);
    if (!editor.current) return;
    try {
      rebuild(editor.current, next);
      setError(null);
    } catch (caught) {
      setError(`Could not show the body: ${errorText(caught)}`);
    }
  };

  const readNext = useCallback(async () => {
    if (busy.current || offset.current >= file.length) return;
    busy.current = true;
    setReading(true);
    setError(null);
    let failure: string | null = null;
    try {
      const got = await pigeon.readBody({
        fileId: file.fileId,
        offset: offset.current,
        length: BODY_PAGE_BYTES,
      });
      if (!shown.current) return;
      if (!got.ok) {
        failure = got.message;
      } else if (got.bytes.length === 0) {
        failure = 'The stored body ended before its recorded length';
      } else {
        offset.current += got.bytes.length;
        const last = offset.current >= file.length;
        const text = decoder.current.decode(got.bytes, { stream: !last });
        if (pages.current.length === 0 && text.startsWith('\uFEFF'))
          setBom(true);
        pages.current.push(text);
        // Inside the try: an edit that throws is reported like a failed read.
        const model = editor.current?.getModel();
        if (model) appendToModel(model, shownText(text, last));
        setLoadedChars((count) => count + text.length);
        setLoaded(offset.current);
      }
    } catch (caught) {
      failure = errorText(caught);
    } finally {
      busy.current = false;
    }
    if (!shown.current) return;
    setReading(false);
    setError(failure === null ? null : `Could not read the body: ${failure}`);
  }, [file.fileId, file.length]);

  useEffect(() => {
    shown.current = true;
    void readNext();
    return () => {
      shown.current = false;
    };
  }, [readNext]);

  const remaining = file.length - loaded;
  return (
    <div>
      <BodyViewLabel
        testId={testId}
        kind={kind}
        view={view}
        onChange={setView}
        controls={controls}
      />
      <BomNote testId={testId} bom={bom} />
      <div
        ref={host}
        className="body-editor"
        data-testid={testId}
        data-loaded-chars={loadedChars}
      />
      {error ? (
        <p data-testid={`${testId}-error`} className="error">
          {error}
        </p>
      ) : null}
      {remaining > 0 ? (
        <p>
          <span data-testid={`${testId}-remaining`} data-remaining={remaining}>
            {/* Screen 03, "Large body, paged" (system-states). */}
            Showing {sizeText(loaded)} of {sizeText(file.length)} · stored in
            full
            {/* When both round alike, how much is left keeps it from reading as loaded (code review 1). */}
            {sizeText(loaded) === sizeText(file.length)
              ? ` · ${remaining.toLocaleString()} bytes left`
              : ''}
          </span>{' '}
          <button
            type="button"
            disabled={reading}
            onClick={() => void readNext()}
          >
            Load more
          </button>
        </p>
      ) : null}
    </div>
  );
}
