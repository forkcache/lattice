import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

export function EmptyState({
  icon,
  title,
  hint,
  action,
}: {
  icon?: IconName;
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="lat-empty">
      {icon && (
        <div className="lat-empty-icon">
          <Icon name={icon} size={20} />
        </div>
      )}
      <div className="title">{title}</div>
      {hint && <div className="hint">{hint}</div>}
      {action}
    </div>
  );
}
