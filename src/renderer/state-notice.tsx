import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

// Screens 03 and 11: a state card — an icon, a lead line saying what happened, and a line saying what it means or what
// to do (system-states). Text only, as everything in the renderer.
export function StateNotice({
  tone,
  icon: Icon,
  lead,
  children,
  testId,
  role,
}: {
  tone: 'info' | 'warn' | 'err';
  icon: LucideIcon;
  lead: ReactNode;
  children?: ReactNode;
  testId?: string;
  role?: 'alert' | 'status';
}) {
  return (
    <section
      className={`form-notice state-notice ${tone}`}
      data-testid={testId}
      role={role}
    >
      <Icon aria-hidden="true" size={15} />
      <div>
        <p className="lead">{lead}</p>
        {children ? <p className="explain">{children}</p> : null}
      </div>
    </section>
  );
}
