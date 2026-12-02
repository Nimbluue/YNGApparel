import { motion } from 'framer-motion';
import { ArrowLeft } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { PANEL_TRANSITION } from '../../utils/motion';

export interface BreadcrumbSegment {
  label: string;
  to?: string;
}

interface EditorialBackBarProps {
  fallbackTo: string;
  breadcrumbs: BreadcrumbSegment[];
  mobileContext?: string;
  rightSlot?: ReactNode;
  className?: string;
}

/**
 * Bilah navigasi kembali pintar (`← Kembali`) harmonis di atas kanvas Warm Parchment (#F3F0EA)
 * dengan aksen hover Velvet Crimson halus dan breadcrumb editorial tajam.
 */
export function EditorialBackBar({
  fallbackTo,
  breadcrumbs,
  mobileContext,
  rightSlot,
  className = '',
}: EditorialBackBarProps) {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [hovered, setHovered] = useState(false);

  function handleBack() {
    const historyIdx =
      typeof window !== 'undefined'
        ? (window.history.state as { idx?: number } | null)?.idx
        : undefined;
    if (typeof historyIdx === 'number' && historyIdx > 0) {
      navigate(-1);
    } else {
      navigate(fallbackTo);
    }
  }

  const lastSegment = breadcrumbs[breadcrumbs.length - 1];
  const mobileLabel = mobileContext ?? lastSegment?.label;

  return (
    <div
      className={`flex min-w-0 flex-wrap items-center justify-between gap-3 border-b border-line pb-3 ${className}`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <button
          type="button"
          onClick={handleBack}
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          onMouseUp={(event) => event.currentTarget.blur()}
          className="relative inline-flex min-h-touch shrink-0 items-center gap-1.5 font-display text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted outline-none transition-colors duration-[180ms] hover:text-ink active:scale-[0.985] focus:outline-none focus-visible:ring-1 focus-visible:ring-ink"
        >
          <ArrowLeft
            size={15}
            strokeWidth={1.5}
            aria-hidden="true"
            className={`transition-transform duration-[180ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
              hovered ? '-translate-x-1 text-crimson' : ''
            }`}
          />
          <span>{t('nav.back')}</span>
          <motion.span
            aria-hidden="true"
            initial={false}
            animate={{ scaleX: hovered ? 1 : 0 }}
            transition={PANEL_TRANSITION}
            className="pointer-events-none absolute bottom-1.5 left-0 h-[1.5px] w-full origin-left bg-crimson"
          />
        </button>

        {breadcrumbs.length > 0 ? (
          <>
            <span aria-hidden="true" className="h-3.5 w-px shrink-0 bg-line-strong" />

            {/* Breadcrumb lengkap (sm ke atas) */}
            <nav
              aria-label={t('nav.breadcrumbAria')}
              className="hidden min-w-0 flex-1 items-center gap-1.5 text-xs sm:flex"
            >
              <ol className="flex min-w-0 items-center gap-1.5">
                {breadcrumbs.map((segment, index) => {
                  const isLast = index === breadcrumbs.length - 1;
                  return (
                    <li
                      key={`${index}-${segment.label}`}
                      className="flex min-w-0 items-center gap-1.5"
                    >
                      {index > 0 ? (
                        <span aria-hidden="true" className="shrink-0 text-line-strong">
                          /
                        </span>
                      ) : null}
                      {segment.to && !isLast ? (
                        <Link
                          to={segment.to}
                          onMouseUp={(event) => event.currentTarget.blur()}
                          className="shrink-0 truncate text-ink-muted underline-offset-4 transition-colors duration-[180ms] hover:text-crimson hover:underline focus:outline-none focus-visible:ring-1 focus-visible:ring-ink"
                        >
                          {segment.label}
                        </Link>
                      ) : (
                        <span
                          aria-current={isLast ? 'page' : undefined}
                          className="truncate font-medium text-ink"
                        >
                          {segment.label}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ol>
            </nav>

            {/* Konteks ringkas mobile (360px safe) */}
            {mobileLabel ? (
              <span className="flex min-w-0 flex-1 items-center gap-1.5 text-xs text-ink-muted sm:hidden">
                <span aria-hidden="true" className="shrink-0 text-line-strong">
                  /
                </span>
                <span className="truncate font-medium text-ink">{mobileLabel}</span>
              </span>
            ) : null}
          </>
        ) : null}
      </div>

      {rightSlot ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">{rightSlot}</div>
      ) : null}
    </div>
  );
}
