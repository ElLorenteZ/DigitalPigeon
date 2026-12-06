// The request bar (screen 01, "Request Bar"): the method and the URL in one field, the URL drawn in runs — the
// environment's base dimmed before a path, the path bright, the query violet — then curl and Send
// (context/changes/request-header-bar/plan.md, phase 1).
//
// The URL stays a real input labelled "URL": its text is transparent and an aria-hidden copy behind it draws the
// runs, scrolled with it. The base is not part of the input's value; it is drawn before the field.
import { Send as SendIcon, Terminal } from 'lucide-react';
import { useLayoutEffect, useRef } from 'react';
import { METHODS, type SendInput } from '../../shared/ipc-contract';
import { urlRuns } from './form-state';

type Method = SendInput['method'];

export function RequestBar({
  method,
  url,
  environment,
  onMethod,
  onUrl,
  canSend,
  inFlight,
  onCancel,
  onCopyCurl,
}: {
  method: Method;
  url: string;
  /** The environment the select shows; its base is drawn before a path. */
  environment: { baseUrl: string } | undefined;
  onMethod: (method: Method) => void;
  onUrl: (url: string) => void;
  canSend: boolean;
  inFlight: boolean;
  onCancel: () => void;
  onCopyCurl: () => void;
}) {
  const runs = urlRuns(url, environment);
  const input = useRef<HTMLInputElement>(null);
  const mirror = useRef<HTMLDivElement>(null);
  // The copy follows the input's horizontal scroll, so a URL longer than the field stays aligned with the caret.
  const follow = () => {
    if (input.current && mirror.current) {
      mirror.current.scrollLeft = input.current.scrollLeft;
    }
  };
  useLayoutEffect(follow);
  return (
    <div className="request-bar">
      <div className="url-field">
        <select
          aria-label="Method"
          className="method-select"
          data-method={method}
          value={method}
          onChange={(e) => onMethod(e.target.value as Method)}
        >
          {METHODS.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
        {runs.base === undefined ? null : (
          <span className="url-base" data-testid="url-base" aria-hidden="true">
            {runs.base}
          </span>
        )}
        <div
          className={runs.base === undefined ? 'url-box' : 'url-box after-base'}
        >
          <div ref={mirror} className="url-mirror" aria-hidden="true">
            {runs.extra === undefined ? null : (
              <span className="url-extra">{runs.extra}</span>
            )}
            <span className="url-path">{runs.path}</span>
            {runs.query === undefined ? null : (
              <span className="url-query">{runs.query}</span>
            )}
          </div>
          <input
            ref={input}
            aria-label="URL"
            className="url"
            placeholder="https://… or /path, sent to the environment"
            spellCheck={false}
            value={url}
            onChange={(e) => onUrl(e.target.value)}
            onScroll={follow}
            onSelect={follow}
            onKeyDown={follow}
            onKeyUp={follow}
            onInput={follow}
          />
        </div>
      </div>
      <button
        type="button"
        className="secondary icon-button"
        onClick={onCopyCurl}
      >
        <Terminal aria-hidden="true" size={14} />
        {/* The name stays "Copy as curl" (5 spec uses) through content, not aria-label: a label would also match
            getByLabel('URL'), which matches "curl" as a substring. */}
        <span>
          <span className="sr-only">Copy as </span>curl
        </span>
      </button>
      {inFlight ? (
        <button type="button" className="primary" onClick={onCancel}>
          Cancel
        </button>
      ) : (
        <button
          type="submit"
          className="primary icon-button"
          disabled={!canSend}
        >
          <SendIcon aria-hidden="true" size={15} />
          Send
        </button>
      )}
    </div>
  );
}
