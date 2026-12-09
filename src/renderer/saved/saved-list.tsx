import {
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  FolderPlus,
  Inbox,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type {
  SavedRequestFolder,
  SavedRequestListing,
} from '../../shared/ipc-contract';
import { MethodBadge, pathOf } from '../history/history-list';

// Screen 06 (saved-sidebar): saved requests in folder sections. A section folds under its chevron; the filter field
// narrows the list by name or address; a folder is renamed or deleted from its head, and a delete is confirmed in
// place (screen 11). Folders are one level deep (ADR 0004).
export function SavedRequestList({
  savedRequests,
  folders,
  folderError,
  onClearFolderError,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onOpen,
  onDelete,
}: {
  savedRequests: SavedRequestListing[];
  folders: SavedRequestFolder[];
  folderError: string | null;
  /** A folder error belongs to the action that failed; Cancel or a new action clears it (code review CR10). */
  onClearFolderError: () => void;
  /** Resolves true when created; on false the reason shows and the name stays typed. */
  onCreateFolder: (name: string) => Promise<boolean>;
  /** Resolves true when renamed; on false the reason shows and the field stays open. */
  onRenameFolder: (id: string, name: string) => Promise<boolean>;
  onDeleteFolder: (id: string) => Promise<void>;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const [newFolder, setNewFolder] = useState('');
  // One create at a time, so a quick second Enter cannot send the same name twice (code review CR3; the store's unique
  // index is the guard, this keeps the user from meeting it).
  const [creating, setCreating] = useState(false);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(
    null,
  );
  // One rename at a time, as for create: a quick second Enter does not send the rename twice (third code review, S8).
  const [renameBusy, setRenameBusy] = useState(false);
  // The folder whose Delete was pressed: nothing is deleted until the confirmation's own button (no window.confirm).
  const [confirming, setConfirming] = useState<string | null>(null);
  // Folded sections, by folder id ('' for No folder). Not kept across reloads.
  const [folded, setFolded] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState('');
  const query = filter.trim().toLowerCase();
  // The filter matches what a row shows: its name and its path (code review 1, 4).
  const matches = (s: SavedRequestListing) =>
    query === '' ||
    s.name.toLowerCase().includes(query) ||
    pathOf(s.url).toLowerCase().includes(query);
  // `total` is every saved request in the section, whatever the filter shows: the head's count and the delete
  // confirmation name what the folder holds (code review 1, 1 and 2).
  const groups: {
    key: string;
    name: string;
    items: SavedRequestListing[];
    total: number;
  }[] = [
    ...folders.map((f) => {
      const all = savedRequests.filter((s) => s.folderId === f.id);
      return {
        key: f.id,
        name: f.name,
        items: all.filter(matches),
        total: all.length,
      };
    }),
    (() => {
      const all = savedRequests.filter((s) => s.folderId === null);
      return {
        key: '',
        name: 'No folder',
        items: all.filter(matches),
        total: all.length,
      };
    })(),
  ];
  const noMatch =
    query !== '' &&
    savedRequests.length > 0 &&
    groups.every((g) => g.items.length === 0);
  const toggleFold = (key: string) =>
    setFolded((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const nothingSaved = savedRequests.length === 0 && folders.length === 0;

  return (
    <section className="saved">
      <div className="title-row">
        <h2>Saved</h2>
        <span className="count" data-testid="saved-count">
          {savedRequests.length} in {folders.length}{' '}
          {folders.length === 1 ? 'folder' : 'folders'}
        </span>
      </div>
      <div className="search-box">
        <Search size={14} aria-hidden="true" />
        <input
          type="search"
          aria-label="Filter saved requests"
          placeholder="Filter saved requests…"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
      </div>
      <form
        className="new-folder"
        onSubmit={(e) => {
          e.preventDefault();
          if (creating) return;
          setCreating(true);
          void onCreateFolder(newFolder)
            .then((ok) => {
              if (ok) setNewFolder('');
            })
            .finally(() => setCreating(false));
        }}
      >
        <span className="new-folder-field">
          <FolderPlus size={14} aria-hidden="true" />
          <input
            aria-label="New folder name"
            placeholder="New folder name"
            value={newFolder}
            onChange={(e) => {
              onClearFolderError();
              setNewFolder(e.target.value);
            }}
          />
        </span>
        <button
          type="submit"
          className="secondary"
          aria-label="Add folder"
          disabled={creating}
        >
          <Plus size={14} aria-hidden="true" />
          Folder
        </button>
      </form>
      {folderError ? (
        <p role="alert" className="error" data-testid="folder-error">
          {folderError}
          {/already exists/.test(folderError) ? (
            // Screen 11, "Rename refused": why the name is taken (system-states).
            <span className="explain">
              {' '}
              Names ignore case: Orders and orders are the same folder. Nothing
              was changed.
            </span>
          ) : null}
        </p>
      ) : null}
      {nothingSaved ? (
        <div className="saved-empty" data-testid="saved-empty">
          <p className="lead">Nothing saved yet</p>
          <p>
            Build a request, name it and press Save. Calls are kept in History
            either way.
          </p>
        </div>
      ) : null}
      {noMatch ? (
        <p className="saved-empty" data-testid="saved-no-match">
          No saved requests match “{filter.trim()}”
        </p>
      ) : null}
      <div data-testid="saved-requests">
        {groups.map((g) => {
          // "No folder" is shown only when something is in it, or when there are no folders at all.
          if (g.key === '' && g.total === 0 && folders.length > 0) {
            return null;
          }
          if (g.key === '' && nothingSaved) return null;
          const isFolded = folded.has(g.key);
          const open = !isFolded;
          const FolderIcon = g.key === '' ? Inbox : open ? FolderOpen : Folder;
          return (
            <section
              key={g.key || 'none'}
              className="saved-folder"
              aria-label={g.name}
              data-testid="saved-folder"
            >
              {renaming?.id === g.key && g.key !== '' ? (
                <form
                  className="folder-head renaming"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (renameBusy) return;
                    setRenameBusy(true);
                    void onRenameFolder(g.key, renaming.name)
                      .then((ok) => {
                        if (ok) setRenaming(null);
                      })
                      .finally(() => setRenameBusy(false));
                  }}
                >
                  <FolderOpen size={14} aria-hidden="true" />
                  <input
                    aria-label={`Folder name for ${g.name}`}
                    value={renaming.name}
                    onChange={(e) => {
                      // As in the new-folder field, typing clears a stale message (fifth code review, U6).
                      onClearFolderError();
                      setRenaming({ id: g.key, name: e.target.value });
                    }}
                  />
                  <button
                    type="submit"
                    className="secondary"
                    disabled={renameBusy}
                  >
                    Save name
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label="Cancel"
                    onClick={() => {
                      onClearFolderError();
                      setRenaming(null);
                    }}
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                </form>
              ) : (
                <div className="folder-head">
                  <button
                    type="button"
                    className="folder-toggle"
                    aria-expanded={open}
                    aria-label={`${g.name}, ${g.total} saved`}
                    onClick={() => toggleFold(g.key)}
                  >
                    {open ? (
                      <ChevronDown size={14} aria-hidden="true" />
                    ) : (
                      <ChevronRight size={14} aria-hidden="true" />
                    )}
                    <FolderIcon size={14} aria-hidden="true" />
                    <span className="folder-name">{g.name}</span>
                    <span className="folder-count" aria-hidden="true">
                      {g.total}
                    </span>
                  </button>
                  {g.key === '' ? null : (
                    <span className="folder-actions">
                      <button
                        type="button"
                        className="icon-button"
                        aria-label="Rename"
                        title={`Rename ${g.name}`}
                        onClick={() => {
                          onClearFolderError();
                          setConfirming(null);
                          setRenaming({ id: g.key, name: g.name });
                        }}
                      >
                        <Pencil size={13} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="icon-button"
                        aria-label="Delete folder"
                        title={`Delete ${g.name}`}
                        onClick={() => {
                          onClearFolderError();
                          setRenaming(null);
                          setConfirming(g.key);
                        }}
                      >
                        <Trash2 size={13} aria-hidden="true" />
                      </button>
                    </span>
                  )}
                </div>
              )}
              {confirming === g.key ? (
                <div
                  role="group"
                  aria-label="Confirm delete"
                  className="folder-confirm"
                  data-testid="folder-confirm"
                >
                  <p className="lead">
                    {g.total === 0
                      ? `Delete folder ${g.name}?`
                      : `Delete folder ${g.name} and its ${g.total} saved request${
                          g.total === 1 ? '' : 's'
                        }?`}
                  </p>
                  <p>Their calls stay in History. This cannot be undone.</p>
                  <span className="confirm-actions">
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => {
                        onClearFolderError();
                        setConfirming(null);
                      }}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="danger"
                      onClick={() => {
                        setConfirming(null);
                        void onDeleteFolder(g.key);
                      }}
                    >
                      Delete
                    </button>
                  </span>
                </div>
              ) : null}
              {open ? (
                <ol className="saved-list">
                  {g.items.map((s) => (
                    <li key={s.id} className="saved-row">
                      <button
                        type="button"
                        className="saved-open"
                        aria-label={`${s.name} — ${s.method} ${s.url}`}
                        onClick={() => onOpen(s.id)}
                      >
                        <MethodBadge method={s.method} />
                        <span className="row-info">
                          <span className="name">{s.name}</span>
                          <span className="path">{pathOf(s.url)}</span>
                        </span>
                      </button>
                      <button
                        type="button"
                        className="row-delete"
                        aria-label="Delete"
                        title={`Delete ${s.name}`}
                        onClick={() => onDelete(s.id)}
                      >
                        <Trash2 size={13} aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ol>
              ) : null}
            </section>
          );
        })}
      </div>
    </section>
  );
}
