import { AnimatePresence, motion } from 'framer-motion';
import { useState, type MouseEventHandler, type ReactNode, type Ref } from 'react';
import { Link } from 'react-router-dom';
import { PANEL_TRANSITION } from '../../utils/motion';

const MotionLink = motion.create(Link);

export interface IconTooltipProps {
  label: string;
  children: ReactNode;
  onClick?: MouseEventHandler<HTMLElement>;
  to?: string;
  href?: string;
  state?: unknown;
  badge?: number;
  badgeVariant?: 'default' | 'crimson';
  ariaExpanded?: boolean;
  ariaControls?: string;
  ariaHaspopup?: boolean | 'menu' | 'listbox' | 'tree' | 'grid' | 'dialog';
  buttonRef?: Ref<HTMLButtonElement>;
  className?: string;
  tone?: 'light' | 'dark' | 'headerDark';
  tooltipPosition?: 'bottom' | 'top' | 'left';
  tooltipAlign?: 'center' | 'right';
  compact?: boolean;
  showTooltipWhenDisabled?: boolean;
  hideTooltip?: boolean;
  disabled?: boolean;
}

/**
 * Pembungkus tombol/tautan ikon dengan tactile hover/tap presisi dan tooltip ringkas.
 */
export function IconTooltip({
  label,
  children,
  onClick,
  to,
  href,
  state,
  badge,
  badgeVariant = 'default',
  ariaExpanded,
  ariaControls,
  ariaHaspopup,
  buttonRef,
  className = '',
  tone = 'light',
  tooltipPosition = 'bottom',
  tooltipAlign = 'center',
  compact = false,
  showTooltipWhenDisabled = false,
  hideTooltip = false,
  disabled = false,
}: IconTooltipProps) {
  const [visible, setVisible] = useState(false);

  const hasBadge = typeof badge === 'number' && badge > 0;
  const accessibleLabel = hasBadge ? `${label} (${badge})` : label;

  const hasCustomText = /\btext-/.test(className);
  const hasCustomHoverBg = /\bhover:bg-/.test(className);

  const toneClasses =
    tone === 'headerDark'
      ? [
          hasCustomText ? '' : 'text-neutral-300 hover:text-white',
          hasCustomHoverBg ? '' : 'hover:bg-white/10',
          'focus-visible:ring-white',
        ]
          .filter(Boolean)
          .join(' ')
      : tone === 'dark'
        ? 'border border-white/15 bg-obsidian text-white shadow-lg hover:bg-obsidian-elevated focus-visible:ring-white'
        : [
            hasCustomText ? '' : 'text-ink',
            hasCustomHoverBg ? '' : 'hover:bg-parchment',
            'focus-visible:ring-ink',
          ]
            .filter(Boolean)
            .join(' ');

  const triggerClasses = [
    'relative inline-flex items-center justify-center rounded-sm transition-colors duration-[180ms] focus:outline-none focus-visible:outline-none focus-visible:ring-1',
    compact ? '' : 'min-h-touch min-w-touch',
    disabled ? 'cursor-not-allowed opacity-40' : '',
    toneClasses,
    className || 'h-11 w-11',
  ]
    .filter(Boolean)
    .join(' ');

  const badgeToneClasses =
    badgeVariant === 'crimson'
      ? tone === 'headerDark' || tone === 'dark'
        ? 'bg-crimson text-white ring-2 ring-obsidian'
        : 'bg-crimson text-white ring-2 ring-surface'
      : tone === 'headerDark'
        ? 'bg-white text-obsidian ring-2 ring-obsidian'
        : 'bg-ink text-white ring-2 ring-surface';

  const tooltipPositionClass =
    tooltipPosition === 'left'
      ? 'right-full top-1/2 z-50 mr-2 -translate-y-1/2'
      : tooltipPosition === 'top'
        ? tooltipAlign === 'right'
          ? 'bottom-full right-0 z-50 mb-1.5'
          : 'bottom-full left-1/2 z-50 mb-1.5 -translate-x-1/2'
        : tooltipAlign === 'right'
          ? 'right-0 top-full z-50 mt-1.5'
          : 'left-1/2 top-full z-50 mt-1.5 -translate-x-1/2';

  const isMultilineTooltip = label.length > 36;
  const shouldShowTooltip = visible && !hideTooltip && (!disabled || showTooltipWhenDisabled);
  const useAriaDisabled = disabled && showTooltipWhenDisabled;

  const showHandlers = {
    onMouseEnter: () => setVisible(true),
    onMouseLeave: () => setVisible(false),
    onFocus: () => setVisible(true),
    onBlur: () => setVisible(false),
  };

  const inner = (
    <>
      {children}
      {hasBadge ? (
        <span
          aria-hidden="true"
          className={`absolute right-0.5 top-0.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-sm px-1 font-mono text-[10px] font-semibold leading-none tabular-nums ${badgeToneClasses}`}
        >
          {badge > 99 ? '99+' : badge}
        </span>
      ) : null}
    </>
  );

  return (
    <div className="relative inline-flex items-center" {...showHandlers}>
      {href ? (
        <motion.a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          onClick={onClick}
          aria-label={accessibleLabel}
          whileTap={{ scale: 0.96 }}
          transition={PANEL_TRANSITION}
          className={triggerClasses}
        >
          {inner}
        </motion.a>
      ) : to ? (
        <MotionLink
          to={to}
          state={state}
          onClick={onClick}
          aria-label={accessibleLabel}
          whileTap={{ scale: 0.96 }}
          transition={PANEL_TRANSITION}
          className={triggerClasses}
        >
          {inner}
        </MotionLink>
      ) : (
        <motion.button
          ref={buttonRef}
          type="button"
          disabled={disabled && !useAriaDisabled}
          aria-disabled={useAriaDisabled || undefined}
          onClick={(event) => {
            if (disabled) {
              event.preventDefault();
              event.stopPropagation();
              return;
            }
            onClick?.(event);
          }}
          aria-label={accessibleLabel}
          aria-expanded={ariaExpanded}
          aria-controls={ariaControls}
          aria-haspopup={ariaHaspopup}
          whileTap={disabled ? undefined : { scale: 0.96 }}
          transition={PANEL_TRANSITION}
          className={triggerClasses}
        >
          {inner}
        </motion.button>
      )}

      <AnimatePresence>
        {shouldShowTooltip ? (
          <div className={`pointer-events-none absolute ${tooltipPositionClass}`}>
            <motion.span
              role="tooltip"
              initial={{ opacity: 0, y: tooltipPosition === 'left' ? 0 : 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: tooltipPosition === 'left' ? 0 : 4 }}
              transition={PANEL_TRANSITION}
              className={`block rounded-sm border border-white/10 bg-obsidian px-2 py-1 text-[11px] font-medium tracking-[0.04em] text-white shadow-md ${
                isMultilineTooltip
                  ? 'w-max max-w-[240px] whitespace-normal text-center leading-snug'
                  : 'whitespace-nowrap'
              }`}
            >
              {label}
            </motion.span>
          </div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
