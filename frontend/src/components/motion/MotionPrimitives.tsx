import { motion, useInView, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { PAGE_TRANSITION, REVEAL_VIEWPORT, STUDIO_EASE } from '../../utils/motion';

export interface PageTransitionProps {
  children: ReactNode;
  className?: string;
  disableTransform?: boolean;
}

/**
 * Transisi masuk rute halaman universal (Guest, Customer, dan Admin).
 * Membersihkan CSS `transform` setelah animasi selesai agar elemen `fixed`/`sticky` di dalamnya
 * tidak pernah terjebak containing block. Pada halaman ber-GSAP `pin: true`, gunakan `disableTransform`
 * agar wrapper luar tidak pernah memakai `transform` selama siklus animasi masuk.
 */
export function PageTransition({
  children,
  className,
  disableTransform = false,
}: PageTransitionProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  return (
    <motion.div
      ref={containerRef}
      initial={disableTransform ? { opacity: 0 } : { opacity: 0, y: 8 }}
      animate={disableTransform ? { opacity: 1 } : { opacity: 1, y: 0 }}
      transition={PAGE_TRANSITION}
      onAnimationComplete={() => {
        if (containerRef.current) {
          containerRef.current.style.transform = '';
        }
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export interface ScrollRevealProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  y?: number;
}

/**
 * Animasi reveal seksi saat memasuki viewport (`once: true, amount: 0.12`).
 */
export function ScrollReveal({ children, className, delay = 0, y = 12 }: ScrollRevealProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  return (
    <motion.div
      ref={containerRef}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={REVEAL_VIEWPORT}
      transition={{ duration: 0.38, delay, ease: STUDIO_EASE }}
      onAnimationComplete={() => {
        if (containerRef.current) {
          containerRef.current.style.transform = '';
        }
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export interface WordRevealProps {
  text: string;
  as?: 'h1' | 'h2' | 'h3' | 'p' | 'span';
  id?: string;
  className?: string;
  delay?: number;
  stagger?: number;
  immediate?: boolean;
}

/**
 * Masked slide-up per kata untuk judul utama editorial (`y: '100%' -> '0%'`, `stagger: 0.045`, `STUDIO_EASE`).
 */
export function WordReveal({
  text,
  as: Tag = 'h2',
  id,
  className,
  delay = 0,
  stagger = 0.045,
  immediate = false,
}: WordRevealProps) {
  const prefersReducedMotion = useReducedMotion();
  const words = text.trim().split(/\s+/).filter(Boolean);

  if (prefersReducedMotion || words.length === 0) {
    return (
      <Tag id={id} className={className}>
        {text}
      </Tag>
    );
  }

  return (
    <Tag id={id} aria-label={text} className={className}>
      {words.map((word, index) => (
        <span
          key={`${word}-${index}`}
          aria-hidden="true"
          className="-mb-[0.08em] mr-[0.26em] inline-block overflow-hidden pb-[0.08em] align-bottom last:mr-0"
        >
          <motion.span
            className="inline-block"
            initial={{ y: '100%', opacity: 0 }}
            animate={immediate ? { y: '0%', opacity: 1 } : undefined}
            whileInView={immediate ? undefined : { y: '0%', opacity: 1 }}
            viewport={immediate ? undefined : { once: true, amount: 0.2 }}
            transition={{
              duration: 0.5,
              delay: delay + index * stagger,
              ease: STUDIO_EASE,
            }}
          >
            {word}
          </motion.span>
        </span>
      ))}
    </Tag>
  );
}

export interface ParallaxHeroProps {
  children: ReactNode;
  className?: string;
  offsetPercent?: number;
}

/**
 * Layer gambar Hero dengan pergeseran vertikal halus saat scroll (`0% -> 14%`) pada desktop.
 * Otomatis nonaktif pada mobile / touch-only dan `prefers-reduced-motion: reduce`.
 */
export function ParallaxHero({ children, className = '', offsetPercent = 14 }: ParallaxHeroProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();
  const [desktopParallaxEnabled, setDesktopParallaxEnabled] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const desktopQuery = window.matchMedia('(min-width: 1024px)');
    const finePointerQuery = window.matchMedia('(pointer: fine)');

    const sync = () => {
      setDesktopParallaxEnabled(
        desktopQuery.matches && finePointerQuery.matches && !prefersReducedMotion
      );
    };

    sync();
    desktopQuery.addEventListener('change', sync);
    finePointerQuery.addEventListener('change', sync);
    return () => {
      desktopQuery.removeEventListener('change', sync);
      finePointerQuery.removeEventListener('change', sync);
    };
  }, [prefersReducedMotion]);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start start', 'end start'],
  });
  const y = useTransform(scrollYProgress, [0, 1], ['0%', `${offsetPercent}%`]);

  return (
    <div ref={containerRef} className={`relative overflow-hidden ${className}`}>
      {desktopParallaxEnabled ? (
        <motion.div
          style={{ y }}
          className="absolute inset-x-0 -top-[14%] h-[114%] w-full will-change-transform"
        >
          {children}
        </motion.div>
      ) : (
        <div className="absolute inset-0 h-full w-full">{children}</div>
      )}
    </div>
  );
}

export interface StaggerGridProps {
  children: ReactNode;
  className?: string;
  stagger?: number;
  delayChildren?: number;
  viewportAmount?: number;
  role?: string;
  ariaLabel?: string;
}

/**
 * Grid container yang memunculkan item-item `<StaggerItem>` secara berurutan saat masuk viewport.
 */
export function StaggerGrid({
  children,
  className,
  stagger = 0.09,
  delayChildren = 0,
  viewportAmount = 0.18,
  role,
  ariaLabel,
}: StaggerGridProps) {
  const ref = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();
  const isInView = useInView(ref, { once: true, amount: viewportAmount });

  return (
    <motion.div
      ref={ref}
      role={role}
      aria-label={ariaLabel}
      initial={prefersReducedMotion ? 'visible' : 'hidden'}
      animate={prefersReducedMotion || isInView ? 'visible' : 'hidden'}
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: prefersReducedMotion ? 0 : stagger,
            delayChildren: prefersReducedMotion ? 0 : delayChildren,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export interface StaggerItemProps {
  children: ReactNode;
  className?: string;
  viewportReveal?: boolean;
  delay?: number;
}

/**
 * Item anak di dalam `<StaggerGrid>` atau reveal per-kartu (`y: 48 -> 0`, `scale: 0.97 -> 1`, `opacity: 0 -> 1`).
 */
export function StaggerItem({
  children,
  className,
  viewportReveal = false,
  delay = 0,
}: StaggerItemProps) {
  const prefersReducedMotion = useReducedMotion();

  if (viewportReveal) {
    return (
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 48, scale: 0.97 }}
        whileInView={{ opacity: 1, y: 0, scale: 1 }}
        viewport={{ once: true, amount: 0.18 }}
        transition={{
          duration: prefersReducedMotion ? 0 : 0.72,
          delay: prefersReducedMotion ? 0 : delay,
          ease: STUDIO_EASE,
        }}
        className={className}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 48, scale: 0.97 },
        visible: {
          opacity: 1,
          y: 0,
          scale: 1,
          transition: {
            duration: 0.72,
            ease: STUDIO_EASE,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export interface HorizontalLookbookProps {
  children: ReactNode;
  ariaLabel: string;
  prevLabel?: string;
  nextLabel?: string;
  header?: ReactNode;
  className?: string;
  trackClassName?: string;
}

/**
 * Lookbook horizontal editorial bebas layout-jump:
 * - Desktop: tombol panah kiri/kanan + track mulus + indikator progres garis tipis.
 * - Mobile: native smooth touch swipe dengan snap card tanpa membajak scroll vertikal.
 */
export function HorizontalLookbook({
  children,
  ariaLabel,
  prevLabel = 'Geser ke kiri',
  nextLabel = 'Geser ke kanan',
  header,
  className = '',
  trackClassName = '',
}: HorizontalLookbookProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);
  const [progress, setProgress] = useState(1);
  const [hasOverflow, setHasOverflow] = useState(false);

  const updateMetrics = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 4) {
      setHasOverflow(false);
      setCanPrev(false);
      setCanNext(false);
      setProgress(1);
      return;
    }

    setHasOverflow(true);
    setCanPrev(el.scrollLeft > 4);
    setCanNext(el.scrollLeft < maxScroll - 4);
    const ratio = (el.scrollLeft + el.clientWidth) / el.scrollWidth;
    setProgress(Math.min(1, Math.max(0.15, ratio)));
  }, []);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;

    updateMetrics();
    el.addEventListener('scroll', updateMetrics, { passive: true });

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => updateMetrics());
      observer.observe(el);
    } else {
      window.addEventListener('resize', updateMetrics);
    }

    return () => {
      el.removeEventListener('scroll', updateMetrics);
      if (observer) {
        observer.disconnect();
      } else {
        window.removeEventListener('resize', updateMetrics);
      }
    };
  }, [updateMetrics, children]);

  function scrollByDirection(direction: -1 | 1) {
    const el = trackRef.current;
    if (!el) return;
    const step = Math.max(280, Math.round(el.clientWidth * 0.72));
    el.scrollBy({ left: direction * step, behavior: 'smooth' });
  }

  return (
    <div className={className}>
      {header || hasOverflow ? (
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0 flex-1">{header}</div>
          {hasOverflow ? (
            <div className="hidden shrink-0 items-center gap-2 lg:flex">
              <button
                type="button"
                aria-label={prevLabel}
                disabled={!canPrev}
                onClick={() => scrollByDirection(-1)}
                className="inline-flex h-10 w-10 min-h-0 items-center justify-center rounded-[2px] border border-line bg-surface text-ink transition-colors duration-[180ms] hover:border-ink hover:bg-parchment disabled:cursor-not-allowed disabled:opacity-35"
              >
                <ChevronLeft size={16} strokeWidth={1.5} aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={nextLabel}
                disabled={!canNext}
                onClick={() => scrollByDirection(1)}
                className="inline-flex h-10 w-10 min-h-0 items-center justify-center rounded-[2px] border border-line bg-surface text-ink transition-colors duration-[180ms] hover:border-ink hover:bg-parchment disabled:cursor-not-allowed disabled:opacity-35"
              >
                <ChevronRight size={16} strokeWidth={1.5} aria-hidden="true" />
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      <div
        ref={trackRef}
        role="region"
        aria-label={ariaLabel}
        className={`flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${trackClassName}`}
      >
        {children}
      </div>

      {hasOverflow ? (
        <div aria-hidden="true" className="mt-4 h-[2px] w-full overflow-hidden bg-line">
          <div
            className="h-full origin-left bg-ink transition-transform duration-150 ease-out"
            style={{ transform: `scaleX(${progress})` }}
          />
        </div>
      ) : null}
    </div>
  );
}
