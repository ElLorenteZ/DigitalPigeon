import { useEffect, useMemo, useState } from 'react';
import type { StoredBody } from '../../core/call-schema';
import {
  type PartSummary,
  createPartScanner,
  multipartBoundary,
} from '../../core/multipart';
import { pigeon } from '../api';
import { errorText, sizeText } from '../text';

export const boundaryOf = (headers: readonly (readonly [string, string])[]) =>
  multipartBoundary(
    headers.find(([name]) => name.toLowerCase() === 'content-type')?.[1] ?? '',
  );
export const isMultipart = (headers: readonly (readonly [string, string])[]) =>
  boundaryOf(headers) !== undefined;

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
