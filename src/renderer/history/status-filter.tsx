import { ListFilter } from 'lucide-react';
import { type KeyboardEvent, useId, useState } from 'react';
import { byStatus } from '../../core/status';
import type { StatusOption } from '../../shared/ipc-contract';

export function StatusFilter({
  options,
  error,
  selected,
  onChange,
}: {
  options: StatusOption[] | null;
  error: string | null;
  selected: string[];
  onChange: (next: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [active, setActive] = useState(0);
  const listId = useId();
  const labelOf = (value: string) => (value === '' ? 'No response' : value);
  const all = [
    ...(options ?? []),
    ...selected
      .filter((v) => !(options ?? []).some((o) => o.value === v))
      .map((v) => ({ value: v, label: labelOf(v), count: 0 })),
  ].sort((a, b) => byStatus(a.value, b.value));
  const query = text.trim().toLowerCase();
  const shown = all.filter((o) => o.label.toLowerCase().includes(query));
  const activeIndex = Math.min(active, shown.length - 1);
  const toggle = (value: string) =>
    onChange(
      selected.includes(value)
        ? selected.filter((v) => v !== value)
        : [...selected, value],
    );
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setActive(0);
      } else {
        const step = e.key === 'ArrowDown' ? 1 : -1;
        setActive(Math.max(0, Math.min(shown.length - 1, activeIndex + step)));
      }
    } else if (open && (e.key === 'Enter' || (e.key === ' ' && text === ''))) {
      // Space toggles only while nothing is typed, so "No response" can be typed (code review 4).
      const option = shown[activeIndex];
      if (option) {
        e.preventDefault();
        toggle(option.value);
        setText('');
      }
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      close();
    }
  };
  // Text typed to narrow the list goes with it, so the next opening lists every status.
  const close = () => {
    setOpen(false);
    setText('');
  };
  const optionId = (value: string) => `${listId}-${value || 'none'}`;
  const activeOption = open ? shown[activeIndex] : undefined;
  return (
    <div
      className="status-filter"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          close();
        }
      }}
    >
      <div className="status-field">
        <ListFilter size={13} aria-hidden="true" className="status-icon" />
        <span className="status-label" aria-hidden="true">
          Status
        </span>
        {selected.map((value) => (
          <span key={value || 'none'} className="status-chip">
            {labelOf(value)}
            <button
              type="button"
              aria-label={`Remove status ${labelOf(value)}`}
              onClick={() => toggle(value)}
            >
              ×
            </button>
          </span>
        ))}
        <input
          type="text"
          role="combobox"
          aria-label="Filter by status"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={
            activeOption ? optionId(activeOption.value) : undefined
          }
          placeholder={selected.length === 0 ? 'All statuses' : 'Add status…'}
          value={text}
          onClick={() => setOpen(true)}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
        />
        {selected.length > 0 ? (
          <button
            type="button"
            className="status-clear"
            aria-label="Clear status filter"
            onClick={() => onChange([])}
          >
            ×
          </button>
        ) : null}
      </div>
      {open ? (
        <ul
          id={listId}
          role="listbox"
          aria-label="Statuses"
          aria-multiselectable="true"
          className="status-options"
        >
          {shown.map((o, i) => (
            <li
              key={o.value || 'none'}
              id={optionId(o.value)}
              role="option"
              aria-selected={selected.includes(o.value)}
              aria-label={`${o.label} · ${o.count} ${o.count === 1 ? 'call' : 'calls'}`}
              className={i === activeIndex ? 'active' : undefined}
              // Keeps the focus in the field, so the list stays open for the next choice.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                toggle(o.value);
                setActive(i);
              }}
            >
              <span className="status-check" aria-hidden="true">
                {selected.includes(o.value) ? '✓' : ''}
              </span>
              <span className="status-label">{o.label}</span>
              <span className="status-count">{o.count}</span>
            </li>
          ))}
          {shown.length === 0 ? (
            <li className="empty" aria-hidden="true">
              {options === null && !error ? 'Loading…' : 'No matching status'}
            </li>
          ) : null}
        </ul>
      ) : null}
      {error ? (
        <p data-testid="status-filter-error" className="error">
          Statuses could not be loaded: {error}
        </p>
      ) : null}
    </div>
  );
}

// A row per call, as the design's History Row: method badge, path with host and time, status with duration. Rows group
// under the day they were sent. The visible text is split up, so the row's accessible name keeps the whole call.
