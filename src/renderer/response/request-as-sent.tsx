import type { SendDoc } from '../../core/call-schema';
import { BodyText } from './body-view';
import { HeaderTable } from './header-table';
import { PartsList, isMultipart } from './parts-list';

// The request as it was sent and recorded: headers, the parts of a multipart body, and the body. The call record's
// column and the response's "Request as sent" tab (screen 01) show the same thing.
export function RequestAsSent({
  request,
  testIdPrefix,
}: {
  request: SendDoc['request'];
  /** `call-request` on the call record, `sent-request` under a response. */
  testIdPrefix: string;
}) {
  const { headers, body } = request;
  return (
    <>
      <p className="label">Headers · {headers.length}</p>
      <HeaderTable testId={`${testIdPrefix}-headers`} headers={headers} />
      <p className="label">Body</p>
      {body && isMultipart(headers) ? (
        <PartsList
          testId={`${testIdPrefix}-parts`}
          body={body}
          headers={headers}
        />
      ) : null}
      {body ? (
        <BodyText
          testId={`${testIdPrefix}-body`}
          body={body}
          headers={headers}
        />
      ) : (
        <p className="empty">No body was sent with this request</p>
      )}
    </>
  );
}
