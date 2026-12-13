// The request form: request bar, notice, the Query / Headers / Body tabs (screens 01 and 07).
import { Ban } from 'lucide-react';
import { type ReactNode, useId, useState } from 'react';
import type { RequestForm as Form } from '../../shared/ipc-contract';
import { BODY_TYPES, BodyEditor, BodyTypePicker } from './body-editor';
import { RequestBar } from './request-bar';
import { refusedHeaders } from './header-check';
import { RowsEditor } from './rows-editor';

export function RequestForm({
  form,
  replaced,
  environment,
  notice,
  onChange,
  canSend,
  inFlight,
  onSend,
  onCancel,
  onCopyCurl,
}: {
  form: Form;
  /** formIdentity: changes when the form is replaced, not when it is typed in. */
  replaced: number;
  /** The environment the select shows: its base is drawn before a path URL. */
  environment: { baseUrl: string } | undefined;
  /** Shown under the request bar: where the form came from, or where its last send was recorded (screen 11). */
  notice: ReactNode;
  onChange: (form: Form) => void;
  canSend: boolean;
  inFlight: boolean;
  onSend: () => void;
  onCancel: () => void;
  onCopyCurl: () => void;
}) {
  // Screen 01 opens on Body. Panels stay mounted while hidden, so what was typed and the editor survive a switch.
  const [tab, setTab] = useState<'query' | 'headers' | 'body'>('body');
  const body = form.body ?? { type: 'none' };
  // Marked while typing, from core's own checks on what Send would build; Send itself is unchanged (plan, phase 4).
  const refused = refusedHeaders(form);
  const first = refused[0];
  const refusedNoticeId = useId();
  const tabs = [
    ['query', 'Query', String(form.queryRows.length)],
    ['headers', 'Headers', String(form.headerRows.length)],
    ['body', 'Body', BODY_TYPES.find(([t]) => t === body.type)?.[1] ?? ''],
  ] as const;
  return (
    <form
      className="request-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!inFlight) onSend();
      }}
    >
      <RequestBar
        method={form.method}
        url={form.url}
        environment={environment}
        onMethod={(method) => onChange({ ...form, method })}
        onUrl={(url) => onChange({ ...form, url })}
        canSend={canSend}
        inFlight={inFlight}
        onCancel={onCancel}
        onCopyCurl={onCopyCurl}
      />
      {notice}
      <div className="tab-row">
        <div role="tablist" aria-label="Request" className="tabs">
          {tabs.map(([id, label, count]) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`request-tab-${id}`}
              aria-selected={tab === id}
              aria-controls={`request-panel-${id}`}
              onClick={() => setTab(id)}
            >
              {label} <span className="count">{count}</span>
            </button>
          ))}
        </div>
        <BodyTypePicker
          body={body}
          hidden={tab !== 'body'}
          onChange={(next) => onChange({ ...form, body: next })}
        />
        {/* follow-redirects: on unless switched off; saved with the request. */}
        <label className="follow-redirects">
          <input
            type="checkbox"
            checked={form.followRedirects ?? true}
            onChange={(e) =>
              onChange({ ...form, followRedirects: e.target.checked })
            }
          />
          Follow redirects
        </label>
      </div>
      <div
        role="tabpanel"
        id="request-panel-query"
        aria-label="Query"
        hidden={tab !== 'query'}
      >
        <RowsEditor
          label="Query"
          addText="Add parameter"
          rows={form.queryRows}
          onChange={(queryRows) => onChange({ ...form, queryRows })}
        />
      </div>
      <div
        role="tabpanel"
        id="request-panel-headers"
        aria-label="Headers"
        hidden={tab !== 'headers'}
      >
        <RowsEditor
          label="Header"
          addText="Add header"
          rows={form.headerRows}
          refused={{
            indexes: new Set(refused.map((row) => row.index)),
            noticeId: refusedNoticeId,
          }}
          notice={
            first ? (
              <p
                className="kv-refused"
                id={refusedNoticeId}
                data-testid="refused-header"
              >
                <Ban aria-hidden="true" size={15} />
                <span>
                  {first.senderOnly
                    ? `Not sent: ${first.name} is set by the sender, not typed. Remove it to send — nothing was recorded.`
                    : `Not sent: ${first.message}`}
                </span>
              </p>
            ) : null
          }
          onChange={(headerRows) => onChange({ ...form, headerRows })}
        />
      </div>
      <div
        role="tabpanel"
        id="request-panel-body"
        aria-label="Body"
        hidden={tab !== 'body'}
      >
        <BodyEditor
          body={body}
          replaced={replaced}
          onChange={(next) => onChange({ ...form, body: next })}
        />
      </div>
    </form>
  );
}
