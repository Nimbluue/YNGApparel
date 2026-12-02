import { useQuery } from '@tanstack/react-query';
import {
  COLLECTION_STATUS,
  MODEL_COLOR_MODE,
  type PublicCatalogCollectionDto,
  type PublicGarmentModelDto,
} from '@yng/shared';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Layers, PenTool, Truck } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { EditorialButton } from '../components/ui/EditorialButton';
import { Skeleton } from '../components/ui/Skeleton';
import { WishlistHeartButton } from '../components/ui/WishlistHeartButton';
import { useLanguage } from '../context/LanguageContext';
import {
  catalogQueryKeys,
  getCatalogCategories,
  getCatalogCollections,
  getCatalogModels,
} from '../services/catalogService';
import { formatRupiah } from '../utils/formatRupiah';
import { STUDIO_EASE } from '../utils/motion';

const HERO_AUTOPLAY_MS = 6000;
const HERO_CROSSFADE_TRANSITION = {
  duration: 0.45,
  ease: STUDIO_EASE,
} as const;

interface CollectionVisualTile {
  key: string;
  model: PublicGarmentModelDto;
  imageUrl: string;
  title: string;
  href: string;
}

interface CollectionVisualBundle {
  collection: PublicCatalogCollectionDto;
  modelCount: number;
  isVariantExpanded: boolean;
  tiles: CollectionVisualTile[];
}

function formatShortCollectionLabel(name: string): string {
  const shortened = name.replace(/\s+(collection|series)$/i, '').trim();
  return shortened || name;
}

/**
 * Membangun daftar ubin visual unik per koleksi berdasarkan `imageUrl`.
 * Jika model dalam koleksi < 5, mengekspansi varian warna aktif berfoto unik
 * agar seri minimalis seperti Basic Series tetap tampil kaya tanpa duplikasi foto.
 */
function buildCollectionTiles(
  collection: PublicCatalogCollectionDto,
  models: PublicGarmentModelDto[]
): CollectionVisualBundle {
  const matchedModels = models
    .filter((model) => model.collection?.slug === collection.slug)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);

  const seenImageUrls = new Set<string>();
  const tiles: CollectionVisualTile[] = [];

  for (const model of matchedModels) {
    if (!model.imageUrl || seenImageUrls.has(model.imageUrl)) continue;
    seenImageUrls.add(model.imageUrl);
    tiles.push({
      key: `model-${model.id}`,
      model,
      imageUrl: model.imageUrl,
      title: model.name,
      href: `/custom-lab?model=${encodeURIComponent(model.slug)}`,
    });
  }

  let expandedFromVariants = false;
  if (matchedModels.length < 5) {
    for (const model of matchedModels) {
      if (model.colorMode !== MODEL_COLOR_MODE.VARIANTS && model.colorVariants.length === 0) {
        continue;
      }
      const activeVariants = [...model.colorVariants]
        .filter((variant) => variant.isActive && Boolean(variant.imageUrl))
        .sort((a, b) => a.sortOrder - b.sortOrder);

      for (const variant of activeVariants) {
        if (!variant.imageUrl || seenImageUrls.has(variant.imageUrl)) continue;
        seenImageUrls.add(variant.imageUrl);
        expandedFromVariants = true;
        tiles.push({
          key: `variant-${model.id}-${variant.id}`,
          model,
          imageUrl: variant.imageUrl,
          title: `${model.name} — ${variant.name}`,
          href: `/custom-lab?model=${encodeURIComponent(model.slug)}&color=${encodeURIComponent(variant.name)}`,
        });
      }
    }
  }

  return {
    collection,
    modelCount: matchedModels.length,
    isVariantExpanded: expandedFromVariants && matchedModels.length < 5,
    tiles,
  };
}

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

function HomeGridTileCard({ tile }: { tile: CollectionVisualTile }) {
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
            className="h-full w-full object-cover object-center transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]"
          />
        </div>

        <h3 className="mt-2.5 truncate font-sans text-sm font-medium text-ink transition-colors duration-[180ms] group-hover:text-crimson">
          {tile.title}
        </h3>
        <p className="mt-0.5 font-mono text-xs text-ink-muted tabular-nums">
          {formatRupiah(tile.model.basePrice)}
        </p>
      </Link>
    </article>
  );
}

