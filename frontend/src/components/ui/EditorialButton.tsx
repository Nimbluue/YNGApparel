import type { MouseEventHandler, ReactNode } from 'react';
import { Link } from 'react-router-dom';

export interface EditorialButtonProps {
  variant?: 'primary' | 'crimson' | 'danger' | 'secondary' | 'ghost' | 'inverse' | 'outlineInverse';
  size?: 'md' | 'sm';
  fullWidth?: boolean;
  to?: string;
  state?: unknown;
  type?: 'button' | 'submit' | 'reset';
  onClick?: MouseEventHandler<HTMLElement>;
  disabled?: boolean;
  loading?: boolean;
  className?: string;
  ariaLabel?: string;
  children: ReactNode;
}

/**
 * Tombol editorial arsitektural (`rounded-[2px]`) dengan tekanan taktil presisi (`active:scale-[0.985]`) dan transisi 180ms.
 */
export function EditorialButton({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  to,
  state,
  type = 'button',
  onClick,
  disabled = false,
  loading = false,
  className = '',
  ariaLabel,
  children,
}: EditorialButtonProps) {
  const isDisabled = disabled || loading;

  const sizeClasses =
    size === 'sm' ? 'h-10 min-h-[40px] px-4 text-xs' : 'h-12 min-h-[48px] px-6 text-xs';

  const variantClasses =
    variant === 'crimson' || variant === 'danger'
      ? 'border border-crimson bg-crimson text-white hover:border-crimson-hover hover:bg-crimson-hover focus-visible:outline-crimson'
      : variant === 'primary'
        ? 'border border-ink bg-ink text-white hover:border-crimson hover:bg-crimson focus-visible:outline-ink'
        : variant === 'secondary'
          ? 'border border-line-strong bg-white text-ink hover:border-ink hover:bg-parchment focus-visible:outline-ink'
          : variant === 'inverse'
            ? 'border border-white bg-white text-obsidian hover:border-parchment hover:bg-parchment focus-visible:outline-white'
            : variant === 'outlineInverse'
              ? 'border border-white/25 bg-transparent text-white hover:border-white/50 hover:bg-white/10 focus-visible:outline-white'
              : 'border border-transparent bg-transparent text-ink underline-offset-4 hover:text-crimson hover:underline focus-visible:outline-ink';

  const baseClasses = [
    'group relative inline-flex items-center justify-center gap-2 rounded-[2px] font-display font-medium uppercase tracking-[0.08em] transition-[background-color,border-color,color,transform] duration-[180ms] ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-2 focus-visible:outline-offset-2',
    sizeClasses,
    variantClasses,
    fullWidth ? 'w-full' : '',
    isDisabled ? 'cursor-not-allowed opacity-40' : 'cursor-pointer active:scale-[0.985]',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  if (to && !isDisabled) {
    return (
      <Link to={to} state={state} onClick={onClick} aria-label={ariaLabel} className={baseClasses}>
        {children}
      </Link>
    );
  }

  return (
    <button
      type={type}
      disabled={isDisabled}
      onClick={onClick}
      aria-label={ariaLabel}
      aria-busy={loading || undefined}
      className={baseClasses}
    >
      {children}
    </button>
  );
}
