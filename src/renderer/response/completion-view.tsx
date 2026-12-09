import type { CompletionDoc } from '../../core/call-schema';
import { statusClass, statusLabel } from '../call-text';
import { sizeText } from '../text';
import { BodyText } from './body-text';
import { HeaderTable } from './header-table';
import { type ReactNode, useState } from 'react';

// The response as screen 01 shows it: a header row with the status pill, duration, size and when it was recorded, then
// Body and Headers tabs. Panels stay mounted, so the body editor keeps its place across a switch.
export function CompletionView({
  completion,
  heading = true,
  strip = null,
}: {
  completion: CompletionDoc;
  /** The responses strip, under the header (slice 7). */
  strip?: ReactNode;
  /** The call record names the column itself, so it leaves this heading out. */
  heading?: boolean;
}) {
  const [tab, setTab] = useState<'body' | 'headers'>('body');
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
        <span className="meta">{duration}</span>
        <span className="meta">{sizeText(body.length)}</span>
        <span className="spacer" />
        <span className="recorded-chip">
          Recorded · {completion.completedAt.toLocaleString()}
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
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'headers'}
          onClick={() => setTab('headers')}
        >
          Headers <span className="count">{headers.length}</span>
        </button>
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
    </div>
  );
}