export default function Home() {
  const { t } = useLanguage();
  const [heroSlideIndex, setHeroSlideIndex] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);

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

  const models = useMemo(() => modelsQuery.data ?? [], [modelsQuery.data]);

  const categories = useMemo(() => {
    const raw = [...(categoriesQuery.data ?? [])]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .slice(0, 3);
    return raw.map((category) => ({
      ...category,
      coverImageUrl:
        models.find((m) => m.categoryId === category.id && Boolean(m.imageUrl))?.imageUrl ?? null,
    }));
  }, [categoriesQuery.data, models]);

  const collectionBundles = useMemo(() => {
    const rawCollections = [...(collectionsQuery.data ?? [])].sort(
      (a, b) => a.sortOrder - b.sortOrder
    );
    return rawCollections
      .filter((col) => col.status === COLLECTION_STATUS.ACTIVE)
      .map((collection) => buildCollectionTiles(collection, models));
  }, [collectionsQuery.data, models]);

  // Maksimal 3 koleksi aktif teratas dengan minimal 5 visual unik (1 Main Stage + 4 Mosaic)
  const heroSlides = useMemo(() => {
    const qualified = [...collectionBundles]
      .filter((bundle) => bundle.tiles.length >= 5)
      .sort(
        (a, b) => b.tiles.length - a.tiles.length || a.collection.sortOrder - b.collection.sortOrder
      )
      .slice(0, 3);

    if (qualified.length > 0) {
      return qualified.map((bundle) => ({
        id: bundle.collection.id,
        label: formatShortCollectionLabel(bundle.collection.name),
        mainTile: bundle.tiles[0],
        mosaicTiles: bundle.tiles.slice(1, 5),
      }));
    }

    // Fallback bila belum ada koleksi dengan >= 5 foto agar Hero tetap tampil penuh tanpa duplikasi
    const fallbackSeen = new Set<string>();
    const fallbackTiles: CollectionVisualTile[] = [];
    for (const model of models) {
      if (fallbackTiles.length >= 5) break;
      if (!model.imageUrl || fallbackSeen.has(model.imageUrl)) continue;
      fallbackSeen.add(model.imageUrl);
      fallbackTiles.push({
        key: `hero-fallback-${model.id}`,
        model,
        imageUrl: model.imageUrl,
        title: model.name,
        href: `/custom-lab?model=${encodeURIComponent(model.slug)}`,
      });
    }
    if (fallbackTiles.length === 0) return [];
    return [
      {
        id: 'studio-showcase',
        label: t('home.hero.eyebrowShort'),
        mainTile: fallbackTiles[0],
        mosaicTiles: fallbackTiles.slice(1, 5),
      },
    ];
  }, [collectionBundles, models, t]);

  useEffect(() => {
    if (heroPaused || heroSlides.length <= 1) return;
    const timer = window.setInterval(() => {
      setHeroSlideIndex((prev) => (prev + 1) % heroSlides.length);
    }, HERO_AUTOPLAY_MS);
    return () => window.clearInterval(timer);
  }, [heroPaused, heroSlides.length]);

  const activeSlideIdx = heroSlides.length > 0 ? heroSlideIndex % heroSlides.length : 0;
  const activeSlide = heroSlides[activeSlideIdx] ?? null;

  const majorChapters = useMemo(
    () => collectionBundles.filter((bundle) => bundle.tiles.length >= 5).slice(0, 4),
    [collectionBundles]
  );

  const capsuleDrops = useMemo(
    () => collectionBundles.filter((bundle) => bundle.tiles.length >= 1 && bundle.tiles.length < 5),
    [collectionBundles]
  );

  function formatModelCount(count: number): string {
    return t(count === 1 ? 'home.count.modelSingular' : 'home.count.modelPlural', { count });
  }

  function formatCollectionSubtitle(bundle: CollectionVisualBundle): string {
    if (bundle.isVariantExpanded) {
      const colorCount = bundle.tiles.length;
      return t(colorCount === 1 ? 'home.count.colorSingular' : 'home.count.colorPlural', {
        count: colorCount,
      });
    }
    return formatModelCount(bundle.modelCount);
  }

  const totalModelCount = models.length;

  return (
    <div className="w-full">
      {/* 1. Hero Full-Bleed Dinamis + Mosaic 2x2 Koleksi dengan Gradien Pemudar */}
      <section
        aria-label={t('home.hero.displayHeadline')}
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
                <Skeleton key={idx} className="h-full w-full rounded-none bg-obsidian-elevated" />
              ))}
            </div>
          </div>
        ) : activeSlide ? (
          <div className="grid w-full grid-cols-1 items-stretch lg:h-[min(78vh,680px)] lg:min-h-[540px] lg:grid-cols-12">
            {/* Kolom Kiri: Main Stage 1 Foto Penuh + Gradien & Teks Pojok Bawah-Kiri */}
            <div className="relative aspect-[4/3] w-full overflow-hidden bg-obsidian sm:aspect-[16/10] lg:col-span-7 lg:aspect-auto lg:h-full">
              <AnimatePresence mode="sync" initial={false}>
                <motion.div
                  key={activeSlide.mainTile.key}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={HERO_CROSSFADE_TRANSITION}
                  className="absolute inset-0 h-full w-full"
                >
                  <img
                    src={activeSlide.mainTile.imageUrl}
                    alt={activeSlide.mainTile.title}
                    className="h-full w-full object-cover object-center"
                  />
                </motion.div>
              </AnimatePresence>

              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-tr from-obsidian/90 via-obsidian/45 to-transparent"
              />

              <div className="absolute inset-x-0 bottom-0 z-20 flex max-w-xl flex-col items-start gap-4 p-6 sm:p-10 lg:p-12">
                <p className="font-sans text-xs font-medium uppercase tracking-[0.14em] text-white/75">
                  {t('home.hero.eyebrowShort')}
                </p>

                <h1 className="font-display text-4xl font-extrabold leading-[0.98] tracking-[-0.035em] text-white lg:text-5xl xl:text-6xl">
                  {t('home.hero.displayHeadline')}
                </h1>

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
                    className="flex flex-wrap items-center gap-2 pt-1"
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
                          className={`rounded-sm border px-3 py-1 font-sans text-xs font-semibold tracking-[0.06em] transition-colors duration-[180ms] ${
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
              {/* Gradien pemudar vertikal halus di sisi kiri sambungan agar menyatu dengan Main Stage */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 z-10 hidden w-24 bg-gradient-to-r from-obsidian/75 via-obsidian/25 to-transparent lg:block"
              />

              {activeSlide.mosaicTiles.map((tile) => (
                <div
                  key={tile.key}
                  className="relative h-full w-full overflow-hidden bg-obsidian-elevated"
                >
                  <AnimatePresence mode="sync" initial={false}>
                    <motion.div
                      key={`${activeSlide.id}-${tile.key}`}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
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
                          className="h-full w-full object-cover object-center transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]"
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

      {/* 2. Strip 3 Kategori Full-Bleed */}
      <section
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
          <div className={getCategoryGridClass(categories.length)}>
            {categories.map((category) => (
              <Link
                key={category.id}
                to={`/katalog?kategori=${encodeURIComponent(category.slug)}`}
                className="group relative aspect-square w-full overflow-hidden rounded-sm bg-obsidian focus:outline-none focus-visible:ring-2 focus-visible:ring-ink"
              >
                {category.coverImageUrl ? (
                  <img
                    src={category.coverImageUrl}
                    alt={category.name}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover object-center transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]"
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
                  <p className="mt-1 font-mono text-xs text-white/80 tabular-nums">
                    {formatModelCount(category.activeModelCount)}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        ) : null}
      </section>

      {/* 3. Seksi Koleksi Adaptif 50/50 Asimetris (>= 5 Visual Unik, Nol Duplikasi) */}
      {majorChapters.length > 0 ? (
        <section
          aria-label={t('home.collectionHeading')}
          className="space-y-12 pb-12 sm:space-y-16 lg:pb-16"
        >
          {majorChapters.map((chapter, idx) => {
            const featureTile = chapter.tiles[0];
            const gridTiles = chapter.tiles.slice(1, 5);
            const reverseLayout = idx % 2 === 1;
            const collectionHref = `/katalog?koleksi=${encodeURIComponent(chapter.collection.slug)}`;

            return (
              <div key={chapter.collection.id} className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-2">
                  {/* Feature Tile Besar 50% */}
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
                      className="h-full w-full object-cover object-center transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.035]"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-obsidian/90 via-obsidian/35 to-transparent"
                    />
                    <div className="absolute inset-x-0 bottom-0 flex flex-col items-start gap-1.5 p-6 sm:p-8">
                      <h2 className="font-display text-2xl font-bold uppercase tracking-tight text-white lg:text-3xl">
                        {chapter.collection.name}
                      </h2>
                      <p className="font-mono text-xs text-white/80 tabular-nums">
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

                  {/* Grid 2x2 Produk 50% (100% Berbeda dari Feature Tile) */}
                  <div
                    className={`grid grid-cols-2 gap-4 ${reverseLayout ? 'lg:order-1' : 'lg:order-2'}`}
                  >
                    {gridTiles.map((tile) => (
                      <HomeGridTileCard key={tile.key} tile={tile} />
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </section>
      ) : null}

      {/* 4. Capsule & Limited Drops (Koleksi dengan 1-4 Visual — Anti Ruang Kosong) */}
      {capsuleDrops.length > 0 ? (
        <section
          aria-labelledby="home-capsule-heading"
          className="mx-auto max-w-7xl px-4 pb-12 sm:px-6 lg:px-8"
        >
          <h2
            id="home-capsule-heading"
            className="mb-5 font-display text-xl font-bold tracking-[-0.02em] text-ink sm:text-2xl"
          >
            {t('home.capsule.heading')}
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
                          className="h-full w-full object-cover object-center transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]"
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
                      <p className="font-mono text-xs text-neutral-300 tabular-nums">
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
                      className="h-full w-full object-cover object-center transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-obsidian/90 via-obsidian/30 to-transparent"
                    />
                    <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6">
                      <h3 className="font-display text-xl font-bold uppercase tracking-tight text-white">
                        {drop.collection.name}
                      </h3>
                      <p className="mt-1 font-mono text-xs text-white/80 tabular-nums">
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
      ) : null}

      {/* 5. Full-Width Studio Callout Band */}
      <section
        aria-labelledby="home-callout-title"
        className="mx-auto max-w-7xl px-4 pb-12 sm:px-6 lg:px-8"
      >
        <div className="flex flex-col gap-6 rounded-sm border border-white/10 bg-obsidian px-6 py-9 text-white sm:px-10 sm:py-11 md:flex-row md:items-center md:justify-between">
          <div className="space-y-2.5">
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

      {/* 6. Proses Studio Strip (01-03 Menyatu di Atas #F3F0EA Warm Parchment) */}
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
