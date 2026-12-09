// Headers as the design's key/value table: names in the accent colour, values beside them, in mono.
export function HeaderTable({
  testId,
  headers,
}: {
  testId: string;
  headers: [string, string][];
}) {
  return (
    <dl data-testid={testId} className="header-table">
      {headers.map(([name, value], index) => (
        <div key={index}>
          <dt>
            {name}
            <span className="sr-only">: </span>
          </dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
