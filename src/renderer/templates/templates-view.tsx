import {
  Braces,
  ChevronDown,
  FileCode,
  FileX,
  Folder,
  RefreshCw,
  Search,
  Upload,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { StateNotice } from '../state-notice';
import {
  type ParsedSpec,
  groupOperations,
  parseOpenApi,
} from '../../core/openapi';
import { type ParsedWsdl, groupPorts, parseWsdl } from '../../core/wsdl';
import type { TemplateSource } from '../../shared/ipc-contract';
import { pigeon } from '../api';
import { MethodBadge } from '../history/history-list';
import { errorText } from '../text';

// Slice 10: the Templates tab: source → directory → template, as screen 05's tree.
export function TemplatesTree({
  sources,
  error,
  outcome,
  onImport,
  onOpen,
}: {
  sources: TemplateSource[];
  error: string | null;
  outcome: string | null;
  onImport: () => void;
  onOpen: (id: string) => void;
}) {
  const total = sources.reduce((n, s) => n + s.templates.length, 0);
  // Screen 05's filter: narrows the tree to templates whose path, name, directory or source holds the text; sources
  // and directories with none are hidden while it is set, and counts follow the rows shown (templates-tree, code
  // review 1).
  const [filter, setFilter] = useState('');
  const query = filter.trim().toLowerCase();
  const filtering = query !== '';
  const matches = (
    source: TemplateSource,
    t: TemplateSource['templates'][number],
  ) =>
    !filtering ||
    [t.path, t.name, t.directory, source.name].some((text) =>
      text.toLowerCase().includes(query),
    );
  const shown = sources.filter((s) => s.templates.some((t) => matches(s, t)));
  // A finished import clears the filter, so its new templates are on screen (code review 1, 2).
  useEffect(() => {
    if (outcome) setFilter('');
  }, [outcome]);
  return (
    <section className="templates" data-testid="templates-tree">
      <div className="title-row">
        <h2>Templates</h2>
        <span className="count">
          {total} in {sources.length}{' '}
          {sources.length === 1 ? 'source' : 'sources'}
        </span>
      </div>
      <div className="search-box">
        <Search size={14} aria-hidden="true" />
        <input
          type="search"
          aria-label="Filter templates"
          placeholder="Filter templates…"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
      </div>
      <div className="templates-actions">
        <button type="button" className="secondary" onClick={onImport}>
          <Upload size={14} aria-hidden="true" />
          Import OpenAPI / WSDL
        </button>
      </div>
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      {outcome ? (
        <p className="muted import-outcome" data-testid="import-outcome">
          {outcome}
        </p>
      ) : null}
      {sources.length === 0 ? (
        <p className="empty">
          No templates yet. Import an OpenAPI JSON or WSDL file to make one per
          operation.
        </p>
      ) : null}
      {query !== '' && shown.length === 0 && sources.length > 0 ? (
        <p className="empty" data-testid="templates-no-match">
          No templates match “{filter.trim()}”
        </p>
      ) : null}
      <ul className="tree">
        {shown.map((source) => {
          const directories = new Map<string, typeof source.templates>();
          const listed = source.templates.filter((t) => matches(source, t));
          for (const t of listed) {
            const group = directories.get(t.directory);
            if (group) group.push(t);
            else directories.set(t.directory, [t]);
          }
          return (
            // Keyed by whether a filter is set, so every section opens when one is (a folded section would hide its
            // matches; code review 1, 1).
            <li key={`${source.id}:${filtering}`}>
              <details open>
                <summary>
                  <ChevronDown size={12} className="chev" aria-hidden="true" />
                  {source.kind === 'wsdl' ? (
                    <FileCode
                      size={14}
                      className="source-icon"
                      aria-hidden="true"
                    />
                  ) : (
                    <Braces
                      size={14}
                      className="source-icon"
                      aria-hidden="true"
                    />
                  )}
                  <span className="source-name">{source.name}</span>
                  <span className="count">{listed.length}</span>
                </summary>
                <ul>
                  {[...directories].map(([directory, templates]) => (
                    <li key={`${directory}:${filtering}`}>
                      <details open>
                        <summary>
                          <ChevronDown
                            size={12}
                            className="chev"
                            aria-hidden="true"
                          />
                          <Folder
                            size={14}
                            className="dir-icon"
                            aria-hidden="true"
                          />
                          <span className="dir-name">{directory}</span>
                          <span className="count">{templates.length}</span>
                        </summary>
                        <ul>
                          {templates.map((t) => (
                            <li key={t.id}>
                              <button
                                type="button"
                                className="template-row"
                                aria-label={`${t.badge} ${t.path} — ${t.name}`}
                                onClick={() => onOpen(t.id)}
                              >
                                <MethodBadge method={t.badge} />
                                <span className="path">{t.path}</span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      </details>
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// Screen 05: choose a spec, preview its directories, and generate one template per operation.
export function ImportDialog({
  existingNames,
  onCancel,
  onImported,
  onRefresh,
}: {
  /** Sources already imported: the same title re-imports in place (slice 11). */
  existingNames: string[];
  onCancel: () => void;
  onImported: (outcome: string) => Promise<void>;
  onRefresh: () => Promise<void>;
}) {
  // Slice 12: the dialog reads OpenAPI JSON or WSDL.
  const [kind, setKind] = useState<'openapi' | 'wsdl'>('openapi');
  const [file, setFile] = useState<{
    name: string;
    text: string;
    spec: ParsedSpec | null;
    wsdl: ParsedWsdl | null;
    error: string | null;
  } | null>(null);
  const [grouping, setGrouping] = useState<'tag' | 'path'>('tag');
  const [useEnvironment, setUseEnvironment] = useState(true);
  const [busy, setBusy] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const groups: Map<string, { method: string }[]> | null = file?.spec
    ? groupOperations(file.spec.operations, grouping)
    : file?.wsdl
      ? wsdlGroups(file.wsdl)
      : null;
  const count = groups
    ? [...groups.values()].reduce((n, ops) => n + ops.length, 0)
    : 0;
  const parsedTitle = file?.spec?.titled
    ? file.spec.title
    : file?.wsdl?.titled
      ? file.wsdl.title
      : null;
  const reimport =
    parsedTitle !== null && existingNames.includes(`${kind}:${parsedTitle}`);

  // The latest file picked wins, whichever read finishes last (code review of openapi-import, 6).
  const latestPick = useRef(0);
  const choose = async (picked: File | undefined) => {
    if (!picked) return;
    const thisPick = ++latestPick.current;
    setImportError(null);
    const text = await picked.text().catch(() => null);
    if (thisPick !== latestPick.current) return;
    if (text === null) {
      setFile({
        name: picked.name,
        text: '',
        spec: null,
        wsdl: null,
        error: 'The file could not be read',
      });
      return;
    }
    try {
      setFile(
        kind === 'wsdl'
          ? {
              name: picked.name,
              text,
              spec: null,
              wsdl: parseWsdl(text),
              error: null,
            }
          : {
              name: picked.name,
              text,
              spec: parseOpenApi(text),
              wsdl: null,
              error: null,
            },
      );
    } catch (error) {
      setFile({
        name: picked.name,
        text,
        spec: null,
        wsdl: null,
        error: errorText(error),
      });
    }
  };

  const generate = async () => {
    if ((!file?.spec && !file?.wsdl) || busy) return;
    setBusy(true);
    const mode = reimport ? ('reimport' as const) : ('new' as const);
    const done = await (
      file.wsdl
        ? pigeon.importWsdl({ text: file.text, filename: file.name, mode })
        : pigeon.importOpenApi({
            text: file.text,
            filename: file.name,
            grouping,
            useEnvironment,
            mode,
          })
    ).catch((error: unknown) => ({
      ok: false as const,
      message: errorText(error),
    }));
    setBusy(false);
    if (!done.ok) {
      setImportError(done.message);
      // The list was stale: another source has this title. Refresh it, so the dialog offers the re-import.
      if (/already imported/.test(done.message)) await onRefresh();
      return;
    }
    await onImported(
      done.reimported
        ? `${done.added} added · ${done.updated} updated · ${done.removed} removed`
        : `${done.added} ${done.added === 1 ? 'template' : 'templates'} added`,
    );
  };

  return (
    <div className="dialog-backdrop">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Import templates"
        className="dialog"
      >
        <h2>Import templates</h2>
        <p className="muted">
          One template per operation, filed into directories. A template is
          never sent by itself — every send of it is kept in History.
        </p>
        <p className="label">Source</p>
        <div className="segment" role="group" aria-label="Source">
          {(
            [
              ['openapi', 'OpenAPI JSON'],
              ['wsdl', 'WSDL'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={kind === value}
              onClick={() => {
                if (kind === value) return;
                // A read still in flight belongs to the other kind (code review of wsdl-import, 6).
                latestPick.current += 1;
                setKind(value);
                setFile(null);
                setImportError(null);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="label">File</p>
        {/* Screen 03, "Spec could not be read": the parser's reason, and that nothing was imported (system-states). */}
        {file?.error ? (
          <StateNotice
            tone="err"
            icon={FileX}
            lead={
              file.error === 'The file could not be read'
                ? 'The file could not be read — nothing was imported'
                : `Not a valid ${kind === 'wsdl' ? 'WSDL' : 'OpenAPI file'} — nothing was imported`
            }
            role="alert"
          >
            {file.error} Fix the file and import again.
          </StateNotice>
        ) : null}
        <div className={`file-box${file?.spec || file?.wsdl ? ' chosen' : ''}`}>
          <div className="file-info">
            <span className="mono">{file?.name ?? 'No file chosen'}</span>
            {file?.spec ? (
              <span className="muted">
                OpenAPI {file.spec.openapi} · {file.spec.title}
                {file.spec.version ? ` v${file.spec.version}` : ''} · {count}{' '}
                operations
                {file.spec.servers[0]
                  ? ` · servers: ${file.spec.servers[0]}`
                  : ''}
              </span>
            ) : null}
            {file?.wsdl ? (
              <span className="muted">
                WSDL · {file.wsdl.title} · {file.wsdl.ports.length} ports ·{' '}
                {count} operations
              </span>
            ) : null}
          </div>
          <label className="file-button">
            Choose file…
            <input
              type="file"
              aria-label="Spec file"
              accept={
                kind === 'wsdl'
                  ? '.wsdl,.xml,text/xml,application/xml'
                  : '.json,application/json'
              }
              onChange={(e) => void choose(e.target.files?.[0])}
            />
          </label>
        </div>
        {kind === 'openapi' ? (
          <>
            <p className="label">Group into directories by</p>
            <div
              className="segment"
              role="group"
              aria-label="Group into directories by"
            >
              <button
                type="button"
                aria-pressed={grouping === 'tag'}
                onClick={() => setGrouping('tag')}
              >
                Tag
              </button>
              <button
                type="button"
                aria-pressed={grouping === 'path'}
                onClick={() => setGrouping('path')}
              >
                Path segment
              </button>
            </div>
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={useEnvironment}
                onChange={(e) => setUseEnvironment(e.target.checked)}
              />
              Use the active environment's baseUrl instead of the spec's server
              URL
            </label>
          </>
        ) : (
          <p className="muted">
            Filed by port. Each template is a POST to its port's address, with
            the SOAP headers and an envelope.
          </p>
        )}
        {groups ? (
          <>
            <p className="label">
              Preview — {count} templates in {groups.size} directories
            </p>
            <div className="import-preview" data-testid="import-preview">
              {[...groups].map(([directory, ops]) => (
                <div key={directory} className="preview-dir">
                  <span className="mono">
                    {directory}/ <span className="count">{ops.length}</span>
                  </span>
                  <span className="badges">
                    {ops.map((op, i) => (
                      <MethodBadge key={i} method={op.method} />
                    ))}
                  </span>
                </div>
              ))}
            </div>
          </>
        ) : null}
        {reimport ? (
          <p className="reimport-note">
            Re-imports “{parsedTitle}”: its templates are updated in place, new
            operations are added and gone ones removed. History is not touched.
          </p>
        ) : null}
        {importError ? (
          <StateNotice
            tone="err"
            icon={FileX}
            lead="Import failed — nothing was imported"
            role="alert"
          >
            {importError}
          </StateNotice>
        ) : null}
        <div className="dialog-footer">
          <span className="muted">
            <RefreshCw size={14} aria-hidden="true" />
            Re-importing updates templates in place; History is never touched.
          </span>
          <span className="spacer" />
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            className="primary"
            disabled={(!file?.spec && !file?.wsdl) || count === 0 || busy}
            onClick={() => void generate()}
          >
            {reimport ? 'Update' : 'Generate'} {count} templates
          </button>
        </div>
      </div>
    </div>
  );
}

// WSDL operations by port, by the store's rule (groupPorts in src/core/wsdl.ts).
function wsdlGroups(wsdl: ParsedWsdl): Map<string, { method: string }[]> {
  return new Map(
    [...groupPorts(wsdl)].map(([directory, port]) => [
      directory,
      port.operations.map(() => ({ method: 'SOAP' })),
    ]),
  );
}
