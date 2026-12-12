import { useGSAP } from '@gsap/react';
import { useQuery } from '@tanstack/react-query';
import {
  COLLECTION_STATUS,
  normalizeHomepageConfig,
  type HomepageSectionId,
  type PublicCatalogCollectionDto,
  type PublicGarmentModelDto,
} from '@yng/shared';
import { AnimatePresence, motion } from 'framer-motion';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowRight,
  ArrowUpRight,
  Layers,
  Package,
  PenTool,
  Printer,
  Tag,
  Truck,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { GsapWordReveal } from '../components/motion/GsapWordReveal';
import { ScrollReveal, StaggerGrid, StaggerItem } from '../components/motion/MotionPrimitives';
import { PinnedHorizontalRunway } from '../components/motion/PinnedHorizontalRunway';
import { EditorialButton } from '../components/ui/EditorialButton';
import { Skeleton } from '../components/ui/Skeleton';
import { WishlistHeartButton } from '../components/ui/WishlistHeartButton';
import { useLanguage } from '../context/LanguageContext';
import {
  catalogQueryKeys,
  getCatalogCategories,
  getCatalogCollections,
  getCatalogConfig,
  getCatalogModels,
} from '../services/catalogService';
import { formatRupiah } from '../utils/formatRupiah';
import {
  resolveHomepageCategories,
  resolveHomepageCollectionChapters,
  resolveHomepageHeroSlides,
  resolveHomepageStudioSpotlight,
  type CollectionVisualBundle,
  type CollectionVisualTile,
} from '../utils/homepageVisuals';
import { STUDIO_EASE, TAB_SPRING } from '../utils/motion';

gsap.registerPlugin(ScrollTrigger);

const HERO_AUTOPLAY_MS = 6000;
const HERO_CROSSFADE_TRANSITION = {
  duration: 0.5,
  ease: STUDIO_EASE,
} as const;

type PublicVisualTile = CollectionVisualTile<PublicGarmentModelDto>;
type PublicVisualBundle = CollectionVisualBundle<PublicCatalogCollectionDto, PublicGarmentModelDto>;

function getCategoryGridClass(count: number): string {
  if (count === 1) {
    return 'mx-auto grid max-w-md grid-cols-1 gap-4';
  }
  if (count === 2) {
    return 'mx-auto grid max-w-4xl grid-cols-1 gap-4 sm:grid-cols-2';
  }
  return 'grid grid-cols-1 gap-4 sm:grid-cols-3';
}

function getCapsuleGridClass(count: number): string {
  if (count === 2) return 'grid grid-cols-1 gap-4 sm:grid-cols-2';
  if (count === 3) return 'grid grid-cols-1 gap-4 sm:grid-cols-3';
  return 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4';
}

function HomeGridTileCard({
  tile,
  customizeLabel,
}: {
  tile: PublicVisualTile;
  customizeLabel: string;
}) {
  return (
    <article className="group relative flex flex-col rounded-sm border border-line/80 bg-surface p-2 transition-[transform,border-color,box-shadow] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:border-black/30 hover:shadow-[0_18px_40px_rgba(17,17,17,0.08)]">
      <WishlistHeartButton
        modelSlug={tile.model.slug}
        modelName={tile.model.name}
        modelHint={tile.model}
        variant="overlay"
        size="sm"
        className="absolute right-3.5 top-3.5 z-10"
      />

      <Link
        to={tile.href}
        className="flex flex-col focus:outline-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ink"
      >
        <div className="relative aspect-square w-full overflow-hidden rounded-sm bg-stone">
          <img
            src={tile.imageUrl}
            alt={tile.title}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover object-center transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.08]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 hidden translate-y-full items-center justify-between bg-obsidian/90 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-white opacity-0 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-y-0 group-hover:opacity-100 sm:flex"
          >
            <span>{customizeLabel}</span>
            <ArrowUpRight size={13} strokeWidth={1.75} />
          </div>
        </div>

        <h3 className="mt-2.5 truncate font-sans text-sm font-medium text-ink transition-colors duration-[180ms] group-hover:text-crimson">
          {tile.title}
        </h3>
        <p className="mt-0.5 font-sans text-xs text-ink-muted tabular-nums">
          {formatRupiah(tile.model.basePrice)}
        </p>
      </Link>
    </article>
  );
}

