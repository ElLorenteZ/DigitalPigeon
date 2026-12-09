import type { Auth } from '../../core/headers';
import type { CallView } from '../../shared/ipc-contract';
import {
  type ReadableCall,
  authLabel,
  codeText,
  durationText,
  outcomeClass,
} from '../call-text';

// "Responses to this request" (screen 01): one chip per response, newest first, the one shown pressed. "Split by auth"
// keeps the responses sent with this call's auth (history-grouping).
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
  /** The selected environment's name when the call on screen is not recorded under it (environment-aware-history). */
  outside?: string | undefined;
  onSplitByAuth: (on: boolean) => void;
}) {
  const readable = calls.filter(
    (c): c is ReadableCall => c.state !== 'unreadable',
  );
  return (
    <div data-testid="responses-strip" className="responses-strip">
      <span className="strip-label">
        <strong>Responses to this request</strong>
        <span>
          {readable.length} kept
          {splitByAuth ? ` · ${authLabel(auth)}` : ''}
          {outside === undefined
            ? ''
            : ` · ${outside} — this call is not in ${outside}`}
        </span>
      </span>
      <button
        type="button"
        className="strip-toggle"
        aria-pressed={splitByAuth}
        onClick={() => onSplitByAuth(!splitByAuth)}
      >
        Split by auth
      </button>
      {readable.map((call) => (
        <span key={call.send._id} className="chip-group">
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
            ×
          </button>
        </span>
      ))}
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
