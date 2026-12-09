import type { ReactNode } from 'react';
import { authOf } from '../../core/headers';
import type {
  FacetOption,
  SavedRequestFolder,
  SavedRequestListing,
  SearchQuery,
  SearchResult,
  SendInput,
} from '../../shared/ipc-contract';
import { Info } from 'lucide-react';
import {
  MethodBadge,
  dayLabel,
  hostOf,
  pathOf,
  startOfDay,
} from '../history/history-list';
import {
  type ReadableCall,
  authKey,
  codeText,
  durationText,
  outcomeClass,
} from '../response/call-text';

type Method = SendInput['method'];

// Slice 9: the History search's filters. `""` in a list means "none".
export interface Filters {
  methods: string[];
  environmentIds: string[];
  auths: string[];
  savedRequestIds: string[];
  /** Folders of saved requests (ADR 0004); '' is "No folder". */
  folderIds: string[];
  /** yyyy-mm-dd from the date inputs, or ''. */
  from: string;
  to: string;
}

export const NO_FILTERS: Filters = {
  methods: [],
  environmentIds: [],
  auths: [],
  savedRequestIds: [],
  folderIds: [],
  from: '',
  to: '',
};

export const hasFilters = (f: Filters) =>
  f.methods.length > 0 ||
  f.environmentIds.length > 0 ||
  f.auths.length > 0 ||
  f.savedRequestIds.length > 0 ||
  f.folderIds.length > 0 ||
  f.from !== '' ||
  f.to !== '';

export function queryOf(
  text: string,
  f: Filters,
  statuses: string[] = [],
): SearchQuery {
  return {
    ...(text.trim() === '' ? {} : { text: text.trim() }),
    ...(f.methods.length ? { methods: f.methods as Method[] } : {}),
    ...(f.environmentIds.length ? { environmentIds: f.environmentIds } : {}),
    ...(f.auths.length ? { auths: f.auths } : {}),
    ...(f.savedRequestIds.length ? { savedRequestIds: f.savedRequestIds } : {}),
    ...(f.folderIds.length ? { folderIds: f.folderIds } : {}),
    // history-status-filter: the History status filter, kept outside `f` so Clear all leaves it.
    ...(statuses.length ? { statuses } : {}),
    // Whole local days, inclusive.
    // A date the input holds but Date cannot represent is left out (code review of history-search, 7).
    ...isoOrNothing('from', `${f.from}T00:00:00`, f.from),
    ...isoOrNothing('to', `${f.to}T23:59:59.999`, f.to),
  };
}

function isoOrNothing(
  key: 'from' | 'to',
  local: string,
  raw: string,
): Partial<Record<'from' | 'to', string>> {
  if (!raw) return {};
  const date = new Date(local);
  return Number.isNaN(date.getTime()) ? {} : { [key]: date.toISOString() };
}

type FacetKey =
  | 'methods'
  | 'environmentIds'
  | 'auths'
  | 'savedRequestIds'
  | 'folderIds';

// A long header value shown as its start and end.
// An auth value as screen 04 masks it: the scheme and the credential's last characters (`authKey`), never its head
// (search-results, roadmap slice 8 "masked auth labels").
const maskedAuth = (value: string, header?: string) =>
  authKey({
    header: header?.toLowerCase() === 'cookie' ? 'Cookie' : 'Authorization',
    value,
  });

// Each auth value's masked name; two that mask alike are numbered in facet order, so the facet's options, the chips,
// the summary and the table all tell them apart the same way (code review 1, 3).
export function authNamesOf(
  options: readonly { value: string; detail?: string | undefined }[] = [],
): Map<string, string> {
  const names = new Map<string, string>();
  const seen = new Map<string, number>();
  for (const o of options) {
    if (o.value === '') continue;
    const base = maskedAuth(o.value, o.detail);
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    names.set(o.value, n === 1 ? base : `${base} (${n})`);
  }
  return names;
}

// "Today 14:32:07", "Yesterday 17:21:15", or the date, as screen 04's Sent column.
const sentText = (date: Date) =>
  `${dayLabel(date, startOfDay(new Date()))} ${date.toLocaleTimeString()}`;

