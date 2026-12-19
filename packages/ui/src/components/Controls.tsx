import type { ButtonHTMLAttributes, InputHTMLAttributes, MouseEvent as ReactMouseEvent } from 'react';
import { Icon, type IconName } from './Icon';

type Variant = 'ghost' | 'primary' | 'secondary' | 'danger';

export function Button({
  variant = 'ghost',
  icon,
  count,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  icon?: IconName;
  count?: string | number;
}) {
  return (
    <button
      type="button"
      className={`lat-btn ${variant === 'ghost' ? '' : variant} ${className ?? ''}`}
      {...rest}
    >
      {icon && <Icon name={icon} size={14} />}
      {children}
      {count !== undefined && <span className="count">{count}</span>}
    </button>
  );
}

export function IconButton({
  icon,
  label,
  size = 15,
  active,
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: IconName;
  label: string;
  size?: number;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      className={`lat-iconbtn ${active ? 'on' : ''} ${className ?? ''}`}
      title={label}
      aria-label={label}
      {...rest}
    >
      <Icon name={icon} size={size} />
    </button>
  );
}

export function SearchInput({
  value,
  onChange,
  placeholder,
  className,
  autoFocus,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
}) {
  return (
    <label className={`lat-search ${className ?? ''}`}>
      <Icon name="search" size={13} />
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        autoFocus={autoFocus}
        spellCheck={false}
      />
      {value && (
        <button
          type="button"
          className="lat-iconbtn"
          style={{ width: 16, height: 16 }}
          onClick={() => onChange('')}
          aria-label="Clear"
        >
          <Icon name="close" size={11} />
        </button>
      )}
    </label>
  );
}

export function TextInput({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`lat-input ${className ?? ''}`} {...rest} />;
}

export function Checkbox({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean, event: ReactMouseEvent<HTMLButtonElement>) => void;
  label?: string;
}) {
  return (
    <button
      type="button"
      className={`lat-check ${checked ? 'on' : ''}`}
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={(event) => onChange(!checked, event)}
    />
  );
}

export function Loading({ label }: { label: string }) {
  return (
    <div className="lat-empty">
      <span className="lat-spinner" />
      <span>{label}</span>
    </div>
  );
}
