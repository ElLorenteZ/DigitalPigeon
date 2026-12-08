// The request body: the type picker on the tab row and the editor for each type.
import { Info } from 'lucide-react';
import type { BodyInput } from '../../core/wire';
import { BodyTextEditor } from './body-text-editor';
import { PartsEditor } from './parts-editor';
import { RowsEditor } from './rows-editor';

export const BODY_TYPES = [
  ['none', 'None'],
  ['json', 'JSON'],
  ['xml', 'XML'],
  ['text', 'Text'],
  ['form', 'Form'],
  ['multipart', 'Multipart'],
] as const;

// JSON, XML and Text share one text box, so changing between them keeps what was typed.
function bodyOfType(type: BodyInput['type'], current: BodyInput): BodyInput {
  if (type === 'none') return { type };
  if (type === 'form') {
    return current.type === 'form' ? current : { type, rows: [] };
  }
  if (type === 'multipart') {
    return current.type === 'multipart' ? current : { type, parts: [] };
  }
  return { type, text: 'text' in current ? current.text : '' };
}

// The body type sits on the request's tab row, as screen 01 draws it. Pressed buttons, not radios: an arrow key on a
// radio changes the type, and the body with it (code review of workspace-shell, 4). It stays rendered on the other
// tabs and is hidden, so its state can be read while the form is out of view (e2e/multipart-edit-failures.spec.ts).
export function BodyTypePicker({
  body,
  hidden,
  onChange,
}: {
  body: BodyInput;
  hidden: boolean;
  onChange: (body: BodyInput) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Body type"
      className="segment body-type"
      hidden={hidden}
    >
      {BODY_TYPES.map(([type, label]) => (
        <button
          key={type}
          type="button"
          data-type={type}
          aria-pressed={body.type === type}
          onClick={() => {
            if (body.type !== type) onChange(bodyOfType(type, body));
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function BodyEditor({
  body,
  replaced,
  onChange,
}: {
  body: BodyInput;
  replaced: number;
  onChange: (body: BodyInput) => void;
}) {
  return (
    <fieldset className="body-editor-fields" aria-label="Body">
      {'text' in body ? (
        <BodyTextEditor
          text={body.text}
          language={body.type === 'text' ? 'plaintext' : body.type}
          replaced={replaced}
          onText={(text) => onChange({ ...body, text })}
        />
      ) : null}
      {body.type === 'form' ? (
        <RowsEditor
          label="Form field"
          addText="Add field"
          rows={body.rows}
          notice={
            <p className="kv-note">
              <Info aria-hidden="true" size={14} />
              Sent with content-type: application/x-www-form-urlencoded unless a
              header sets another.
            </p>
          }
          onChange={(rows) => onChange({ type: 'form', rows })}
        />
      ) : null}
      {body.type === 'multipart' ? (
        <PartsEditor
          parts={body.parts}
          replaced={replaced}
          onChange={(parts) => onChange({ ...body, parts })}
        />
      ) : null}
    </fieldset>
  );
}
