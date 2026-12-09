import type { SendDoc } from '../../core/call-schema';
import { isMultipart } from '../call-text';
import { BodyText } from './body-text';
import { HeaderTable } from './header-table';
import { PartsList } from './parts-list';

// The request a call sent, as recorded: its headers, then its parts and body. The call record shows it as a column;
// the workspace shows it under the response's Request as sent tab.
export function RequestAsSent({
  request,
  testId,
}: {
  request: SendDoc['request'];
  /** Prefix for the test ids: `<testId>-headers`, `-parts`, `-body`. */
  testId: string;
}) {
  const { headers, body } = request;
  return (
    <>
      <p className="label">Headers · {headers.length}</p>
      <HeaderTable testId={`${testId}-headers`} headers={headers} />
      <p className="label">Body</p>
      {body && isMultipart(headers) ? (
        <PartsList testId={`${testId}-parts`} body={body} headers={headers} />
      ) : null}
      {body ? (
        <BodyText testId={`${testId}-body`} body={body} headers={headers} />
      ) : (
        <p className="empty">No body was sent with this request</p>
      )}
    </>
  );
}
