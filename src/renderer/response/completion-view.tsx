import { bodyKind } from '../../core/body-format';
import type { CompletionDoc, SendDoc } from '../../core/call-schema';
import { FileText, Lock, Timer } from 'lucide-react';
import { shortId, statusClass, statusLabel } from '../call-text';
import { sizeText } from '../text';
import { BodyText } from './body-text';
import { HeaderTable } from './header-table';
import { RequestAsSent } from './request-as-sent';
import { type ReactNode, useState } from 'react';

// The response as screen 01 shows it: a header row with the status pill, duration, size and when it was recorded, then
// Body and Headers tabs. Panels stay mounted, so the body editor keeps its place across a switch.
export function CompletionView({
  completion,
  heading = true,
  strip = null,
  place,
  recordId,
  request = null,
}: {
  completion: CompletionDoc;
  /** The workspace draws screen 01's header; the call record keeps its own until slice 5. */
  place: 'workspace' | 'record';
  /** The call this response belongs to, shown in the workspace's Recorded chip. */
  recordId?: string;
  /** The request this response answered; the workspace shows it under Request as sent. */
  request?: SendDoc['request'] | null;
  /** The responses strip, under the header (slice 7). */
  strip?: ReactNode;
  /** The call record names the column itself, so it leaves this heading out. */
  heading?: boolean;
}) {
  const [tab, setTab] = useState<'body' | 'headers' | 'request'>('body');
  // The Request as sent panel mounts on first selection, so a stored request body is read only when asked for.
  const [requestShown, setRequestShown] = useState(false);
  const duration = `${Math.round(completion.durationMs)} ms`;
  if ('error' in completion) {
    return (
      <div className="response">
        <div className="response-header">
          {heading ? <h2>Response</h2> : null}
          <span className="status-pill err">{completion.error.code}</span>
        </div>
        {strip}
        <p data-testid="response-error">
          {completion.error.code}: {completion.error.message} ({duration})
        </p>
      </div>
    );
  }
  const { status, headers, body } = completion.response;
  const workspace = place === 'workspace';
  const sent = workspace ? request : null;
  const kind = bodyKind(headers);
  return (
    <div className="response">
      <div className="response-header">
        {heading ? <h2>Response</h2> : null}
        <span
          data-testid="response-status"
          className={`status-pill ${statusClass(status)}`}
        >
          {statusLabel(status)}
          <span className="sr-only"> · {duration}</span>
        </span>
        <span className="meta">
          {workspace ? <Timer size={13} aria-hidden="true" /> : null}
          {duration}
        </span>
        <span className="meta">
          {workspace ? <FileText size={13} aria-hidden="true" /> : null}
          {sizeText(body.length)}
        </span>
        <span className="spacer" />
        <span className="recorded-chip" data-testid="response-recorded">
          {workspace ? <Lock size={12} aria-hidden="true" /> : null}
          Recorded · {completion.completedAt.toLocaleString()}
          {workspace && recordId !== undefined ? (
            <span className="record-id">#{shortId(recordId)}</span>
          ) : null}
        </span>
      </div>
      {strip}
      <div role="tablist" aria-label="Response" className="tabs">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'body'}
          onClick={() => setTab('body')}
        >
          Body
          {workspace && kind !== 'raw' ? (
            <span className="count" aria-hidden="true">
              {kind.toUpperCase()}
            </span>
          ) : null}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'headers'}
          onClick={() => setTab('headers')}
        >
          Headers <span className="count">{headers.length}</span>
        </button>
        {sent ? (
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'request'}
            onClick={() => {
              setTab('request');
              setRequestShown(true);
            }}
          >
            Request as sent
            <span className="count" aria-hidden="true">
              {sent.headers.length}
            </span>
          </button>
        ) : null}
      </div>
      <div
        role="tabpanel"
        aria-label="Response headers"
        hidden={tab !== 'headers'}
      >
        <HeaderTable testId="response-headers" headers={headers} />
      </div>
      <div role="tabpanel" aria-label="Response body" hidden={tab !== 'body'}>
        <BodyText testId="response-body" body={body} headers={headers} />
      </div>
      {sent && requestShown ? (
        <div
          role="tabpanel"
          aria-label="Request as sent"
          hidden={tab !== 'request'}
        >
          <RequestAsSent request={sent} testId="response-request" />
        </div>
      ) : null}
    </div>
  );
}
