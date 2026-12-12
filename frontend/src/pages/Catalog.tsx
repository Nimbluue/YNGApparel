import { useQuery } from '@tanstack/react-query';
import {
  COLLECTION_STATUS,
  MODEL_COLOR_MODE,
  type PublicCatalogCategoryDto,
  type PublicGarmentModelDto,
} from '@yng/shared';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUpRight,
  ChevronDown,
  RotateCcw,
  Ruler,
  Search,
  SlidersHorizontal,
  Star,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useSearchParams } from 'react-router-dom';
import { ProductColorSwatches } from '../components/catalog/ProductColorSwatches';
import { StaggerItem, WordReveal } from '../components/motion/MotionPrimitives';
import { EmptyState } from '../components/ui/EmptyState';
import { EditorialButton } from '../components/ui/EditorialButton';
import { ErrorState } from '../components/ui/ErrorState';
import { SizeChartModal } from '../components/ui/SizeChartModal';
import { CardSkeleton } from '../components/ui/Skeleton';
import { EditorialBackBar } from '../components/ui/EditorialBackBar';
import { WishlistHeartButton } from '../components/ui/WishlistHeartButton';
import { useLanguage } from '../context/LanguageContext';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { useEscapeKey } from '../hooks/useEscapeKey';
import {
  catalogQueryKeys,
  getCatalogCategories,
  getCatalogCollections,
  getCatalogFabrics,
  getCatalogModels,
  getCatalogPricelist,
} from '../services/catalogService';
import { extractApiError } from '../utils/apiError';
import { formatRupiah } from '../utils/formatRupiah';
import { ACCORDION_TRANSITION, DRAWER_TRANSITION, PANEL_TRANSITION } from '../utils/motion';

const CATALOG_PAGE_SIZE = 16;

type PricePreset = 'all' | 'under_100k' | '100k_to_200k' | 'over_200k';
type CatalogSortKey = 'featured' | 'price_asc' | 'price_desc' | 'name_asc';

function parseSlugListParam(raw: string): string[] {
  if (!raw.trim()) return [];
  const unique = new Set<string>();
  for (const part of raw.split(',')) {
    const normalized = part.trim().toLowerCase();
    if (normalized) {
      unique.add(normalized);
    }
  }
  return [...unique];
}

const FILTER_COLLAPSE_LIMIT = 6;

function computeAllowedCollectionSlugs(
  categorySlugs: readonly string[],
  categories: readonly PublicCatalogCategoryDto[],
  models: readonly PublicGarmentModelDto[]
): Set<string> | null {
  if (categorySlugs.length === 0) {
    return null;
  }

  const allowed = new Set<string>();
  for (const catSlug of categorySlugs) {
    const category = categories.find((cat) => cat.slug === catSlug);
    if (category && category.collectionSlugs.length > 0) {
      for (const colSlug of category.collectionSlugs) {
        allowed.add(colSlug);
      }
      continue;
    }

    for (const model of models) {
      if (model.category?.slug === catSlug && model.collection) {
        allowed.add(model.collection.slug);
      }
    }
  }

  return allowed;
}

/**
 * Kartu item katalog dengan pratinjau foto otomatis saat hover/klik swatch warna.
 */
function CatalogModelCard({
  model,
  onOpenSizeGuide,
  showSizeGuide,
}: {
  model: PublicGarmentModelDto;
  onOpenSizeGuide?: (model: PublicGarmentModelDto) => void;
  showSizeGuide?: boolean;
}) {
  const { t } = useLanguage();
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
    <article className="group relative flex flex-col rounded-sm border border-line/80 bg-surface p-2.5 transition-[transform,border-color,box-shadow] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:border-black/30 hover:shadow-[0_18px_40px_rgba(17,17,17,0.08)]">
      <WishlistHeartButton
        modelSlug={model.slug}
        modelName={model.name}
        modelHint={model}
        variant="overlay"
        size="sm"
        className="absolute right-4 top-4 z-10"
      />

      <Link to={targetHref} className="flex flex-1 flex-col">
        <div className="relative aspect-square w-full overflow-hidden rounded-sm border border-line bg-stone">
          {previewImageUrl ? (
            <img
              src={previewImageUrl}
              alt={activeVariant ? `${model.name} — ${activeVariant.name}` : model.name}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover object-center transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.08]"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-1 px-4 text-center">
              <span className="font-display text-sm font-semibold text-ink">{model.name}</span>
              <span className="text-[11px] text-ink-muted">{t('catalog.comingSoon')}</span>
            </div>
          )}

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 hidden translate-y-full items-center justify-between bg-obsidian/90 px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.1em] text-white opacity-0 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-y-0 group-hover:opacity-100 sm:flex"
          >
            <span>{t('home.hero.spotlightCta')}</span>
            <ArrowUpRight size={13} strokeWidth={1.75} />
          </div>
        </div>

        <div className="mt-3 space-y-1">
          {model.collection ? (
            <div className="flex items-center justify-between gap-2 text-[10px] font-medium uppercase tracking-[0.08em] text-ink-muted">
              <span className="truncate">{model.collection.name}</span>
              {model.collection.status === COLLECTION_STATUS.SOLD_OUT ? (
                <span className="shrink-0 font-sans font-semibold text-ink">
                  {t('catalog.soldOut')}
                </span>
              ) : null}
            </div>
          ) : null}
          <div className="flex items-start justify-between gap-2">
            <h2 className="line-clamp-2 font-display text-sm font-semibold text-ink transition-colors duration-[180ms] group-hover:text-crimson sm:text-base">
              {model.name}
            </h2>
            <span className="shrink-0 pt-0.5 font-sans text-[11px] font-medium text-ink-muted tabular-nums">
              {model.fabricIds.length === 1
                ? t('catalog.fabricSingle', { count: 1 })
                : t('catalog.fabricsCount', { count: model.fabricIds.length })}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <p className="tabular-price text-xs font-semibold text-ink sm:text-sm">
              {t('catalog.startingFrom', { price: formatRupiah(model.basePrice) })}
            </p>
            {model.reviewCount > 0 ? (
              <span
                className="inline-flex shrink-0 items-center gap-1 font-sans text-[11px] font-semibold text-ink tabular-nums"
                aria-label={`${model.averageRating.toFixed(1)} (${model.reviewCount})`}
              >
                <Star size={12} className="fill-amber-400 text-amber-500" aria-hidden="true" />
                <span>{model.averageRating.toFixed(1)}</span>
                <span className="text-ink-muted">({model.reviewCount})</span>
              </span>
            ) : null}
          </div>
        </div>
      </Link>

      <ProductColorSwatches
        modelName={model.name}
        variants={activeVariants}
        selectedVariantId={activeVariant?.id ?? null}
        onSelectVariant={(variant) => setSelectedVariantId(variant.id)}
      />

      {showSizeGuide && onOpenSizeGuide ? (
        <button
          type="button"
          onClick={() => onOpenSizeGuide(model)}
          className="mt-2 inline-flex min-h-[36px] items-center gap-1.5 self-start border-b border-black/25 pb-0.5 text-[11px] font-medium text-ink-muted transition-colors hover:border-crimson hover:text-crimson"
        >
          <Ruler size={12} strokeWidth={1.6} aria-hidden="true" />
          <span>{t('lab.sizeGuide')}</span>
        </button>
      ) : null}
    </article>
  );
}

