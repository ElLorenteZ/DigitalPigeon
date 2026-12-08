// Name/value rows: query parameters, headers and form fields, as screen 07 draws them: a NAME / VALUE head, a remove
// × per row, an "Add …" link and an optional notice under the table.
import { Plus, X } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Row } from './form-state';

export function RowsEditor({
  label,
  addText,
  rows,
  refused,
  notice,
  onChange,
}: {
  /** Names the rows' inputs (`{label} name {n}`) and remove buttons (`Remove {label} {n}`, lower-cased). */
  label: string;
  /** The add link's text, as screen 07 draws it. */
  addText: string;
  rows: Row[];
  /** Rows Send would refuse, by index, and the notice that says why (screen 07: outlined red). */
  refused?: { indexes: ReadonlySet<number>; noticeId: string };
  notice?: ReactNode;
  onChange: (rows: Row[]) => void;
}) {
  const update = (index: number, column: 0 | 1, value: string) =>
    onChange(
      rows.map((row, i) =>
        i === index ? (column === 0 ? [value, row[1]] : [row[0], value]) : row,
      ),
    );
  return (
    <fieldset className="kv-table">
      <legend className="sr-only">{label}</legend>
      {rows.length > 0 ? (
        <div className="kv-head" aria-hidden="true">
          <span>Name</span>
          <span>Value</span>
        </div>
      ) : null}
      {rows.map((row, index) => {
        const invalid = refused?.indexes.has(index) ?? false;
        const marks = invalid
          ? { 'aria-invalid': true, 'aria-describedby': refused?.noticeId }
          : {};
        return (
          <div key={index} className={invalid ? 'kv-row refused' : 'kv-row'}>
            <input
              className="kv-name"
              aria-label={`${label} name ${index + 1}`}
              value={row[0]}
              onChange={(e) => update(index, 0, e.target.value)}
              {...marks}
            />
            <input
              className="kv-value"
              aria-label={`${label} value ${index + 1}`}
              value={row[1]}
              onChange={(e) => update(index, 1, e.target.value)}
              {...marks}
            />
            <button
              type="button"
              className="kv-remove"
              aria-label={`Remove ${label.toLowerCase()} ${index + 1}`}
              onClick={() => onChange(rows.filter((_, i) => i !== index))}
            >
              <X aria-hidden="true" size={14} />
            </button>
          </div>
        );
      })}
      <button
        type="button"
        className="kv-add"
        onClick={() => onChange([...rows, ['', '']])}
      >
        <Plus aria-hidden="true" size={14} />
        {addText}
      </button>
      {notice}
    </fieldset>
  );
}
