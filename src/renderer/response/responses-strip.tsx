import { EyeOff, X } from 'lucide-react';
import type { Auth } from '../../core/headers';
import type { CallView } from '../../shared/ipc-contract';
import {
  type ReadableCall,
  authKey,
  codeText,
  durationText,
  outcomeClass,
} from './call-text';

// Where the call on screen is not recorded under the selected environment (environment-aware-history, screen 11).
export type Outside = {
  /** The selected environment's name. */
  environment: string;
  /** The host the call was sent to. */
  host: string;
  method: string;
  path: string;
};

// "Responses to this request" (screens 01 and 09): one chip per response, newest first, the one shown pressed, each
// with its ×. "Split by auth" keeps the responses sent with this call's auth (history-grouping); when on, the auth is
// shown beside it. A call outside the selected environment gets a notice under the chips (screen 11).
export function ResponsesStrip({
  calls,
  selectedId,
  onPick,
  onDelete,
  splitByAuth,
  auth,
  outside,
  onSplitByAuth,
}: {
  calls: CallView[];
  selectedId: string;
  onPick: (sendId: string) => void;
  onDelete: (call: ReadableCall) => void;
  splitByAuth: boolean;
  auth: Auth | null;
  outside?: Outside | undefined;
  onSplitByAuth: (on: boolean) => void;
}) {
  const readable = calls.filter(
    (c): c is ReadableCall => c.state !== 'unreadable',
  );
  return (
    <div data-testid="responses-strip" className="responses-strip">
      <div className="strip-row">
        <span className="strip-label">
          <strong>Responses to this request</strong>
          <span>
            {readable.length} kept ·{' '}
            {splitByAuth
              ? `${authKey(auth)} only`
              : "delete any you don't need"}
          </span>
        </span>
        {readable.map((call) => (
          <span
            key={call.send._id}
            className="chip-group"
            data-pressed={call.send._id === selectedId}
          >
            <ResponseChip
              call={call}
              pressed={call.send._id === selectedId}
              onClick={() => onPick(call.send._id)}
            />
            <button
              type="button"
              className="chip-delete"
              aria-label={`Delete response ${codeText(call)} ${call.send.sentAt.toLocaleTimeString()}`}
              disabled={call.state === 'in-flight'}
              onClick={() => onDelete(call)}
            >
              <X size={12} aria-hidden="true" />
            </button>
          </span>
        ))}
        <span className="strip-split">
          <button
            type="button"
            className="strip-toggle"
            aria-pressed={splitByAuth}
            onClick={() => onSplitByAuth(!splitByAuth)}
          >
            <span className="switch" aria-hidden="true">
              <span className="knob" />
            </span>
            Split by auth
          </button>
          {splitByAuth ? (
            <span className="auth-key" title={auth ? auth.header : undefined}>
              {authKey(auth)}
            </span>
          ) : null}
        </span>
      </div>
      {outside ? (
        <div className="strip-notice">
          <EyeOff size={15} aria-hidden="true" />
          <span>
            <strong>
              {outside.environment} — this call is not in {outside.environment}
            </strong>
            <span>
              It was sent to {outside.host}. The strip lists the{' '}
              {outside.environment} responses of {outside.method} {outside.path}
              {splitByAuth ? ` sent with ${authKey(auth)}` : ''}; choose All
              environments to see every one.
            </span>
          </span>
        </div>
      ) : null}
    </div>
  );
}

export function ResponseChip({
  call,
  pressed,
  onClick,
}: {
  call: ReadableCall;
  pressed?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="response-chip"
      aria-pressed={pressed}
      onClick={onClick}
    >
      <span className={`dot ${outcomeClass(call)}`} aria-hidden="true" />
      <span className={`code ${outcomeClass(call)}`}>{codeText(call)}</span>
      <span className="time">{call.send.sentAt.toLocaleTimeString()}</span>
      <span className="duration">{durationText(call)}</span>
    </button>
  );
}
