import { AnimatePresence, motion } from 'framer-motion';
import {
  useState,
  type FocusEvent,
  type MouseEventHandler,
  type PointerEvent,
  type ReactNode,
  type Ref,
} from 'react';
import { Link } from 'react-router-dom';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { PANEL_TRANSITION } from '../../utils/motion';

function canHoverWithFinePointer(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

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
  ariaPressed?: boolean;
  buttonRef?: Ref<HTMLButtonElement>;
  className?: string;
  tone?: 'light' | 'dark' | 'headerDark';
  tooltipPosition?: 'bottom' | 'top' | 'left';
  tooltipAlign?: 'left' | 'center' | 'right';
  compact?: boolean;
  showTooltipWhenDisabled?: boolean;
  hideTooltip?: boolean;
  disabled?: boolean;
}

/**
 * Pembungkus tombol/tautan ikon dengan tactile hover/tap presisi dan tooltip kontras tinggi berpanah.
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
  ariaPressed,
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

  useEscapeKey(visible, () => setVisible(false));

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
        ? 'border border-white/15 bg-obsidian text-white hover:bg-obsidian-elevated focus-visible:ring-white'
        : [
            hasCustomText ? '' : 'text-ink',
            hasCustomHoverBg ? '' : 'hover:bg-parchment',
            'focus-visible:ring-ink',
          ]
            .filter(Boolean)
            .join(' ');

  const triggerClasses = [
    'relative inline-flex items-center justify-center rounded-[2px] transition-colors duration-[180ms] focus:outline-none focus-visible:outline-none focus-visible:ring-1',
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

  const alignClass =
    tooltipAlign === 'right'
      ? 'right-0'
      : tooltipAlign === 'left'
        ? 'left-0'
        : 'left-1/2 -translate-x-1/2';

  const tooltipPositionClass =
    tooltipPosition === 'left'
      ? 'right-full top-1/2 z-50 mr-2.5 -translate-y-1/2'
      : tooltipPosition === 'top'
        ? `bottom-full z-50 mb-2 ${alignClass}`
        : `top-full z-50 mt-2 ${alignClass}`;

  const arrowHorizontalClass =
    tooltipAlign === 'right'
      ? 'right-3'
      : tooltipAlign === 'left'
        ? 'left-3'
        : 'left-1/2 -translate-x-1/2';

  const arrowClass =
    tooltipPosition === 'left'
      ? '-right-1 top-1/2 -translate-y-1/2 border-r border-t border-white/15'
      : tooltipPosition === 'top'
        ? `-bottom-1 ${arrowHorizontalClass} border-b border-r border-white/15`
        : `-top-1 ${arrowHorizontalClass} border-l border-t border-white/15`;

  const isMultilineTooltip = label.length > 36;
  const shouldShowTooltip = visible && !hideTooltip && (!disabled || showTooltipWhenDisabled);
  const useAriaDisabled = disabled && showTooltipWhenDisabled;

  const showHandlers = {
    onMouseEnter: () => {
      if (canHoverWithFinePointer()) {
        setVisible(true);
      }
    },
    onMouseLeave: () => setVisible(false),
    onFocus: (event: FocusEvent<HTMLDivElement>) => {
      if (
        canHoverWithFinePointer() &&
        event.target instanceof HTMLElement &&
        event.target.matches(':focus-visible')
      ) {
        setVisible(true);
      }
    },
    onBlur: () => setVisible(false),
    onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
      if (event.pointerType !== 'mouse') {
        setVisible(false);
      }
    },
  };

  const inner = (
    <>
      {children}
      {hasBadge ? (
        <span
          aria-hidden="true"
          className={`absolute right-0.5 top-0.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-[2px] px-1 font-sans text-[10px] font-semibold leading-none tabular-nums ${badgeToneClasses}`}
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
          aria-pressed={ariaPressed}
          whileTap={disabled ? undefined : { scale: 0.96 }}
          transition={PANEL_TRANSITION}
          className={triggerClasses}
        >
          {inner}
        </motion.button>
      )}

      <AnimatePresence>
        {shouldShowTooltip ? (
          <div className={`pointer-events-none absolute hidden lg:block ${tooltipPositionClass}`}>
            <motion.span
              role="tooltip"
              initial={{
                opacity: 0,
                y: tooltipPosition === 'left' ? 0 : tooltipPosition === 'top' ? 4 : -4,
                x: tooltipPosition === 'left' ? 4 : 0,
              }}
              animate={{ opacity: 1, y: 0, x: 0 }}
              exit={{
                opacity: 0,
                y: tooltipPosition === 'left' ? 0 : tooltipPosition === 'top' ? 4 : -4,
                x: tooltipPosition === 'left' ? 4 : 0,
              }}
              transition={PANEL_TRANSITION}
              className={`relative block rounded-[2px] border border-white/15 bg-obsidian px-2.5 py-1 font-sans text-[11px] font-medium tracking-[0.02em] text-bone shadow-md ${
                isMultilineTooltip
                  ? 'w-max max-w-[240px] whitespace-normal text-center leading-snug'
                  : 'whitespace-nowrap'
              }`}
            >
              {label}
              <span
                aria-hidden="true"
                className={`absolute h-2 w-2 rotate-45 bg-obsidian ${arrowClass}`}
              />
            </motion.span>
          </div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
