// The body views: a body in its document is shown whole, one in a file a page at a time, both in a read-only Monaco
// editor. Bodies are untrusted input and are shown as text (AGENTS.md); the one rendered form is an HTML response's
// Preview, an <iframe sandbox=""> fed by srcdoc under the unchanged CSP (ADR 0005).
import {
  Component,
  type ErrorInfo,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import type { StoredBody, StoredFile } from '../../core/call-schema';
import { htmlCharset } from '../../core/charset';
import {
  type BodyFormatter,
  type BodyKind,
  bodyKind,
  createFormatter,
} from '../../core/body-format';
import { BODY_PAGE_BYTES } from '../../shared/ipc-contract';
import { pigeon } from '../api';
import { monaco, setModel, useBodyEditor } from '../monaco';
import {
  PREVIEW_MAX_CHARS,
  previewDocument,
  previewPages,
} from './preview-document';
import type { Row } from '../request/form-state';
import { errorText, sizeText } from '../text';

// ignoreBOM keeps a byte order mark in the decoded text: dropping one would hide bytes the record holds.
const textDecoder = () => new TextDecoder('utf-8', { ignoreBOM: true });

// The decoder for a body. An HTML response body (`htmlContentType` given) is read in its declared charset
// (src/core/charset.ts: byte order mark, Content-Type, <meta> in the first bytes, UTF-8); every other body as UTF-8.
// `unknown` is a declared label no decoder knows; it was skipped for the next source (charset.ts).
function decoderFor(
  htmlContentType: string | null,
  firstBytes: Uint8Array,
): { decoder: TextDecoder; unknown: string | null } {
  if (htmlContentType === null)
    return { decoder: textDecoder(), unknown: null };
  const charset = htmlCharset([['Content-Type', htmlContentType]], firstBytes);
  return {
    decoder: new TextDecoder(charset.encoding, { ignoreBOM: true }),
    unknown: charset.unknown,
  };
}

// Names the encoding the body was decoded with: a skipped header label can be followed by a <meta> charset, so it is
// not always UTF-8 (code review 2, fix-preview-review-nits).
function CharsetNote({
  testId,
  unknown,
  encoding,
}: {
  testId: string;
  unknown: string | null;
  encoding: string;
}) {
  return unknown === null ? null : (
    <p data-testid={`${testId}-charset`} className="body-note">
      The body declares charset "{unknown}", which is not supported; shown as{' '}
      {encoding.toUpperCase()}.
    </p>
  );
}

// A body in its document is shown whole; one in a file is shown a page at a time.
export function BodyText({
  testId,
  body,
  headers,
  controls = null,
  preview = false,
}: {
  testId: string;
  body: StoredBody;
  headers: Row[];
  /** Where the Pretty / Raw switch is drawn, such as the response tab row; beside the body when absent. */
  controls?: HTMLElement | null;
  /** Offers Preview for an HTML body (response bodies only, ADR 0005). */
  preview?: boolean;
}) {
  const kind = bodyKind(headers);
  // Response HTML bodies only (fix-preview-review-nits): the request body as sent, and other kinds, stay UTF-8.
  const htmlContentType =
    preview && kind === 'html'
      ? (headers.find(([name]) => name.toLowerCase() === 'content-type')?.[1] ??
        '')
      : null;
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
          kind={kind}
          htmlContentType={htmlContentType}
          controls={controls}
          preview={preview}
        />
      ) : (
        <InlineBodyText
          testId={testId}
          bytes={body}
          kind={kind}
          htmlContentType={htmlContentType}
          controls={controls}
          preview={preview}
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

// Pretty / Raw for JSON and XML; Code / Preview for HTML.
type View = 'pretty' | 'raw' | 'code' | 'preview';
const defaultView = (kind: BodyKind): View =>
  kind === 'html' ? 'code' : 'pretty';

// Inert by the browser, not by code here (ADR 0005): sandbox="" with no allow-* token blocks script, popups, forms and
// top navigation; the srcdoc document inherits the page's CSP and carries its own (previewDocument), which block remote
// loads. previewDocument's <base> prefix turns a plain link click into a blocked popup instead of a navigation of the
// frame. Memoized: the status poll re-renders every 2 s, and the text can be megabytes (code review 2).
//
// A body's target="_self" link still navigates the frame (spike-self-navigation.md). The frame's load events tell it
// apart: the load after a srcdoc this component set (a mount, or a paged body's new pages) is the frame's own; any
// other load is a navigation by the body, and the frame is re-mounted with the same srcdoc. This restores the preview;
// it does not prevent the navigation's request (fix-preview-review-nits, plan.md).
function PreviewFrame({ testId, text }: { testId: string; text: string }) {
  const srcdoc = useMemo(() => previewDocument(text), [text]);
  const [mount, setMount] = useState(0);
  // True from a srcdoc this component set until its load: several srcdoc changes before a load collapse into one,
  // because a newer srcdoc cancels the older load.
  const ownLoadPending = useRef(false);
  const lastSet = useRef<{ mount: number; srcdoc: string } | null>(null);
  useLayoutEffect(() => {
    const last = lastSet.current;
    if (last?.mount !== mount || last.srcdoc !== srcdoc) {
      ownLoadPending.current = true;
      lastSet.current = { mount, srcdoc };
    }
  }, [mount, srcdoc]);
  const onLoad = () => {
    if (ownLoadPending.current) {
      ownLoadPending.current = false;
      return;
    }
    setMount((count) => count + 1);
  };
  return (
    <iframe
      key={mount}
      onLoad={onLoad}
      sandbox=""
      srcDoc={srcdoc}
      className="body-preview"
      data-testid={`${testId}-preview`}
      title="Rendered preview of the response body"
    />
  );
}

// The decoded and formatted text are memoized (useMemo): the status poll re-renders the app every 2 s, and this can
// hold 1 MiB. The component itself re-renders.
function InlineBodyText({
  testId,
  bytes,
  kind,
  htmlContentType,
  controls,
  preview,
}: {
  testId: string;
  bytes: Uint8Array;
  kind: BodyKind;
  htmlContentType: string | null;
  controls: HTMLElement | null;
  preview: boolean;
}) {
  // Pretty (Code for HTML) is the default for each body shown; a choice made on one body does not carry to the next.
  const [choice, setChoice] = useState({ bytes, view: defaultView(kind) });
  const view = choice.bytes === bytes ? choice.view : defaultView(kind);
  const setView = (next: View) => setChoice({ bytes, view: next });
  const decoded = useMemo(() => {
    const { decoder, unknown } = decoderFor(htmlContentType, bytes);
    return { text: decoder.decode(bytes), unknown, encoding: decoder.encoding };
  }, [bytes, htmlContentType]);
  const text = decoded.text;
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
        preview={preview}
      />
      <BomNote testId={testId} bom={text.startsWith('\uFEFF')} />
      <CharsetNote
        testId={testId}
        unknown={decoded.unknown}
        encoding={decoded.encoding}
      />
      {/* The editor stays mounted, hidden, while Preview is shown, so Code returns to the place the reader left it
          (code review, html-response-preview). The frame is unmounted in Code, so returning to Preview re-mounts it: a
          body's own target="_self" link that navigated it away is undone (spike-inert-frame.md, surprise 3). */}
      <MonacoBody
        testId={testId}
        text={shown}
        language={languageOf(kind)}
        loadedChars={text.length}
        hidden={preview && view === 'preview'}
      />
      {preview && view === 'preview' ? (
        <PreviewFrame testId={testId} text={text} />
      ) : null}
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

// Pretty is a display of the recorded text; Raw is the recorded text itself. An HTML body has no formatter, so no
// Pretty / Raw: with `preview` it gets Code (the recorded text) / Preview (rendered, ADR 0005); without, no switch. A
// raw-kind body has no switch. With `controls` (the response tab row, screens 01 and 02) the switch is drawn there and
// its sentence is read out only.
const SWITCHES = {
  prettyRaw: [
    ['pretty', 'Pretty'],
    ['raw', 'Raw'],
  ],
  codePreview: [
    ['code', 'Code'],
    ['preview', 'Preview'],
  ],
} as const;
const SENTENCE: Record<View, string> = {
  pretty: 'Pretty-printed for reading; Raw shows the recorded text.',
  raw: 'Raw: the recorded text.',
  code: 'Code: the recorded text; Preview shows it rendered, without scripts or remote content.',
  preview:
    'Preview: rendered without scripts or remote content; Code shows the recorded text.',
};

function BodyViewLabel({
  testId,
  kind,
  view,
  onChange,
  controls,
  preview = false,
}: {
  testId: string;
  kind: BodyKind;
  view: View;
  onChange: (view: View) => void;
  controls: HTMLElement | null;
  preview?: boolean;
}) {
  if (kind === 'raw' || (kind === 'html' && !preview)) return null;
  const buttons = kind === 'html' ? SWITCHES.codePreview : SWITCHES.prettyRaw;
  const label = (
    <div className="row body-view">
      <span
        data-testid={`${testId}-view`}
        data-view={view}
        className={controls ? 'sr-only' : undefined}
      >
        {SENTENCE[view]}
      </span>
      {buttons.map(([value, name]) => (
        <button
          key={value}
          type="button"
          aria-pressed={view === value}
          onClick={() => onChange(value)}
        >
          {name}
        </button>
      ))}
    </div>
  );
  return controls ? createPortal(label, controls) : label;
}

function MonacoBody({
  testId,
  text,
  language,
  loadedChars,
  hidden = false,
}: {
  testId: string;
  text: string;
  language: string;
  loadedChars: number;
  hidden?: boolean;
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
      hidden={hidden}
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
  htmlContentType,
  controls,
  preview,
}: {
  testId: string;
  file: StoredFile;
  kind: BodyKind;
  htmlContentType: string | null;
  controls: HTMLElement | null;
  preview: boolean;
}) {
  // Decoded pages, kept so a switch between Pretty and Raw can rebuild the model from them, and Preview can show them.
  const pages = useRef<string[]>([]);
  const [loadedChars, setLoadedChars] = useState(0);
  const [bom, setBom] = useState(false);
  const [view, setViewState] = useState<View>(defaultView(kind));
  const viewRef = useRef<View>(defaultView(kind));
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [loaded, setLoaded] = useState(0);
  // Refs, not state: a double click happens before the next render.
  const busy = useRef(false);
  const shown = useRef(true);
  const offset = useRef(0);
  // Streaming, so a character split across two pages decodes correctly. Created from the first page: an HTML body's
  // charset can be declared in a <meta> within its first bytes.
  const decoder = useRef<TextDecoder | null>(null);
  const [charsetNote, setCharsetNote] = useState<{
    unknown: string | null;
    encoding: string;
  }>({ unknown: null, encoding: 'utf-8' });
  // Read through a ref: the decoder is fixed by the first page, and a dependency on the value would re-run the effect
  // below and read a page nobody asked for (code review, fix-preview-review-nits).
  const contentTypeRef = useRef(htmlContentType);
  contentTypeRef.current = htmlContentType;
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
    const previous = viewRef.current;
    viewRef.current = next;
    setViewState(next);
    // Preview leaves the editor's model as it is: pages read meanwhile are still appended to it, so Code is current on
    // return, and an HTML body has no formatter to rebuild with.
    if (next === 'preview' || previous === 'preview') return;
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
        if (decoder.current === null) {
          const chosen = decoderFor(contentTypeRef.current, got.bytes);
          decoder.current = chosen.decoder;
          setCharsetNote({
            unknown: chosen.unknown,
            encoding: chosen.decoder.encoding,
          });
        }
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
  const previewShown = preview && view === 'preview';
  // The pages read so far, joined for the frame up to PREVIEW_MAX_CHARS; each page read renders it again. Only while
  // Preview is shown. `pages` is a ref, so loadedChars, which changes with every page read, is the dependency that
  // re-joins it. A failure here stays in the preview area: thrown during render, it would reach BodyBoundary and take
  // Code with it (code review 2).
  const previewed = useMemo(() => {
    if (!previewShown || loadedChars < 0) return null;
    try {
      return previewPages(pages.current);
    } catch (caught) {
      return { error: errorText(caught) };
    }
  }, [previewShown, loadedChars]);
  return (
    <div>
      <BodyViewLabel
        testId={testId}
        kind={kind}
        view={view}
        onChange={setView}
        controls={controls}
        preview={preview}
      />
      <BomNote testId={testId} bom={bom} />
      <CharsetNote
        testId={testId}
        unknown={charsetNote.unknown}
        encoding={charsetNote.encoding}
      />
      {/* The editor's host stays mounted, hidden, while Preview is shown: the editor is created once for this host
          (useBodyEditor), and a host removed and added again would leave Code blank. */}
      <div
        ref={host}
        className="body-editor"
        data-testid={testId}
        data-loaded-chars={loadedChars}
        hidden={previewShown}
      />
      {/* Its own id: a failed page read below renders `${testId}-error` at the same time (code review 3). */}
      {previewed && 'error' in previewed ? (
        <p data-testid={`${testId}-preview-error`} className="error">
          Could not show the preview: {previewed.error}
        </p>
      ) : null}
      {previewed && 'text' in previewed ? (
        <>
          <PreviewFrame testId={testId} text={previewed.text} />
          {previewed.capped ? (
            <p data-testid={`${testId}-preview-capped`} className="body-note">
              {/* PREVIEW_MAX_CHARS counts string length, not bytes, so sizeText's MiB would misstate it. A fixed
                  locale keeps the number the same on every machine (code review 3). */}
              Preview shows the first{' '}
              {PREVIEW_MAX_CHARS.toLocaleString('en-US')} characters of the
              page; Code shows the rest.
            </p>
          ) : remaining > 0 ? (
            <p data-testid={`${testId}-preview-partial`} className="body-note">
              Preview of the first {sizeText(loaded)} of {sizeText(file.length)}
              . Load more renders the preview again with more of the page, from
              the top.
            </p>
          ) : null}
        </>
      ) : null}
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
