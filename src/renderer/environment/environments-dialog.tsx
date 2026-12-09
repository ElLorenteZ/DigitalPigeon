import { History, Info, ListFilter, Plus, Save, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type {
  EnvironmentView,
  SaveEnvironmentInput,
} from '../../shared/ipc-contract';
import { environmentColour } from './environment-colour';

type Draft = { name: string; baseUrl: string };

// What the footer names for each row with unsaved edits (screen 08: "Unsaved: staging's base address").
function unsavedText(saved: EnvironmentView, draft: Draft): string {
  const name = draft.name !== saved.name;
  const base = draft.baseUrl !== saved.baseUrl;
  const what =
    name && base ? 'name and base address' : name ? 'name' : 'base address';
  return `${saved.name}'s ${what}`;
}

// Screen 08: saved environments, editable in place, and a row to add one, in a modal dialog opened from the title
// bar's menu. Rows are listed by name; names may repeat.
export function EnvironmentsDialog({
  environments,
  environmentId,
  onSave,
  onDelete,
  onClose,
  error,
}: {
  /** Why the last save, add or delete was refused: shown in the dialog, above its backdrop (code review 1, 1). */
  error: string | null;
  environments: EnvironmentView[];
  /** The selected environment, marked "selected" in its row. */
  environmentId: string | null;
  /** Resolves true when saved; on false the reason is shown and the fields keep what was typed. */
  onSave: (input: SaveEnvironmentInput) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
  onClose: () => void;
}) {
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [newName, setNewName] = useState('');
  const [newBaseUrl, setNewBaseUrl] = useState('');
  const dialog = useRef<HTMLDivElement>(null);
  const draftOf = (e: EnvironmentView) => drafts[e.id] ?? e;
  const edited = (e: EnvironmentView) => {
    const draft = drafts[e.id];
    return (
      draft !== undefined &&
      (draft.name !== e.name || draft.baseUrl !== e.baseUrl)
    );
  };
  const setDraft = (id: string, draft: Draft) =>
    setDrafts((current) => ({ ...current, [id]: draft }));
  const dropDraft = (id: string) =>
    setDrafts(({ [id]: _dropped, ...rest }) => rest);
  const unsaved = environments
    .filter(edited)
    .map((e) => unsavedText(e, draftOf(e)));

  useEffect(() => {
    dialog.current?.focus();
  }, []);

  // Escape closes the dialog wherever focus is, also after a click on the backdrop (code review 1, 6).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="dialog-backdrop">
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="environments-title"
        tabIndex={-1}
        className="dialog environments-dialog"
        data-testid="environments"
        onKeyDown={(event) => {
          // Tab stays inside the modal dialog (code review 1, 5).
          if (event.key !== 'Tab') return;
          const focusable =
            dialog.current?.querySelectorAll<HTMLElement>('button, input');
          if (!focusable || focusable.length === 0) return;
          const first = focusable[0];
          const last = focusable[focusable.length - 1];
          // Focus on the dialog itself (on open, or after a click on its empty space) counts as before the first
          // control (code review 2, 1).
          const onDialog = document.activeElement === dialog.current;
          if (
            event.shiftKey &&
            (document.activeElement === first || onDialog)
          ) {
            event.preventDefault();
            last?.focus();
          } else if (!event.shiftKey && onDialog) {
            event.preventDefault();
            first?.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first?.focus();
          }
        }}
      >
        <div className="dialog-top">
          <div className="dialog-title">
            <h2 id="environments-title">Environments</h2>
            <button
              type="button"
              className="icon-button"
              aria-label="Close environments"
              onClick={onClose}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
          <p className="dialog-lead">
            An environment is a name and a base address. A URL starting with /
            is sent to the selected environment&apos;s base address. A full URL
            is sent as typed, and recorded under the environment whose base
            address it starts with.
          </p>
        </div>
        {error ? (
          <p
            data-testid="environments-error"
            role="alert"
            className="error dialog-error"
          >
            {error}
          </p>
        ) : null}
        <div className="environments-table">
          <div className="environments-head" aria-hidden="true">
            <span />
            <span>Name</span>
            <span>Base address</span>
            <span />
          </div>
          <ol>
            {environments.map((e, index) => {
              const n = index + 1;
              const draft = draftOf(e);
              const isSelected = e.id === environmentId;
              return (
                <li key={e.id} className="environment-row">
                  <span className="env-marker" aria-hidden="true">
                    <span
                      className={`env-dot ${isSelected ? environmentColour(e.name) : 'none'}`}
                    />
                  </span>
                  <input
                    aria-label={`Environment name ${n}`}
                    value={draft.name}
                    onChange={(ev) =>
                      setDraft(e.id, { ...draft, name: ev.target.value })
                    }
                  />
                  <input
                    aria-label={`Environment base address ${n}`}
                    className="mono"
                    value={draft.baseUrl}
                    onChange={(ev) =>
                      setDraft(e.id, { ...draft, baseUrl: ev.target.value })
                    }
                  />
                  <span className="environment-actions">
                    {edited(e) ? (
                      <button
                        type="button"
                        className="secondary save"
                        aria-label={`Save environment ${n}`}
                        onClick={async () => {
                          if (await onSave({ id: e.id, ...draft })) {
                            // Only the draft that was saved; one typed during the save stays.
                            setDrafts(({ [e.id]: current, ...rest }) =>
                              current === draft || current === undefined
                                ? rest
                                : { ...rest, [e.id]: current },
                            );
                          }
                        }}
                      >
                        <Save size={14} aria-hidden="true" />
                        Save
                      </button>
                    ) : isSelected ? (
                      <span className="selected-tag">selected</span>
                    ) : null}
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`Delete environment ${n}`}
                      onClick={async () => {
                        if (await onDelete(e.id)) dropDraft(e.id);
                      }}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </span>
                </li>
              );
            })}
          </ol>
          <div className="environment-row new">
            <span className="env-marker" aria-hidden="true">
              <Plus size={14} />
            </span>
            <input
              aria-label="New environment name"
              placeholder="Name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
            <input
              aria-label="New environment base address"
              className="mono"
              placeholder="https://… or http://localhost:8080"
              value={newBaseUrl}
              onChange={(e) => setNewBaseUrl(e.target.value)}
            />
            <span className="environment-actions">
              <button
                type="button"
                className="secondary"
                aria-label="Add environment"
                onClick={async () => {
                  const saved = { name: newName, baseUrl: newBaseUrl };
                  // Cleared only if unchanged since: typing during the save is kept (async state, slice 4 CR1/CR2).
                  if (await onSave(saved)) {
                    setNewName((current) =>
                      current === saved.name ? '' : current,
                    );
                    setNewBaseUrl((current) =>
                      current === saved.baseUrl ? '' : current,
                    );
                  }
                }}
              >
                <Plus size={14} aria-hidden="true" />
                Add
              </button>
            </span>
          </div>
        </div>
        <div className="dialog-notes">
          <p>
            <History size={14} aria-hidden="true" />
            Calls keep the environment they were sent with. Editing or deleting
            an environment never changes a recorded call.
          </p>
          <p>
            <ListFilter size={14} aria-hidden="true" />
            History, the responses strip and search show the selected
            environment. Choose “All environments” in the title bar to see every
            call.
          </p>
        </div>
        <div className="dialog-footer">
          {unsaved.length > 0 ? (
            <p data-testid="environments-unsaved">
              <Info size={14} aria-hidden="true" />
              Unsaved: {unsaved.join(', ')}
            </p>
          ) : (
            <span />
          )}
          <button type="button" className="secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
