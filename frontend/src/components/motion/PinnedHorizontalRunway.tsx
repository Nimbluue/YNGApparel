import { useGSAP } from '@gsap/react';
import type { PublicGarmentModelDto } from '@yng/shared';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { useRef } from 'react';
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
  className?: string;
}

/**
 * SATU section pinned horizontal scroll runway di `Home.tsx` berbasis GSAP ScrollTrigger.
 * - Desktop (`>= 1024px`, `prefers-reduced-motion: no-preference`): `pin: true`, `scrub: 0.9`,
 *   `anticipatePin: 1`, `invalidateOnRefresh: true`, progres `scaleX`, penghitung `01 / NN`, dan
 *   inner image counter-parallax.
 * - Mobile/Tablet (`< 1024px`) & reduced motion: horizontal swipe native ringan tanpa pin.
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
  className = '',
}: PinnedHorizontalRunwayProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const counterTextRef = useRef<HTMLSpanElement>(null);

  const paddedTotal = String(items.length).padStart(2, '0');

  useGSAP(
    () => {
      const sectionEl = sectionRef.current;
      const viewportEl = viewportRef.current;
      const trackEl = trackRef.current;
      if (!sectionEl || !viewportEl || !trackEl || items.length === 0) return;

      const mm = gsap.matchMedia();
      mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
        const getDistance = () => Math.max(0, trackEl.scrollWidth - viewportEl.clientWidth);
        if (getDistance() <= 24) return;

        const parallaxImgs = trackEl.querySelectorAll<HTMLElement>('[data-runway-img]');

        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: sectionEl,
            start: 'top 64px',
            end: () => `+=${Math.max(getDistance(), 400)}`,
            pin: true,
            scrub: 0.9,
            anticipatePin: 1,
            invalidateOnRefresh: true,
            onUpdate: (self) => {
              if (!counterTextRef.current) return;
              const currentIdx = Math.min(
                items.length,
                Math.max(1, Math.round(self.progress * (items.length - 1)) + 1)
              );
              counterTextRef.current.textContent = `${String(currentIdx).padStart(2, '0')} / ${paddedTotal}`;
            },
          },
        });

        tl.to(
          trackEl,
          {
            x: () => -getDistance(),
            ease: 'none',
          },
          0
        );

        if (progressBarRef.current) {
          tl.fromTo(progressBarRef.current, { scaleX: 0 }, { scaleX: 1, ease: 'none' }, 0);
        }

        if (parallaxImgs.length > 0) {
          tl.fromTo(parallaxImgs, { xPercent: -5 }, { xPercent: 5, ease: 'none' }, 0);
        }
      });

      return () => mm.revert();
    },
    { scope: sectionRef, dependencies: [items.length, paddedTotal], revertOnUpdate: true }
  );

  if (items.length === 0) return null;

  return (
    <section
      ref={sectionRef}
      aria-label={ariaLabel}
      className={`relative w-full py-10 lg:flex lg:min-h-[calc(100vh-4rem)] lg:flex-col lg:justify-center lg:py-8 ${className}`}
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
            <span
              ref={counterTextRef}
              className="font-sans text-xs font-semibold tracking-[0.12em] text-ink tabular-nums"
            >
              01 / {paddedTotal}
            </span>
            <div aria-hidden="true" className="h-[2px] w-36 overflow-hidden bg-line">
              <div
                ref={progressBarRef}
                className="h-full w-full origin-left scale-x-0 bg-ink will-change-transform"
              />
            </div>
          </div>
        </div>
      </div>

      <div
        ref={viewportRef}
        className="w-full overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:overflow-hidden lg:snap-none"
      >
        <div
          ref={trackRef}
          className="flex gap-4 px-4 pb-2 sm:px-6 lg:w-max lg:gap-6 lg:px-8 lg:pr-16"
        >
          {items.map((item) => (
            <article
              key={item.key}
              className="group relative flex w-[76vw] shrink-0 snap-start flex-col rounded-sm border border-line/80 bg-surface p-2.5 transition-[transform,border-color,box-shadow] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:border-black/30 hover:shadow-[0_18px_40px_rgba(17,17,17,0.08)] sm:w-[270px] lg:w-[clamp(250px,22vw,330px)]"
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
                className="flex flex-col focus:outline-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ink"
              >
                <div className="relative aspect-[4/5] w-full overflow-hidden rounded-sm bg-stone">
                  <div data-runway-img className="h-full w-full scale-[1.12] will-change-transform">
                    <img
                      src={item.imageUrl}
                      alt={item.title}
                      loading="lazy"
                      decoding="async"
                      onLoad={() => window.requestAnimationFrame(() => ScrollTrigger.refresh())}
                      className="h-full w-full object-cover object-center transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.08]"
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
        </div>
      </div>
    </section>
  );
}
