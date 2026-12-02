import { useQuery } from '@tanstack/react-query';
import { COLLECTION_STATUS, MODEL_COLOR_MODE, type PublicGarmentModelDto } from '@yng/shared';
import { motion } from 'framer-motion';
import { ArrowRight, ArrowUpRight, Layers, PenTool, Truck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ProductColorSwatches } from '../components/catalog/ProductColorSwatches';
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
import { REVEAL_TRANSITION } from '../utils/motion';

function getCategoryGridClass(count: number): string {
  if (count === 1) {
    return 'mx-auto grid max-w-sm grid-cols-1 gap-5 sm:gap-6';
  }
  if (count === 2) {
    return 'mx-auto grid max-w-3xl grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-6';
  }
  if (count === 3) {
    return 'grid grid-cols-1 gap-5 sm:grid-cols-3 sm:gap-6';
  }
  return 'grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-6 lg:grid-cols-4';
}

function HomeProductCard({ model }: { model: PublicGarmentModelDto }) {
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
        <div className="aspect-[4/5] w-full overflow-hidden rounded-sm border border-line bg-stone">
          {previewImageUrl ? (
            <img
              src={previewImageUrl}
              alt={activeVariant ? `${model.name} — ${activeVariant.name}` : model.name}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-contain object-center p-4 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.035]"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center px-4 text-center text-xs font-medium text-ink-muted">
              {model.name}
            </div>
          )}
        </div>

        <h3 className="mt-3 line-clamp-1 font-sans text-sm font-semibold text-ink transition-colors duration-[180ms] group-hover:text-crimson sm:text-[15px]">
          {model.name}
        </h3>
        <p className="mt-1 tabular-price text-xs font-semibold text-ink-muted sm:text-sm">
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
  const [spotlightIndex, setSpotlightIndex] = useState(0);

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

  const configQuery = useQuery({
    queryKey: catalogQueryKeys.config,
    queryFn: getCatalogConfig,
    retry: false,
  });

  const models = useMemo(() => modelsQuery.data ?? [], [modelsQuery.data]);
  const dpPercent = configQuery.data?.dpPercent ?? 70;

  const categories = useMemo(() => {
    const raw = [...(categoriesQuery.data ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
    return raw.map((category) => ({
      ...category,
      coverImageUrl:
        models.find((m) => m.categoryId === category.id && Boolean(m.imageUrl))?.imageUrl ??
        models.find((m) => m.categoryId === category.id)?.imageUrl ??
        null,
    }));
  }, [categoriesQuery.data, models]);

  // Maksimal 3 model sorotan pada Hero Lookbook Showcase agar visual editorial tetap fokus
  const heroSpotlights = useMemo(() => {
    if (models.length === 0) return [];
    const picked: PublicGarmentModelDto[] = [];
    const usedIds = new Set<number>();

    for (const category of categories) {
      if (picked.length >= 3) break;
      const match =
        models.find(
          (m) => m.categoryId === category.id && Boolean(m.imageUrl) && !usedIds.has(m.id)
        ) ?? models.find((m) => m.categoryId === category.id && !usedIds.has(m.id));
      if (match) {
        picked.push(match);
        usedIds.add(match.id);
      }
    }

    for (const model of models) {
      if (picked.length >= 3) break;
      if (model.imageUrl && !usedIds.has(model.id)) {
        picked.push(model);
        usedIds.add(model.id);
      }
    }

    for (const model of models) {
      if (picked.length >= 3) break;
      if (!usedIds.has(model.id)) {
        picked.push(model);
        usedIds.add(model.id);
      }
    }

    return picked;
  }, [categories, models]);

  const activeSpotlightIdx = heroSpotlights.length > 0 ? spotlightIndex % heroSpotlights.length : 0;
  const primarySpotlight = heroSpotlights[activeSpotlightIdx] ?? null;
  const companionSpotlights = useMemo(
    () => heroSpotlights.filter((_, idx) => idx !== activeSpotlightIdx).slice(0, 2),
    [activeSpotlightIdx, heroSpotlights]
  );

  // Maksimal 4 chapter koleksi aktif yang memiliki model
  const collectionChapters = useMemo(() => {
    const rawCollections = [...(collectionsQuery.data ?? [])].sort(
      (a, b) => a.sortOrder - b.sortOrder
    );

    const activeFirst = rawCollections.filter((col) => col.status === COLLECTION_STATUS.ACTIVE);
    const nonArchivedFallback = rawCollections.filter(
      (col) => col.status !== COLLECTION_STATUS.ARCHIVED && col.status !== COLLECTION_STATUS.ACTIVE
    );
    const orderedCandidates = [...activeFirst, ...nonArchivedFallback];

    return orderedCandidates
      .map((collection) => {
        const matched = models
          .filter((m) => m.collection?.slug === collection.slug)
          .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
        const withImages = matched.filter((m) => Boolean(m.imageUrl));
        const bannerModels = (withImages.length > 0 ? withImages : matched).slice(0, 2);
        const gridModels = matched.slice(0, 4);
        return {
          collection,
          totalCount: matched.length,
          bannerModels,
          gridModels,
        };
      })
      .filter((chapter) => chapter.totalCount > 0)
      .slice(0, 4);
  }, [collectionsQuery.data, models]);

  const totalModelCount = models.length;

  return (
    <div className="w-full">
      {/* 1. Architectural Split Hero (Deep Obsidian + Lookbook Showcase Maks 3 Sorotan) */}
      <section
        aria-label={t('home.hero.headline')}
        className="w-full border-b border-white/10 bg-obsidian text-white"
      >
        <div className="mx-auto grid min-h-[540px] max-w-7xl grid-cols-1 items-center gap-10 px-4 py-10 sm:px-6 sm:py-12 lg:min-h-[600px] lg:grid-cols-12 lg:gap-12 lg:px-8 lg:py-14">
          {/* Kolom Kiri (~50%): Tipografi Tegas + Metrik Studio + Dual CTA */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={REVEAL_TRANSITION}
            className="space-y-5 lg:col-span-6"
          >
            <div className="flex items-center gap-2.5">
              <span aria-hidden="true" className="h-[2px] w-6 bg-crimson" />
              <p className="font-sans text-xs font-semibold uppercase tracking-[0.1em] text-neutral-300">
                {t('home.hero.studioEyebrow')}
              </p>
            </div>

            <h1 className="text-balance font-display text-4xl font-extrabold leading-[1.03] tracking-[-0.035em] text-white sm:text-5xl lg:text-[52px]">
              {t('home.hero.headline')}
            </h1>

            <p className="max-w-xl text-sm leading-relaxed text-neutral-300 sm:text-base">
              {t('home.hero.subtitle')}
            </p>

            <p className="font-mono text-xs tracking-[0.02em] text-neutral-300 tabular-nums sm:text-[13px]">
              {t('home.hero.metrics', {
                count: totalModelCount > 0 ? totalModelCount : 79,
                dp: dpPercent,
              })}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <EditorialButton
                to="/custom-lab"
                variant="crimson"
                size="md"
                className="group px-7 py-3.5"
              >
                <span>{t('home.hero.ctaPrimary')}</span>
                <ArrowRight
                  size={16}
                  strokeWidth={1.75}
                  aria-hidden="true"
                  className="transition-transform duration-[180ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-[3px]"
                />
              </EditorialButton>

              <EditorialButton
                to="/katalog"
                variant="outlineInverse"
                size="md"
                className="border-white/55 px-7 py-3.5 hover:border-white"
              >
                {t('home.hero.ctaSecondary')}
              </EditorialButton>
            </div>
          </motion.div>

          {/* Kolom Kanan (~50%): Editorial Lookbook Showcase (1 Utama + 2 Pendamping) */}
          <div className="lg:col-span-6">
            {modelsQuery.isLoading ? (
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-12">
                <Skeleton className="aspect-[4/5] w-full bg-obsidian-elevated sm:col-span-8" />
                <div className="grid grid-cols-2 gap-3.5 sm:col-span-4 sm:grid-cols-1">
                  <Skeleton className="aspect-[4/5] w-full bg-obsidian-elevated" />
                  <Skeleton className="aspect-[4/5] w-full bg-obsidian-elevated" />
                </div>
              </div>
            ) : primarySpotlight ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-sans text-[11px] font-semibold uppercase tracking-[0.1em] text-neutral-400">
                    {t('home.hero.spotlightTag')}
                  </span>

                  {heroSpotlights.length > 1 ? (
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-neutral-300 tabular-nums">
                        {String(activeSpotlightIdx + 1).padStart(2, '0')} /{' '}
                        {String(heroSpotlights.length).padStart(2, '0')}
                      </span>
                      <div
                        className="flex items-center gap-1"
                        role="tablist"
                        aria-label={t('home.hero.spotlightTag')}
                      >
                        {heroSpotlights.map((item, idx) => {
                          const isSelected = idx === activeSpotlightIdx;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              role="tab"
                              aria-selected={isSelected}
                              aria-label={t('home.heroGoToSlide', { index: idx + 1 })}
                              onClick={() => setSpotlightIndex(idx)}
                              className={`h-1.5 rounded-sm transition-all duration-200 ${
                                isSelected
                                  ? 'w-6 bg-crimson'
                                  : 'w-2.5 bg-white/25 hover:bg-white/55'
                              }`}
                            />
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-12">
                  {/* Sorotan Utama */}
                  <Link
                    to={`/custom-lab?model=${encodeURIComponent(primarySpotlight.slug)}`}
                    className="group flex flex-col overflow-hidden rounded-sm border border-white/15 bg-obsidian-elevated sm:col-span-8"
                  >
                    <div className="aspect-[4/5] w-full overflow-hidden bg-stone">
                      {primarySpotlight.imageUrl ? (
                        <img
                          src={primarySpotlight.imageUrl}
                          alt={primarySpotlight.name}
                          className="h-full w-full object-contain object-center p-5 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.035]"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center px-4 text-center text-xs font-medium text-ink-muted">
                          {primarySpotlight.name}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-3 border-t border-white/10 px-4 py-3">
                      <div className="min-w-0">
                        <p className="truncate font-sans text-sm font-semibold text-white transition-colors group-hover:text-neutral-200">
                          {primarySpotlight.name}
                        </p>
                        <p className="mt-0.5 font-mono text-xs text-neutral-300 tabular-nums">
                          {formatRupiah(primarySpotlight.basePrice)}
                        </p>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-neutral-300 transition-colors group-hover:text-white">
                        {t('home.hero.spotlightCta')}
                        <ArrowUpRight
                          size={14}
                          strokeWidth={1.75}
                          aria-hidden="true"
                          className="transition-transform duration-[180ms] group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                        />
                      </span>
                    </div>
                  </Link>

                  {/* Maksimal 2 Kartu Pendamping */}
                  {companionSpotlights.length > 0 ? (
                    <div className="grid grid-cols-2 gap-3.5 sm:col-span-4 sm:grid-cols-1">
                      {companionSpotlights.map((model) => (
                        <Link
                          key={model.id}
                          to={`/custom-lab?model=${encodeURIComponent(model.slug)}`}
                          className="group flex flex-col overflow-hidden rounded-sm border border-white/15 bg-obsidian-elevated"
                        >
                          <div className="aspect-[4/3] w-full flex-1 overflow-hidden bg-stone sm:aspect-[4/4]">
                            {model.imageUrl ? (
                              <img
                                src={model.imageUrl}
                                alt={model.name}
                                className="h-full w-full object-contain object-center p-3 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.035]"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center px-3 text-center text-[11px] font-medium text-ink-muted">
                                {model.name}
                              </div>
                            )}
                          </div>
                          <div className="border-t border-white/10 px-3 py-2">
                            <p className="truncate font-sans text-xs font-medium text-white">
                              {model.name}
                            </p>
                            <p className="mt-0.5 font-mono text-[11px] text-neutral-300 tabular-nums">
                              {formatRupiah(model.basePrice)}
                            </p>
                          </div>
                        </Link>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {/* 2. Kategori Utama (3-Kolom Simetris) */}
      <section
        aria-labelledby="home-category-heading"
        className="mx-auto max-w-7xl px-4 pt-12 pb-8 sm:px-6 sm:pt-14 lg:px-8"
      >
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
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
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-3 sm:gap-6">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div key={idx} className="space-y-3">
                <Skeleton className="aspect-[4/5] w-full bg-stone" />
                <Skeleton className="h-4 w-28" />
              </div>
            ))}
          </div>
        ) : categories.length > 0 ? (
          <div className={getCategoryGridClass(categories.length)}>
            {categories.map((category) => (
              <Link
                key={category.id}
                to={`/katalog?kategori=${encodeURIComponent(category.slug)}`}
                className="group flex flex-col focus:outline-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ink"
              >
                <div className="aspect-[4/5] w-full overflow-hidden rounded-sm border border-line bg-stone">
                  {category.coverImageUrl ? (
                    <img
                      src={category.coverImageUrl}
                      alt={category.name}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-contain object-center p-5 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.035]"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center px-4 text-center">
                      <span className="font-display text-sm font-semibold text-ink-muted">
                        {category.name}
                      </span>
                    </div>
                  )}
                </div>
                <div className="mt-3 flex items-baseline justify-between gap-2">
                  <span className="font-display text-base font-bold tracking-[-0.015em] text-ink transition-colors duration-[180ms] group-hover:text-crimson">
                    {category.name}
                  </span>
                  <span className="font-mono text-xs text-ink-muted tabular-nums">
                    {t('home.categoryModelsCount', { count: category.activeModelCount })}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        ) : null}
      </section>

      {/* 3. Alternating Editorial Collection Chapters (Maksimal 4 Koleksi Aktif) */}
      {collectionChapters.length > 0 ? (
        <section
          aria-label={t('home.collectionHeading')}
          className="space-y-12 py-6 sm:space-y-16 sm:py-8"
        >
          {collectionChapters.map(({ collection, totalCount, bannerModels, gridModels }, idx) => {
            const isDarkChapter = idx % 2 === 0;
            const chapterNumber = String(idx + 1).padStart(2, '0');
            const collectionHref = `/katalog?koleksi=${encodeURIComponent(collection.slug)}`;

            return (
              <div key={collection.id} className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                {/* Split Editorial Banner 50/50 */}
                <div
                  className={`grid grid-cols-1 overflow-hidden rounded-sm border lg:grid-cols-2 ${
                    isDarkChapter
                      ? 'border-white/10 bg-obsidian text-white'
                      : 'border-line bg-stone text-ink'
                  }`}
                >
                  {/* Sisi Teks Editorial */}
                  <div
                    className={`flex flex-col justify-between gap-8 p-7 sm:p-10 lg:p-12 ${
                      !isDarkChapter ? 'lg:order-2' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-xs font-semibold text-crimson tabular-nums">
                        {chapterNumber}
                      </span>
                      <span aria-hidden="true" className="h-px w-5 bg-crimson" />
                      <span
                        className={`font-sans text-[11px] font-semibold uppercase tracking-[0.1em] ${
                          isDarkChapter ? 'text-neutral-300' : 'text-ink-muted'
                        }`}
                      >
                        {t('home.chapters.eyebrow')}
                      </span>
                    </div>

                    <div className="space-y-3">
                      <h2 className="font-display text-3xl font-extrabold leading-[1.04] tracking-[-0.03em] sm:text-4xl">
                        {collection.name}
                      </h2>
                      <p
                        className={`max-w-md text-sm leading-relaxed ${
                          isDarkChapter ? 'text-neutral-300' : 'text-ink-muted'
                        }`}
                      >
                        {collection.description?.trim() || t('home.chapters.defaultDesc')}
                      </p>
                      <p
                        className={`font-mono text-xs tabular-nums ${
                          isDarkChapter ? 'text-neutral-400' : 'text-ink-muted'
                        }`}
                      >
                        {t('home.chapters.modelCount', { count: totalCount })}
                      </p>
                    </div>

                    <div>
                      <EditorialButton
                        to={collectionHref}
                        variant={isDarkChapter ? 'crimson' : 'primary'}
                        size="md"
                        className="group"
                      >
                        <span>{t('home.chapters.viewCollection')}</span>
                        <ArrowRight
                          size={15}
                          strokeWidth={1.75}
                          aria-hidden="true"
                          className="transition-transform duration-[180ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-[3px]"
                        />
                      </EditorialButton>
                    </div>
                  </div>

                  {/* Sisi Visual (2 Foto Produk Terkurasi Berdampingan di Warm Stone) */}
                  <div
                    className={`grid gap-3 p-4 sm:p-5 ${
                      bannerModels.length > 1 ? 'grid-cols-2' : 'grid-cols-1'
                    } ${isDarkChapter ? 'bg-obsidian-elevated' : 'bg-parchment'} ${
                      !isDarkChapter ? 'lg:order-1' : ''
                    }`}
                  >
                    {bannerModels.map((model) => (
                      <Link
                        key={model.id}
                        to={`/custom-lab?model=${encodeURIComponent(model.slug)}`}
                        className={`group flex flex-col overflow-hidden rounded-sm border bg-stone ${
                          isDarkChapter ? 'border-white/10' : 'border-line'
                        }`}
                      >
                        <div className="aspect-[4/5] w-full overflow-hidden">
                          {model.imageUrl ? (
                            <img
                              src={model.imageUrl}
                              alt={model.name}
                              loading="lazy"
                              decoding="async"
                              className="h-full w-full object-contain object-center p-4 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.035]"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center px-3 text-center text-xs font-medium text-ink-muted">
                              {model.name}
                            </div>
                          )}
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>

                {/* Grid Statis 4 Produk per Chapter Koleksi */}
                <div className="mt-5 grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-4">
                  {gridModels.map((model) => (
                    <HomeProductCard key={model.id} model={model} />
                  ))}
                </div>
              </div>
            );
          })}
        </section>
      ) : null}

      {/* 4. Full-Width Studio Callout Band */}
      <section
        aria-labelledby="home-callout-title"
        className="mx-auto max-w-7xl px-4 pt-6 pb-12 sm:px-6 lg:px-8"
      >
        <div className="flex flex-col gap-6 rounded-sm border border-white/10 bg-obsidian px-6 py-10 text-white sm:px-10 sm:py-12 md:flex-row md:items-center md:justify-between">
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <span aria-hidden="true" className="h-[2px] w-6 bg-crimson" />
              <p className="font-sans text-xs font-semibold uppercase tracking-[0.1em] text-neutral-300">
                {t('home.callout.eyebrow')}
              </p>
            </div>
            <h2
              id="home-callout-title"
              className="font-display text-2xl font-extrabold leading-[1.06] tracking-[-0.03em] text-white sm:text-3xl"
            >
              {t('home.callout.title', { count: totalModelCount > 0 ? totalModelCount : 79 })}
            </h2>
            <p className="max-w-xl text-sm leading-relaxed text-neutral-300">
              {t('home.callout.subtitle')}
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

      {/* 5. Proses Studio Strip (Menyatu Halus di Atas #F3F0EA Warm Parchment) */}
      <section
        aria-label="Studio Workflow"
        className="mx-auto max-w-7xl px-4 pb-14 sm:px-6 lg:px-8"
      >
        <div className="grid grid-cols-1 gap-8 border-t border-line pt-10 md:grid-cols-3 md:gap-0 md:divide-x md:divide-line">
          <div className="flex items-start gap-3.5 md:pr-8">
            <Layers
              size={20}
              strokeWidth={1.5}
              aria-hidden="true"
              className="mt-0.5 shrink-0 text-ink"
            />
            <div>
              <p className="font-mono text-xs font-semibold text-crimson tabular-nums">01</p>
              <h3 className="mt-1 font-display text-base font-bold tracking-[-0.02em] text-ink">
                {t('home.step1Title')}
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-ink-muted">{t('home.step1Body')}</p>
            </div>
          </div>

          <div className="flex items-start gap-3.5 md:px-8">
            <PenTool
              size={20}
              strokeWidth={1.5}
              aria-hidden="true"
              className="mt-0.5 shrink-0 text-ink"
            />
            <div>
              <p className="font-mono text-xs font-semibold text-crimson tabular-nums">02</p>
              <h3 className="mt-1 font-display text-base font-bold tracking-[-0.02em] text-ink">
                {t('home.step2Title')}
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-ink-muted">{t('home.step2Body')}</p>
            </div>
          </div>

          <div className="flex items-start gap-3.5 md:pl-8">
            <Truck
              size={20}
              strokeWidth={1.5}
              aria-hidden="true"
              className="mt-0.5 shrink-0 text-ink"
            />
            <div>
              <p className="font-mono text-xs font-semibold text-crimson tabular-nums">03</p>
              <h3 className="mt-1 font-display text-base font-bold tracking-[-0.02em] text-ink">
                {t('home.step3Title')}
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-ink-muted">{t('home.step3Body')}</p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
