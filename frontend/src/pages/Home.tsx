import { useQuery } from '@tanstack/react-query';
import { MODEL_COLOR_MODE, type PublicGarmentModelDto } from '@yng/shared';
import useEmblaCarousel from 'embla-carousel-react';
import { motion } from 'framer-motion';
import { ArrowRight, ChevronLeft, ChevronRight, Layers, PenTool, Truck } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ProductColorSwatches } from '../components/catalog/ProductColorSwatches';
import { EditorialCarousel } from '../components/home/EditorialCarousel';
import { EditorialButton } from '../components/ui/EditorialButton';
import { Skeleton } from '../components/ui/Skeleton';
import { WishlistHeartButton } from '../components/ui/WishlistHeartButton';
import { useLanguage } from '../context/LanguageContext';
import {
  catalogQueryKeys,
  getCatalogCategories,
  getCatalogFabrics,
  getCatalogModels,
} from '../services/catalogService';
import { formatRupiah } from '../utils/formatRupiah';
import { REVEAL_TRANSITION } from '../utils/motion';

const HERO_AUTOPLAY_MS = 5000;

function getCategoryGridClass(count: number): string {
  if (count === 1) {
    return 'mx-auto grid max-w-sm grid-cols-1 gap-4 sm:gap-6';
  }
  if (count === 2) {
    return 'mx-auto grid max-w-3xl grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-2';
  }
  if (count === 3) {
    return 'mx-auto grid max-w-5xl grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3';
  }
  return 'mx-auto grid max-w-6xl grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-4';
}

function HomeCollectionCard({ model }: { model: PublicGarmentModelDto }) {
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const activeVariants = useMemo(
    () =>
      model.colorMode === MODEL_COLOR_MODE.VARIANTS
        ? model.colorVariants.filter((variant) => variant.isActive)
        : [],
    [model.colorMode, model.colorVariants]
  );

  const activeVariant = activeVariants.find((variant) => variant.id === selectedVariantId) ?? null;
  const previewImageUrl = activeVariant?.imageUrl ?? model.imageUrl;
  const targetHref = `/custom-lab?model=${encodeURIComponent(model.slug)}${
    activeVariant ? `&color=${encodeURIComponent(activeVariant.name)}` : ''
  }`;

  return (
    <article className="group relative flex flex-col">
      <WishlistHeartButton
        modelSlug={model.slug}
        modelName={model.name}
        modelHint={model}
        variant="overlay"
        size="sm"
        className="absolute right-2.5 top-2.5 z-10"
      />

      <Link
        to={targetHref}
        className="flex flex-col focus:outline-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ink"
      >
        <div className="aspect-[3/4] w-full overflow-hidden rounded-sm border border-line bg-stone">
          {previewImageUrl ? (
            <img
              src={previewImageUrl}
              alt={activeVariant ? `${model.name} — ${activeVariant.name}` : model.name}
              className="h-full w-full object-cover object-center transition-transform duration-[450ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.035]"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center px-4 text-center text-xs font-medium text-ink-muted">
              {model.name}
            </div>
          )}
        </div>

        <h3 className="mt-3 line-clamp-1 font-display text-sm font-semibold text-ink transition-colors duration-[180ms] group-hover:text-crimson sm:text-[15px]">
          {model.name}
        </h3>
        <p className="mt-1 tabular-price text-xs font-medium text-ink-muted sm:text-sm">
          {formatRupiah(model.basePrice)}
        </p>
      </Link>

      <ProductColorSwatches
        modelName={model.name}
        variants={activeVariants}
        selectedVariantId={activeVariant?.id ?? null}
        onSelectVariant={(variant) => setSelectedVariantId(variant.id)}
      />
    </article>
  );
}

