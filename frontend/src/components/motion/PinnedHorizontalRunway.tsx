import { useGSAP } from '@gsap/react';
import type { PublicGarmentModelDto } from '@yng/shared';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Link } from 'react-router-dom';
import { WishlistHeartButton } from '../ui/WishlistHeartButton';
import { GsapWordReveal } from './GsapWordReveal';

gsap.registerPlugin(ScrollTrigger);

export interface RunwayTileItem {
  key: string;
  title: string;
  imageUrl: string;
  href: string;
  priceLabel: string;
  modelSlug: string;
  modelName: string;
  modelHint: PublicGarmentModelDto;
}

export interface PinnedHorizontalRunwayProps {
  eyebrow: string;
  title: string;
  subtitle: string;
  exploreLabel: string;
  exploreHref: string;
  customizeLabel: string;
  items: RunwayTileItem[];
  ariaLabel: string;
  hasMoreItems?: boolean;
  totalModelCount?: number;
  exploreAllCardTitle?: string;
  exploreAllCardSubtitle?: string;
  prevLabel?: string;
  nextLabel?: string;
  className?: string;
}

const DRAG_THRESHOLD_PX = 6;

/**
 * Multi-Section Free-Glide Editorial Runway:
 * - Tanpa `pin: true` sehingga tidak pernah menyandera scroll vertikal pengguna.
 * - Setiap instance terisolasi penuh (`sectionRef`, `viewportRef`, `trackRef`, `useGSAP` + `gsap.matchMedia()`),
 *   aman dirender berulang kali di satu halaman (`Home.tsx`).
 * - Desktop (`>= 1024px`):
 *   1) Scroll-Linked Horizontal Glide (`start: 'top bottom'`, `end: 'bottom top'`, `scrub: 0.85`):
 *      menggeser `scrollLeft` secara inkremental (±180px) + inner image counter-parallax (`[data-runway-img]`)
 *      tanpa mengunci posisi scroll manual.
 *   2) Mouse Click-and-Drag (`cursor-grab active:cursor-grabbing`): menyeret track bebas sampai kartu paling akhir
 *      dengan ambang 6px agar klik biasa tetap menavigasi halaman produk dengan bersih.
 *   3) Trackpad horizontal wheel + tombol panah `<` `>` (disabled saat mentok) + progress bar & counter `01 / NN`.
 * - Mobile/Tablet (`< 1024px`): native touch swipe dengan `snap-x snap-mandatory` dan indikator progres kompak.
 */
