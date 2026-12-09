import { Check, ChevronsUpDown, Layers, Settings2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { EnvironmentView } from '../../shared/ipc-contract';
import { environmentColour } from './environment-colour';

/** The name a choice is read out and listed by: the select's option labels, kept so the specs keep their names. */
export const environmentLabel = (e: EnvironmentView | undefined) =>
  e ? `${e.name} — ${e.baseUrl}` : 'All environments';

// Screens 01 and 09: the title-bar pill shows the selected environment; it opens a list of choices, "Manage
// environments…" and a hint. One choice is selected, so the list is a listbox (environment-pill, D3).
export function EnvironmentMenu({
  environments,
  environmentId,
  onChoose,
  onManage,
}: {
  environments: EnvironmentView[];
  environmentId: string | null;
  /** Called only when the user picks a choice, as the select's onChange was. */
  onChoose: (id: string | null) => void;
  onManage: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLButtonElement>(null);
  const selected = environments.find((e) => e.id === environmentId);
  const choices: (EnvironmentView | undefined)[] = [undefined, ...environments];
  const selectedIndex = selected ? environments.indexOf(selected) + 1 : 0;

  useEffect(() => {
    if (!open) return;
    const outside = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', outside);
    return () => document.removeEventListener('mousedown', outside);
  }, [open]);

  useEffect(() => {
    if (open) list.current?.focus();
  }, [open]);

  const close = () => {
    setOpen(false);
    pill.current?.focus();
  };
  const choose = (index: number) => {
    const choice = choices[index];
    close();
    onChoose(choice ? choice.id : null);
  };

  return (
    <div className="environment-menu" ref={root}>
      <button
        ref={pill}
        type="button"
        className="environment-pill"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Environment: ${selected ? selected.name : 'All environments'}`}
        data-environment-id={selected ? selected.id : ''}
        data-environment-label={environmentLabel(selected)}
        onClick={() => {
          setActive(selectedIndex);
          setOpen((current) => !current);
        }}
      >
        {selected ? (
          <>
            <span
              className={`env-dot ${environmentColour(selected.name)}`}
              aria-hidden="true"
            />
            <span className="env-name">{selected.name}</span>
            <span className="env-base">{selected.baseUrl}</span>
          </>
        ) : (
          <>
            <Layers size={13} aria-hidden="true" />
            <span className="env-name">All environments</span>
          </>
        )}
        <ChevronsUpDown size={13} aria-hidden="true" />
      </button>
      {open ? (
        <div className="environment-popup">
          <div
            ref={list}
            role="listbox"
            aria-label="Environments"
            tabIndex={-1}
            aria-activedescendant={`environment-option-${active}`}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') {
                event.preventDefault();
                setActive((i) => Math.min(i + 1, choices.length - 1));
              } else if (event.key === 'ArrowUp') {
                event.preventDefault();
                setActive((i) => Math.max(i - 1, 0));
              } else if (event.key === 'Home') {
                event.preventDefault();
                setActive(0);
              } else if (event.key === 'End') {
                event.preventDefault();
                setActive(choices.length - 1);
              } else if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                choose(active);
              } else if (event.key === 'Escape') {
                event.preventDefault();
                close();
              } else if (event.key === 'Tab') {
                setOpen(false);
              }
            }}
          >
            {choices.map((choice, index) => {
              const isSelected = index === selectedIndex;
              return (
                <div
                  key={choice ? choice.id : ''}
                  id={`environment-option-${index}`}
                  role="option"
                  aria-selected={isSelected}
                  aria-label={environmentLabel(choice)}
                  data-environment-id={choice ? choice.id : ''}
                  className={`environment-option${index === active ? ' active' : ''}${index === 0 ? ' all' : ''}`}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => choose(index)}
                >
                  {choice ? (
                    <span
                      className={`env-dot ${environmentColour(choice.name)}`}
                      aria-hidden="true"
                    />
                  ) : (
                    <Layers size={14} aria-hidden="true" />
                  )}
                  <span className="env-info">
                    <span className="env-name">
                      {choice ? choice.name : 'All environments'}
                    </span>
                    <span className="env-base">
                      {choice
                        ? choice.baseUrl
                        : 'every call, whatever it was sent to'}
                    </span>
                  </span>
                  {isSelected ? (
                    <Check size={14} aria-hidden="true" className="env-check" />
                  ) : null}
                </div>
              );
            })}
          </div>
          <button
            type="button"
            className="environment-manage"
            onClick={() => {
              setOpen(false);
              onManage();
            }}
          >
            <Settings2 size={14} aria-hidden="true" />
            Manage environments…
          </button>
          <p className="environment-hint">
            History, responses and search show the selected environment. A /
            path is sent to its base address.
          </p>
        </div>
      ) : null}
    </div>
  );
}
