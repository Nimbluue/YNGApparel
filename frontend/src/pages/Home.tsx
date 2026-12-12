import { useQuery } from '@tanstack/react-query';
import {
  COLLECTION_STATUS,
  normalizeHomepageConfig,
  type HomepageSectionId,
  type PublicCatalogCollectionDto,
  type PublicGarmentModelDto,
} from '@yng/shared';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Layers, PenTool, Truck } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { EditorialButton } from '../components/ui/EditorialButton';
import {
  HorizontalLookbook,
  ParallaxHero,
  ScrollReveal,
  StaggerGrid,
  StaggerItem,
  WordReveal,
} from '../components/motion/MotionPrimitives';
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
  type CollectionVisualBundle,
  type CollectionVisualTile,
} from '../utils/homepageVisuals';
import { STUDIO_EASE } from '../utils/motion';

const HERO_AUTOPLAY_MS = 6000;
const HERO_CROSSFADE_TRANSITION = {
  duration: 0.34,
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

function HomeGridTileCard({ tile }: { tile: PublicVisualTile }) {
  return (
    <article className="group relative flex flex-col">
      <WishlistHeartButton
        modelSlug={tile.model.slug}
        modelName={tile.model.name}
        modelHint={tile.model}
        variant="overlay"
        size="sm"
        className="absolute right-2.5 top-2.5 z-10"
      />

      <Link
        to={tile.href}
        className="flex flex-col focus:outline-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ink"
      >
        <div className="aspect-square w-full overflow-hidden rounded-sm bg-stone">
          <img
            src={tile.imageUrl}
            alt={tile.title}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover object-center transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
          />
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

  const enabledSections = useMemo(
    () =>
      homepageConfig.sections.filter((section) => {
        if (section.id === 'hero') return true;
        if (!section.enabled) return false;
        if (section.id === 'collection_chapters') return majorChapters.length > 0;
        if (section.id === 'capsule_drops') return capsuleDrops.length > 0;
        return true;
      }),
    [capsuleDrops.length, homepageConfig.sections, majorChapters.length]
  );

  const firstNonHeroSectionId = useMemo(
    () => enabledSections.find((section) => section.id !== 'hero')?.id ?? null,
    [enabledSections]
  );

  function renderSection(sectionId: HomepageSectionId): ReactNode {
    const needsTopPaddingFromHero = sectionId === firstNonHeroSectionId;

    switch (sectionId) {
      case 'hero':
        return (
          <section
            key="hero"
            aria-label={heroHeadline}
            onMouseEnter={() => setHeroPaused(true)}
            onMouseLeave={() => setHeroPaused(false)}
            onFocusCapture={() => setHeroPaused(true)}
            onBlurCapture={() => setHeroPaused(false)}
            className="w-full overflow-hidden border-b border-white/10 bg-obsidian text-white"
          >
            {modelsQuery.isLoading && !activeSlide ? (
              <div className="grid w-full grid-cols-1 items-stretch lg:h-[min(78vh,680px)] lg:min-h-[540px] lg:grid-cols-12">
                <Skeleton className="aspect-[4/3] w-full rounded-none bg-obsidian-elevated lg:col-span-7 lg:aspect-auto lg:h-full" />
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
              <div className="grid w-full grid-cols-1 items-stretch lg:h-[min(78vh,680px)] lg:min-h-[540px] lg:grid-cols-12">
                {/* Kolom Kiri: Main Stage 1 Foto Penuh dengan ParallaxHero + Teks WordReveal Pojok Bawah-Kiri */}
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-obsidian sm:aspect-[16/10] lg:col-span-7 lg:aspect-auto lg:h-full">
                  <ParallaxHero className="h-full w-full">
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.div
                        key={activeSlide.mainTile.key}
                        initial={{ opacity: 0, scale: 0.985 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.99 }}
                        transition={HERO_CROSSFADE_TRANSITION}
                        className="h-full w-full"
                      >
                        <img
                          src={activeSlide.mainTile.imageUrl}
                          alt={activeSlide.mainTile.title}
                          className="h-full w-full object-cover object-center"
                        />
                      </motion.div>
                    </AnimatePresence>
                  </ParallaxHero>

                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-tr from-obsidian/95 via-obsidian/65 to-transparent"
                  />

                  <div className="absolute inset-x-0 bottom-0 z-20 flex w-full max-w-xl min-w-0 flex-col items-start gap-4 p-6 sm:p-10 lg:p-12">
                    <p className="font-sans text-xs font-medium uppercase tracking-[0.14em] text-white/75">
                      {heroEyebrow}
                    </p>

                    <WordReveal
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
                        className="flex max-w-full flex-nowrap items-center gap-2 overflow-x-auto pb-0.5 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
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
                              className={`min-h-[36px] shrink-0 whitespace-nowrap rounded-sm border px-3 py-1.5 font-sans text-xs font-semibold tracking-[0.06em] transition-colors duration-[180ms] ${
                                isActive
                                  ? 'border-crimson bg-crimson text-white'
                                  : 'border-white/20 bg-obsidian/70 text-white/80 hover:border-white/50 hover:text-white'
                              }`}
                            >
                              {slide.label}
                            </button>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                </div>

                {/* Kolom Kanan: Mosaic 2x2 Produk Koleksi Aktif (100% Berbeda dari Main Stage) */}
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
                      <AnimatePresence mode="wait" initial={false}>
                        <motion.div
                          key={`${activeSlide.id}-${tile.key}`}
                          initial={{ opacity: 0, scale: 0.985 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.99 }}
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
                              className="h-full w-full object-cover object-center transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
                            />
                          </Link>
                        </motion.div>
                      </AnimatePresence>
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
              <h2
                id="home-category-heading"
                className="font-display text-2xl font-bold tracking-[-0.025em] text-ink sm:text-3xl"
              >
                {t('home.categoryHeading')}
              </h2>
              <Link
                to="/katalog"
                onMouseUp={(event) => event.currentTarget.blur()}
                className="inline-flex min-h-touch items-center gap-1 font-sans text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted transition-colors duration-[180ms] hover:text-crimson"
              >
                {t('home.viewAll')}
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
                      className="group relative block aspect-square w-full overflow-hidden rounded-sm bg-obsidian focus:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                    >
                      {category.coverImageUrl ? (
                        <img
                          src={category.coverImageUrl}
                          alt={category.name}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover object-center transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
                        />
                      ) : (
                        <div className="h-full w-full bg-obsidian-elevated" />
                      )}

                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-obsidian/80 via-obsidian/20 to-transparent"
                      />

                      <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6">
                        <h3 className="font-display text-lg font-bold uppercase tracking-[0.06em] text-white">
                          {category.name}
                        </h3>
                        <p className="mt-1 font-sans text-xs text-white/80 tabular-nums">
                          {formatModelCount(category.activeModelCount)}
                        </p>
                      </div>
                    </Link>
                  </StaggerItem>
                ))}
              </StaggerGrid>
            ) : null}
          </section>
        );

      case 'collection_chapters':
        return (
          <section
            key="collection_chapters"
            aria-label={t('home.collectionHeading')}
            className={`space-y-12 pb-12 sm:space-y-16 lg:pb-16 ${
              needsTopPaddingFromHero ? 'pt-12 lg:pt-16' : ''
            }`}
          >
            {majorChapters.map((chapter, idx) => {
              const collectionHref = `/katalog?koleksi=${encodeURIComponent(chapter.collection.slug)}`;

              if (idx === 0) {
                return (
                  <div
                    key={chapter.collection.id}
                    className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8"
                  >
                    <HorizontalLookbook
                      ariaLabel={chapter.collection.name}
                      prevLabel={t('home.prevSlide')}
                      nextLabel={t('home.nextSlide')}
                      header={
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span aria-hidden="true" className="h-[2px] w-5 bg-crimson" />
                            <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                              {t('home.chapters.eyebrow')}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                            <h2 className="font-display text-2xl font-bold uppercase tracking-tight text-ink sm:text-3xl">
                              {chapter.collection.name}
                            </h2>
                            <Link
                              to={collectionHref}
                              className="inline-flex items-center gap-1.5 font-sans text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted transition-colors duration-[180ms] hover:text-crimson"
                            >
                              <span>{t('home.chapters.exploreSeries')}</span>
                              <ArrowRight size={13} strokeWidth={1.75} aria-hidden="true" />
                            </Link>
                          </div>
                          <p className="font-sans text-xs text-ink-muted tabular-nums">
                            {formatCollectionSubtitle(chapter)}
                          </p>
                        </div>
                      }
                    >
                      {chapter.tiles.slice(0, 12).map((tile) => (
                        <div
                          key={tile.key}
                          className="w-[74vw] shrink-0 snap-start sm:w-[260px] lg:w-[280px]"
                        >
                          <HomeGridTileCard tile={tile} />
                        </div>
                      ))}
                    </HorizontalLookbook>
                  </div>
                );
              }

              const featureTile = chapter.tiles[0];
              const gridTiles = chapter.tiles.slice(1, 5);
              const reverseLayout = idx % 2 === 1;

              return (
                <ScrollReveal key={chapter.collection.id}>
                  <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                    <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-2">
                      <Link
                        to={collectionHref}
                        className={`group relative block h-full min-h-[380px] overflow-hidden rounded-sm bg-obsidian focus:outline-none focus-visible:ring-2 focus-visible:ring-ink lg:min-h-0 ${
                          reverseLayout ? 'lg:order-2' : 'lg:order-1'
                        }`}
                      >
                        <img
                          src={featureTile.imageUrl}
                          alt={chapter.collection.name}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover object-center transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
                        />
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-obsidian/90 via-obsidian/35 to-transparent"
                        />
                        <div className="absolute inset-x-0 bottom-0 flex flex-col items-start gap-1.5 p-6 sm:p-8">
                          <h2 className="font-display text-2xl font-bold uppercase tracking-tight text-white lg:text-3xl">
                            {chapter.collection.name}
                          </h2>
                          <p className="font-sans text-xs text-white/80 tabular-nums">
                            {formatCollectionSubtitle(chapter)}
                          </p>
                          <span className="mt-2 inline-flex items-center gap-1.5 font-sans text-xs font-semibold uppercase tracking-[0.08em] text-white">
                            <span>{t('home.chapters.exploreSeries')}</span>
                            <ArrowRight
                              size={14}
                              strokeWidth={1.75}
                              aria-hidden="true"
                              className="transition-transform duration-[180ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-[3px]"
                            />
                          </span>
                        </div>
                      </Link>

                      <div
                        className={`grid grid-cols-2 gap-4 ${reverseLayout ? 'lg:order-1' : 'lg:order-2'}`}
                      >
                        {gridTiles.map((tile) => (
                          <HomeGridTileCard key={tile.key} tile={tile} />
                        ))}
                      </div>
                    </div>
                  </div>
                </ScrollReveal>
              );
            })}
          </section>
        );

      case 'capsule_drops':
        return (
          <ScrollReveal key="capsule_drops">
            <section
              aria-labelledby="home-capsule-heading"
              className={`mx-auto max-w-7xl px-4 pb-12 sm:px-6 lg:px-8 ${
                needsTopPaddingFromHero ? 'pt-12 lg:pt-16' : ''
              }`}
            >
              <h2
                id="home-capsule-heading"
                className="mb-5 font-display text-xl font-bold tracking-[-0.02em] text-ink sm:text-2xl"
              >
                {capsuleTitle}
              </h2>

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
                              className="h-full w-full object-cover object-center transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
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
                              className="transition-transform duration-[180ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-[3px]"
                            />
                          </EditorialButton>
                        </div>
                      </div>
                    </div>
                  );
                })()
              ) : (
                <div className={getCapsuleGridClass(capsuleDrops.length)}>
                  {capsuleDrops.map((drop) => {
                    const leadTile = drop.tiles[0];
                    const collectionHref = `/katalog?koleksi=${encodeURIComponent(drop.collection.slug)}`;
                    return (
                      <Link
                        key={drop.collection.id}
                        to={collectionHref}
                        className="group relative aspect-[4/3] w-full overflow-hidden rounded-sm bg-obsidian focus:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                      >
                        <img
                          src={leadTile.imageUrl}
                          alt={drop.collection.name}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover object-center transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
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
                              className="transition-transform duration-[180ms] group-hover:translate-x-[3px]"
                            />
                          </span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </section>
          </ScrollReveal>
        );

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
                <WordReveal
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
                    className="transition-transform duration-[180ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-[3px]"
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
            aria-label="Studio Workflow"
            className={`mx-auto max-w-7xl px-4 pb-14 sm:px-6 lg:px-8 ${
              needsTopPaddingFromHero ? 'pt-12 lg:pt-16' : ''
            }`}
          >
            <StaggerGrid className="grid grid-cols-1 gap-8 border-t border-line pt-10 md:grid-cols-3 md:gap-0 md:divide-x md:divide-line">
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
          </section>
        );
    }
  }

  return (
    <div className="w-full">{enabledSections.map((section) => renderSection(section.id))}</div>
  );
}
