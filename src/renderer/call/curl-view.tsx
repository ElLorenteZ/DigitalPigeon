// What Copy as curl produced: the command, and whether it reached the clipboard, or why it could not be built.
export type CurlOutcome =
  | { command: string; copied: boolean }
  | { error: string };

export function CurlView({
  testId,
  outcome,
}: {
  testId: string;
  outcome: CurlOutcome | null;
}) {
  if (!outcome) return null;
  if ('error' in outcome) {
    return (
      <p data-testid={`${testId}-error`} className="error">
        Cannot export as curl: {outcome.error}
      </p>
    );
  }
  return (
    <div>
      <p className="muted">
        {outcome.copied
          ? 'Copied to clipboard — runs the same method, URL, headers and body'
          : 'Select the command to copy it:'}
      </p>
      <pre data-testid={testId}>{outcome.command}</pre>
    </div>
  );
}
