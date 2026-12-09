import {
  Calendar,
  ChevronDown,
  ChevronRight,
  Layers,
  SlidersHorizontal,
} from 'lucide-react';
import { type Ref, useEffect, useRef } from 'react';
import { authOf } from '../../core/headers';
import type { CallView, RequestGroup } from '../../shared/ipc-contract';
import {
  type ReadableCall,
  authKey,
  codeText,
  durationText,
  outcomeClass,
} from '../response/call-text';

export type RequestGroupsState = {
  groups: RequestGroup[] | null;
  error: string | null;
};

// The text that names a group's key: method, path and, when split, the auth value.
export const groupKeyText = (key: {
  method: string;
  path: string;
  auth?: string;
}) =>
  `${key.method} ${key.path}${key.auth === undefined ? '' : `\n${key.auth}`}`;
export const groupText = (g: RequestGroup, splitByAuth: boolean) =>
  groupKeyText({
    method: g.method,
    path: g.path,
    ...(splitByAuth ? { auth: g.auth?.value ?? '' } : {}),
  });

// Each split group's auth as `authKey` names it; when two groups of one request read the same (short or same-tailed
// credentials), the second and later get "(2)", "(3)" in list order (code review 1, 2).
function splitAuthNames(
  groups: RequestGroup[],
  splitByAuth: boolean,
): Map<string, string> {
  const names = new Map<string, string>();
  if (!splitByAuth) return names;
  const seen = new Map<string, number>();
  for (const g of groups) {
    const base = authKey(g.auth);
    const key = `${g.method} ${g.path} · ${base}`;
    const n = (seen.get(key) ?? 0) + 1;
    seen.set(key, n);
    names.set(groupText(g, true), n === 1 ? base : `${base} (${n})`);
  }
  return names;
}

function outcome(call: Exclude<CallView, { state: 'unreadable' }>): string {
  if (call.state === 'in-flight') return 'in flight';
  if (call.state === 'interrupted' || !call.completion) return 'interrupted';
  return 'error' in call.completion
    ? call.completion.error.code
    : String(call.completion.response.status);
}