export default function Home() {
  const { locale, t } = useLanguage();
  const [heroSlideIndex, setHeroSlideIndex] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);

  const homeRef = useRef<HTMLDivElement>(null);
  const heroSectionRef = useRef<HTMLElement>(null);

  const configQuery = useQuery({
    queryKey: catalogQueryKeys.config,
    queryFn: getCatalogConfig,
    retry: false,
  });

  const modelsQuery = useQuery({
    queryKey: catalogQueryKeys.models,
    queryFn: getCatalogModels,
    retry: false,
  });

  const categoriesQuery = useQuery({
    queryKey: catalogQueryKeys.categories,
    queryFn: getCatalogCategories,
    retry: false,
  });

  const collectionsQuery = useQuery({
    queryKey: catalogQueryKeys.collections,
    queryFn: getCatalogCollections,
    retry: false,
  });

  const homepageConfig = useMemo(
    () => normalizeHomepageConfig(configQuery.data?.homepageConfig),
    [configQuery.data?.homepageConfig]
  );

  const models = useMemo(() => modelsQuery.data ?? [], [modelsQuery.data]);

  const activeCollections = useMemo(
    () =>
      [...(collectionsQuery.data ?? [])]
        .filter((col) => col.status === COLLECTION_STATUS.ACTIVE)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [collectionsQuery.data]
  );

  const categories = useMemo(
    () => resolveHomepageCategories(homepageConfig.categories, categoriesQuery.data ?? [], models),
    [categoriesQuery.data, homepageConfig.categories, models]
  );

  const heroSlides = useMemo(
    () =>
      resolveHomepageHeroSlides(
        homepageConfig.hero,
        activeCollections,
        models,
        t('home.hero.eyebrowShort')
      ),
    [activeCollections, homepageConfig.hero, models, t]
  );

  useEffect(() => {
    if (heroSlides.length === 0) return;
    const urls = new Set<string>();
    heroSlides.forEach((slide) => {
      if (slide.mainTile.imageUrl) urls.add(slide.mainTile.imageUrl);
      slide.mosaicTiles.forEach((tile) => {
        if (tile.imageUrl) urls.add(tile.imageUrl);
      });
    });
    urls.forEach((url) => {
      const img = new Image();
      img.src = url;
    });
  }, [heroSlides]);

  useEffect(() => {
    if (heroPaused || heroSlides.length <= 1) return;
    const timer = window.setInterval(() => {
      setHeroSlideIndex((prev) => (prev + 1) % heroSlides.length);
    }, HERO_AUTOPLAY_MS);
    return () => window.clearInterval(timer);
  }, [heroPaused, heroSlides.length]);

  const activeSlideIdx = heroSlides.length > 0 ? heroSlideIndex % heroSlides.length : 0;
  const activeSlide = heroSlides[activeSlideIdx] ?? null;

  const { majorChapters, capsuleDrops } = useMemo(
    () =>
      resolveHomepageCollectionChapters(
        homepageConfig.collectionChapters,
        activeCollections,
        models
      ),
    [activeCollections, homepageConfig.collectionChapters, models]
  );

  const studioSpotlight = useMemo(
    () =>
      resolveHomepageStudioSpotlight(
        homepageConfig.studioSpotlight,
        models,
        categoriesQuery.data ?? []
      ),
    [categoriesQuery.data, homepageConfig.studioSpotlight, models]
  );

  const sectionsReady =
    !configQuery.isLoading &&
    !modelsQuery.isLoading &&
    !categoriesQuery.isLoading &&
    !collectionsQuery.isLoading;

  const runwaySignature = useMemo(() => {
    const chapterSig = majorChapters
      .filter((c) => c.displayMode === 'HORIZONTAL_RUNWAY')
      .map((c) => `${c.collection.slug}:${c.displayTiles.length}`)
      .join(',');
    const spotlightSig =
      studioSpotlight.displayMode === 'HORIZONTAL_RUNWAY'
        ? `spot:${studioSpotlight.tiles.length}`
        : 'spot:grid';
    return `${chapterSig}|${spotlightSig}|cap:${capsuleDrops[0]?.tiles.length ?? 0}`;
  }, [capsuleDrops, majorChapters, studioSpotlight.displayMode, studioSpotlight.tiles.length]);

  // Sinkronkan ulang koordinat GSAP ScrollTrigger setelah data GraphQL dan gambar awal masuk
  useEffect(() => {
    if (!sectionsReady) return;
    let raf1 = 0;
    let raf2 = 0;
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        ScrollTrigger.refresh();
      });
    });
    const timer = window.setTimeout(() => {
      ScrollTrigger.refresh();
    }, 250);

    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
      window.clearTimeout(timer);
    };
  }, [
    sectionsReady,
    categories.length,
    majorChapters.length,
    runwaySignature,
    capsuleDrops.length,
    heroSlides.length,
  ]);

  // Koreografi GSAP Scrubbed Dual-Layer Parallax khusus Hero (Desktop >= 1024px)
  useGSAP(
    () => {
      const heroEl = heroSectionRef.current;
      if (!heroEl || !activeSlide) return;

      const mm = gsap.matchMedia();
      mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
        const mediaLayer = heroEl.querySelector<HTMLElement>('[data-hero-media]');
        const mosaicLayers = heroEl.querySelectorAll<HTMLElement>('[data-hero-mosaic-media]');
        const copyLayer = heroEl.querySelector<HTMLElement>('[data-hero-copy]');

        if (mediaLayer) {
          gsap.fromTo(
            mediaLayer,
            { scale: 1.06, yPercent: 0 },
            {
              scale: 1.14,
              yPercent: 22,
              ease: 'none',
              scrollTrigger: {
                trigger: heroEl,
                start: 'top top',
                end: 'bottom top',
                scrub: true,
              },
            }
          );
        }

        if (mosaicLayers.length > 0) {
          gsap.fromTo(
            mosaicLayers,
            { scale: 1.05, yPercent: 0 },
            {
              scale: 1.12,
              yPercent: 14,
              ease: 'none',
              scrollTrigger: {
                trigger: heroEl,
                start: 'top top',
                end: 'bottom top',
                scrub: true,
              },
            }
          );
        }

        if (copyLayer) {
          gsap.to(copyLayer, {
            y: -64,
            opacity: 0.2,
            ease: 'none',
            scrollTrigger: {
              trigger: heroEl,
              start: 'top top',
              end: 'bottom top',
              scrub: true,
            },
          });
        }
      });

      return () => mm.revert();
    },
    {
      scope: homeRef,
      dependencies: [sectionsReady, Boolean(activeSlide), heroSlides.length],
      revertOnUpdate: true,
    }
  );

  function formatModelCount(count: number): string {
    return t(count === 1 ? 'home.count.modelSingular' : 'home.count.modelPlural', { count });
  }

  function formatCollectionSubtitle(bundle: PublicVisualBundle): string {
    if (bundle.isVariantExpanded) {
      const colorCount = bundle.tiles.length;
      return t(colorCount === 1 ? 'home.count.colorSingular' : 'home.count.colorPlural', {
        count: colorCount,
      });
    }
    return formatModelCount(bundle.modelCount);
  }

  const totalModelCount = models.length;

  const heroEyebrow =
    (locale === 'en' ? homepageConfig.hero.eyebrowEn : homepageConfig.hero.eyebrowId).trim() ||
    t('home.hero.eyebrowShort');
  const heroHeadline =
    (locale === 'en' ? homepageConfig.hero.headlineEn : homepageConfig.hero.headlineId).trim() ||
    t('home.hero.displayHeadline');

  const capsuleTitle =
    (locale === 'en'
      ? homepageConfig.capsuleDrops.titleEn
      : homepageConfig.capsuleDrops.titleId
    ).trim() || t('home.capsule.heading');

  const calloutTitle =
    (locale === 'en'
      ? homepageConfig.catalogCallout.titleEn
      : homepageConfig.catalogCallout.titleId
    ).trim() || t('home.callout.title', { count: totalModelCount > 0 ? totalModelCount : 79 });
  const calloutSubtitle =
    (locale === 'en'
      ? homepageConfig.catalogCallout.subtitleEn
      : homepageConfig.catalogCallout.subtitleId
    ).trim() || t('home.callout.subtitle');

  const spotlightTitle =
    (locale === 'en'
      ? homepageConfig.studioSpotlight.titleEn
      : homepageConfig.studioSpotlight.titleId
    ).trim() || t('home.studioSpotlight.title');
  const spotlightSubtitle =
    (locale === 'en'
      ? homepageConfig.studioSpotlight.subtitleEn
      : homepageConfig.studioSpotlight.subtitleId
    ).trim() || t('home.studioSpotlight.subtitle');

  const enabledSections = useMemo(
    () =>
      homepageConfig.sections.filter((section) => {
        if (section.id === 'hero') return true;
        if (!section.enabled) return false;
        if (section.id === 'studio_spotlight') return studioSpotlight.tiles.length > 0;
        if (section.id === 'collection_chapters') return majorChapters.length > 0;
        if (section.id === 'capsule_drops') return capsuleDrops.length > 0;
        return true;
      }),
    [
      capsuleDrops.length,
      homepageConfig.sections,
      majorChapters.length,
      studioSpotlight.tiles.length,
    ]
  );

  const firstNonHeroSectionId = useMemo(
    () => enabledSections.find((section) => section.id !== 'hero')?.id ?? null,
    [enabledSections]
  );

  const customizeLabel = t('home.hero.spotlightCta');

  function renderSection(sectionId: HomepageSectionId): ReactNode {
    const needsTopPaddingFromHero = sectionId === firstNonHeroSectionId;

    switch (sectionId) {
      case 'hero':
        return (
          <section
            key="hero"
            ref={heroSectionRef}
            aria-label={heroHeadline}
            onMouseEnter={() => setHeroPaused(true)}
            onMouseLeave={() => setHeroPaused(false)}
            onFocusCapture={() => setHeroPaused(true)}
            onBlurCapture={() => setHeroPaused(false)}
            className="w-full overflow-hidden border-b border-white/10 bg-obsidian text-white"
          >
            {modelsQuery.isLoading && !activeSlide ? (
              <div className="grid w-full grid-cols-1 items-stretch lg:h-[min(78dvh,680px)] lg:min-h-[540px] lg:grid-cols-12">
                <Skeleton className="min-h-[68dvh] w-full rounded-none bg-obsidian-elevated sm:min-h-[58dvh] lg:col-span-7 lg:min-h-0 lg:h-full" />
                <div className="grid aspect-square grid-cols-2 grid-rows-2 gap-[2px] bg-obsidian lg:col-span-5 lg:aspect-auto lg:h-full">
                  {Array.from({ length: 4 }).map((_, idx) => (
                    <Skeleton
                      key={idx}
                      className="h-full w-full rounded-none bg-obsidian-elevated"
                    />
                  ))}
                </div>
              </div>
            ) : activeSlide ? (
              <div className="grid w-full grid-cols-1 items-stretch lg:h-[min(78dvh,680px)] lg:min-h-[540px] lg:grid-cols-12">
                {/* Kolom Kiri: Main Stage GSAP Scrubbed Parallax + Framer Motion Cross-Dissolve */}
                <div className="relative min-h-[68dvh] w-full overflow-hidden bg-obsidian sm:min-h-[58dvh] lg:col-span-7 lg:min-h-0 lg:h-full">
                  <div
                    data-hero-media
                    className="absolute inset-0 h-full w-full will-change-transform lg:inset-x-0 lg:-top-[22%] lg:h-[124%]"
                  >
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.div
                        key={activeSlide.mainTile.key}
                        initial={{ opacity: 0, scale: 1.06 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.985 }}
                        transition={HERO_CROSSFADE_TRANSITION}
                        className="absolute inset-0 h-full w-full"
                      >
                        <img
                          src={activeSlide.mainTile.imageUrl}
                          alt={activeSlide.mainTile.title}
                          onLoad={() => window.requestAnimationFrame(() => ScrollTrigger.refresh())}
                          className="h-full w-full object-cover object-center"
                        />
                      </motion.div>
                    </AnimatePresence>
                  </div>

                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-obsidian/95 via-obsidian/55 to-obsidian/15 lg:bg-gradient-to-tr lg:from-obsidian/95 lg:via-obsidian/65 lg:to-transparent"
                  />

                  <div
                    data-hero-copy
                    className="absolute inset-x-0 bottom-0 z-20 flex w-full max-w-xl min-w-0 flex-col items-start gap-3.5 p-5 will-change-transform sm:gap-4 sm:p-10 lg:p-12"
                  >
                    <p className="font-sans text-xs font-medium uppercase tracking-[0.14em] text-white/75">
                      {heroEyebrow}
                    </p>

                    <GsapWordReveal
                      immediate
                      as="h1"
                      text={heroHeadline}
                      className="font-display text-4xl font-extrabold leading-[0.98] tracking-[-0.035em] text-white lg:text-5xl xl:text-6xl"
                    />

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <EditorialButton to="/custom-lab" variant="crimson" size="md">
                        {t('home.hero.ctaLabShort')}
                      </EditorialButton>

                      <EditorialButton
                        to="/katalog"
                        variant="outlineInverse"
                        size="md"
                        className="border-white/70 bg-obsidian/40 hover:border-white hover:bg-white/15"
                      >
                        {t('home.hero.ctaCatalogShort')}
                      </EditorialButton>
                    </div>

                    {heroSlides.length > 1 ? (
                      <div
                        role="tablist"
                        aria-label={t('home.hero.switcherAria')}
                        className="no-scrollbar -mx-5 flex w-[calc(100%+2.5rem)] flex-nowrap items-center gap-2 overflow-x-auto px-5 pb-1 pt-1 sm:mx-0 sm:w-full sm:px-0"
                      >
                        {heroSlides.map((slide, idx) => {
                          const isActive = idx === activeSlideIdx;
                          return (
                            <button
                              key={slide.id}
                              type="button"
                              role="tab"
                              aria-selected={isActive}
                              onClick={() => setHeroSlideIndex(idx)}
                              className={`relative min-h-[36px] shrink-0 overflow-hidden whitespace-nowrap rounded-sm border px-3 py-1.5 font-sans text-xs font-semibold tracking-[0.06em] transition-colors duration-[180ms] ${
                                isActive
                                  ? 'border-crimson text-white'
                                  : 'border-white/20 bg-obsidian/70 text-white/80 hover:border-white/50 hover:text-white'
                              }`}
                            >
                              {isActive ? (
                                <motion.span
                                  layoutId="hero-slide-pill-active"
                                  transition={TAB_SPRING}
                                  aria-hidden="true"
                                  className="pointer-events-none absolute inset-0 bg-crimson"
                                />
                              ) : null}
                              <span className="relative z-10">{slide.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                </div>

                {/* Kolom Kanan: Mosaic 2x2 Produk Koleksi Aktif */}
                <div className="relative grid aspect-square grid-cols-2 grid-rows-2 gap-[2px] overflow-hidden bg-obsidian lg:col-span-5 lg:aspect-auto lg:h-full">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 left-0 z-10 hidden w-24 bg-gradient-to-r from-obsidian/75 via-obsidian/25 to-transparent lg:block"
                  />

                  {activeSlide.mosaicTiles.map((tile) => (
                    <div
                      key={tile.key}
                      className="relative h-full w-full overflow-hidden bg-obsidian-elevated"
                    >
                      <div data-hero-mosaic-media className="h-full w-full will-change-transform">
                        <AnimatePresence mode="wait" initial={false}>
                          <motion.div
                            key={`${activeSlide.id}-${tile.key}`}
                            initial={{ opacity: 0, scale: 1.06 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.985 }}
                            transition={HERO_CROSSFADE_TRANSITION}
                            className="h-full w-full"
                          >
                            <Link
                              to={tile.href}
                              aria-label={tile.title}
                              className="group relative block h-full w-full overflow-hidden focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-white"
                            >
                              <img
                                src={tile.imageUrl}
                                alt={tile.title}
                                className="h-full w-full object-cover object-center transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.08]"
                              />
                            </Link>
                          </motion.div>
                        </AnimatePresence>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </section>
        );

      case 'categories':
        return (
          <section
            key="categories"
            aria-labelledby="home-category-heading"
            className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16"
          >
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <GsapWordReveal
                as="h2"
                id="home-category-heading"
                text={t('home.categoryHeading')}
                className="font-display text-2xl font-bold tracking-[-0.025em] text-ink sm:text-3xl"
              />
              <Link
                to="/katalog"
                onMouseUp={(event) => event.currentTarget.blur()}
                className="group/all inline-flex min-h-touch items-center gap-1 font-sans text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted transition-colors duration-[180ms] hover:text-crimson"
              >
                <span>{t('home.viewAll').replace(/\s*→$/, '')}</span>
                <ArrowRight
                  size={13}
                  strokeWidth={1.75}
                  aria-hidden="true"
                  className="transition-transform duration-[180ms] group-hover/all:translate-x-1"
                />
              </Link>
            </div>

            {categoriesQuery.isLoading ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                {Array.from({ length: 3 }).map((_, idx) => (
                  <Skeleton key={idx} className="aspect-square w-full bg-stone" />
                ))}
              </div>
            ) : categories.length > 0 ? (
              <StaggerGrid className={getCategoryGridClass(categories.length)}>
                {categories.map((category) => (
                  <StaggerItem key={category.id}>
                    <Link
                      to={`/katalog?kategori=${encodeURIComponent(category.slug)}`}
                      className="group relative block aspect-square w-full overflow-hidden rounded-sm border border-line/80 bg-obsidian transition-[transform,border-color,box-shadow] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:border-black/30 hover:shadow-[0_18px_40px_rgba(17,17,17,0.14)] focus:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                    >
                      {category.coverImageUrl ? (
                        <img
                          src={category.coverImageUrl}
                          alt={category.name}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover object-center transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.08]"
                        />
                      ) : (
                        <div className="h-full w-full bg-obsidian-elevated" />
                      )}

                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-obsidian/85 via-obsidian/25 to-transparent"
                      />

                      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-5 sm:p-6">
                        <div>
                          <h3 className="font-display text-lg font-bold uppercase tracking-[0.06em] text-white">
                            {category.name}
                          </h3>
                          <p className="mt-1 font-sans text-xs text-white/80 tabular-nums">
                            {formatModelCount(category.activeModelCount)}
                          </p>
                        </div>
                        <span
                          aria-hidden="true"
                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-white/25 bg-obsidian/50 text-white transition-all duration-300 group-hover:translate-x-1 group-hover:border-white group-hover:bg-crimson"
                        >
                          <ArrowRight size={14} strokeWidth={1.75} />
                        </span>
                      </div>
                    </Link>
                  </StaggerItem>
                ))}
              </StaggerGrid>
            ) : null}
          </section>
        );

      case 'studio_spotlight': {
        if (studioSpotlight.tiles.length === 0) return null;

        if (studioSpotlight.displayMode === 'HORIZONTAL_RUNWAY') {
          const runwayItems = studioSpotlight.tiles.map((tile) => ({
            key: tile.key,
            title: tile.title,
            imageUrl: tile.imageUrl,
            href: tile.href,
            priceLabel: formatRupiah(tile.model.basePrice),
            modelSlug: tile.model.slug,
            modelName: tile.model.name,
            modelHint: tile.model,
          }));

          const exploreCardTitle =
            locale === 'en'
              ? `Explore All ${studioSpotlight.totalCatalogModels} Models →`
              : `Jelajahi Semua ${studioSpotlight.totalCatalogModels} Model →`;
          const exploreCardSubtitle =
            locale === 'en'
              ? 'Open the full studio catalog across every silhouette, fabric, and series.'
              : 'Buka katalog lengkap studio lintas kategori, bahan, dan seri produksi.';

          return (
            <div key="studio_spotlight" className={needsTopPaddingFromHero ? 'pt-6 lg:pt-10' : ''}>
              <PinnedHorizontalRunway
                eyebrow={t('home.studioSpotlight.eyebrow')}
                title={spotlightTitle}
                subtitle={spotlightSubtitle}
                exploreLabel={t('home.studioSpotlight.viewAll')}
                exploreHref="/katalog"
                customizeLabel={customizeLabel}
                ariaLabel={spotlightTitle}
                items={runwayItems}
                hasMoreItems={studioSpotlight.hasMoreItems}
                totalModelCount={studioSpotlight.totalCatalogModels}
                exploreAllCardTitle={exploreCardTitle}
                exploreAllCardSubtitle={exploreCardSubtitle}
              />
            </div>
          );
        }

        return (
          <section
            key="studio_spotlight"
            aria-labelledby="home-studio-spotlight-heading"
            className={`mx-auto max-w-7xl px-4 pb-12 sm:px-6 lg:px-8 ${
              needsTopPaddingFromHero ? 'pt-10 lg:pt-14' : 'pt-4 lg:pt-6'
            }`}
          >
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
              <div className="min-w-0 space-y-1.5">
                <div className="flex items-center gap-2">
                  <span aria-hidden="true" className="h-[2px] w-5 bg-crimson" />
                  <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                    {t('home.studioSpotlight.eyebrow')}
                  </p>
                </div>
                <GsapWordReveal
                  as="h2"
                  id="home-studio-spotlight-heading"
                  text={spotlightTitle}
                  className="font-display text-2xl font-bold uppercase tracking-tight text-ink sm:text-3xl"
                />
                <p className="font-sans text-xs text-ink-muted">{spotlightSubtitle}</p>
              </div>
              <Link
                to="/katalog"
                className="group/all inline-flex min-h-touch items-center gap-1.5 font-sans text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted transition-colors duration-[180ms] hover:text-crimson"
              >
                <span>{t('home.studioSpotlight.viewAll')}</span>
                <ArrowRight
                  size={13}
                  strokeWidth={1.75}
                  aria-hidden="true"
                  className="transition-transform duration-[180ms] group-hover/all:translate-x-1"
                />
              </Link>
            </div>

            <StaggerGrid className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              {studioSpotlight.tiles.map((tile) => (
                <StaggerItem key={tile.key}>
                  <HomeGridTileCard tile={tile} customizeLabel={customizeLabel} />
                </StaggerItem>
              ))}
            </StaggerGrid>
          </section>
        );
      }

      case 'collection_chapters':
        return (
          <div
            key="collection_chapters"
            aria-label={t('home.collectionHeading')}
            className={`space-y-12 pb-12 sm:space-y-16 lg:pb-16 ${
              needsTopPaddingFromHero ? 'pt-6 lg:pt-10' : ''
            }`}
          >
            {majorChapters.map((chapter, idx) => {
              const collectionHref = `/katalog?koleksi=${encodeURIComponent(chapter.collection.slug)}`;

              if (chapter.displayMode === 'HORIZONTAL_RUNWAY') {
                const runwayItems = chapter.displayTiles.map((tile) => ({
                  key: tile.key,
                  title: tile.title,
                  imageUrl: tile.imageUrl,
                  href: tile.href,
                  priceLabel: formatRupiah(tile.model.basePrice),
                  modelSlug: tile.model.slug,
                  modelName: tile.model.name,
                  modelHint: tile.model,
                }));

                const exploreCardTitle = chapter.isVariantExpanded
                  ? locale === 'en'
                    ? `Explore All ${chapter.totalVisualCount} Colors →`
                    : `Jelajahi Semua ${chapter.totalVisualCount} Warna →`
                  : locale === 'en'
                    ? `Explore All ${chapter.modelCount} Models →`
                    : `Jelajahi Semua ${chapter.modelCount} Model →`;
                const exploreCardSubtitle =
                  locale === 'en'
                    ? `Browse the complete ${chapter.collection.name} lineup and customize in studio.`
                    : `Lihat seluruh lini ${chapter.collection.name} dan kustomisasi langsung di studio.`;

                return (
                  <PinnedHorizontalRunway
                    key={chapter.collection.id}
                    eyebrow={t('home.chapters.eyebrow')}
                    title={chapter.collection.name}
                    subtitle={formatCollectionSubtitle(chapter)}
                    exploreLabel={t('home.chapters.exploreSeries')}
                    exploreHref={collectionHref}
                    customizeLabel={customizeLabel}
                    ariaLabel={chapter.collection.name}
                    items={runwayItems}
                    hasMoreItems={chapter.hasMoreItems}
                    totalModelCount={chapter.modelCount}
                    exploreAllCardTitle={exploreCardTitle}
                    exploreAllCardSubtitle={exploreCardSubtitle}
                  />
                );
              }

              const featureTile = chapter.displayTiles[0];
              const gridTiles = chapter.displayTiles.slice(1, 5);
              const reverseLayout = idx % 2 === 1;

              return (
                <section
                  key={chapter.collection.id}
                  className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8"
                >
                  <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-2">
                    <ScrollReveal className={reverseLayout ? 'lg:order-2' : 'lg:order-1'}>
                      <Link
                        to={collectionHref}
                        className="group relative block h-full min-h-[380px] overflow-hidden rounded-sm border border-line/80 bg-obsidian transition-[transform,border-color,box-shadow] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:border-black/30 hover:shadow-[0_18px_40px_rgba(17,17,17,0.14)] focus:outline-none focus-visible:ring-2 focus-visible:ring-ink lg:min-h-0"
                      >
                        {featureTile ? (
                          <img
                            src={featureTile.imageUrl}
                            alt={chapter.collection.name}
                            loading="lazy"
                            decoding="async"
                            className="h-full w-full object-cover object-center transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.08]"
                          />
                        ) : null}
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-obsidian/90 via-obsidian/35 to-transparent"
                        />
                        <div className="absolute inset-x-0 bottom-0 flex flex-col items-start gap-1.5 p-6 sm:p-8">
                          <GsapWordReveal
                            as="h2"
                            text={chapter.collection.name}
                            className="font-display text-2xl font-bold uppercase tracking-tight text-white lg:text-3xl"
                          />
                          <p className="font-sans text-xs text-white/80 tabular-nums">
                            {formatCollectionSubtitle(chapter)}
                          </p>
                          <span className="mt-2 inline-flex items-center gap-1.5 font-sans text-xs font-semibold uppercase tracking-[0.08em] text-white">
                            <span>{t('home.chapters.exploreSeries')}</span>
                            <ArrowRight
                              size={14}
                              strokeWidth={1.75}
                              aria-hidden="true"
                              className="transition-transform duration-[180ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1"
                            />
                          </span>
                        </div>
                      </Link>
                    </ScrollReveal>

                    <StaggerGrid
                      className={`grid grid-cols-2 gap-4 ${reverseLayout ? 'lg:order-1' : 'lg:order-2'}`}
                    >
                      {gridTiles.map((tile) => (
                        <StaggerItem key={tile.key}>
                          <HomeGridTileCard tile={tile} customizeLabel={customizeLabel} />
                        </StaggerItem>
                      ))}
                    </StaggerGrid>
                  </div>
                </section>
              );
            })}
          </div>
        );

      case 'production_capabilities': {
        const capabilityCards = [
          {
            key: 'wholesale-12',
            icon: Tag,
            badge: t('home.capabilities.card1Badge'),
            title: t('home.capabilities.card1Title'),
            body: t('home.capabilities.card1Body'),
          },
          {
            key: 'dtf-8-sizes',
            icon: Printer,
            badge: t('home.capabilities.card2Badge'),
            title: t('home.capabilities.card2Title'),
            body: t('home.capabilities.card2Body'),
          },
          {
            key: 'extras-7',
            icon: Package,
            badge: t('home.capabilities.card3Badge'),
            title: t('home.capabilities.card3Title'),
            body: t('home.capabilities.card3Body'),
          },
        ] as const;

        return (
          <section
            key="production_capabilities"
            aria-labelledby="home-capabilities-heading"
            className={`mx-auto max-w-7xl px-4 pb-12 sm:px-6 lg:px-8 ${
              needsTopPaddingFromHero ? 'pt-12 lg:pt-16' : ''
            }`}
          >
            <div className="rounded-sm border border-line bg-surface p-5 sm:p-8 lg:p-10">
              <div className="flex flex-col justify-between gap-5 border-b border-line pb-6 lg:flex-row lg:items-end">
                <div className="min-w-0 space-y-2">
                  <div className="flex items-center gap-2">
                    <span aria-hidden="true" className="h-[2px] w-5 bg-crimson" />
                    <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                      {t('home.capabilities.eyebrow')}
                    </p>
                  </div>
                  <GsapWordReveal
                    as="h2"
                    id="home-capabilities-heading"
                    text={t('home.capabilities.title')}
                    className="font-display text-2xl font-bold tracking-[-0.025em] text-ink sm:text-3xl"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <EditorialButton to="/custom-lab" variant="crimson" size="md" className="group">
                    <span>{t('home.capabilities.ctaLab')}</span>
                    <ArrowRight
                      size={15}
                      strokeWidth={1.75}
                      aria-hidden="true"
                      className="transition-transform duration-[180ms] group-hover:translate-x-1"
                    />
                  </EditorialButton>

                  <EditorialButton to="/katalog" variant="secondary" size="md" className="group">
                    <span>{t('home.capabilities.ctaCatalog')}</span>
                    <ArrowRight
                      size={15}
                      strokeWidth={1.75}
                      aria-hidden="true"
                      className="transition-transform duration-[180ms] group-hover:translate-x-1"
                    />
                  </EditorialButton>
                </div>
              </div>

              {/* Mobile (< lg): compact horizontal swipe cards; Desktop (>= lg): 3-column StaggerGrid */}
              <div className="mt-6 lg:hidden">
                <div className="no-scrollbar -mx-5 flex gap-3 overflow-x-auto snap-x snap-mandatory px-5 pb-1 sm:-mx-8 sm:px-8">
                  {capabilityCards.map((card) => {
                    const IconComponent = card.icon;
                    return (
                      <article
                        key={card.key}
                        className="flex w-[80vw] max-w-[310px] shrink-0 snap-start flex-col rounded-sm border border-line bg-parchment/55 p-4"
                      >
                        <div className="flex items-center gap-2 text-crimson">
                          <IconComponent size={15} strokeWidth={1.75} aria-hidden="true" />
                          <span className="font-sans text-[10px] font-semibold uppercase tracking-[0.08em]">
                            {card.badge}
                          </span>
                        </div>
                        <h3 className="mt-2.5 font-display text-base font-bold tracking-[-0.015em] text-ink">
                          {card.title}
                        </h3>
                        <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">{card.body}</p>
                      </article>
                    );
                  })}
                </div>
              </div>

              <StaggerGrid className="mt-6 hidden gap-5 lg:grid lg:grid-cols-3">
                {capabilityCards.map((card) => {
                  const IconComponent = card.icon;
                  return (
                    <StaggerItem
                      key={card.key}
                      className="flex flex-col rounded-sm border border-line bg-parchment/55 p-5 transition-colors duration-300 hover:border-black/25 hover:bg-parchment"
                    >
                      <div className="flex items-center gap-2 text-crimson">
                        <IconComponent size={16} strokeWidth={1.75} aria-hidden="true" />
                        <span className="font-sans text-[11px] font-semibold uppercase tracking-[0.08em]">
                          {card.badge}
                        </span>
                      </div>
                      <h3 className="mt-3 font-display text-lg font-bold tracking-[-0.02em] text-ink">
                        {card.title}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-ink-muted">{card.body}</p>
                    </StaggerItem>
                  );
                })}
              </StaggerGrid>
            </div>
          </section>
        );
      }

      case 'capsule_drops': {
        const usePinnedFallback =
          majorChapters.length === 0 &&
          capsuleDrops.length > 0 &&
          capsuleDrops[0].tiles.length >= 2;

        if (usePinnedFallback) {
          const drop = capsuleDrops[0];
          const collectionHref = `/katalog?koleksi=${encodeURIComponent(drop.collection.slug)}`;
          const runwayItems = drop.tiles.slice(0, 6).map((tile) => ({
            key: tile.key,
            title: tile.title,
            imageUrl: tile.imageUrl,
            href: tile.href,
            priceLabel: formatRupiah(tile.model.basePrice),
            modelSlug: tile.model.slug,
            modelName: tile.model.name,
            modelHint: tile.model,
          }));

          return (
            <div key="capsule_drops" className={needsTopPaddingFromHero ? 'pt-6 lg:pt-10' : ''}>
              <PinnedHorizontalRunway
                eyebrow={t('home.capsule.badge')}
                title={drop.collection.name}
                subtitle={formatCollectionSubtitle(drop)}
                exploreLabel={t('home.chapters.exploreSeries')}
                exploreHref={collectionHref}
                customizeLabel={customizeLabel}
                ariaLabel={capsuleTitle}
                items={runwayItems}
                hasMoreItems={drop.modelCount > runwayItems.length}
                totalModelCount={drop.modelCount}
              />
            </div>
          );
        }

        return (
          <section
            key="capsule_drops"
            aria-labelledby="home-capsule-heading"
            className={`mx-auto max-w-7xl px-4 pb-12 sm:px-6 lg:px-8 ${
              needsTopPaddingFromHero ? 'pt-12 lg:pt-16' : ''
            }`}
          >
            <GsapWordReveal
              as="h2"
              id="home-capsule-heading"
              text={capsuleTitle}
              className="mb-5 font-display text-xl font-bold tracking-[-0.02em] text-ink sm:text-2xl"
            />

            {capsuleDrops.length === 1 ? (
              (() => {
                const drop = capsuleDrops[0];
                const collectionHref = `/katalog?koleksi=${encodeURIComponent(drop.collection.slug)}`;
                const mediaGridCols = drop.tiles.length === 1 ? 'grid-cols-1' : 'grid-cols-2';

                return (
                  <div className="grid grid-cols-1 overflow-hidden rounded-sm border border-line bg-obsidian text-white md:h-[300px] md:grid-cols-12">
                    <div
                      className={`grid ${mediaGridCols} gap-[2px] overflow-hidden bg-obsidian-elevated md:col-span-6 lg:col-span-7`}
                    >
                      {drop.tiles.map((tile) => (
                        <Link
                          key={tile.key}
                          to={tile.href}
                          className="group relative aspect-[4/3] w-full overflow-hidden md:aspect-auto md:h-full"
                        >
                          <img
                            src={tile.imageUrl}
                            alt={tile.title}
                            loading="lazy"
                            decoding="async"
                            className="h-full w-full object-cover object-center transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.08]"
                          />
                        </Link>
                      ))}
                    </div>

                    <div className="flex flex-col justify-between gap-4 p-6 sm:p-8 md:col-span-6 lg:col-span-5">
                      <div className="flex items-center gap-2.5">
                        <span aria-hidden="true" className="h-[2px] w-5 bg-crimson" />
                        <span className="font-sans text-xs font-semibold uppercase tracking-[0.1em] text-neutral-300">
                          {t('home.capsule.badge')}
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        <h3 className="font-display text-2xl font-bold uppercase tracking-tight text-white sm:text-3xl">
                          {drop.collection.name}
                        </h3>
                        <p className="font-sans text-xs text-neutral-300 tabular-nums">
                          {formatCollectionSubtitle(drop)}
                        </p>
                      </div>

                      <div>
                        <EditorialButton
                          to={collectionHref}
                          variant="crimson"
                          size="md"
                          className="group"
                        >
                          <span>{t('home.chapters.exploreSeries')}</span>
                          <ArrowRight
                            size={15}
                            strokeWidth={1.75}
                            aria-hidden="true"
                            className="transition-transform duration-[180ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1"
                          />
                        </EditorialButton>
                      </div>
                    </div>
                  </div>
                );
              })()
            ) : (
              <StaggerGrid className={getCapsuleGridClass(capsuleDrops.length)}>
                {capsuleDrops.map((drop) => {
                  const leadTile = drop.tiles[0];
                  const collectionHref = `/katalog?koleksi=${encodeURIComponent(drop.collection.slug)}`;
                  return (
                    <StaggerItem key={drop.collection.id}>
                      <Link
                        to={collectionHref}
                        className="group relative block aspect-[4/3] w-full overflow-hidden rounded-sm border border-line/80 bg-obsidian transition-[transform,border-color,box-shadow] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:border-black/30 hover:shadow-[0_18px_40px_rgba(17,17,17,0.14)] focus:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                      >
                        <img
                          src={leadTile.imageUrl}
                          alt={drop.collection.name}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover object-center transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.08]"
                        />
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-obsidian/90 via-obsidian/30 to-transparent"
                        />
                        <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6">
                          <h3 className="font-display text-xl font-bold uppercase tracking-tight text-white">
                            {drop.collection.name}
                          </h3>
                          <p className="mt-1 font-sans text-xs text-white/80 tabular-nums">
                            {formatCollectionSubtitle(drop)}
                          </p>
                          <span className="mt-2.5 inline-flex items-center gap-1.5 font-sans text-xs font-semibold uppercase tracking-[0.08em] text-white">
                            <span>{t('home.chapters.exploreSeries')}</span>
                            <ArrowRight
                              size={13}
                              strokeWidth={1.75}
                              aria-hidden="true"
                              className="transition-transform duration-[180ms] group-hover:translate-x-1"
                            />
                          </span>
                        </div>
                      </Link>
                    </StaggerItem>
                  );
                })}
              </StaggerGrid>
            )}
          </section>
        );
      }

      case 'catalog_callout':
        return (
          <section
            key="catalog_callout"
            aria-labelledby="home-callout-title"
            className={`mx-auto max-w-7xl px-4 pb-12 sm:px-6 lg:px-8 ${
              needsTopPaddingFromHero ? 'pt-12 lg:pt-16' : ''
            }`}
          >
            <div className="flex flex-col gap-6 rounded-sm border border-white/10 bg-obsidian px-6 py-9 text-white sm:px-10 sm:py-11 md:flex-row md:items-center md:justify-between">
              <div className="space-y-2.5">
                <div className="flex items-center gap-2.5">
                  <span aria-hidden="true" className="h-[2px] w-6 bg-crimson" />
                  <p className="font-sans text-xs font-semibold uppercase tracking-[0.1em] text-neutral-300">
                    {t('home.callout.eyebrow')}
                  </p>
                </div>
                <GsapWordReveal
                  as="h2"
                  id="home-callout-title"
                  text={calloutTitle}
                  className="font-display text-2xl font-extrabold leading-[1.06] tracking-[-0.03em] text-white sm:text-3xl"
                />
                <p className="max-w-xl text-sm leading-relaxed text-neutral-300">
                  {calloutSubtitle}
                </p>
              </div>

              <div className="shrink-0">
                <EditorialButton
                  to="/katalog"
                  variant="crimson"
                  size="md"
                  className="group px-7 py-3.5"
                >
                  <span>{t('home.callout.cta')}</span>
                  <ArrowRight
                    size={16}
                    strokeWidth={1.75}
                    aria-hidden="true"
                    className="transition-transform duration-[180ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1"
                  />
                </EditorialButton>
              </div>
            </div>
          </section>
        );

      case 'studio_process':
        return (
          <section
            key="studio_process"
            aria-labelledby="home-process-heading"
            className={`mx-auto max-w-7xl px-4 pb-14 sm:px-6 lg:px-8 ${
              needsTopPaddingFromHero ? 'pt-12 lg:pt-16' : ''
            }`}
          >
            <div className="border-t border-line pt-10">
              <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
                <GsapWordReveal
                  as="h2"
                  id="home-process-heading"
                  text={locale === 'en' ? 'Studio Production Flow' : 'Alur Produksi Studio'}
                  className="font-display text-xl font-bold tracking-[-0.02em] text-ink sm:text-2xl"
                />
              </div>

              <StaggerGrid className="grid grid-cols-1 gap-8 md:grid-cols-3 md:gap-0 md:divide-x md:divide-line">
                <StaggerItem className="flex items-start gap-3.5 md:pr-8">
                  <Layers
                    size={20}
                    strokeWidth={1.5}
                    aria-hidden="true"
                    className="mt-0.5 shrink-0 text-crimson"
                  />
                  <div>
                    <h3 className="font-display text-base font-bold tracking-[-0.02em] text-ink">
                      {t('home.step1Title')}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
                      {t('home.step1Body')}
                    </p>
                  </div>
                </StaggerItem>

                <StaggerItem className="flex items-start gap-3.5 md:px-8">
                  <PenTool
                    size={20}
                    strokeWidth={1.5}
                    aria-hidden="true"
                    className="mt-0.5 shrink-0 text-crimson"
                  />
                  <div>
                    <h3 className="font-display text-base font-bold tracking-[-0.02em] text-ink">
                      {t('home.step2Title')}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
                      {t('home.step2Body')}
                    </p>
                  </div>
                </StaggerItem>

                <StaggerItem className="flex items-start gap-3.5 md:pl-8">
                  <Truck
                    size={20}
                    strokeWidth={1.5}
                    aria-hidden="true"
                    className="mt-0.5 shrink-0 text-crimson"
                  />
                  <div>
                    <h3 className="font-display text-base font-bold tracking-[-0.02em] text-ink">
                      {t('home.step3Title')}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
                      {t('home.step3Body')}
                    </p>
                  </div>
                </StaggerItem>
              </StaggerGrid>
            </div>
          </section>
        );
    }
  }

  return (
    <div ref={homeRef} className="w-full overflow-x-clip">
      {enabledSections.map((section) => renderSection(section.id))}
    </div>
  );
}