/**
 * Halaman Katalog Koleksi (`/katalog` + `/catalog`) dengan filter kategori & koleksi dinamis,
 * drawer filter mobile (`360px`), urutkan, dan grid produk rasio 3:4 + WishlistHeartButton.
 */
export default function Catalog() {
  const { t } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();

  const modelsQuery = useQuery({
    queryKey: catalogQueryKeys.models,
    queryFn: getCatalogModels,
  });

  const categoriesQuery = useQuery({
    queryKey: catalogQueryKeys.categories,
    queryFn: getCatalogCategories,
  });

  const collectionsQuery = useQuery({
    queryKey: catalogQueryKeys.collections,
    queryFn: getCatalogCollections,
  });

  const fabricsQuery = useQuery({
    queryKey: catalogQueryKeys.fabrics,
    queryFn: getCatalogFabrics,
  });

  const pricelistQuery = useQuery({
    queryKey: catalogQueryKeys.pricelist,
    queryFn: getCatalogPricelist,
    staleTime: 5 * 60_000,
  });

  const [sizeGuideModel, setSizeGuideModel] = useState<PublicGarmentModelDto | null>(null);

  const rawCategoryParam = searchParams.get('kategori') ?? '';
  const rawCollectionParam = searchParams.get('koleksi') ?? searchParams.get('collection') ?? '';
  const selectedCategorySlugs = useMemo(
    () => parseSlugListParam(rawCategoryParam),
    [rawCategoryParam]
  );
  const selectedCollectionSlugs = useMemo(
    () => parseSlugListParam(rawCollectionParam),
    [rawCollectionParam]
  );

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedFabricIds, setSelectedFabricIds] = useState<number[]>([]);
  const [pricePreset, setPricePreset] = useState<PricePreset>('all');
  const [minPriceInput, setMinPriceInput] = useState('');
  const [maxPriceInput, setMaxPriceInput] = useState('');
  const [sortBy, setSortBy] = useState<CatalogSortKey>('featured');
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [openSections, setOpenSections] = useState({
    categories: true,
    collections: true,
    fabrics: false,
    price: false,
  });
  const [showAllCollections, setShowAllCollections] = useState(false);
  const [showAllFabrics, setShowAllFabrics] = useState(false);
  const [visibleCount, setVisibleCount] = useState(CATALOG_PAGE_SIZE);

  const filterCloseBtnRef = useRef<HTMLButtonElement>(null);

  useBodyScrollLock(mobileFilterOpen);
  useEscapeKey(mobileFilterOpen, () => setMobileFilterOpen(false));

  const models = useMemo(() => modelsQuery.data ?? [], [modelsQuery.data]);
  const categories = useMemo(() => categoriesQuery.data ?? [], [categoriesQuery.data]);
  const collections = useMemo(() => collectionsQuery.data ?? [], [collectionsQuery.data]);
  const fabrics = useMemo(() => fabricsQuery.data ?? [], [fabricsQuery.data]);

  const allowedCollectionSlugs = useMemo(
    () => computeAllowedCollectionSlugs(selectedCategorySlugs, categories, models),
    [categories, models, selectedCategorySlugs]
  );

  const visibleCollections = useMemo(() => {
    if (allowedCollectionSlugs === null) return collections;
    return collections.filter((col) => allowedCollectionSlugs.has(col.slug));
  }, [allowedCollectionSlugs, collections]);

  const collectionModelsCountMap = useMemo(() => {
    const counts = new Map<string, number>();
    if (selectedCategorySlugs.length === 0) {
      for (const col of collections) {
        counts.set(col.slug, col.activeModelCount);
      }
      return counts;
    }
    for (const model of models) {
      if (!model.category || !selectedCategorySlugs.includes(model.category.slug)) {
        continue;
      }
      if (model.collection) {
        counts.set(model.collection.slug, (counts.get(model.collection.slug) ?? 0) + 1);
      }
    }
    return counts;
  }, [collections, models, selectedCategorySlugs]);

  useEffect(() => {
    if (!categoriesQuery.isSuccess || !modelsQuery.isSuccess) return;
    if (selectedCategorySlugs.length === 0 || selectedCollectionSlugs.length === 0) return;

    const allowed = computeAllowedCollectionSlugs(selectedCategorySlugs, categories, models);
    if (!allowed) return;

    const validSlugs = selectedCollectionSlugs.filter((slug) => allowed.has(slug));
    if (validSlugs.length === selectedCollectionSlugs.length) return;

    setSearchParams(
      (prev) => {
        const updated = new URLSearchParams(prev);
        if (validSlugs.length > 0) {
          updated.set('koleksi', validSlugs.join(','));
        } else {
          updated.delete('koleksi');
        }
        return updated;
      },
      { replace: true }
    );
  }, [
    categories,
    categoriesQuery.isSuccess,
    models,
    modelsQuery.isSuccess,
    selectedCategorySlugs,
    selectedCollectionSlugs,
    setSearchParams,
  ]);

  const parsedMinPrice = minPriceInput.trim() ? Number.parseInt(minPriceInput, 10) : null;
  const parsedMaxPrice = maxPriceInput.trim() ? Number.parseInt(maxPriceInput, 10) : null;

  const hasActiveFilters =
    searchTerm.trim().length > 0 ||
    selectedCategorySlugs.length > 0 ||
    selectedCollectionSlugs.length > 0 ||
    selectedFabricIds.length > 0 ||
    pricePreset !== 'all' ||
    parsedMinPrice !== null ||
    parsedMaxPrice !== null;

  function toggleFilterSection(section: keyof typeof openSections) {
    setOpenSections((prev) => ({ ...prev, [section]: !prev[section] }));
  }

  function toggleSlugParam(paramKey: 'kategori' | 'koleksi', current: string[], slug: string) {
    const next = current.includes(slug)
      ? current.filter((item) => item !== slug)
      : [...current, slug];

    setSearchParams(
      (prev) => {
        const updated = new URLSearchParams(prev);
        if (next.length > 0) {
          updated.set(paramKey, next.join(','));
        } else {
          updated.delete(paramKey);
        }

        if (paramKey === 'kategori') {
          const allowedForNext = computeAllowedCollectionSlugs(next, categories, models);
          if (allowedForNext !== null) {
            const currentCols = parseSlugListParam(updated.get('koleksi') ?? '');
            const prunedCols = currentCols.filter((colSlug) => allowedForNext.has(colSlug));
            if (prunedCols.length > 0) {
              updated.set('koleksi', prunedCols.join(','));
            } else {
              updated.delete('koleksi');
            }
          }
        }

        return updated;
      },
      { replace: true }
    );
  }

  function toggleFabricId(fabricId: number) {
    setSelectedFabricIds((prev) =>
      prev.includes(fabricId) ? prev.filter((id) => id !== fabricId) : [...prev, fabricId]
    );
  }

  function selectPricePreset(nextPreset: PricePreset) {
    setPricePreset(nextPreset);
    setMinPriceInput('');
    setMaxPriceInput('');
  }

  function resetFilters() {
    setSearchTerm('');
    if (searchParams.has('kategori') || searchParams.has('koleksi')) {
      setSearchParams(
        (prev) => {
          const updated = new URLSearchParams(prev);
          updated.delete('kategori');
          updated.delete('koleksi');
          return updated;
        },
        { replace: true }
      );
    }
    setSelectedFabricIds([]);
    setPricePreset('all');
    setMinPriceInput('');
    setMaxPriceInput('');
    setSortBy('featured');
  }

  const filteredAndSortedModels = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();

    const filtered = models.filter((model) => {
      if (q) {
        const hay = `${model.name} ${model.slug} ${model.description ?? ''} ${
          model.category?.name ?? ''
        } ${model.collection?.name ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (
        selectedCategorySlugs.length > 0 &&
        (!model.category || !selectedCategorySlugs.includes(model.category.slug))
      ) {
        return false;
      }

      if (
        selectedCollectionSlugs.length > 0 &&
        (!model.collection || !selectedCollectionSlugs.includes(model.collection.slug))
      ) {
        return false;
      }

      if (
        selectedFabricIds.length > 0 &&
        !selectedFabricIds.some((fabricId) => model.fabricIds.includes(fabricId))
      ) {
        return false;
      }

      const price = Number(model.basePrice);
      if (parsedMinPrice !== null && Number.isFinite(parsedMinPrice) && price < parsedMinPrice) {
        return false;
      }
      if (parsedMaxPrice !== null && Number.isFinite(parsedMaxPrice) && price > parsedMaxPrice) {
        return false;
      }

      if (parsedMinPrice === null && parsedMaxPrice === null) {
        if (pricePreset === 'under_100k' && price >= 100_000) return false;
        if (pricePreset === '100k_to_200k' && (price < 100_000 || price > 200_000)) return false;
        if (pricePreset === 'over_200k' && price <= 200_000) return false;
      }

      return true;
    });

    const sorted = [...filtered];
    if (sortBy === 'price_asc') {
      sorted.sort((a, b) => a.basePrice - b.basePrice || a.sortOrder - b.sortOrder);
    } else if (sortBy === 'price_desc') {
      sorted.sort((a, b) => b.basePrice - a.basePrice || a.sortOrder - b.sortOrder);
    } else if (sortBy === 'name_asc') {
      sorted.sort((a, b) => a.name.localeCompare(b.name));
    } else {
      sorted.sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
    }

    return sorted;
  }, [
    models,
    parsedMaxPrice,
    parsedMinPrice,
    pricePreset,
    searchTerm,
    selectedCategorySlugs,
    selectedCollectionSlugs,
    selectedFabricIds,
    sortBy,
  ]);

  const activeFilterCount =
    selectedCategorySlugs.length +
    selectedCollectionSlugs.length +
    selectedFabricIds.length +
    (pricePreset !== 'all' || parsedMinPrice !== null || parsedMaxPrice !== null ? 1 : 0) +
    (searchTerm.trim() ? 1 : 0);

  // Reset batch tampilan kembali ke 16 model saat filter, pencarian, atau urutan berubah
  useEffect(() => {
    setVisibleCount(CATALOG_PAGE_SIZE);
  }, [
    searchTerm,
    rawCategoryParam,
    rawCollectionParam,
    selectedFabricIds,
    pricePreset,
    minPriceInput,
    maxPriceInput,
    sortBy,
  ]);

  const totalFilteredCount = filteredAndSortedModels.length;
  const displayedModels = useMemo(
    () => filteredAndSortedModels.slice(0, visibleCount),
    [filteredAndSortedModels, visibleCount]
  );
  const remainingCount = Math.max(0, totalFilteredCount - displayedModels.length);
  const nextBatchSize = Math.min(CATALOG_PAGE_SIZE, remainingCount);
  const progressPercent =
    totalFilteredCount > 0
      ? Math.min(100, Math.round((displayedModels.length / totalFilteredCount) * 100))
      : 0;

  function renderFilterControls(idPrefix: string) {
    const collectionsToRender =
      visibleCollections.length > FILTER_COLLAPSE_LIMIT && !showAllCollections
        ? visibleCollections.slice(0, FILTER_COLLAPSE_LIMIT)
        : visibleCollections;
    const fabricsToRender =
      fabrics.length > FILTER_COLLAPSE_LIMIT && !showAllFabrics
        ? fabrics.slice(0, FILTER_COLLAPSE_LIMIT)
        : fabrics;

    return (
      <div className="space-y-4">
        <div>
          <label htmlFor={`${idPrefix}-search`} className="sr-only">
            {t('catalog.searchPlaceholder')}
          </label>
          <div className="relative">
            <Search
              size={16}
              strokeWidth={1.5}
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
            />
            <input
              id={`${idPrefix}-search`}
              type="search"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder={t('catalog.searchPlaceholder')}
              className="input-sharp pl-9"
            />
          </div>
        </div>

        {/* Kategori Dinamis */}
        {categories.length > 0 ? (
          <div className="border-t border-line pt-3.5">
            <button
              type="button"
              onClick={() => toggleFilterSection('categories')}
              aria-expanded={openSections.categories}
              className="flex w-full items-center justify-between py-1 text-left font-display text-[11px] font-semibold uppercase tracking-[0.14em] text-ink transition-colors duration-[180ms] hover:text-crimson"
            >
              <span>{t('catalog.categoriesLabel')}</span>
              <ChevronDown
                size={14}
                strokeWidth={1.5}
                aria-hidden="true"
                className={`shrink-0 text-ink-muted transition-transform duration-200 ${
                  openSections.categories ? 'rotate-180' : ''
                }`}
              />
            </button>
            <AnimatePresence initial={false}>
              {openSections.categories ? (
                <motion.div
                  key="filter-categories"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={ACCORDION_TRANSITION}
                  className="overflow-hidden"
                >
                  <fieldset className="mt-2 space-y-0.5">
                    <legend className="sr-only">{t('catalog.categoriesLabel')}</legend>
                    {categories.map((category) => {
                      const checked = selectedCategorySlugs.includes(category.slug);
                      return (
                        <label
                          key={category.id}
                          className="flex min-h-[32px] cursor-pointer items-center justify-between gap-2 py-0.5 text-xs text-ink"
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                toggleSlugParam('kategori', selectedCategorySlugs, category.slug)
                              }
                              className="h-4 w-4 shrink-0 rounded-sm border-line-strong accent-crimson"
                            />
                            <span className={`truncate ${checked ? 'font-semibold text-ink' : ''}`}>
                              {category.name}
                            </span>
                          </span>
                          <span
                            className={`shrink-0 font-sans text-[10px] tabular-nums ${
                              checked ? 'font-semibold text-crimson' : 'text-ink-muted'
                            }`}
                          >
                            {category.activeModelCount}
                          </span>
                        </label>
                      );
                    })}
                  </fieldset>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
        ) : null}

        {/* Koleksi / Series Dinamis (Faceted Kontekstual) */}
        {visibleCollections.length > 0 ? (
          <div className="border-t border-line pt-3.5">
            <button
              type="button"
              onClick={() => toggleFilterSection('collections')}
              aria-expanded={openSections.collections}
              className="flex w-full items-center justify-between py-1 text-left font-display text-[11px] font-semibold uppercase tracking-[0.14em] text-ink transition-colors duration-[180ms] hover:text-crimson"
            >
              <span>{t('catalog.collectionsLabel')}</span>
              <ChevronDown
                size={14}
                strokeWidth={1.5}
                aria-hidden="true"
                className={`shrink-0 text-ink-muted transition-transform duration-200 ${
                  openSections.collections ? 'rotate-180' : ''
                }`}
              />
            </button>
            <AnimatePresence initial={false}>
              {openSections.collections ? (
                <motion.div
                  key="filter-collections"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={ACCORDION_TRANSITION}
                  className="overflow-hidden"
                >
                  <div className="mt-2 space-y-1.5">
                    <fieldset className="space-y-0.5">
                      <legend className="sr-only">{t('catalog.collectionsLabel')}</legend>
                      {collectionsToRender.map((collection) => {
                        const checked = selectedCollectionSlugs.includes(collection.slug);
                        const isSoldOut = collection.status === COLLECTION_STATUS.SOLD_OUT;
                        const count =
                          collectionModelsCountMap.get(collection.slug) ??
                          collection.activeModelCount;
                        return (
                          <label
                            key={collection.id}
                            className="flex min-h-[32px] cursor-pointer items-center justify-between gap-2 py-0.5 text-xs text-ink"
                          >
                            <span className="flex min-w-0 items-center gap-2.5">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  toggleSlugParam(
                                    'koleksi',
                                    selectedCollectionSlugs,
                                    collection.slug
                                  )
                                }
                                className="h-4 w-4 shrink-0 rounded-sm border-line-strong accent-crimson"
                              />
                              <span
                                className={`truncate ${checked ? 'font-semibold text-ink' : ''}`}
                              >
                                {collection.name}
                              </span>
                              {isSoldOut ? (
                                <span className="shrink-0 font-sans text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
                                  {t('catalog.soldOut')}
                                </span>
                              ) : null}
                            </span>
                            <span
                              className={`shrink-0 font-sans text-[10px] tabular-nums ${
                                checked ? 'font-semibold text-crimson' : 'text-ink-muted'
                              }`}
                            >
                              {count}
                            </span>
                          </label>
                        );
                      })}
                    </fieldset>
                    {visibleCollections.length > FILTER_COLLAPSE_LIMIT ? (
                      <button
                        type="button"
                        onClick={() => setShowAllCollections((prev) => !prev)}
                        className="pt-0.5 text-[11px] font-medium text-ink underline-offset-4 hover:text-crimson hover:underline"
                      >
                        {showAllCollections
                          ? t('catalog.showLessItems')
                          : t('catalog.showAllItems', {
                              count: visibleCollections.length - FILTER_COLLAPSE_LIMIT,
                            })}
                      </button>
                    ) : null}
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
        ) : null}

        {/* Jenis Bahan (Tanpa nested scroll) */}
        {fabrics.length > 0 ? (
          <div className="border-t border-line pt-3.5">
            <button
              type="button"
              onClick={() => toggleFilterSection('fabrics')}
              aria-expanded={openSections.fabrics}
              className="flex w-full items-center justify-between py-1 text-left font-display text-[11px] font-semibold uppercase tracking-[0.14em] text-ink transition-colors duration-[180ms] hover:text-crimson"
            >
              <span>{t('catalog.fabricsLabel')}</span>
              <ChevronDown
                size={14}
                strokeWidth={1.5}
                aria-hidden="true"
                className={`shrink-0 text-ink-muted transition-transform duration-200 ${
                  openSections.fabrics ? 'rotate-180' : ''
                }`}
              />
            </button>
            <AnimatePresence initial={false}>
              {openSections.fabrics ? (
                <motion.div
                  key="filter-fabrics"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={ACCORDION_TRANSITION}
                  className="overflow-hidden"
                >
                  <div className="mt-2 space-y-1.5">
                    <fieldset className="space-y-0.5">
                      <legend className="sr-only">{t('catalog.fabricsLabel')}</legend>
                      {fabricsToRender.map((fabric) => {
                        const checked = selectedFabricIds.includes(fabric.id);
                        return (
                          <label
                            key={fabric.id}
                            className="flex min-h-[32px] cursor-pointer items-center justify-between gap-2 py-0.5 text-xs text-ink"
                          >
                            <span className="flex min-w-0 items-center gap-2.5">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleFabricId(fabric.id)}
                                className="h-4 w-4 shrink-0 rounded-sm border-line-strong accent-crimson"
                              />
                              <span
                                className={`truncate ${checked ? 'font-semibold text-ink' : ''}`}
                              >
                                {fabric.name}
                              </span>
                            </span>
                            {fabric.gsmWeight ? (
                              <span
                                className={`shrink-0 font-sans text-[10px] tabular-nums ${
                                  checked ? 'font-semibold text-crimson' : 'text-ink-muted'
                                }`}
                              >
                                {fabric.gsmWeight}G
                              </span>
                            ) : null}
                          </label>
                        );
                      })}
                    </fieldset>
                    {fabrics.length > FILTER_COLLAPSE_LIMIT ? (
                      <button
                        type="button"
                        onClick={() => setShowAllFabrics((prev) => !prev)}
                        className="pt-0.5 text-[11px] font-medium text-ink underline-offset-4 hover:text-crimson hover:underline"
                      >
                        {showAllFabrics
                          ? t('catalog.showLessItems')
                          : t('catalog.showAllItems', {
                              count: fabrics.length - FILTER_COLLAPSE_LIMIT,
                            })}
                      </button>
                    ) : null}
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
        ) : null}

        {/* Rentang Harga */}
        <div className="border-t border-line pt-3.5">
          <button
            type="button"
            onClick={() => toggleFilterSection('price')}
            aria-expanded={openSections.price}
            className="flex w-full items-center justify-between py-1 text-left font-display text-[11px] font-semibold uppercase tracking-[0.14em] text-ink transition-colors duration-[180ms] hover:text-crimson"
          >
            <span>{t('catalog.priceRangeLabel')}</span>
            <ChevronDown
              size={14}
              strokeWidth={1.5}
              aria-hidden="true"
              className={`shrink-0 text-ink-muted transition-transform duration-200 ${
                openSections.price ? 'rotate-180' : ''
              }`}
            />
          </button>

          <AnimatePresence initial={false}>
            {openSections.price ? (
              <motion.div
                key="filter-price"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={ACCORDION_TRANSITION}
                className="overflow-hidden"
              >
                <fieldset className="mt-2 space-y-2">
                  <legend className="sr-only">{t('catalog.priceRangeLabel')}</legend>
                  <div className="grid grid-cols-1 gap-1.5">
                    {(
                      [
                        { key: 'all' as const, label: t('catalog.priceAll') },
                        { key: 'under_100k' as const, label: t('catalog.priceUnder100k') },
                        { key: '100k_to_200k' as const, label: t('catalog.price100kTo200k') },
                        { key: 'over_200k' as const, label: t('catalog.priceOver200k') },
                      ] satisfies Array<{ key: PricePreset; label: string }>
                    ).map((preset) => {
                      const active =
                        pricePreset === preset.key &&
                        parsedMinPrice === null &&
                        parsedMaxPrice === null;
                      return (
                        <button
                          key={preset.key}
                          type="button"
                          onClick={() => selectPricePreset(preset.key)}
                          aria-pressed={active}
                          className={`flex min-h-[34px] items-center rounded-sm border px-3 py-1 text-left text-xs transition-colors duration-[180ms] ${
                            active
                              ? 'border-ink bg-ink font-medium text-white'
                              : 'border-line bg-surface text-ink hover:border-ink hover:bg-parchment'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={minPriceInput}
                      onChange={(event) => {
                        setPricePreset('all');
                        setMinPriceInput(event.target.value.replace(/\D/g, ''));
                      }}
                      placeholder={t('catalog.minPricePlaceholder')}
                      aria-label={t('catalog.minPricePlaceholder')}
                      className="input-sharp tabular-nums"
                    />
                    <input
                      type="text"
                      inputMode="numeric"
                      value={maxPriceInput}
                      onChange={(event) => {
                        setPricePreset('all');
                        setMaxPriceInput(event.target.value.replace(/\D/g, ''));
                      }}
                      placeholder={t('catalog.maxPricePlaceholder')}
                      aria-label={t('catalog.maxPricePlaceholder')}
                      className="input-sharp tabular-nums"
                    />
                  </div>
                </fieldset>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>

        {hasActiveFilters ? (
          <div className="border-t border-line pt-3.5">
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex min-h-touch w-full items-center justify-center gap-2 rounded-sm border border-line bg-surface px-3 text-xs font-semibold uppercase tracking-[0.12em] text-ink transition-all duration-[180ms] hover:border-ink hover:bg-parchment active:scale-[0.985]"
            >
              <RotateCcw size={14} strokeWidth={1.5} aria-hidden="true" />
              <span>{t('catalog.resetFilters')}</span>
            </button>
          </div>
        ) : null}
      </div>
    );
  }

  const singleSelectedCategory = useMemo(() => {
    if (selectedCategorySlugs.length !== 1) return null;
    return categories.find((cat) => cat.slug === selectedCategorySlugs[0]) ?? null;
  }, [categories, selectedCategorySlugs]);

  const catalogBreadcrumbs = useMemo(
    () =>
      singleSelectedCategory
        ? [
            { label: t('breadcrumb.home'), to: '/' },
            { label: t('breadcrumb.catalog'), to: '/katalog' },
            { label: singleSelectedCategory.name },
          ]
        : [{ label: t('breadcrumb.home'), to: '/' }, { label: t('breadcrumb.catalog') }],
    [singleSelectedCategory, t]
  );

  return (
    <div className="w-full space-y-4 pb-10">
      <EditorialBackBar fallbackTo="/" breadcrumbs={catalogBreadcrumbs} />

      <header className="border-b border-line pb-4">
        <p className="eyebrow">{t('catalog.eyebrow')}</p>
        <WordReveal
          immediate
          as="h1"
          text={t('catalog.title')}
          className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl"
        />
        <div aria-hidden="true" className="mt-2.5 h-[2px] w-8 bg-crimson" />
        <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-ink-muted">
          {t('catalog.subtitle')}
        </p>
      </header>

      {modelsQuery.error ? (
        <ErrorState
          eyebrow={t('common.errorEyebrow')}
          retryLabel={t('common.retry')}
          title={t('catalog.loadErrorTitle')}
          message={extractApiError(modelsQuery.error, t('catalog.loadErrorBody')).message}
          retry={() => void modelsQuery.refetch()}
        />
      ) : (
        <div className="flex flex-col gap-8 lg:flex-row lg:items-start">
          {/* Sidebar Desktop */}
          <aside
            aria-label={t('catalog.filtersTitle')}
            className="hidden rounded-sm border border-line bg-surface p-5 lg:sticky lg:top-24 lg:block lg:w-64 lg:shrink-0 lg:self-start"
          >
            <div className="mb-4 flex items-center justify-between border-b border-line pb-3">
              <h2 className="font-display text-xs font-semibold uppercase tracking-[0.16em] text-ink">
                {t('catalog.filtersTitle')}
              </h2>
              {activeFilterCount > 0 ? (
                <span className="font-sans text-[11px] font-semibold text-crimson tabular-nums">
                  ({activeFilterCount})
                </span>
              ) : null}
            </div>
            {renderFilterControls('desktop')}
          </aside>

          {/* Kolom Utama: Toolbar + Grid Produk */}
          <div className="min-w-0 flex-1 space-y-5 lg:space-y-6">
            {/* Mobile Sticky Compact Filter Bar (< lg) */}
            <div className="sticky top-14 z-20 -mx-4 flex items-center gap-2 border-y border-black/10 bg-[#FAF9F6]/95 px-4 py-2.5 backdrop-blur-md lg:hidden">
              <button
                type="button"
                onClick={() => setMobileFilterOpen(true)}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full border border-black/15 bg-white px-3.5 font-display text-xs font-semibold text-ink active:bg-parchment"
              >
                <SlidersHorizontal size={14} strokeWidth={1.6} aria-hidden="true" />
                <span>Filter &amp; Urutkan</span>
                {activeFilterCount > 0 ? (
                  <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-crimson px-1 font-sans text-[10px] font-semibold text-white tabular-nums">
                    {activeFilterCount}
                  </span>
                ) : null}
              </button>

              <div className="no-scrollbar flex min-w-0 flex-1 flex-nowrap items-center gap-1.5 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => resetFilters()}
                  className={`inline-flex min-h-[38px] shrink-0 items-center whitespace-nowrap rounded-full border px-3 text-xs font-semibold transition-colors ${
                    selectedCategorySlugs.length === 0 && selectedCollectionSlugs.length === 0
                      ? 'border-[#111111] bg-[#111111] text-white'
                      : 'border-black/10 bg-white text-ink'
                  }`}
                >
                  Semua
                </button>
                {categories.map((category) => {
                  const isActive = selectedCategorySlugs.includes(category.slug);
                  return (
                    <button
                      key={category.id}
                      type="button"
                      onClick={() =>
                        toggleSlugParam('kategori', selectedCategorySlugs, category.slug)
                      }
                      className={`inline-flex min-h-[38px] shrink-0 items-center whitespace-nowrap rounded-full border px-3 text-xs font-semibold transition-colors ${
                        isActive
                          ? 'border-[#111111] bg-[#111111] text-white'
                          : 'border-black/10 bg-white text-ink'
                      }`}
                    >
                      {category.name}
                    </button>
                  );
                })}
                {collections.map((collection) => {
                  const isActive = selectedCollectionSlugs.includes(collection.slug);
                  return (
                    <button
                      key={collection.id}
                      type="button"
                      onClick={() =>
                        toggleSlugParam('koleksi', selectedCollectionSlugs, collection.slug)
                      }
                      className={`inline-flex min-h-[38px] shrink-0 items-center whitespace-nowrap rounded-full border px-3 text-xs font-semibold transition-colors ${
                        isActive
                          ? 'border-crimson bg-crimson text-white'
                          : 'border-black/10 bg-white text-ink-muted'
                      }`}
                    >
                      {collection.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="hidden flex-wrap items-center justify-between gap-3 border-b border-line pb-4 lg:flex">
              <p className="font-sans text-xs font-medium text-ink-muted tabular-nums">
                {t('catalog.resultsCount', { count: filteredAndSortedModels.length })}
              </p>

              <div className="flex items-center gap-2">
                <label
                  htmlFor="catalog-sort"
                  className="text-xs font-medium uppercase tracking-[0.12em] text-ink-muted"
                >
                  {t('catalog.sortLabel')}
                </label>
                <select
                  id="catalog-sort"
                  value={sortBy}
                  onChange={(event) => setSortBy(event.target.value as CatalogSortKey)}
                  className="min-h-touch rounded-sm border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink focus:border-ink focus:outline-none"
                >
                  <option value="featured">{t('catalog.sortFeatured')}</option>
                  <option value="price_asc">{t('catalog.sortPriceAsc')}</option>
                  <option value="price_desc">{t('catalog.sortPriceDesc')}</option>
                  <option value="name_asc">{t('catalog.sortNameAsc')}</option>
                </select>
              </div>
            </div>

            <p className="font-sans text-xs font-medium text-ink-muted tabular-nums lg:hidden">
              {t('catalog.resultsCount', { count: filteredAndSortedModels.length })}
            </p>

            {modelsQuery.isLoading ? (
              <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
                <CardSkeleton />
                <CardSkeleton />
                <CardSkeleton />
                <CardSkeleton />
                <CardSkeleton />
                <CardSkeleton />
              </div>
            ) : filteredAndSortedModels.length === 0 ? (
              <EmptyState
                eyebrow={null}
                title={t('catalog.emptyTitle')}
                description={t('catalog.emptyBody')}
                action={
                  hasActiveFilters ? (
                    <button type="button" onClick={resetFilters} className="btn-primary rounded-sm">
                      {t('catalog.resetFilters')}
                    </button>
                  ) : undefined
                }
              />
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
                  {displayedModels.map((model, idx) => {
                    const catName = model.category?.name ?? '';
                    const hasChart = Boolean(
                      model.category?.sizeChartImageUrl ||
                      (catName && pricelistQuery.data?.unisexSizeCharts?.[catName]) ||
                      model.fabricIds.some((fid) =>
                        pricelistQuery.data?.fabrics.some(
                          (pf) => pf.fabricId === fid && pf.sizeChartRows.length > 0
                        )
                      )
                    );
                    return (
                      <StaggerItem key={model.id} viewportReveal delay={(idx % 3) * 0.09}>
                        <CatalogModelCard
                          model={model}
                          showSizeGuide={hasChart}
                          onOpenSizeGuide={(target) => setSizeGuideModel(target)}
                        />
                      </StaggerItem>
                    );
                  })}
                </div>

                {totalFilteredCount > CATALOG_PAGE_SIZE || remainingCount > 0 ? (
                  <div className="mt-10 flex flex-col items-center gap-3.5 border-t border-line pt-8">
                    <p className="font-sans text-xs font-medium text-ink-muted tabular-nums">
                      {t('catalog.showingProgress', {
                        shown: displayedModels.length,
                        total: totalFilteredCount,
                      })}
                    </p>
                    <div
                      aria-hidden="true"
                      className="h-[2px] w-full max-w-[240px] overflow-hidden bg-line"
                    >
                      <div
                        className="h-full bg-obsidian transition-all duration-300"
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                    {remainingCount > 0 ? (
                      <EditorialButton
                        type="button"
                        variant="secondary"
                        size="md"
                        onClick={() => setVisibleCount((prev) => prev + CATALOG_PAGE_SIZE)}
                      >
                        {t('catalog.loadMore', { count: nextBatchSize })}
                      </EditorialButton>
                    ) : null}
                  </div>
                ) : null}
              </>
            )}
          </div>
        </div>
      )}

      {/* Bottom Sheet Filter & Urutkan Mobile (`360px` friendly) */}
      {typeof document !== 'undefined'
        ? createPortal(
            <AnimatePresence>
              {mobileFilterOpen ? (
                <div data-lenis-prevent className="fixed inset-0 z-[999] lg:hidden">
                  <motion.div
                    aria-hidden="true"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={PANEL_TRANSITION}
                    onClick={() => setMobileFilterOpen(false)}
                    className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
                  />

                  <motion.aside
                    role="dialog"
                    aria-modal="true"
                    aria-label={t('catalog.filtersTitle')}
                    data-lenis-prevent
                    initial={{ y: '100%' }}
                    animate={{ y: 0 }}
                    exit={{ y: '100%' }}
                    transition={DRAWER_TRANSITION}
                    className="fixed inset-x-0 bottom-0 z-10 flex max-h-[88dvh] flex-col overflow-hidden rounded-t-2xl border-t border-black/10 bg-[#FAF9F6] shadow-2xl"
                  >
                    <div className="shrink-0 border-b border-line bg-surface px-4 pb-3 pt-2.5">
                      <div
                        aria-hidden="true"
                        className="mx-auto mb-2 h-1 w-10 rounded-full bg-black/20"
                      />
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-xs font-semibold uppercase tracking-[0.14em] text-ink">
                          Filter &amp; Urutkan
                        </span>
                        <button
                          ref={filterCloseBtnRef}
                          type="button"
                          aria-label={t('catalog.closeFilters')}
                          onClick={() => setMobileFilterOpen(false)}
                          className="inline-flex h-10 w-10 min-h-0 items-center justify-center rounded-full border border-black/10 bg-parchment text-ink active:bg-stone"
                        >
                          <X size={18} strokeWidth={1.6} aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <div className="flex-1 space-y-4 overflow-y-auto bg-surface p-4">
                      <div>
                        <label
                          htmlFor="catalog-sort-mobile"
                          className="block font-display text-[11px] font-semibold uppercase tracking-[0.14em] text-ink"
                        >
                          {t('catalog.sortLabel')}
                        </label>
                        <select
                          id="catalog-sort-mobile"
                          value={sortBy}
                          onChange={(event) => setSortBy(event.target.value as CatalogSortKey)}
                          className="input-sharp mt-1.5"
                        >
                          <option value="featured">{t('catalog.sortFeatured')}</option>
                          <option value="price_asc">{t('catalog.sortPriceAsc')}</option>
                          <option value="price_desc">{t('catalog.sortPriceDesc')}</option>
                          <option value="name_asc">{t('catalog.sortNameAsc')}</option>
                        </select>
                      </div>
                      {renderFilterControls('mobile')}
                    </div>

                    <div className="flex shrink-0 items-center gap-2 border-t border-line bg-[#FAF9F6] p-4 pb-[calc(16px+env(safe-area-inset-bottom))]">
                      {hasActiveFilters ? (
                        <button
                          type="button"
                          onClick={resetFilters}
                          className="btn-secondary flex-1 rounded-sm px-3 text-xs"
                        >
                          Reset
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => setMobileFilterOpen(false)}
                        className="btn-crimson flex-1 rounded-sm px-3 text-xs"
                      >
                        Terapkan Filter ({filteredAndSortedModels.length})
                      </button>
                    </div>
                  </motion.aside>
                </div>
              ) : null}
            </AnimatePresence>,
            document.body
          )
        : null}

      <SizeChartModal
        open={Boolean(sizeGuideModel)}
        onClose={() => setSizeGuideModel(null)}
        categoryName={sizeGuideModel?.category?.name ?? null}
        categoryImageUrl={sizeGuideModel?.category?.sizeChartImageUrl ?? null}
        fabricPricelist={
          sizeGuideModel
            ? (pricelistQuery.data?.fabrics.find((pf) =>
                sizeGuideModel.fabricIds.includes(pf.fabricId)
              ) ?? null)
            : null
        }
        unisexSizeChart={
          sizeGuideModel?.category?.name
            ? (pricelistQuery.data?.unisexSizeCharts?.[sizeGuideModel.category.name] ?? null)
            : null
        }
      />
    </div>
  );
}