// A row per call, as the design's History Row: method badge, path with host and time, status with duration. Rows group
// under the day they were sent. The visible text is split up, so the row's accessible name keeps the whole call.
// History grouped by request (history-grouping): each group named by method, path and, when split, its auth.
export function HistoryList({
  calls,
  loaded,
  statusFiltered,
  error,
  onOpen,
  onDelete,
  grouping,
  onGrouping,
  splitByAuth,
  onSplitByAuth,
  groups,
  expandedText,
  expandedCalls,
  expandedError,
  onExpand,
  environmentName,
  onFilters,
}: {
  /** The selected environment's name, after the count (screen 09: "6 calls · staging"); null for All. */
  environmentName: string | null;
  /** Opens the search filters (the title row's sliders button). */
  onFilters: () => void;
  calls: CallView[];
  /** The day list was fetched for the environment and statuses selected now. */
  loaded: boolean;
  /** A status is selected in the History status filter. */
  statusFiltered: boolean;
  error: string | null;
  onOpen: (sendId: string) => void;
  onDelete: (call: ReadableCall) => void;
  grouping: 'request' | 'day';
  onGrouping: (grouping: 'request' | 'day') => void;
  splitByAuth: boolean;
  onSplitByAuth: (on: boolean) => void;
  groups: RequestGroupsState;
  /** The expanded group's key text; `''` when none is expanded. */
  expandedText: string;
  expandedCalls: ReadableCall[];
  expandedError: string | null;
  onExpand: (group: RequestGroup) => void;
}) {
  const byRequest = grouping === 'request';
  // One group per day, in the order days first appear; today is computed once per render (code review of
  // workspace-shell, 5 and 9).
  const today = startOfDay(new Date());
  const days = new Map<string, CallView[]>();
  for (const call of calls) {
    const day =
      call.state === 'unreadable'
        ? 'Unreadable'
        : dayLabel(call.send.sentAt, today);
    days.set(day, [...(days.get(day) ?? []), call]);
  }
  // By request, the count is all of history; by day, the calls loaded (history-grouping).
  const count = byRequest
    ? (groups.groups ?? []).reduce((sum, g) => sum + g.count, 0)
    : calls.length;
  const shownError = byRequest ? (groups.error ?? error) : error;
  const authNames = splitAuthNames(groups.groups ?? [], splitByAuth);
  // An expanded group's first call is brought into view when its calls arrive (T2.9).
  const firstExpanded = useRef<HTMLLIElement>(null);
  const expandedShown = expandedCalls.length > 0 ? expandedText : '';
  useEffect(() => {
    if (expandedShown) {
      firstExpanded.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [expandedShown]);
  return (
    <section className="history">
      <div className="title-row">
        <h2>History</h2>
        <span className="count" data-testid="history-count">
          {count} {count === 1 ? 'call' : 'calls'}
        </span>
        {environmentName ? (
          <span className="count" data-testid="history-environment">
            · {environmentName}
          </span>
        ) : null}
        <button
          type="button"
          className="icon-button title-filters"
          aria-label="Filters"
          title="Filters"
          onClick={onFilters}
        >
          <SlidersHorizontal size={14} aria-hidden="true" />
        </button>
      </div>
      <div className="history-controls" data-testid="history-controls">
        <div className="segment" role="group" aria-label="Group history by">
          <button
            type="button"
            aria-pressed={byRequest}
            onClick={() => onGrouping('request')}
          >
            <Layers size={13} aria-hidden="true" />
            By request
          </button>
          <button
            type="button"
            aria-pressed={!byRequest}
            onClick={() => onGrouping('day')}
          >
            <Calendar size={13} aria-hidden="true" />
            By day
          </button>
        </div>
        {byRequest && groups.groups ? (
          <span className="history-summary" data-testid="history-summary">
            {groups.groups.length}{' '}
            {groups.groups.length === 1 ? 'request' : 'requests'} · {count}{' '}
            {count === 1 ? 'call' : 'calls'}
          </span>
        ) : null}
        {byRequest ? (
          <button
            type="button"
            className="strip-toggle switch-toggle"
            aria-pressed={splitByAuth}
            onClick={() => onSplitByAuth(!splitByAuth)}
          >
            <span className="switch" aria-hidden="true">
              <span className="knob" />
            </span>
            Split by auth
          </button>
        ) : null}
      </div>
      {shownError ? (
        <p data-testid="history-error" className="error">
          History could not be loaded: {shownError}
        </p>
      ) : null}
      {/* Only once the list for this selection is on hand, so a refetch never shows it (history-status-filter). */}
      {statusFiltered &&
      !shownError &&
      (byRequest
        ? groups.groups !== null && groups.groups.length === 0
        : loaded && calls.length === 0) ? (
        <p data-testid="history-status-empty" className="empty">
          No calls with the selected status
        </p>
      ) : null}
      {byRequest ? (
        <ol data-testid="history-groups" className="history-list">
          {(groups.groups ?? []).map((g) => {
            const text = groupText(g, splitByAuth);
            const expanded = text === expandedText;
            const callCount = `${g.count} ${g.count === 1 ? 'call' : 'calls'}`;
            // The auth by scheme and credential tail only, as the strip names it (response-panel code review); two
            // auths that read the same are told apart by a number (code review 1, 2).
            const auth = splitByAuth ? ` · ${authNames.get(text) ?? ''}` : '';
            return (
              <li key={text} className="request-group">
                <button
                  type="button"
                  className="history-row"
                  aria-expanded={expanded}
                  aria-label={`${g.method} ${g.path}${auth} — ${callCount}`}
                  onClick={() => onExpand(g)}
                >
                  <span className="group-chevron" aria-hidden="true">
                    {expanded ? (
                      <ChevronDown size={14} />
                    ) : (
                      <ChevronRight size={14} />
                    )}
                  </span>
                  <MethodBadge method={g.method} />
                  <span className="row-info">
                    <span className="path">{g.path}</span>
                    <span className="meta">
                      newest {g.latest.send.sentAt.toLocaleTimeString()}
                    </span>
                    {/* The auth on a line of its own, so a long value is cut short rather than wrapped. */}
                    {splitByAuth ? (
                      <span className="meta">{authNames.get(text)}</span>
                    ) : null}
                  </span>
                  <span className="result">
                    <span className={`code ${outcomeClass(g.latest)}`}>
                      {codeText(g.latest)}
                    </span>
                    <span className="group-count" aria-hidden="true">
                      ×{g.count}
                    </span>
                  </span>
                </button>
                {expanded && expandedError ? (
                  <p data-testid="group-error" className="error">
                    Calls of this request could not be loaded: {expandedError}
                  </p>
                ) : null}
                {expanded && !expandedError ? (
                  <ol className="group-calls">
                    {expandedCalls.map((call, i) => (
                      <HistoryRow
                        key={call.send._id}
                        call={call}
                        compact
                        itemRef={i === 0 ? firstExpanded : undefined}
                        onOpen={onOpen}
                        onDelete={onDelete}
                      />
                    ))}
                  </ol>
                ) : null}
              </li>
            );
          })}
        </ol>
      ) : (
        <ol data-testid="history" className="history-list">
          {[...days].map(([day, dayCalls]) => [
            <li key={`day-${day}`} className="day" aria-hidden="true">
              {day}
            </li>,
            ...dayCalls.map((call) =>
              call.state === 'unreadable' ? (
                <li key={call.id} data-state="unreadable">
                  Unreadable record {call.id}: {call.error}
                </li>
              ) : (
                <HistoryRow
                  key={call.send._id}
                  call={call}
                  onOpen={onOpen}
                  onDelete={onDelete}
                />
              ),
            ),
          ])}
        </ol>
      )}
    </section>
  );
}

// One call in History, by day or inside an expanded request group.
function HistoryRow({
  call,
  compact = false,
  itemRef,
  onOpen,
  onDelete,
}: {
  /** Inside an expanded group (screen 09): status dot, code, time, auth and duration, no method or path. */
  compact?: boolean;
  call: ReadableCall;
  itemRef?: Ref<HTMLLIElement>;
  onOpen: (sendId: string) => void;
  onDelete: (call: ReadableCall) => void;
}) {
  return (
    <li ref={itemRef} data-state={call.state}>
      <button
        type="button"
        className="history-row"
        title={compact ? call.send.request.url : undefined}
        aria-label={`${call.send.request.method} ${call.send.request.url} — ${outcome(call)} · ${call.send.sentAt.toLocaleString()}`}
        onClick={() => onOpen(call.send._id)}
      >
        {compact ? (
          <>
            <span
              className={`call-dot ${outcomeClass(call)}`}
              aria-hidden="true"
            />
            <span className={`code ${outcomeClass(call)}`}>
              {codeText(call)}
            </span>
            <span className="time">
              {call.send.sentAt.toLocaleTimeString()}
            </span>
            <span className="auth">
              {authKey(authOf(call.send.request.headers) ?? null)}
            </span>
            <span className="duration">{durationText(call)}</span>
          </>
        ) : (
          <>
            <MethodBadge method={call.send.request.method} />
            <span className="row-info">
              <span className="path">{pathOf(call.send.request.url)}</span>
              <span className="meta">
                {hostOf(call.send.request.url)} ·{' '}
                {call.send.sentAt.toLocaleTimeString()}
              </span>
            </span>
            <span className="result">
              <span className={`code ${outcomeClass(call)}`}>
                {codeText(call)}
              </span>
              <span className="duration">{durationText(call)}</span>
            </span>
          </>
        )}
      </button>
      <button
        type="button"
        className="row-delete"
        aria-label={`Delete ${call.send.request.method} ${call.send.request.url}`}
        disabled={call.state === 'in-flight'}
        onClick={() => onDelete(call)}
      >
        ×
      </button>
    </li>
  );
}

export function MethodBadge({ method }: { method: string }) {
  return (
    <span className={`method-badge method-${method.toLowerCase()}`}>
      {method}
    </span>
  );
}

export const startOfDay = (d: Date) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

export const dayLabel = (date: Date, today: number) => {
  const days = Math.round((today - startOfDay(date)) / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return date.toLocaleDateString();
};

const parsedUrl = (url: string) => {
  try {
    return new URL(url);
  } catch {
    return null;
  }
};
export const pathOf = (url: string) => {
  const u = parsedUrl(url);
  return u ? `${u.pathname}${u.search}` : url;
};
export const hostOf = (url: string) => parsedUrl(url)?.host ?? '';
