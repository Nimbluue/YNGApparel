/**
 * Signature Button System — Architectural Flush-Rail Studio.
 * Sudut presisi (`rounded-[2px]`), border 1px, tipografi uppercase terkontrol, dan tekanan taktil 180ms.
 */
import { type ButtonHTMLAttributes, type ReactNode } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'icon' | 'crimson';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: 'sm' | 'md';
  loading?: boolean;
  children: ReactNode;
}

const BASE_CLASSES =
  'inline-flex items-center justify-center rounded-[2px] border font-display text-xs font-medium uppercase tracking-[0.08em] transition-[background-color,border-color,color,transform] duration-[180ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2';

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'border-ink bg-ink text-white hover:border-crimson hover:bg-crimson focus-visible:outline-ink',
  secondary:
    'border-line-strong bg-white text-ink hover:border-ink hover:bg-parchment focus-visible:outline-ink',
  ghost: 'border-transparent bg-transparent text-ink hover:bg-parchment focus-visible:outline-ink',
  danger:
    'border-crimson bg-crimson text-white hover:border-crimson-hover hover:bg-crimson-hover focus-visible:outline-crimson',
  crimson:
    'border-crimson bg-crimson text-white hover:border-crimson-hover hover:bg-crimson-hover focus-visible:outline-crimson',
  icon: 'border-line bg-white text-ink hover:border-ink hover:bg-parchment focus-visible:outline-ink',
};

const SIZE_CLASSES: Record<NonNullable<ButtonProps['size']>, string> = {
  sm: 'min-h-touch px-4 py-2',
  md: 'min-h-touch px-6 py-2.5',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  children,
  className = '',
  disabled,
  type = 'button',
  ...props
}: ButtonProps) {
  const sizeClass =
    variant === 'icon' ? 'h-10 w-10 min-h-[40px] min-w-[40px] p-0' : SIZE_CLASSES[size];

  return (
    <button
      {...props}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`${BASE_CLASSES} ${VARIANT_CLASSES[variant]} ${sizeClass} ${className}`}
    >
      {loading ? (
        <span className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
          />
          {children}
        </span>
      ) : (
        children
      )}
    </button>
  );
}
