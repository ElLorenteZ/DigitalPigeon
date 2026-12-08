// The multipart parts editor, as screen 07 draws it: PART / KIND / VALUE, a Text/File switch per part, a file box with
// "Choose file…", a remove × per part, "Add text part" / "Add file part" and the stored-copy notice.
import { CopyCheck, FileText, Paperclip, Plus, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Part } from '../../core/multipart';
import { errorText, sizeText } from '../text';
import { noFilePicked } from './form-state';

const emptyFile = (name: string): Part => ({
  kind: 'file',
  name,
  filename: '',
  contentType: '',
  bytes: new Uint8Array(),
});
const emptyText = (name: string): Part => ({ kind: 'field', name, value: '' });

// Text fields and files, in order. A file is read whole when it is picked, so the part holds its bytes and
// the request no longer depends on the file (multipart-with-file-copies, phase 5).
// Row ids live outside React state: a row keeps its id while it exists, so a file read that finishes after
// rows were added or removed still lands in its own row, and each file input stays with its part (code
// review, 1 and 7).
let nextPartRowId = 1;

export function PartsEditor({
  parts,
  replaced,
  onChange,
}: {
  parts: Part[];
  /** formIdentity: changes when the form is replaced (New, open saved, template, Edit), not when it is typed in. */
  replaced: number;
  onChange: (parts: Part[]) => void;
}) {
  const ids = useRef<number[]>([]);
  const picks = useRef(new Map<number, number>());
  // Parts replaced from outside get fresh rows: a different count (switching body type), or a replaced form with any
  // count (code review of request-editors, 4), so a read for the previous form finds no row.
  const shown = useRef(replaced);
  if (ids.current.length !== parts.length || shown.current !== replaced) {
    shown.current = replaced;
    ids.current = parts.map(() => nextPartRowId++);
    picks.current.clear();
  }
  // A read that finishes after the editor is gone (the body type changed) would apply the form as it was before;
  // it is dropped (code review of request-editors, 3). Set in the effect so StrictMode's remount sets it again.
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  // The latest parts and onChange, for a read that finishes after later renders: onChange carries the
  // latest form, so a read never reverts what was typed while it ran.
  const latest = useRef({ parts, onChange });
  latest.current = { parts, onChange };
  // Per row (`picks`, above), the pick a file read belongs to. A switch of kind or a new pick replaces it, so a read
  // that finishes after File → Text → File, or after a later pick, is dropped instead of landing in the fresh part
  // (plan, phase 5). Kept beside the row ids, not in the part, so Save and "Unsaved changes" never see it.
  const nextPick = (id: number) => {
    const token = (picks.current.get(id) ?? 0) + 1;
    picks.current.set(id, token);
    return token;
  };

  // Read failures by row id, shown beside the file box.
  const [readErrors, setReadErrors] = useState<Map<number, string>>(new Map());
  const setError = (id: number, message: string | undefined) =>
    setReadErrors((current) => {
      const next = new Map(current);
      if (message === undefined) next.delete(id);
      else next.set(id, message);
      return next;
    });

  const changeRow = (id: number, change: (part: Part) => Part) => {
    const index = ids.current.indexOf(id);
    if (index === -1) return; // removed while a file was read
    const { parts: current, onChange: apply } = latest.current;
    apply(current.map((part, i) => (i === index ? change(part) : part)));
  };

  const pick = async (id: number, file: File | undefined) => {
    if (!file) return;
    const token = nextPick(id);
    const current = () =>
      mounted.current &&
      ids.current.includes(id) &&
      picks.current.get(id) === token;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (!current()) return;
      setError(id, undefined);
      changeRow(id, (part) => ({
        kind: 'file',
        name: part.name,
        filename: file.name,
        contentType: file.type,
        bytes,
      }));
    } catch (error) {
      if (!current()) return;
      setError(id, `Could not read ${file.name}: ${errorText(error)}`);
      changeRow(id, (part) => emptyFile(part.name));
    }
  };

  // Switching discards the typed value or the picked file; the name stays (author, 2026-12-07). Pressing the kind the
  // part already has changes nothing, so a read still running lands (code review of request-editors, 1).
  const switchKind = (id: number, from: Part['kind'], kind: Part['kind']) => {
    if (from === kind) return;
    nextPick(id);
    setError(id, undefined);
    changeRow(id, (part) =>
      part.kind === kind
        ? part
        : kind === 'file'
          ? emptyFile(part.name)
          : emptyText(part.name),
    );
  };

  const add = (part: Part) => {
    ids.current = [...ids.current, nextPartRowId++];
    onChange([...parts, part]);
  };

  return (
    <fieldset className="parts-table">
      <legend className="sr-only">Parts</legend>
      {parts.length > 0 ? (
        <div className="parts-head" aria-hidden="true">
          <span>Part</span>
          <span>Kind</span>
          <span>Value</span>
        </div>
      ) : null}
      {parts.map((part, index) => {
        const n = index + 1;
        const id = ids.current[index] ?? -1;
        return (
          <div key={id} className="parts-row">
            <input
              className="kv-name"
              aria-label={`Part name ${n}`}
              value={part.name}
              onChange={(e) => {
                const name = e.target.value;
                changeRow(id, (p) => ({ ...p, name }));
              }}
            />
            {/* Pressed buttons, not radios: an arrow key on a radio would switch the kind and discard the value
                (as the body type picker, code review of workspace-shell, 4). */}
            <div
              role="group"
              aria-label={`Part kind ${n}`}
              className="segment part-kind"
            >
              {(
                [
                  ['field', 'Text'],
                  ['file', 'File'],
                ] as const
              ).map(([kind, text]) => (
                <button
                  key={kind}
                  type="button"
                  aria-pressed={part.kind === kind}
                  onClick={() => switchKind(id, part.kind, kind)}
                >
                  {text}
                </button>
              ))}
            </div>
            {part.kind === 'field' ? (
              <input
                className="part-value"
                aria-label={`Part value ${n}`}
                value={part.value}
                onChange={(e) => {
                  const value = e.target.value;
                  changeRow(id, (p) =>
                    p.kind === 'field' ? { ...p, value } : p,
                  );
                }}
              />
            ) : (
              <div className="part-file">
                <FileText aria-hidden="true" size={15} />
                <span className="file" data-testid={`part-file-${n}`}>
                  {noFilePicked(part) ? (
                    <span className="none">No file</span>
                  ) : (
                    <>
                      <span className="filename">{part.filename}</span>{' '}
                      <span className="size">
                        {sizeText(part.bytes.length)}
                      </span>
                    </>
                  )}
                </span>
                <label className="choose">
                  Choose file…
                  <input
                    // A part whose file changed from outside (Edit) gets a fresh input, not the last one picked.
                    key={`${part.filename}:${part.bytes.length}`}
                    type="file"
                    className="sr-only"
                    aria-label={`Part file ${n}`}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      // Not kept in the input: after a failed read the part is empty again, and picking the same
                      // file must still be a change (code review of request-editors, 5).
                      e.target.value = '';
                      void pick(id, file);
                    }}
                  />
                </label>
              </div>
            )}
            <button
              type="button"
              className="kv-remove"
              aria-label={`Remove part ${n}`}
              onClick={() => {
                ids.current = ids.current.filter((_, i) => i !== index);
                picks.current.delete(id);
                setError(id, undefined);
                onChange(parts.filter((_, i) => i !== index));
              }}
            >
              <X aria-hidden="true" size={14} />
            </button>
            {readErrors.has(id) ? (
              <span role="alert" className="part-error">
                {readErrors.get(id)}
              </span>
            ) : null}
          </div>
        );
      })}
      <div className="parts-add">
        <button
          type="button"
          className="kv-add"
          onClick={() => add(emptyText(''))}
        >
          <Plus aria-hidden="true" size={14} />
          Add text part
        </button>
        <button
          type="button"
          className="kv-add"
          onClick={() => add(emptyFile(''))}
        >
          <Paperclip aria-hidden="true" size={14} />
          Add file part
        </button>
      </div>
      <p className="kv-note copy">
        <CopyCheck aria-hidden="true" size={15} />A copy of each file is stored
        with the call when it is sent, so a replay sends the same bytes after
        the file is gone from disk.
      </p>
    </fieldset>
  );
}
