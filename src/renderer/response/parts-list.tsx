import type { StoredBody, StoredFile } from '../../core/call-schema';
import { type PartSummary, createPartScanner } from '../../core/multipart';
import { BODY_PAGE_BYTES } from '../../shared/ipc-contract';
import { pigeon } from '../api';
import { boundaryOf } from '../call-text';
import { errorText, sizeText } from '../text';
import { useEffect, useMemo, useState } from 'react';

// Everything here is rendered as text: request and response content is untrusted (AGENTS.md).

// A stored body, whole, for Edit. Page by page through readBody; a short or failed read is an error.
export async function readWholeBody(body: StoredFile): Promise<Uint8Array> {
  const whole = new Uint8Array(body.length);
  let offset = 0;
  while (offset < body.length) {
    const got = await pigeon.readBody({
      fileId: body.fileId,
      offset,
      length: Math.min(BODY_PAGE_BYTES, body.length - offset),
    });
    if (!got.ok) throw new Error(got.message);
    if (got.bytes.length === 0) {
      throw new Error(`The stored body ${body.fileId} ends early`);
    }
    whole.set(got.bytes, offset);
    offset += got.bytes.length;
  }
  return whole;
}

type PartsOutcome =
  | { state: 'loading' }
  | { state: 'listed'; parts: PartSummary[] }
  | { state: 'failed'; message: string };

function scanInline(bytes: Uint8Array, boundary: string): PartsOutcome {
  try {
    const scanner = createPartScanner(boundary);
    return {
      state: 'listed',
      parts: [...scanner.push(bytes), ...scanner.end()],
    };
  } catch (error) {
    return { state: 'failed', message: errorText(error) };
  }
}

// One line per part, above the raw body. An inline body is scanned here; a stored one is listed by main,
// which reads it a page at a time (describeBody).
export function PartsList({
  testId,
  body,
  headers,
}: {
  testId: string;
  body: StoredBody;
  headers: [string, string][];
}) {
  const boundary = boundaryOf(headers) ?? '';
  const fileId = 'fileId' in body ? body.fileId : null;
  const inline = useMemo(
    () => ('fileId' in body ? null : scanInline(body, boundary)),
    [body, boundary],
  );
  const [stored, setStored] = useState<PartsOutcome>({ state: 'loading' });
  useEffect(() => {
    if (fileId === null) return;
    let current = true;
    setStored({ state: 'loading' });
    pigeon
      .describeBody({ fileId, boundary })
      .then(
        (got): PartsOutcome =>
          got.ok
            ? { state: 'listed', parts: got.parts }
            : { state: 'failed', message: got.message },
        (error: unknown): PartsOutcome => ({
          state: 'failed',
          message: errorText(error),
        }),
      )
      .then((outcome) => {
        if (current) setStored(outcome);
      });
    return () => {
      current = false;
    };
  }, [fileId, boundary]);

  const outcome = inline ?? stored;
  return (
    <section data-testid={testId}>
      <h4>Parts</h4>
      {outcome.state === 'loading' ? <p>Listing parts…</p> : null}
      {outcome.state === 'failed' ? (
        <p className="error">Could not list the parts: {outcome.message}</p>
      ) : null}
      {outcome.state === 'listed' ? (
        <ol>
          {outcome.parts.map((part, index) => (
            <li key={index}>
              {part.filename === undefined
                ? `${part.name} · text · ${sizeText(part.length)}`
                : `${part.name} · ${part.filename} · ${part.contentType ?? 'no type'} · ${sizeText(part.length)}`}
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}
