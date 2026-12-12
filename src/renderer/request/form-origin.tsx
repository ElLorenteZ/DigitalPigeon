// Where an unlinked form came from, and what the request header says about it (screens 10 and 11;
// context/changes/request-header-bar/plan.md, phases 3 and 4). An Edit copy shows a banner naming its call and, until
// a response belongs to it, "Not sent yet" where the response would be.
import {
  ArrowUpRight,
  Crosshair,
  FolderTree,
  PencilLine,
  Send,
} from 'lucide-react';
import type { CallOrigin, TemplateOrigin } from './form-state';
import { sentText, templateTrail } from './form-state';
import { shortId } from '../response/call-text';

export function EditBanner({
  origin,
  status,
  onOpen,
}: {
  origin: CallOrigin;
  /** The copied call's status now: it may have completed since the Edit. */
  status: string;
  onOpen: () => void;
}) {
  return (
    <section
      className="edit-banner"
      data-testid="edit-banner"
      aria-label="Editing a copy"
    >
      <PencilLine aria-hidden="true" size={15} />
      <div className="text">
        <p className="line">
          <span className="lead">Editing a copy of</span>{' '}
          <code>call #{shortId(origin.sendId)}</code>{' '}
          <span className="what">
            · {origin.method} {origin.path} · {status} ·{' '}
            {sentText(origin.sentAt, new Date())}
          </span>
        </p>
        <p className="explain">
          The recorded call stays as it was. Send creates a new call. Save makes
          a new saved request from this form.
        </p>
      </div>
      <button type="button" className="icon-button" onClick={onOpen}>
        <ArrowUpRight aria-hidden="true" size={13} />
        Open the call
      </button>
    </section>
  );
}

export function NotSentPanel({
  explain = 'Send records a new call and shows its response here. The call this copy came from is not changed.',
}: {
  /** The Edit copy's line by default; an opened saved request with no call names no copy (saved-last-response). */
  explain?: string;
}) {
  return (
    <section className="not-sent" data-testid="not-sent">
      <Send aria-hidden="true" size={18} />
      <p className="title">Not sent yet</p>
      <p className="explain">{explain}</p>
    </section>
  );
}

export function TemplateNotice({ origin }: { origin: TemplateOrigin }) {
  return (
    <section className="form-notice info" data-testid="template-notice">
      <FolderTree aria-hidden="true" size={15} />
      <div>
        <p className="lead">From {templateTrail(origin)}</p>
        <p className="explain">
          Opened unlinked: editing never changes the template, and re-importing
          the spec replaces it. Save makes a saved request.
        </p>
      </div>
    </section>
  );
}

/** Screen 11, "Full URL recorded under an environment": the select moved to the environment the URL belongs to. */
export function DetectedNotice({ name }: { name: string }) {
  return (
    <section className="form-notice detected" data-testid="detected-notice">
      <Crosshair aria-hidden="true" size={15} />
      <div>
        <p className="lead">
          Recorded under {name} · selector moved to {name}
        </p>
        <p className="explain">
          The URL starts with {name}&apos;s base address. The longest matching
          base address wins; with no match the selector stays.
        </p>
      </div>
    </section>
  );
}
