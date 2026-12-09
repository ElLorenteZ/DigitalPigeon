import { type Auth, authOf } from '../../core/headers';
import { requestKeyOf } from '../../core/request-key';
import type {
  CallDetail,
  SavedRequestListing,
} from '../../shared/ipc-contract';
import {
  Bookmark,
  Calendar,
  CircleAlert,
  CircleCheck,
  Globe,
  Info,
  KeyRound,
  LoaderCircle,
  Lock,
  Pencil,
  RotateCcw,
  Terminal,
  Timer,
  Trash2,
} from 'lucide-react';
import {
  type ReadableCall,
  authKey,
  msText,
  statusClass,
  statusLabel,
} from '../response/call-text';
import { CompletionView } from '../response/completion-view';
import { RequestAsSent } from '../response/request-as-sent';
import { ResponseChip } from '../response/responses-strip';
import { CurlView, type CurlOutcome } from './curl-view';

// A call opened from History: the record as screen 02 shows it. Everything here is rendered as text: request and
// response content is untrusted (AGENTS.md).
export type Opened = Exclude<CallDetail, { state: 'unreadable' }>;

export function CallPanel({
  call,
  canReplay,
  curl,
  editError,
  editLoading,
  savedRequests,
  savedListLoaded,
  otherResponses,
  otherAuth,
  onOpenResponse,
  onDelete,
  onReplay,
  onEdit,
  onCopyCurl,
}: {
  call: Opened;
  canReplay: boolean;
  curl: CurlOutcome | null;
  editError: string | null;
  editLoading: boolean;
  savedRequests: SavedRequestListing[];
  savedListLoaded: boolean;
  otherResponses: ReadableCall[];
  /** Set when the other responses are split by auth: the auth they share, `null` for none. */
  otherAuth?: Auth | null;
  onOpenResponse: (sendId: string) => void;
  onDelete: () => void;
  onReplay: () => void;
  onEdit: () => void;
  onCopyCurl: () => void;
}) {
  const { method, url, headers } = call.send.request;
  const response =
    call.completion && 'response' in call.completion
      ? call.completion.response
      : null;
  const auth = authOf(headers);
  return (
    <section
      data-testid="call-panel"
      data-state={call.state}
      className="call-record"
    >
      <div className="call-top">
        <div className="call-title">
          <p data-testid="call-request-line" className="call-request-line">
            <span className={`method-text method-${method.toLowerCase()}`}>
              {method}
            </span>{' '}
            <span className="call-url">{url}</span>
          </p>
        </div>
        <div className="call-actions">
          <button
            type="button"
            className="secondary danger"
            onClick={onDelete}
            disabled={call.state === 'in-flight'}
          >
            <Trash2 size={14} aria-hidden="true" />
            Delete
          </button>
          <button type="button" className="secondary" onClick={onCopyCurl}>
            <Terminal size={14} aria-hidden="true" />
            Copy as curl
          </button>
          <button type="button" className="secondary" onClick={onEdit}>
            <Pencil size={14} aria-hidden="true" />
            Edit &amp; resend
          </button>
          <button
            type="button"
            className="primary"
            onClick={onReplay}
            disabled={!canReplay}
          >
            <RotateCcw size={14} aria-hidden="true" />
            Resend exactly
          </button>
        </div>
      </div>
      {/* Screen 02's chip row: what the record holds, read only. */}
      <div className="chips">
        {response ? (
          <span className={`status-pill ${statusClass(response.status)}`}>
            {statusLabel(response.status)}
          </span>
        ) : null}
        <span className={`chip state-${call.state}`} data-testid="call-state">
          {call.state === 'completed' ? (
            <CircleCheck size={12} aria-hidden="true" />
          ) : call.state === 'in-flight' ? (
            <LoaderCircle size={12} aria-hidden="true" />
          ) : (
            <CircleAlert size={12} aria-hidden="true" />
          )}
          {stateText(call.state)}
        </span>
        {call.completion ? (
          <span className="chip mono">
            <Timer size={12} aria-hidden="true" />
            {msText(call.completion.durationMs)}
          </span>
        ) : null}
        <span className="chip" data-testid="call-sent">
          <Calendar size={12} aria-hidden="true" />
          Sent {call.send.sentAt.toLocaleString()}
        </span>
        <span className="chip">
          <Lock size={12} aria-hidden="true" />
          Immutable record
        </span>
        {call.send.environment ? (
          <span
            className="chip"
            data-testid="call-environment"
            title={call.send.environment.baseUrl}
          >
            <Globe size={12} aria-hidden="true" />
            env: {call.send.environment.name}
            {/* The base address is the tooltip for a pointer and read out for a screen reader (code review, 3). */}
            <span className="sr-only"> — {call.send.environment.baseUrl}</span>
          </span>
        ) : null}
        {call.send.savedRequestId ? (
          <span className="chip" data-testid="call-saved-request">
            <Bookmark size={12} aria-hidden="true" />
            {(() => {
              const source = savedRequests.find(
                (s) => s.id === call.send.savedRequestId,
              );
              if (source) return `From saved request: ${source.name}`;
              return savedListLoaded
                ? 'From a deleted saved request'
                : 'From a saved request';
            })()}
          </span>
        ) : null}
        {auth ? (
          <span className="chip mono" data-testid="call-auth">
            <KeyRound size={12} aria-hidden="true" />
            {auth.header === 'Cookie'
              ? authKey(auth)
              : `${auth.header}: ${authKey(auth)}`}
          </span>
        ) : null}
      </div>
      {otherResponses.length > 0 ? (
        <div data-testid="other-responses" className="other-responses">
          <span className="label">
            Other responses to {method} {requestKeyOf(method, url).path}
            {/* The auth by scheme and credential tail only, as the strip names it (response-panel code review). */}
            {otherAuth === undefined ? null : ` · ${authKey(otherAuth)}`}
          </span>
          {otherResponses.map((other) => (
            <ResponseChip
              key={other.send._id}
              call={other}
              onClick={() => onOpenResponse(other.send._id)}
            />
          ))}
        </div>
      ) : null}
      {editLoading ? (
        <p data-testid="call-edit-status">Loading the call into the form…</p>
      ) : null}
      {editError ? (
        <p data-testid="call-edit-error" className="error">
          Cannot edit this call: {editError}
        </p>
      ) : null}
      <CurlView testId="call-curl" outcome={curl} />
      <p className="immutable-note">
        <Info size={14} aria-hidden="true" />
        Replaying or editing never changes this record — each send creates a new
        entry in History.
      </p>
      <div className="call-columns">
        <div className="call-column">
          <div className="column-head">
            <h3>Request as sent</h3>
            <span className="mono faint">
              sent {call.send.sentAt.toLocaleTimeString()}
            </span>
          </div>
          <RequestAsSent
            request={call.send.request}
            testIdPrefix="call-request"
          />
        </div>
        <div className="call-column">
          {call.completion ? (
            <>
              <div className="column-head">
                <h3>Response</h3>
                <span className="mono faint" data-testid="call-completed-at">
                  completed {call.completion.completedAt.toLocaleString()}
                </span>
              </div>
              <CompletionView
                key={call.completion._id}
                completion={call.completion}
                heading={false}
                layout="stacked"
              />
            </>
          ) : (
            <p className="empty">
              {call.state === 'in-flight'
                ? 'Waiting for the response…'
                : 'No response was recorded'}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

function stateText(state: Opened['state']): string {
  if (state === 'in-flight') return 'In flight';
  if (state === 'interrupted') return 'Interrupted: no response was recorded';
  return 'Completed';
}