export function SearchFilters({
  filters,
  facets,
  savedRequests,
  folders,
  showResults,
  onChange,
  onShowResults,
  onClear,
}: {
  filters: Filters;
  facets: Extract<SearchResult, { ok: true }>['facets'] | null;
  savedRequests: SavedRequestListing[];
  folders: SavedRequestFolder[];
  showResults: boolean;
  onChange: (filters: Filters) => void;
  onShowResults: () => void;
  onClear: () => void;
}) {
  const authNames = authNamesOf(facets?.auth);
  const toggle = (key: FacetKey, value: string, on: boolean) =>
    onChange({
      ...filters,
      [key]: on
        ? [...filters[key], value]
        : filters[key].filter((v) => v !== value),
    });
  const savedName = (id: string) =>
    savedRequests.find((s) => s.id === id)?.name ?? 'Deleted saved request';
  const section = (
    title: string,
    key: FacetKey,
    options: FacetOption[] | undefined,
    label: (o: FacetOption) => ReactNode,
  ) => (
    <fieldset className="facet">
      <legend>{title}</legend>
      <div role="group" aria-label={title}>
        {(options ?? [])
          .filter((o) => o.count > 0 || filters[key].includes(o.value))
          .map((o) => (
            <label key={o.value} className="facet-option">
              <input
                type="checkbox"
                checked={filters[key].includes(o.value)}
                onChange={(e) => toggle(key, o.value, e.target.checked)}
              />
              <span className="facet-label">{label(o)}</span>
              <span className="count">{o.count}</span>
            </label>
          ))}
      </div>
    </fieldset>
  );
  const chips: { key: FacetKey; value: string; text: string }[] = [
    ...filters.methods.map((v) => ({
      key: 'methods' as const,
      value: v,
      text: `Method ${v}`,
    })),
    ...filters.environmentIds.map((v) => ({
      key: 'environmentIds' as const,
      value: v,
      text: `Env ${facets?.environment.find((o) => o.value === v)?.label ?? v}`,
    })),
    ...filters.auths.map((v) => ({
      key: 'auths' as const,
      value: v,
      text: `Auth ${v === '' ? 'none' : (authNames.get(v) ?? maskedAuth(v))}`,
    })),
    ...filters.savedRequestIds.map((v) => ({
      key: 'savedRequestIds' as const,
      value: v,
      text: `Saved ${v === '' ? 'none' : savedName(v)}`,
    })),
    ...filters.folderIds.map((v) => ({
      key: 'folderIds' as const,
      value: v,
      text: `Folder ${
        v === ''
          ? 'none'
          : // From the folder list, not the facet: a folder with no calls in the result has no option (T4).
            (folders.find((f) => f.id === v)?.name ?? 'Deleted folder')
      }`,
    })),
  ];
  return (
    <section className="search-filters">
      {/* No count here: the results header holds the one matching count (code review 1, 1-2). */}
      <div className="title-row">
        <h2>Search history</h2>
      </div>
      <div className="filter-chips">
        {chips.map((c) => (
          <span key={`${c.key}:${c.value}`} className="filter-chip">
            {c.text}
            <button
              type="button"
              aria-label={`Remove ${c.text}`}
              onClick={() => toggle(c.key, c.value, false)}
            >
              ×
            </button>
          </span>
        ))}
        <span className="spacer" />
        <button type="button" className="link" onClick={onClear}>
          Clear all
        </button>
      </div>
      {showResults ? (
        <button type="button" onClick={onShowResults}>
          Show results
        </button>
      ) : null}
      {section('Method', 'methods', facets?.method, (o) => (
        <MethodBadge method={o.value} />
      ))}
      {section(
        'Environment',
        'environmentIds',
        facets?.environment,
        (o) => o.label,
      )}
      {section('Auth header', 'auths', facets?.auth, (o) => (
        <span className={o.value === '' ? undefined : 'mono'}>
          {o.value === ''
            ? 'No auth header'
            : (authNames.get(o.value) ?? maskedAuth(o.value, o.detail))}
        </span>
      ))}
      {section('Saved request', 'savedRequestIds', facets?.savedRequest, (o) =>
        o.value === '' ? 'No saved request' : savedName(o.value),
      )}
      {section('Folder', 'folderIds', facets?.folder, (o) => o.label)}
      <fieldset className="facet">
        <legend>Sent</legend>
        <div className="date-range">
          <label>
            From
            <input
              type="date"
              value={filters.from}
              onChange={(e) => onChange({ ...filters, from: e.target.value })}
            />
          </label>
          <label>
            To
            <input
              type="date"
              value={filters.to}
              onChange={(e) => onChange({ ...filters, to: e.target.value })}
            />
          </label>
        </div>
      </fieldset>
    </section>
  );
}

