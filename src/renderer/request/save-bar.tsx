// The save bar (screens 06 and 10, "Saved Request Bar"): the folder, "/", the name, what is unsaved, then New, Save as
// new and Save (context/changes/request-header-bar/plan.md, phase 2). The bookmark is bright while the form edits a
// saved request; which one is in the name field, and in hidden text that specs read.
import {
  Bookmark,
  CopyPlus,
  FilePlus,
  Folder,
  Inbox,
  Save,
  Undo2,
  Unlink,
} from 'lucide-react';
import type { SavedRequestFolder } from '../../shared/ipc-contract';
import type { Part } from './form-state';

export function SaveBar({
  name,
  link,
  folders,
  folderId,
  onFolder,
  unsaved,
  unlinkedCopy,
  saving,
  error,
  onName,
  onSave,
  onSaveAsNew,
  onNew,
  onDiscard,
}: {
  name: string;
  link: { id: string; name: string } | null;
  folders: SavedRequestFolder[];
  /** null: "No folder". */
  folderId: string | null;
  onFolder: (folderId: string | null) => void;
  /** What differs from the saved request, in the order the bar names it; empty when nothing does. */
  unsaved: readonly Part[];
  /** The form is an Edit copy of a call: screen 10 marks it as not linked to a saved request. */
  unlinkedCopy: boolean;
  saving: boolean;
  error: string | null;
  onName: (name: string) => void;
  onSave: () => void;
  onSaveAsNew: () => void;
  onNew: () => void;
  /** Drops the unsaved edits and their draft: the form shows the stored request (saved-request-drafts). */
  onDiscard: () => void;
}) {
  const FolderIcon = folderId === null ? Inbox : Folder;
  return (
    <div className="saved-bar-wrap">
      <div className="saved-bar">
        <Bookmark
          aria-hidden="true"
          size={15}
          className={link ? 'saved-mark linked' : 'saved-mark'}
        />
        <span className="folder-select">
          <FolderIcon aria-hidden="true" size={13} />
          <select
            aria-label="Folder"
            value={folderId ?? ''}
            onChange={(e) =>
              onFolder(e.target.value === '' ? null : e.target.value)
            }
          >
            <option value="">No folder</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </span>
        <span className="saved-sep" aria-hidden="true">
          /
        </span>
        <input
          aria-label="Saved request name"
          className="saved-name"
          placeholder="Name this request to save it"
          value={name}
          onChange={(e) => onName(e.target.value)}
        />
        {link ? (
          <span data-testid="saved-request-link" className="sr-only">
            Editing saved request: {link.name}
          </span>
        ) : null}
        {unlinkedCopy ? (
          <span
            className="unlinked"
            data-testid="unlinked-copy"
            title="not linked to a saved request"
          >
            <Unlink aria-hidden="true" size={11} />
            <span className="chip-text">not linked to a saved request</span>
          </span>
        ) : null}
        {unsaved.length > 0 ? (
          <span
            className="unsaved"
            data-testid="unsaved-changes"
            title={`Unsaved changes · ${unsaved.join(', ')}`}
          >
            <span className="dot" aria-hidden="true" />
            <span className="chip-text">
              Unsaved changes · {unsaved.join(', ')}
            </span>
          </span>
        ) : null}
        {link && unsaved.length > 0 ? (
          // Icon only: the bar keeps Save in view in a narrow window (request-header.spec.ts).
          <button
            type="button"
            className="quiet icon-button"
            aria-label="Discard changes"
            title="Discard changes"
            onClick={onDiscard}
            disabled={saving}
          >
            <Undo2 aria-hidden="true" size={13} />
          </button>
        ) : null}
        <span className="saved-spacer" />
        <button type="button" className="quiet icon-button" onClick={onNew}>
          <FilePlus aria-hidden="true" size={13} />
          New
        </button>
        <button
          type="button"
          className="quiet icon-button"
          onClick={onSaveAsNew}
          disabled={!link || saving}
        >
          <CopyPlus aria-hidden="true" size={13} />
          Save as new
        </button>
        <button
          type="button"
          className={
            unsaved.length > 0
              ? 'icon-button save has-changes'
              : 'icon-button save'
          }
          onClick={onSave}
          disabled={saving}
        >
          <Save aria-hidden="true" size={14} />
          Save
        </button>
      </div>
      {error ? (
        <span data-testid="saved-requests-error" role="alert" className="error">
          {error}
        </span>
      ) : null}
    </div>
  );
}