export function PinnedHorizontalRunway({
  eyebrow,
  title,
  subtitle,
  exploreLabel,
  exploreHref,
  customizeLabel,
  items,
  ariaLabel,
  hasMoreItems = false,
  totalModelCount,
  exploreAllCardTitle,
  exploreAllCardSubtitle,
  prevLabel = 'Geser ke kiri',
  nextLabel = 'Geser ke kanan',
  className = '',
}: PinnedHorizontalRunwayProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);

  const isDraggingRef = useRef(false);
  const suppressClickUntilRef = useRef(0);
  const dragSessionRef = useRef<{
    pointerId: number;
    startX: number;
    startScrollLeft: number;
    hasDragged: boolean;
  } | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);
  const [hasOverflow, setHasOverflow] = useState(false);
  const [progress, setProgress] = useState(1);
  const [activeIndex, setActiveIndex] = useState(1);

  const totalCards = items.length + (hasMoreItems ? 1 : 0);
  const paddedTotal = String(Math.max(1, totalCards)).padStart(2, '0');

  const updateScrollMetrics = useCallback(() => {
    const viewportEl = viewportRef.current;
    if (!viewportEl || totalCards === 0) return;

    const maxScroll = viewportEl.scrollWidth - viewportEl.clientWidth;
    if (maxScroll <= 4) {
      setHasOverflow(false);
      setCanPrev(false);
      setCanNext(false);
      setProgress(1);
      setActiveIndex(totalCards);
      return;
    }

    setHasOverflow(true);
    setCanPrev(viewportEl.scrollLeft > 4);
    setCanNext(viewportEl.scrollLeft < maxScroll - 4);
    const ratio = viewportEl.scrollLeft / maxScroll;
    const clampedRatio = Math.min(1, Math.max(0, ratio));
    setProgress(
      Math.min(
        1,
        Math.max(0.16, (viewportEl.scrollLeft + viewportEl.clientWidth) / viewportEl.scrollWidth)
      )
    );
    setActiveIndex(
      Math.min(totalCards, Math.max(1, Math.round(clampedRatio * (totalCards - 1)) + 1))
    );
  }, [totalCards]);

  useEffect(() => {
    const viewportEl = viewportRef.current;
    if (!viewportEl) return;

    updateScrollMetrics();
    viewportEl.addEventListener('scroll', updateScrollMetrics, { passive: true });

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => updateScrollMetrics());
      observer.observe(viewportEl);
    } else {
      window.addEventListener('resize', updateScrollMetrics);
    }

    return () => {
      viewportEl.removeEventListener('scroll', updateScrollMetrics);
      if (observer) {
        observer.disconnect();
      } else {
        window.removeEventListener('resize', updateScrollMetrics);
      }
    };
  }, [updateScrollMetrics, items.length, hasMoreItems]);

  useEffect(() => {
    function handleWindowPointerMove(event: PointerEvent) {
      const session = dragSessionRef.current;
      const viewportEl = viewportRef.current;
      if (!session || !viewportEl || event.pointerId !== session.pointerId) return;

      const deltaX = event.clientX - session.startX;
      if (!session.hasDragged && Math.abs(deltaX) > DRAG_THRESHOLD_PX) {
        session.hasDragged = true;
        isDraggingRef.current = true;
        setIsDragging(true);
      }

      if (session.hasDragged) {
        const maxScroll = Math.max(0, viewportEl.scrollWidth - viewportEl.clientWidth);
        const nextScroll = Math.max(0, Math.min(maxScroll, session.startScrollLeft - deltaX));
        viewportEl.scrollLeft = nextScroll;
      }
    }

    function finishMouseDrag(event: PointerEvent) {
      const session = dragSessionRef.current;
      if (!session || event.pointerId !== session.pointerId) return;

      const didDrag = session.hasDragged;
      dragSessionRef.current = null;
      isDraggingRef.current = false;
      setIsDragging(false);

      if (didDrag) {
        suppressClickUntilRef.current = performance.now() + 140;
      }
    }

    window.addEventListener('pointermove', handleWindowPointerMove);
    window.addEventListener('pointerup', finishMouseDrag);
    window.addEventListener('pointercancel', finishMouseDrag);

    return () => {
      window.removeEventListener('pointermove', handleWindowPointerMove);
      window.removeEventListener('pointerup', finishMouseDrag);
      window.removeEventListener('pointercancel', finishMouseDrag);
    };
  }, []);

  useGSAP(
    () => {
      const sectionEl = sectionRef.current;
      const viewportEl = viewportRef.current;
      const trackEl = trackRef.current;
      if (!sectionEl || !viewportEl || !trackEl || items.length === 0) return;

      const mm = gsap.matchMedia();
      mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
        const parallaxImgs = trackEl.querySelectorAll<HTMLElement>('[data-runway-img]');

        // Scroll-linked delta glide: geser halus ±180px mengikuti scroll vertikal tanpa memblokir kontrol manual
        const glideProxy = { x: 0 };
        let prevGlideX = 0;

        gsap.to(glideProxy, {
          x: 180,
          ease: 'none',
          scrollTrigger: {
            trigger: sectionEl,
            start: 'top bottom',
            end: 'bottom top',
            pin: false,
            scrub: 0.85,
            invalidateOnRefresh: true,
            onRefresh: () => {
              prevGlideX = glideProxy.x;
            },
          },
          onUpdate: () => {
            const delta = glideProxy.x - prevGlideX;
            prevGlideX = glideProxy.x;
            if (isDraggingRef.current || Math.abs(delta) < 0.01) return;
            const maxScroll = viewportEl.scrollWidth - viewportEl.clientWidth;
            if (maxScroll <= 4) return;
            const nextLeft = Math.max(0, Math.min(maxScroll, viewportEl.scrollLeft + delta));
            viewportEl.scrollLeft = nextLeft;
          },
        });

        if (parallaxImgs.length > 0) {
          gsap.fromTo(
            parallaxImgs,
            { xPercent: -5 },
            {
              xPercent: 5,
              ease: 'none',
              scrollTrigger: {
                trigger: sectionEl,
                start: 'top bottom',
                end: 'bottom top',
                pin: false,
                scrub: 0.85,
                invalidateOnRefresh: true,
              },
            }
          );
        }
      });

      return () => mm.revert();
    },
    { scope: sectionRef, dependencies: [items.length, hasMoreItems], revertOnUpdate: true }
  );

  function handleViewportPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('button')) return;

    const viewportEl = viewportRef.current;
    if (!viewportEl) return;
    if (viewportEl.scrollWidth <= viewportEl.clientWidth + 4) return;

    dragSessionRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startScrollLeft: viewportEl.scrollLeft,
      hasDragged: false,
    };
  }

  function handleViewportClickCapture(event: ReactMouseEvent<HTMLDivElement>) {
    if (performance.now() < suppressClickUntilRef.current) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  function scrollByDirection(direction: -1 | 1) {
    const viewportEl = viewportRef.current;
    if (!viewportEl) return;
    const step = Math.max(280, Math.round(viewportEl.clientWidth * 0.72));
    viewportEl.scrollBy({ left: direction * step, behavior: 'smooth' });
  }

  if (items.length === 0) return null;

  const displayCount = totalModelCount ?? items.length;
  const resolvedExploreTitle = exploreAllCardTitle ?? `Explore All ${displayCount} Models →`;
  const resolvedExploreSubtitle = exploreAllCardSubtitle ?? `${title} · Katalog Lengkap`;

  return (
    <section
      ref={sectionRef}
      aria-label={ariaLabel}
      className={`relative w-full py-10 lg:py-14 ${className}`}
    >
      <div className="mx-auto mb-6 w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
          <div className="min-w-0 space-y-1.5">
            <div className="flex items-center gap-2">
              <span aria-hidden="true" className="h-[2px] w-5 bg-crimson" />
              <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                {eyebrow}
              </p>
            </div>
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <GsapWordReveal
                as="h2"
                text={title}
                className="font-display text-2xl font-bold uppercase tracking-tight text-ink sm:text-3xl"
              />
              <Link
                to={exploreHref}
                className="group/link inline-flex items-center gap-1.5 font-sans text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted transition-colors duration-[180ms] hover:text-crimson"
              >
                <span>{exploreLabel}</span>
                <ArrowRight
                  size={13}
                  strokeWidth={1.75}
                  aria-hidden="true"
                  className="transition-transform duration-[180ms] group-hover/link:translate-x-1"
                />
              </Link>
            </div>
            <p className="font-sans text-xs text-ink-muted tabular-nums">{subtitle}</p>
          </div>

          <div className="hidden shrink-0 items-center gap-4 lg:flex">
            <span className="font-sans text-xs font-semibold tracking-[0.12em] text-ink tabular-nums">
              {String(activeIndex).padStart(2, '0')} / {paddedTotal}
            </span>
            <div aria-hidden="true" className="h-[2px] w-28 overflow-hidden bg-line">
              <div
                className="h-full w-full origin-left bg-ink transition-transform duration-150 ease-out"
                style={{ transform: `scaleX(${progress})` }}
              />
            </div>
            {hasOverflow ? (
              <div className="flex items-center gap-1.5">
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
        </div>
      </div>

      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div
          ref={viewportRef}
          onPointerDown={handleViewportPointerDown}
          onClickCapture={handleViewportClickCapture}
          className={`no-scrollbar w-full overflow-x-auto snap-x snap-mandatory lg:snap-none ${
            hasOverflow ? 'lg:cursor-grab' : ''
          } ${isDragging ? 'select-none lg:cursor-grabbing' : ''}`}
        >
          <div ref={trackRef} className="flex w-max gap-4 pb-2 lg:gap-6">
            {items.map((item) => (
              <article
                key={item.key}
                className="group relative flex w-[74vw] shrink-0 snap-start flex-col rounded-sm border border-line/80 bg-surface p-2.5 transition-[transform,border-color,box-shadow] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:border-black/30 hover:shadow-[0_18px_40px_rgba(17,17,17,0.08)] sm:w-[270px] lg:w-[clamp(250px,21vw,320px)]"
              >
                <WishlistHeartButton
                  modelSlug={item.modelSlug}
                  modelName={item.modelName}
                  modelHint={item.modelHint}
                  variant="overlay"
                  size="sm"
                  className="absolute right-4 top-4 z-10"
                />

                <Link
                  to={item.href}
                  draggable={false}
                  className="flex flex-col focus:outline-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ink"
                >
                  <div className="relative aspect-[4/5] w-full overflow-hidden rounded-sm bg-stone">
                    <div
                      data-runway-img
                      className="h-full w-full scale-[1.12] will-change-transform"
                    >
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        draggable={false}
                        loading="lazy"
                        decoding="async"
                        onLoad={() => {
                          updateScrollMetrics();
                          window.requestAnimationFrame(() => ScrollTrigger.refresh());
                        }}
                        className="h-full w-full object-cover object-center transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.06]"
                      />
                    </div>

                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 hidden translate-y-full items-center justify-between bg-obsidian/90 px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-white opacity-0 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-y-0 group-hover:opacity-100 lg:flex"
                    >
                      <span>{customizeLabel}</span>
                      <ArrowUpRight size={14} strokeWidth={1.75} />
                    </div>
                  </div>

                  <h3 className="mt-3 truncate font-sans text-sm font-medium text-ink transition-colors duration-[180ms] group-hover:text-crimson">
                    {item.title}
                  </h3>
                  <p className="mt-0.5 font-sans text-xs text-ink-muted tabular-nums">
                    {item.priceLabel}
                  </p>
                </Link>
              </article>
            ))}

            {hasMoreItems ? (
              <Link
                to={exploreHref}
                draggable={false}
                className="group flex w-[74vw] shrink-0 snap-start flex-col justify-between rounded-sm border border-white/10 bg-obsidian p-6 text-white transition-[transform,border-color,box-shadow] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:border-crimson hover:shadow-[0_18px_40px_rgba(17,17,17,0.18)] focus:outline-none focus-visible:ring-2 focus-visible:ring-crimson sm:w-[270px] lg:w-[clamp(250px,21vw,320px)]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="h-[2px] w-6 bg-crimson" aria-hidden="true" />
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-sm border border-white/20 text-white transition-colors duration-300 group-hover:border-crimson group-hover:bg-crimson">
                    <ArrowRight
                      size={16}
                      strokeWidth={1.75}
                      aria-hidden="true"
                      className="transition-transform duration-300 group-hover:translate-x-0.5"
                    />
                  </span>
                </div>

                <div className="my-auto py-8">
                  <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-white/65">
                    {eyebrow}
                  </p>
                  <h3 className="mt-2 font-display text-2xl font-bold uppercase leading-[1.1] tracking-tight text-white">
                    {resolvedExploreTitle}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-white/75">
                    {resolvedExploreSubtitle}
                  </p>
                </div>

                <span className="inline-flex items-center gap-1.5 font-sans text-xs font-semibold uppercase tracking-[0.1em] text-crimson-soft transition-colors group-hover:text-white">
                  <span>{exploreLabel}</span>
                  <ArrowRight
                    size={13}
                    strokeWidth={1.75}
                    aria-hidden="true"
                    className="transition-transform duration-200 group-hover:translate-x-1"
                  />
                </span>
              </Link>
            ) : null}
          </div>
        </div>

        {hasOverflow ? (
          <div className="mt-3 flex items-center justify-between gap-3 lg:hidden">
            <div aria-hidden="true" className="h-[2px] flex-1 overflow-hidden bg-line">
              <div
                className="h-full w-full origin-left bg-ink transition-transform duration-150 ease-out"
                style={{ transform: `scaleX(${progress})` }}
              />
            </div>
            <span className="shrink-0 font-sans text-[11px] font-semibold tracking-[0.1em] text-ink-muted tabular-nums">
              {String(activeIndex).padStart(2, '0')} / {paddedTotal}
            </span>
          </div>
        ) : null}
      </div>
    </section>
  );
}
