import { FileText, Lock, Timer } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { bodyKind } from '../../core/body-format';
import type { CompletionDoc, SendDoc } from '../../core/call-schema';
import { sizeText } from '../text';
import { BodyText } from './body-view';
import { msText, shortId, statusClass, statusLabel } from './call-text';
import { HeaderTable } from './header-table';
import { RequestAsSent } from './request-as-sent';

// The Body tab's count names what the body is, as screen 01 does: JSON, XML, HTML, or Text for anything else.
const KIND_LABEL = {
  json: 'JSON',
  xml: 'XML',
  html: 'HTML',
  raw: 'Text',
} as const;

// The response as screens 01 and 09 show it: a header row with the status pill, duration, size, and when it was
// recorded with the id of its call, then Body and Headers tabs. Panels stay mounted, so the body editor keeps its place across a switch.
export function CompletionView({
  completion,
  heading = true,
  strip = null,
  recordId,
  request,
  recorded = true,
  layout = 'tabs',
}: {
  /**
   * 'stacked' is screen 02's response column: headers, then the body with Pretty / Raw beside its label. It draws no
   * header row, strip or tabs, so `heading`, `strip`, `recordId`, `request` and `recorded` do not apply to it.
   */
  layout?: 'tabs' | 'stacked';
  completion: CompletionDoc;
  /** False for a response that arrived but could not be stored: it shows no Recorded chip. */
  recorded?: boolean;
  /** The call this response belongs to, named in the Recorded chip. The call record names it in its breadcrumb. */
  recordId?: string;
  /** The responses strip, under the header (slice 7). */
  strip?: ReactNode;
  /** The call record names the column itself, so it leaves this heading out. */
  heading?: boolean;
  /** The request this response answered; adds the "Request as sent" tab (screen 01). */
  request?: SendDoc['request'] | undefined;
}) {
  const [tab, setTab] = useState<'body' | 'headers' | 'request'>('body');
  // Mounted the first time its tab is chosen, then kept: a stored request body is read only when asked for.
  const [requestShown, setRequestShown] = useState(false);
  // The tab row's place for the body's Pretty / Raw switch. Held in state so the body renders into it once it exists.
  const [controls, setControls] = useState<HTMLElement | null>(null);
  const duration = msText(completion.durationMs);
  if ('error' in completion) {
    // A network error (ERR) is recorded too: it shows the Recorded chip and, in the workspace, the request it sent
    // (system-states, carried from response-panel code review).
    return (
      <div className="response">
        <div className="response-header">
          {heading ? <h2>Response</h2> : null}
          <span className="status-pill err">{completion.error.code}</span>
          <span className="spacer" />
          {recorded && layout === 'tabs' ? (
            <span className="recorded-chip" data-testid="response-recorded">
              <Lock size={12} aria-hidden="true" />
              Recorded · {completion.completedAt.toLocaleString()}
              {recordId === undefined ? null : (
                <span className="record-id">#{shortId(recordId)}</span>
              )}
            </span>
          ) : null}
        </div>
        {strip}
        <p data-testid="response-error">
          {completion.error.code}: {completion.error.message} ({duration})
        </p>
        <RedirectList redirects={completion.redirects} />
        {request && layout === 'tabs' ? (
          <>
            {/* One section, so a disclosure rather than a lone tab (code review 1). */}
            <button
              type="button"
              className="secondary"
              aria-expanded={tab === 'request'}
              onClick={() => {
                setTab(tab === 'request' ? 'body' : 'request');
                setRequestShown(true);
              }}
            >
              Request as sent{' '}
              <span className="count">{request.headers.length}</span>
            </button>
            {requestShown ? (
              <div
                role="region"
                aria-label="Request as sent"
                hidden={tab !== 'request'}
              >
                <RequestAsSent request={request} testIdPrefix="sent-request" />
              </div>
            ) : null}
          </>
        ) : null}
      </div>
    );
  }
  const { status, headers, body } = completion.response;
  if (layout === 'stacked') {
    return (
      <div className="response stacked">
        <RedirectList redirects={completion.redirects} />
        <p className="label">Headers · {headers.length}</p>
        <HeaderTable testId="response-headers" headers={headers} />
        <div className="label-row">
          <p className="label">Body</p>
          <span ref={setControls} className="body-controls" />
        </div>
        <BodyText
          testId="response-body"
          body={body}
          headers={headers}
          preview
          controls={controls}
        />
      </div>
    );
  }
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
          <Timer size={13} aria-hidden="true" />
          {duration}
        </span>
        <span className="meta">
          <FileText size={13} aria-hidden="true" />
          {sizeText(body.length)}
        </span>
        <span className="spacer" />
        {recorded ? (
          <span className="recorded-chip" data-testid="response-recorded">
            <Lock size={12} aria-hidden="true" />
            Recorded · {completion.completedAt.toLocaleString()}
            {recordId === undefined ? null : (
              <span className="record-id">#{shortId(recordId)}</span>
            )}
          </span>
        ) : null}
      </div>
      {strip}
      <RedirectList redirects={completion.redirects} />
      <div className="tab-row">
        <div role="tablist" aria-label="Response" className="tabs">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'body'}
            onClick={() => setTab('body')}
          >
            Body <span className="count">{KIND_LABEL[bodyKind(headers)]}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'headers'}
            onClick={() => setTab('headers')}
          >
            Headers <span className="count">{headers.length}</span>
          </button>
          {request ? (
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'request'}
              onClick={() => {
                setTab('request');
                setRequestShown(true);
              }}
            >
              Request as sent{' '}
              <span className="count">{request.headers.length}</span>
            </button>
          ) : null}
        </div>
        <span
          ref={setControls}
          className="tab-controls"
          hidden={tab !== 'body'}
        />
      </div>
      <div
        role="tabpanel"
        aria-label="Response headers"
        hidden={tab !== 'headers'}
      >
        <HeaderTable testId="response-headers" headers={headers} />
      </div>
      <div role="tabpanel" aria-label="Response body" hidden={tab !== 'body'}>
        <BodyText
          testId="response-body"
          body={body}
          headers={headers}
          preview
          controls={controls}
        />
      </div>
      {request && requestShown ? (
        <div
          role="tabpanel"
          aria-label="Request as sent"
          hidden={tab !== 'request'}
        >
          <RequestAsSent request={request} testIdPrefix="sent-request" />
        </div>
      ) : null}
    </div>
  );
}

/**
 * The redirects a call followed before its response (follow-redirects): for each, the status that led on and the
 * request sent next. Nothing when none were followed.
 */
function RedirectList({
  redirects,
}: {
  redirects: CompletionDoc['redirects'];
}) {
  if (!redirects || redirects.length === 0) return null;
  return (
    <ol
      className="redirects"
      data-testid="redirects"
      aria-label="Redirects followed"
    >
      {redirects.map((hop, i) => (
        <li key={i}>
          <span className="status-pill">{hop.status}</span> {hop.method}{' '}
          {hop.url}
          {hop.sentBody ? ' · body sent again' : ''}
        </li>
      ))}
    </ol>
  );
}
