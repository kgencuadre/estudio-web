import type { ComponentProps } from 'react';
import { FOCUS_RING } from './styles';

const VARIANTS = {
  primary: 'bg-ui-brand text-ui-on-brand hover:bg-ui-brand-hover',
  secondary: 'border border-ui-border-strong text-ui-text hover:bg-ui-surface-2',
  danger: 'bg-ui-danger text-ui-on-danger hover:opacity-90',
  quiet: 'text-ui-muted hover:bg-ui-surface-2 hover:text-ui-text',
};

export type ButtonVariant = keyof typeof VARIANTS;

export const buttonClass = (variant: ButtonVariant = 'primary') =>
  `inline-flex min-h-(--ui-tap) min-w-(--ui-tap) cursor-pointer items-center justify-center gap-2 rounded-ui-sm px-4 py-2 font-ui text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${VARIANTS[variant]} ${FOCUS_RING}`;

export function Button({ variant = 'primary', loading = false, disabled, type = 'button', className = '', children, ...rest }: ComponentProps<'button'> & { variant?: ButtonVariant; loading?: boolean }) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`${buttonClass(variant)} ${className}`}
      {...rest}
    >
      {loading && <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" />}
      {children}
    </button>
  );
}
