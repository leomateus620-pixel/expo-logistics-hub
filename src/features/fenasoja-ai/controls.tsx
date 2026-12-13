import type { ButtonHTMLAttributes } from 'react';
import { ChevronDown, type LucideIcon } from 'lucide-react';

export function Tool({
  label,
  icon: Icon,
  active,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; icon: LucideIcon; active?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={'fa-tool ' + className}
      aria-pressed={active}
      {...props}
    >
      <Icon aria-hidden size={19} strokeWidth={1.85} />
    </button>
  );
}
export function ActionButton({
  icon: Icon,
  children,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon }) {
  return (
    <button type="button" className={'fa-action ' + className} {...props}>
      <Icon aria-hidden size={16} />
      <span>{children}</span>
    </button>
  );
}
export function Disclosure({
  label,
  icon: Icon,
  expanded,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; icon: LucideIcon; expanded: boolean }) {
  return (
    <button type="button" className={'fa-disclosure ' + className} aria-expanded={expanded} {...props}>
      <Icon aria-hidden size={16} />
      <span>{label}</span>
      <ChevronDown className="fa-caret" aria-hidden size={16} />
    </button>
  );
}