// Screen 04: the calls that match, as a table; resend or delete one or a selection.
export function SearchResults({
  result,
  filters,
  text,
  hidden,
  selected,
  onSelect,
  onOpen,
  onResend,
  resendBusy,
  resendError,
  onEdit,
  onDelete,
  onClear,
}: {
  result: SearchResult | null;
  filters: Filters;
  text: string;
  hidden: ReadonlySet<string>;
  selected: ReadonlySet<string>;
  onSelect: (ids: ReadonlySet<string>) => void;
  onOpen: (sendId: string) => void;
  onResend: (sendIds: string[]) => void;
  resendBusy: boolean;
  resendError: string | null;
  onEdit: (sendId: string) => void;
  onDelete: (calls: ReadableCall[]) => void;
  onClear: () => void;
}) {
  const authNames = authNamesOf(result?.ok ? result.facets.auth : undefined);
  const calls = (result?.ok ? result.calls : []).filter(
    (c): c is ReadableCall =>
      c.state !== 'unreadable' && !hidden.has(c.send._id),
  );
  // In-flight calls cannot be resent or deleted, as their row buttons say (code review of history-search, 4).
  const chosen = calls.filter(
    (c) => selected.has(c.send._id) && c.state !== 'in-flight',
  );
  const facetLabel = (
    key: 'environment' | 'auth' | 'savedRequest',
    value: string,
  ) =>
    (result?.ok
      ? result.facets[key].find((o) => o.value === value)?.label
      : undefined) ?? value;
  const summary = [
    filters.methods.join(' or '),
    filters.environmentIds
      .map((v) => facetLabel('environment', v))
      .join(' or '),
    filters.auths
      .map((v) => {
        if (v === '') return 'no auth header';
        return authNames.get(v) ?? maskedAuth(v);
      })
      .join(' or '),
    filters.savedRequestIds.length
      ? `${filters.savedRequestIds.length} saved request(s)`
      : '',
    filters.folderIds.length ? `${filters.folderIds.length} folder(s)` : '',
    filters.from || filters.to
      ? `sent ${filters.from || '…'} – ${filters.to || '…'}`
      : '',
    text.trim() ? `contains “${text.trim()}”` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const toggle = (id: string, on: boolean) => {
    const next = new Set(selected);
    if (on) next.add(id);
    else next.delete(id);
    onSelect(next);
  };
  const heldCount = result?.ok
    ? result.calls.filter(
        (c) => c.state !== 'unreadable' && hidden.has(c.send._id),
      ).length
    : 0;
  return (
    <section data-testid="search-results" className="search-results">
      <div className="results-head">
        <div>
          <h2>
            {!result
              ? 'Searching…'
              : !result.ok
                ? 'The search failed'
                : calls.length === 0
                  ? 'No calls match'
                  : `${result.total - heldCount} ${result.total - heldCount === 1 ? 'call matches' : 'calls match'}`}
          </h2>
          <p className="summary">
            {result && !result.ok ? (
              <span className="error">{result.message}</span>
            ) : (
              summary
            )}
            {resendError ? (
              <span className="error" role="alert">
                {' '}
                {resendError}
              </span>
            ) : null}
          </p>
        </div>
        <span className="spacer" />
        {chosen.length > 0 ? (
          <>
            <span className="muted">{chosen.length} selected</span>
            <button
              type="button"
              className="secondary"
              disabled={resendBusy}
              onClick={() => onResend(chosen.map((c) => c.send._id))}
            >
              Resend {chosen.length}
            </button>
            <button
              type="button"
              className="secondary danger"
              onClick={() => onDelete(chosen)}
            >
              Delete {chosen.length}
            </button>
          </>
        ) : null}
      </div>
      {result?.ok && calls.length === 0 ? (
        <div className="empty search-empty">
          <p className="lead">Nothing here yet</p>
          <p>Calls are kept for every send — try widening the filters.</p>
          <button type="button" className="secondary" onClick={onClear}>
            Clear filters
          </button>
        </div>
      ) : (
        <div className="results-scroll">
          <table className="results-table">
            <thead>
              <tr>
                <th aria-label="Selected" />
                <th>Method</th>
                <th>URL</th>
                <th>Environment</th>
                <th>Auth header</th>
                <th>Status</th>
                <th>Duration</th>
                <th>Sent</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {calls.map((call) => {
                const { method, url, headers } = call.send.request;
                const auth = authOf(headers);
                const id = call.send._id;
                return (
                  <tr
                    key={id}
                    className={selected.has(id) ? 'selected' : undefined}
                  >
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`Select ${method} ${url}`}
                        checked={selected.has(id)}
                        onChange={(e) => toggle(id, e.target.checked)}
                      />
                    </td>
                    <td>
                      <MethodBadge method={method} />
                    </td>
                    <td className="url-cell">
                      <button
                        type="button"
                        className="link"
                        onClick={() => onOpen(id)}
                      >
                        <span className="faint">{hostOf(url)}</span>
                        {pathOf(url)}
                      </button>
                    </td>
                    <td>{call.send.environment?.name ?? '—'}</td>
                    <td className="mono">
                      {auth && auth.value !== ''
                        ? (authNames.get(auth.value) ?? authKey(auth))
                        : '—'}
                    </td>
                    <td className={`mono ${outcomeClass(call)}`}>
                      {codeText(call)}
                    </td>
                    <td className="mono faint">{durationText(call)}</td>
                    <td className="sent-cell">{sentText(call.send.sentAt)}</td>
                    <td className="row-actions">
                      <button
                        type="button"
                        onClick={() => onResend([id])}
                        disabled={call.state === 'in-flight'}
                      >
                        Resend
                      </button>
                      <button type="button" onClick={() => onEdit(id)}>
                        Edit
                      </button>
                      <button
                        type="button"
                        className="danger"
                        aria-label={`Delete ${method} ${url}`}
                        disabled={call.state === 'in-flight'}
                        onClick={() => onDelete([call])}
                      >
                        ×
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="note">
        <Info size={14} aria-hidden="true" />
        Resend creates a new call; the original stays untouched. Bodies stored
        as files (over 1 MiB) are not searched.
      </p>
    </section>
  );
}
