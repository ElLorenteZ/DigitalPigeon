import type { CompletionDoc, SendDoc } from '../../core/call-schema';
import type { SendResult } from '../../shared/ipc-contract';
import type { ReadableCall } from '../call-text';
import { CompletionView } from './completion-view';
import type { ReactNode } from 'react';

export function ResultView({
  result,
  picked,
  deleted,
  strip,
}: {
  result: SendResult | null;
  /** The response on screen is held for deletion (code review of delete-with-undo, 2). */
  deleted: boolean;
  /** A response picked from the strip, while it loads and after. */
  picked: Picked | null;
  strip: ReactNode;
}) {
  if (!result) return null;
  if (!result.ok) {
    return (
      <section data-testid="result" className="error">
        <p>
          {result.error.kind === 'not-recorded'
            ? 'Response received but NOT recorded'
            : 'Not sent'}
          : {result.error.message}
        </p>
        {result.completion ? (
          <CompletionView
            key={result.completion._id}
            completion={result.completion}
            place="workspace"
          />
        ) : null}
      </section>
    );
  }
  const shown = picked ? picked.completion : result.completion;
  if (deleted && !picked) {
    return (
      <section data-testid="result">
        {strip}
        <p className="empty">This response was deleted. Undo keeps it.</p>
      </section>
    );
  }
  return (
    <section data-testid="result">
      {shown ? (
        <CompletionView
          key={shown._id}
          completion={shown}
          strip={strip}
          place="workspace"
          recordId={picked ? picked.sendId : result.send._id}
          request={picked ? picked.request : result.send.request}
        />
      ) : (
        <>
          {strip}
          {picked ? (
            <p className="empty" data-testid="picked-state">
              {pickedText(picked)}
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}

export type Picked = {
  resultId: string;
  sendId: string;
  completion: CompletionDoc | null;
  /** The picked call's request, for the Request as sent tab; null until it loads. */
  request: SendDoc['request'] | null;
  state: 'loading' | 'failed' | ReadableCall['state'];
  message?: string;
};

// What the response area says for a picked call with no completion to show (code review of responses-strip, 3).
function pickedText(picked: Picked): string {
  if (picked.state === 'loading') return 'Loading the response…';
  if (picked.state === 'in-flight') return 'In flight: no response yet';
  if (picked.state === 'failed') {
    return `The response could not be loaded: ${picked.message ?? ''}`;
  }
  return 'No response was recorded for this call';
}
