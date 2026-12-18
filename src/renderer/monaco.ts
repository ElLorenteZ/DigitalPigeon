// Monaco, set up once for the renderer: the JSON, XML and HTML languages, bundled workers, the design's theme, and the
// hook every body editor is created with. Moved from app.tsx (body-code-editor, phase 3).
// Before the editor API: the JSON language loads this module lazily, and the editor contributions it imports register
// their services as they load. Loaded after the first editor exists, five of them throw "depends on UNKNOWN service";
// loaded here, they register in time (plan.md, A10).
import 'monaco-editor/internal/common/workers.js';
import * as monaco from 'monaco-editor/editor/editor.api.js';
import EditorWorker from 'monaco-editor/editor/editor.worker.js?worker';
import JsonWorker from 'monaco-editor/language/json/json.worker.js?worker';
// Only the JSON, XML and HTML languages. HTML is the Monarch grammar: highlighting only, no worker (html-response-preview
// spike B); <script> and <style> content draws as plain text.
import { jsonDefaults } from 'monaco-editor/language/json/monaco.contribution.js';
import 'monaco-editor/languages/definitions/xml/register.js';
import 'monaco-editor/languages/definitions/html/register.js';
import { type RefObject, useEffect, useRef } from 'react';

export { monaco };

// Monaco's workers load as bundled files from the server's own origin, which script-src 'self' admits.
// With no getWorker, the editor worker falls back to a blob: URL, which the CSP blocks (plan.md, A2). Once
// getWorker exists Monaco uses it for every label, so the JSON worker is created here too.
self.MonacoEnvironment = {
  getWorker: (_workerId, label) =>
    label === 'json' ? new JsonWorker() : new EditorWorker(),
};

// JSON keeps its highlighting and nothing else. A body read a page at a time is an unfinished document until its
// last page, so diagnostics would mark valid JSON as invalid, and every worker feature would re-parse the whole
// model after each page (code review, finding 4). The editable request body gets the same: no validation, completion
// or formatting while typing (body-code-editor plan.md, Out of scope: `jsonDefaults` stays global).
jsonDefaults.setDiagnosticsOptions({ validate: false });
jsonDefaults.setModeConfiguration({
  tokens: true,
  documentFormattingEdits: false,
  documentRangeFormattingEdits: false,
  completionItems: false,
  hovers: false,
  documentSymbols: false,
  colors: false,
  foldingRanges: false,
  diagnostics: false,
  selectionRanges: false,
});

// Monaco for bodies, read-only unless asked (the request body is editable): links off, so nothing in a body opens a page; lines wrap, because Monaco stops drawing a
// long line at "Show more" and a minified body is one line (spike-monaco.md). The editor scrolls inside a
// fixed-height area, so a long body does not push History down the page. `onCreate` runs for each editor
// created, including StrictMode's second mount, so a caller can give it a model. The options are read once, when
// the editor is created; a later change to `readOnly` or `ariaLabel` is ignored (no caller changes them).
export function useBodyEditor(
  host: RefObject<HTMLDivElement | null>,
  onCreate: (editor: monaco.editor.IStandaloneCodeEditor) => void = () => {},
  {
    readOnly = true,
    ariaLabel,
  }: { readOnly?: boolean; ariaLabel?: string } = {},
) {
  const editor = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const created = useRef(onCreate);
  created.current = onCreate;
  useEffect(() => {
    const instance = monaco.editor.create(host.current as HTMLDivElement, {
      theme: definePigeonTheme(),
      fontFamily:
        "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
      fontSize: 12,
      model: null,
      readOnly,
      ...(ariaLabel === undefined ? {} : { ariaLabel }),
      links: false,
      wordWrap: 'on',
      automaticLayout: true,
      minimap: { enabled: false },
      scrollBeyondLastLine: false,
    });
    editor.current = instance;
    created.current(instance);
    return () => {
      instance.getModel()?.dispose();
      instance.dispose();
      editor.current = null;
    };
  }, [host]);
  return editor;
}

// Replaces the editor's model, disposing the old one.
export function setModel(
  editor: monaco.editor.IStandaloneCodeEditor,
  text: string,
  language: string,
) {
  const previous = editor.getModel();
  editor.setModel(monaco.editor.createModel(text, language));
  previous?.dispose();
}

// The editor in the design's colours (slice 6): surface background, muted gutter, accent-tinted strings.
let pigeonThemeDefined = false;
export function definePigeonTheme(): string {
  if (!pigeonThemeDefined) {
    monaco.editor.defineTheme('pigeon', {
      base: 'vs-dark',
      inherit: true,
      rules: [
        { token: 'string', foreground: 'E3C27A' },
        { token: 'string.key.json', foreground: '60A5FA' },
        { token: 'string.value.json', foreground: '3DD6B5' },
        { token: 'number', foreground: 'E7E9EC' },
        { token: 'keyword', foreground: 'A78BFA' },
        { token: 'tag', foreground: '60A5FA' },
        { token: 'attribute.name', foreground: 'A78BFA' },
      ],
      colors: {
        'editor.background': '#13161B',
        'editor.foreground': '#E7E9EC',
        'editorLineNumber.foreground': '#5B626D',
        'editorLineNumber.activeForeground': '#8B929D',
        'editor.lineHighlightBackground': '#1A1E25',
        'editor.selectionBackground': '#3DD6B533',
        'editorWidget.background': '#1A1E25',
      },
    });
    pigeonThemeDefined = true;
  }
  return 'pigeon';
}