export default function Home() {
  const { t } = useLanguage();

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

  const fabricsQuery = useQuery({
    queryKey: catalogQueryKeys.fabrics,
    queryFn: getCatalogFabrics,
    retry: false,
  });

  const models = useMemo(() => modelsQuery.data ?? [], [modelsQuery.data]);
  const categories = useMemo(() => {
    const raw = categoriesQuery.data ?? [];
    return raw.map((category) => ({
      ...category,
      coverImageUrl:
        models.find((m) => m.categoryId === category.id && Boolean(m.imageUrl))?.imageUrl ??
        models.find((m) => m.categoryId === category.id)?.imageUrl ??
        null,
    }));
  }, [categoriesQuery.data, models]);
  const fabrics = useMemo(() => fabricsQuery.data ?? [], [fabricsQuery.data]);

  const heroSlides = useMemo(() => {
    const withImages = models.filter((model) => Boolean(model.imageUrl));
    if (withImages.length > 0) return withImages;
    if (models[0]) return [models[0]];
    return [];
  }, [models]);

  const [heroEmblaRef, heroEmblaApi] = useEmblaCarousel({
    loop: heroSlides.length > 1,
    align: 'start',
  });
  const [heroIndex, setHeroIndex] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);

  const syncHeroSlide = useCallback(() => {
    if (!heroEmblaApi) return;
    setHeroIndex(heroEmblaApi.selectedScrollSnap());
  }, [heroEmblaApi]);

  useEffect(() => {
    if (!heroEmblaApi) return;
    syncHeroSlide();
    heroEmblaApi.on('select', syncHeroSlide);
    heroEmblaApi.on('reInit', syncHeroSlide);
    return () => {
      heroEmblaApi.off('select', syncHeroSlide);
      heroEmblaApi.off('reInit', syncHeroSlide);
    };
  }, [heroEmblaApi, syncHeroSlide]);

  useEffect(() => {
    if (!heroEmblaApi || heroSlides.length <= 1 || heroPaused) return;
    const timer = window.setInterval(() => {
      heroEmblaApi.scrollNext();
    }, HERO_AUTOPLAY_MS);
    return () => window.clearInterval(timer);
  }, [heroEmblaApi, heroPaused, heroSlides.length]);

  const primaryHeroModel = heroSlides[0] ?? models[0] ?? null;
  const lookbookLeftModel =
    models.find((model) => Boolean(model.imageUrl) && model.id !== primaryHeroModel?.id) ??
    primaryHeroModel;
  const lookbookRightModel =
    models.find(
      (model) =>
        Boolean(model.imageUrl) &&
        model.id !== primaryHeroModel?.id &&
        model.id !== lookbookLeftModel?.id
    ) ?? null;
  const lookbookRightImage =
    lookbookRightModel?.imageUrl ??
    fabrics.find((fabric) => Boolean(fabric.imageUrl))?.imageUrl ??
    fabrics.find((fabric) => Boolean(fabric.macroImageUrl))?.macroImageUrl ??
    primaryHeroModel?.imageUrl ??
    null;

  const renderCategoryCard = (category: (typeof categories)[number]) => (
    <Link
      to={`/katalog?kategori=${encodeURIComponent(category.slug)}`}
      className="group flex flex-col focus:outline-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ink"
    >
      <div className="aspect-[3/4] w-full overflow-hidden rounded-sm border border-line bg-stone">
        {category.coverImageUrl ? (
          <img
            src={category.coverImageUrl}
            alt={category.name}
            className="h-full w-full object-cover object-center transition-transform duration-[450ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.035]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center px-4 text-center">
            <span className="font-display text-xs uppercase tracking-[0.2em] text-ink-muted">
              {category.name}
            </span>
          </div>
        )}
      </div>
      <div className="mt-3 flex items-baseline justify-between gap-2">
        <span className="font-display text-xs font-semibold uppercase tracking-[0.16em] text-ink transition-colors duration-[180ms] group-hover:text-crimson sm:text-sm">
          {category.name}
        </span>
        <span className="font-mono text-[11px] tracking-[0.08em] text-ink-muted tabular-nums">
          {t('home.categoryModelsCount', { count: category.activeModelCount })}
        </span>
      </div>
    </Link>
  );

  return (
    <div className="w-full">
      {/* 1. Hero Deep Obsidian Atelier Carousel */}
      <section
        aria-label={t('home.heroTitle')}
        onMouseEnter={() => setHeroPaused(true)}
        onMouseLeave={() => setHeroPaused(false)}
        onFocusCapture={() => setHeroPaused(true)}
        onBlurCapture={() => setHeroPaused(false)}
        className="relative flex min-h-[68vh] w-full items-end overflow-hidden bg-obsidian text-white md:min-h-[78vh]"
      >
        {heroSlides.length > 0 ? (
          <div ref={heroEmblaRef} className="absolute inset-0 overflow-hidden">
            <div className="flex h-full">
              {heroSlides.map((slide) => (
                <div key={slide.id} className="relative h-full min-w-0 flex-[0_0_100%]">
                  {slide.imageUrl ? (
                    <img
                      src={slide.imageUrl}
                      alt={slide.name}
                      className="h-full w-full object-cover object-center opacity-70"
                    />
                  ) : (
                    <div
                      aria-hidden="true"
                      className="h-full w-full border-l border-white/5 bg-obsidian"
                    >
                      <div className="ml-auto hidden h-full w-1/2 border-l border-white/10 bg-obsidian-elevated lg:block" />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div aria-hidden="true" className="absolute inset-0 bg-obsidian">
            <div className="ml-auto hidden h-full w-1/2 border-l border-white/10 bg-obsidian-elevated lg:block" />
          </div>
        )}

        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-obsidian/55" />

        {heroSlides.length > 1 ? (
          <>
            <button
              type="button"
              onClick={() => heroEmblaApi?.scrollPrev()}
              aria-label={t('home.prevSlide')}
              className="absolute left-4 top-1/2 z-20 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-sm border border-white/20 bg-obsidian/75 text-white backdrop-blur-xs transition-colors duration-[180ms] hover:border-white/50 hover:bg-obsidian focus:outline-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white md:inline-flex"
            >
              <ChevronLeft size={18} strokeWidth={1.5} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => heroEmblaApi?.scrollNext()}
              aria-label={t('home.nextSlide')}
              className="absolute right-4 top-1/2 z-20 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-sm border border-white/20 bg-obsidian/75 text-white backdrop-blur-xs transition-colors duration-[180ms] hover:border-white/50 hover:bg-obsidian focus:outline-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white md:inline-flex"
            >
              <ChevronRight size={18} strokeWidth={1.5} aria-hidden="true" />
            </button>
          </>
        ) : null}

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={REVEAL_TRANSITION}
          className="relative z-10 mx-auto w-full max-w-[1400px] px-4 py-12 sm:px-6 sm:py-16 lg:px-8 xl:px-12"
        >
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="h-[2px] w-7 bg-crimson" />
            <p className="font-mono text-[11px] uppercase tracking-[0.26em] text-neutral-300">
              {t('home.heroEyebrow')}
            </p>
          </div>
          <h1 className="mt-3 max-w-2xl font-display text-4xl font-semibold uppercase leading-[1.03] tracking-[-0.02em] text-[#F5F3EF] sm:text-5xl lg:text-6xl xl:text-[66px]">
            {t('home.heroTitle')}
          </h1>

          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
            <EditorialButton to="/custom-lab" variant="crimson" className="w-full sm:w-auto">
              <span>{t('home.heroCtaLab')}</span>
              <ArrowRight
                size={15}
                strokeWidth={1.75}
                aria-hidden="true"
                className="transition-transform duration-[180ms] group-hover:translate-x-1"
              />
            </EditorialButton>
            <EditorialButton to="/katalog" variant="outlineInverse" className="w-full sm:w-auto">
              {t('home.heroCtaCatalog')}
            </EditorialButton>
          </div>

          {heroSlides.length > 1 ? (
            <div className="mt-6 flex items-center gap-2">
              {heroSlides.map((slide, idx) => {
                const isActive = idx === heroIndex;
                return (
                  <button
                    key={slide.id}
                    type="button"
                    onClick={() => heroEmblaApi?.scrollTo(idx)}
                    aria-label={t('home.heroGoToSlide', { index: idx + 1 })}
                    aria-current={isActive ? 'true' : undefined}
                    className="inline-flex min-h-[28px] items-center py-2 focus:outline-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white"
                  >
                    <span
                      className={`block h-[2px] transition-all duration-300 ${
                        isActive ? 'w-8 bg-crimson' : 'w-4 bg-white/30 hover:bg-white/60'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          ) : null}
        </motion.div>
      </section>

      {/* 2. KATEGORI (Kanvas Warm Parchment + Bingkai Warm Stone) */}
      {categoriesQuery.isLoading || categories.length > 0 ? (
        <section
          aria-labelledby="home-category-heading"
          className="mx-auto w-full max-w-[1400px] px-4 py-14 sm:px-6 sm:py-20 lg:px-8 xl:px-12"
        >
          <div className="mb-8 text-center sm:mb-10">
            <h2
              id="home-category-heading"
              className="font-display text-lg font-semibold uppercase tracking-[0.28em] text-ink sm:text-xl"
            >
              {t('home.categoryHeading')}
            </h2>
            <div aria-hidden="true" className="mx-auto mt-3 h-[2px] w-10 bg-crimson" />
          </div>

          {categoriesQuery.isLoading ? (
            <div className="mx-auto grid max-w-5xl grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-3">
              <Skeleton className="aspect-[3/4] w-full rounded-sm" />
              <Skeleton className="aspect-[3/4] w-full rounded-sm" />
              <Skeleton className="hidden aspect-[3/4] w-full rounded-sm lg:block" />
            </div>
          ) : categories.length <= 4 ? (
            <div className={getCategoryGridClass(categories.length)}>
              {categories.map((category) => (
                <div key={category.id} className="min-w-0">
                  {renderCategoryCard(category)}
                </div>
              ))}
            </div>
          ) : (
            <EditorialCarousel
              ariaLabel={t('home.categoryHeading')}
              prevLabel={t('home.prevSlide')}
              nextLabel={t('home.nextSlide')}
            >
              {categories.map((category) => (
                <div
                  key={category.id}
                  className="min-w-0 shrink-0 basis-[74%] pl-4 sm:basis-[44%] md:basis-[31%] lg:basis-[24%]"
                >
                  {renderCategoryCard(category)}
                </div>
              ))}
            </EditorialCarousel>
          )}
        </section>
      ) : null}

      {/* 3. Editorial Lookbook Split Grid (2 Kolom) */}
      <section
        aria-label="Studio Lookbook"
        className="mx-auto w-full max-w-[1400px] px-4 pb-14 sm:px-6 sm:pb-20 lg:px-8 xl:px-12"
      >
        <div className="grid grid-cols-1 gap-4 sm:gap-6 md:grid-cols-2">
          <Link
            to="/custom-lab"
            className="group relative flex aspect-[4/5] w-full items-end overflow-hidden rounded-sm border border-white/10 bg-obsidian focus:outline-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ink md:aspect-[5/6]"
          >
            {lookbookLeftModel?.imageUrl ? (
              <img
                src={lookbookLeftModel.imageUrl}
                alt={t('home.lookbookLeftTitle')}
                className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-[450ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.035]"
              />
            ) : null}
            <div aria-hidden="true" className="absolute inset-0 bg-obsidian/50" />
            <div className="relative z-10 p-6 text-white sm:p-8">
              <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-neutral-300">
                {t('home.lookbookLeftEyebrow')}
              </p>
              <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight text-[#F5F3EF] sm:text-3xl">
                {t('home.lookbookLeftTitle')}
              </h2>
              <span className="mt-4 inline-flex items-center gap-2 font-display text-xs font-semibold uppercase tracking-[0.16em] text-white underline-offset-4 group-hover:underline">
                <span>{t('home.lookbookLeftCta')}</span>
                <ArrowRight
                  size={14}
                  strokeWidth={1.5}
                  aria-hidden="true"
                  className="transition-transform duration-[180ms] group-hover:translate-x-1"
                />
              </span>
            </div>
          </Link>

          <Link
            to="/katalog"
            className="group relative flex aspect-[4/5] w-full items-end overflow-hidden rounded-sm border border-white/10 bg-obsidian-elevated focus:outline-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ink md:aspect-[5/6]"
          >
            {lookbookRightImage ? (
              <img
                src={lookbookRightImage}
                alt={t('home.lookbookRightTitle')}
                className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-[450ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.035]"
              />
            ) : null}
            <div aria-hidden="true" className="absolute inset-0 bg-obsidian/50" />
            <div className="relative z-10 p-6 text-white sm:p-8">
              <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-neutral-300">
                {t('home.lookbookRightEyebrow')}
              </p>
              <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight text-[#F5F3EF] sm:text-3xl">
                {t('home.lookbookRightTitle')}
              </h2>
              <span className="mt-4 inline-flex items-center gap-2 font-display text-xs font-semibold uppercase tracking-[0.16em] text-white underline-offset-4 group-hover:underline">
                <span>{t('home.lookbookRightCta')}</span>
                <ArrowRight
                  size={14}
                  strokeWidth={1.5}
                  aria-hidden="true"
                  className="transition-transform duration-[180ms] group-hover:translate-x-1"
                />
              </span>
            </div>
          </Link>
        </div>
      </section>

      {/* 4. Carousel KOLEKSI PILIHAN */}
      {modelsQuery.isLoading || models.length > 0 ? (
        <section
          aria-labelledby="home-collection-heading"
          className="mx-auto w-full max-w-[1400px] px-4 pb-16 sm:px-6 sm:pb-24 lg:px-8 xl:px-12"
        >
          <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2
                id="home-collection-heading"
                className="font-display text-base font-semibold uppercase tracking-[0.22em] text-ink sm:text-lg"
              >
                {t('home.collectionHeading')}
              </h2>
              <div aria-hidden="true" className="mt-2 h-[2px] w-8 bg-crimson" />
            </div>
            <Link
              to="/katalog"
              className="inline-flex min-h-touch items-center font-display text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted transition-colors duration-[180ms] hover:text-crimson focus:outline-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ink"
            >
              {t('home.viewAll')}
            </Link>
          </div>

          {modelsQuery.isLoading ? (
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              <Skeleton className="aspect-[3/4] w-full rounded-sm" />
              <Skeleton className="aspect-[3/4] w-full rounded-sm" />
              <Skeleton className="hidden aspect-[3/4] w-full rounded-sm md:block" />
              <Skeleton className="hidden aspect-[3/4] w-full rounded-sm md:block" />
            </div>
          ) : (
            <EditorialCarousel
              ariaLabel={t('home.collectionHeading')}
              prevLabel={t('home.prevSlide')}
              nextLabel={t('home.nextSlide')}
            >
              {models.map((model) => (
                <div
                  key={model.id}
                  className="min-w-0 shrink-0 basis-[66%] pl-4 sm:basis-[44%] md:basis-[31%] lg:basis-[24%]"
                >
                  <HomeCollectionCard model={model} />
                </div>
              ))}
            </EditorialCarousel>
          )}
        </section>
      ) : null}

      {/* 5. Proses Studio (3 Langkah, Permukaan Terang Tajam di Atas Parchment) */}
      <section aria-label="Studio Workflow" className="w-full border-t border-line bg-surface">
        <div className="mx-auto grid max-w-[1400px] grid-cols-1 gap-8 px-4 py-12 sm:px-6 md:grid-cols-3 md:gap-10 md:py-14 lg:px-8 xl:px-12">
          <div className="flex items-start gap-3.5">
            <Layers
              size={20}
              strokeWidth={1.5}
              aria-hidden="true"
              className="mt-0.5 shrink-0 text-ink"
            />
            <div>
              <p className="font-mono text-[11px] font-semibold text-crimson tabular-nums">01</p>
              <h3 className="mt-0.5 font-display text-xs font-semibold uppercase tracking-[0.14em] text-ink">
                {t('home.step1Title')}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">{t('home.step1Body')}</p>
            </div>
          </div>

          <div className="flex items-start gap-3.5">
            <PenTool
              size={20}
              strokeWidth={1.5}
              aria-hidden="true"
              className="mt-0.5 shrink-0 text-ink"
            />
            <div>
              <p className="font-mono text-[11px] font-semibold text-crimson tabular-nums">02</p>
              <h3 className="mt-0.5 font-display text-xs font-semibold uppercase tracking-[0.14em] text-ink">
                {t('home.step2Title')}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">{t('home.step2Body')}</p>
            </div>
          </div>

          <div className="flex items-start gap-3.5">
            <Truck
              size={20}
              strokeWidth={1.5}
              aria-hidden="true"
              className="mt-0.5 shrink-0 text-ink"
            />
            <div>
              <p className="font-mono text-[11px] font-semibold text-crimson tabular-nums">03</p>
              <h3 className="mt-0.5 font-display text-xs font-semibold uppercase tracking-[0.14em] text-ink">
                {t('home.step3Title')}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">{t('home.step3Body')}</p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
