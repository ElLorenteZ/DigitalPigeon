// Which header rows Send would refuse, decided by core's own checks on the request Send builds
// (context/changes/request-editors/plan.md, phase 3). Checking the form as typed would disagree with Send: requestOf
// drops nameless rows and unnamed or unpicked parts, and a multipart body left with no parts is no body.
import {
  InvalidBodyError,
  InvalidHeaderError,
  buildWireRequest,
  checkedHeaderValue,
} from '../../core/wire';
import type { RequestForm } from '../../shared/ipc-contract';
import { requestOf } from './form-state';

export interface RefusedHeader {
  /** The row's index in the form's `headerRows`, as displayed (nameless rows counted). */
  index: number;
  name: string;
  /** The name itself can never be typed: the HTTP client sets or refuses it (transfer-encoding, …). */
  senderOnly: boolean;
  /** What Send would report. */
  message: string;
}

const refusal = (check: () => unknown): Error | undefined => {
  try {
    check();
    return undefined;
  } catch (error) {
    if (
      error instanceof InvalidHeaderError ||
      error instanceof InvalidBodyError
    ) {
      return error;
    }
    throw error;
  }
};

// A name refused with a harmless value, when the same name behind a prefix is accepted, is refused for what it
// names, not for its characters: core keeps that list unexported (wire.ts, REFUSED_NAMES).
const senderOnly = (name: string) =>
  refusal(() => checkedHeaderValue(name, 'x')) !== undefined &&
  refusal(() => checkedHeaderValue(`x-${name}`, 'x')) === undefined;

export function refusedHeaders(form: RequestForm): RefusedHeader[] {
  const sent = requestOf(form);
  const refused: RefusedHeader[] = [];
  form.headerRows.forEach(([name, value], index) => {
    if (name.trim() === '') return;
    const error = refusal(() => checkedHeaderValue(name, value));
    if (error) {
      refused.push({
        index,
        name,
        senderOnly: senderOnly(name),
        message: error.message,
      });
    }
  });
  // The one header refusal that lives in buildWireRequest: a typed Content-Type with a multipart body that encodes,
  // which is any multipart body left with a part after requestOf. Core is asked with one harmless part in place of
  // the parts, so a part that cannot be sent (a body cause) does not hide or replace the header's reason.
  // Not on HEAD: Send refuses HEAD with a body before it looks at Content-Type (wire.ts), so blaming the header would
  // point at the wrong fix (code review 2026-12-08).
  if (
    sent.method !== 'HEAD' &&
    sent.body?.type === 'multipart' &&
    sent.body.parts.length > 0 &&
    sent.headerRows.some(([name]) => name.toLowerCase() === 'content-type')
  ) {
    const error = refusal(() =>
      buildWireRequest({
        ...sent,
        method: 'POST',
        url: 'http://127.0.0.1/',
        // The form's query rows are not needed, and core can throw while encoding them (a lone surrogate); today the
        // Content-Type refusal comes first, but the check must not depend on that order (code review 2026-12-08).
        queryRows: [],
        // Its value is checked per row above; only the name's presence matters here.
        headerRows: [['content-type', 'x']],
        body: {
          type: 'multipart',
          parts: [{ kind: 'field', name: 'a', value: '' }],
        },
      }),
    );
    if (error) {
      form.headerRows.forEach(([name], index) => {
        if (
          name.toLowerCase() === 'content-type' &&
          !refused.some((row) => row.index === index)
        ) {
          refused.push({
            index,
            name,
            senderOnly: false,
            message: error.message,
          });
        }
      });
    }
  }
  refused.sort((a, b) => a.index - b.index);
  return refused;
}
