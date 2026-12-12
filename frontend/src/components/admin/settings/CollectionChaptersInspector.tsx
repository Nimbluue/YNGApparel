import {
  COLLECTION_STATUS,
  HOMEPAGE_CONFIG_LIMITS,
  HOMEPAGE_RUNWAY_CARD_LIMITS,
  resolveChapterDisplayConfig,
  type CatalogCollectionDto,
  type GarmentModelDto,
  type HomepageChapterDisplayConfigDto,
  type HomepageChapterDisplayMode,
  type HomepageCollectionChaptersConfigDto,
  type HomepageCurationMode,
  type HomepageRunwayCardLimit,
} from '@yng/shared';
import { ArrowDown, ArrowUp, ChevronDown, Copy, Info, Plus, Search, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  buildCollectionTiles,
  getAutoChapterCollectionBundles,
  getCollectionVariantOptions,
} from '../../../utils/homepageVisuals';

interface CollectionChaptersInspectorProps {
  value: HomepageCollectionChaptersConfigDto;
  collections: readonly CatalogCollectionDto[];
  models: readonly GarmentModelDto[];
  disabled?: boolean;
  onChange: (next: HomepageCollectionChaptersConfigDto) => void;
}

function moveArrayItem<T>(items: readonly T[], index: number, delta: -1 | 1): T[] {
  const target = index + delta;
  if (target < 0 || target >= items.length) return [...items];
  const next = [...items];
  const current = next[index];
  const swapped = next[target];
  if (current === undefined || swapped === undefined) return next;
  next[index] = swapped;
  next[target] = current;
  return next;
}

export function CollectionChaptersInspector({
  value,
  collections,
  models,
  disabled = false,
  onChange,
}: CollectionChaptersInspectorProps) {
  const [pendingSlug, setPendingSlug] = useState('');
  const [expandedCurationSlugs, setExpandedCurationSlugs] = useState<Record<string, boolean>>({});
  const [curationSearchBySlug, setCurationSearchBySlug] = useState<Record<string, string>>({});

  const activeModels = useMemo(() => models.filter((m) => m.isActive), [models]);

  const activeCollections = useMemo(
    () =>
      collections
        .filter((c) => c.isActive && c.status === COLLECTION_STATUS.ACTIVE)
        .slice()
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    [collections]
  );

  const autoChapterBundles = useMemo(
    () => getAutoChapterCollectionBundles(activeCollections, activeModels),
    [activeCollections, activeModels]
  );

  const collectionBySlug = useMemo(
    () => new Map(activeCollections.map((c) => [c.slug, c])),
    [activeCollections]
  );

  const availableToAdd = useMemo(
    () => activeCollections.filter((c) => !value.collectionSlugs.includes(c.slug)),
    [activeCollections, value.collectionSlugs]
  );

  function setMode(mode: HomepageCurationMode) {
    if (mode === 'MANUAL' && value.collectionSlugs.length === 0 && autoChapterBundles.length > 0) {
      onChange({
        ...value,
        mode,
        collectionSlugs: autoChapterBundles.map((b) => b.collection.slug),
      });
      return;
    }
    onChange({ ...value, mode });
  }

  function handleSeedFromAuto() {
    if (autoChapterBundles.length === 0) return;
    onChange({
      ...value,
      collectionSlugs: autoChapterBundles.map((b) => b.collection.slug),
    });
  }

  function handleAddCollection() {
    if (
      !pendingSlug ||
      value.collectionSlugs.length >= HOMEPAGE_CONFIG_LIMITS.CHAPTERS_MAX_COLLECTIONS
    ) {
      return;
    }
    if (value.collectionSlugs.includes(pendingSlug)) return;
    onChange({
      ...value,
      collectionSlugs: [...value.collectionSlugs, pendingSlug],
    });
    setPendingSlug('');
  }

  function handleMove(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= value.collectionSlugs.length) return;
    onChange({
      ...value,
      collectionSlugs: moveArrayItem(value.collectionSlugs, index, direction),
    });
  }

  function handleRemove(slug: string) {
    const nextCover = { ...value.coverModelSlugs };
    delete nextCover[slug];
    const nextDisplayConfigs = { ...(value.chapterDisplayConfigs ?? {}) };
    delete nextDisplayConfigs[slug];
    onChange({
      ...value,
      collectionSlugs: value.collectionSlugs.filter((item) => item !== slug),
      coverModelSlugs: nextCover,
      chapterDisplayConfigs:
        Object.keys(nextDisplayConfigs).length > 0 ? nextDisplayConfigs : undefined,
    });
  }

  function handleCoverChange(collectionSlug: string, modelSlug: string) {
    const nextCover = { ...value.coverModelSlugs };
    if (!modelSlug) {
      delete nextCover[collectionSlug];
    } else {
      nextCover[collectionSlug] = modelSlug;
    }
    onChange({ ...value, coverModelSlugs: nextCover });
  }

  function updateChapterDisplayConfig(
    collectionSlug: string,
    chapterIndex: number,
    updater: (prev: HomepageChapterDisplayConfigDto) => HomepageChapterDisplayConfigDto
  ) {
    const current = resolveChapterDisplayConfig(value, collectionSlug, chapterIndex);
    const nextEntry = updater(current);
    const nextMap: Record<string, HomepageChapterDisplayConfigDto> = {
      ...(value.chapterDisplayConfigs ?? {}),
      [collectionSlug]: nextEntry,
    };
    onChange({
      ...value,
      chapterDisplayConfigs: nextMap,
    });
  }

  function toggleCuratedModel(collectionSlug: string, chapterIndex: number, modelSlug: string) {
    updateChapterDisplayConfig(collectionSlug, chapterIndex, (prev) => {
      const exists = prev.curatedModelSlugs.includes(modelSlug);
      if (exists) {
        return {
          ...prev,
          curatedModelSlugs: prev.curatedModelSlugs.filter((item) => item !== modelSlug),
        };
      }
      if (prev.curatedModelSlugs.length >= HOMEPAGE_CONFIG_LIMITS.CHAPTER_CURATED_MAX_MODELS) {
        return prev;
      }
      return {
        ...prev,
        curatedModelSlugs: [...prev.curatedModelSlugs, modelSlug],
      };
    });
  }

  function toggleCuratedVariant(collectionSlug: string, chapterIndex: number, variantId: string) {
    updateChapterDisplayConfig(collectionSlug, chapterIndex, (prev) => {
      const current = prev.curatedVariantIds ?? [];
      const exists = current.includes(variantId);
      const next = exists
        ? current.filter((item) => item !== variantId)
        : current.length >= HOMEPAGE_CONFIG_LIMITS.CHAPTER_CURATED_MAX_VARIANTS
          ? current
          : [...current, variantId];
      const { curatedVariantIds: _old, ...rest } = prev;
      void _old;
      return next.length > 0 ? { ...rest, curatedVariantIds: next } : rest;
    });
  }

  function renderChapterDisplayControls(
    collectionSlug: string,
    chapterIndex: number,
    collectionModels: readonly GarmentModelDto[]
  ) {
    const displayConfig = resolveChapterDisplayConfig(value, collectionSlug, chapterIndex);
    const isExpanded = Boolean(expandedCurationSlugs[collectionSlug]);
    const searchKeyword = (curationSearchBySlug[collectionSlug] ?? '').trim().toLowerCase();

    const variantOptions = getCollectionVariantOptions(collectionModels);
    const useVariantCuration = collectionModels.length <= 2 && variantOptions.length >= 2;
    const curatedVariantIds = displayConfig.curatedVariantIds ?? [];
    const selectedModelSet = new Set(displayConfig.curatedModelSlugs);
    const selectedVariantSet = new Set(curatedVariantIds);

    const modelBySlug = new Map(collectionModels.map((m) => [m.slug, m]));
    const variantById = new Map(variantOptions.map((v) => [v.variantId, v]));

    const filteredModels = collectionModels.filter((model) =>
      searchKeyword ? `${model.name} ${model.slug}`.toLowerCase().includes(searchKeyword) : true
    );
    const filteredVariants = variantOptions.filter((variant) =>
      searchKeyword
        ? `${variant.variantName} ${variant.model.name}`.toLowerCase().includes(searchKeyword)
        : true
    );

    const activeCount = useVariantCuration
      ? curatedVariantIds.length
      : displayConfig.curatedModelSlugs.length;
    const maxCount = useVariantCuration
      ? HOMEPAGE_CONFIG_LIMITS.CHAPTER_CURATED_MAX_VARIANTS
      : HOMEPAGE_CONFIG_LIMITS.CHAPTER_CURATED_MAX_MODELS;

    return (
      <div className="space-y-3 border-t border-line/80 pt-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
              Mode Tampilan
            </p>
            <div className="mt-1.5 grid grid-cols-2 rounded-sm border border-line-strong bg-surface p-0.5">
              {(
                [
                  { id: 'GRID_50_50', label: 'Grid 50/50 Asimetris' },
                  { id: 'HORIZONTAL_RUNWAY', label: 'Horizontal Runway' },
                ] as const
              ).map((option) => {
                const isActive = displayConfig.displayMode === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    disabled={disabled}
                    onClick={() =>
                      updateChapterDisplayConfig(collectionSlug, chapterIndex, (prev) => ({
                        ...prev,
                        displayMode: option.id as HomepageChapterDisplayMode,
                      }))
                    }
                    className={`min-h-[34px] rounded-[2px] px-2 py-1 text-[11px] font-semibold transition-colors ${
                      isActive ? 'bg-ink text-white' : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          {displayConfig.displayMode === 'HORIZONTAL_RUNWAY' ? (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                Batas Kartu Runway
              </p>
              <div className="mt-1.5 grid grid-cols-4 rounded-sm border border-line-strong bg-surface p-0.5">
                {HOMEPAGE_RUNWAY_CARD_LIMITS.map((limit) => {
                  const isActive = displayConfig.runwayLimit === limit;
                  return (
                    <button
                      key={limit}
                      type="button"
                      disabled={disabled}
                      onClick={() =>
                        updateChapterDisplayConfig(collectionSlug, chapterIndex, (prev) => ({
                          ...prev,
                          runwayLimit: limit as HomepageRunwayCardLimit,
                        }))
                      }
                      className={`min-h-[34px] rounded-[2px] px-1.5 py-1 text-[11px] font-semibold tabular-nums transition-colors ${
                        isActive ? 'bg-ink text-white' : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      {limit === 12 ? 'Semua' : `${limit} kartu`}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>

        {collectionModels.length > 0 ? (
          <div className="rounded-sm border border-line bg-surface">
            <button
              type="button"
              disabled={disabled}
              aria-expanded={isExpanded}
              onClick={() =>
                setExpandedCurationSlugs((prev) => ({
                  ...prev,
                  [collectionSlug]: !prev[collectionSlug],
                }))
              }
              className="flex min-h-[40px] w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-semibold text-ink hover:bg-parchment/50"
            >
              <span>
                {useVariantCuration
                  ? 'Kurasi Varian Warna Tampil di Beranda'
                  : 'Kurasi Model Tampil di Beranda'}{' '}
                <span className="font-normal text-ink-muted tabular-nums">
                  ({activeCount > 0 ? `${activeCount}/${maxCount} dipilih` : 'Otomatis teratas'})
                </span>
              </span>
              <ChevronDown
                size={14}
                aria-hidden="true"
                className={`shrink-0 text-ink-muted transition-transform duration-150 ${
                  isExpanded ? 'rotate-180' : ''
                }`}
              />
            </button>

            {isExpanded ? (
              <div className="space-y-3 border-t border-line px-3 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] text-ink-muted">
                    {useVariantCuration
                      ? `Koleksi ini memiliki ${collectionModels.length} model dengan ${variantOptions.length} varian warna aktif. Pilih dan urutkan hingga ${maxCount} warna.`
                      : `Kosongkan semua centang untuk mengambil model teratas secara otomatis. Maksimal ${maxCount} model.`}
                  </p>
                  {activeCount > 0 ? (
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() =>
                        updateChapterDisplayConfig(collectionSlug, chapterIndex, (prev) => {
                          const { curatedVariantIds: _old, ...rest } = prev;
                          void _old;
                          return {
                            ...rest,
                            curatedModelSlugs: [],
                          };
                        })
                      }
                      className="text-[11px] font-semibold text-crimson underline underline-offset-2 hover:text-crimson-hover"
                    >
                      Reset Otomatis
                    </button>
                  ) : null}
                </div>

                <div className="relative">
                  <Search
                    size={13}
                    aria-hidden="true"
                    className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted"
                  />
                  <input
                    type="text"
                    value={curationSearchBySlug[collectionSlug] ?? ''}
                    disabled={disabled}
                    onChange={(event) =>
                      setCurationSearchBySlug((prev) => ({
                        ...prev,
                        [collectionSlug]: event.target.value,
                      }))
                    }
                    placeholder={
                      useVariantCuration ? 'Cari nama warna...' : 'Cari nama atau slug model...'
                    }
                    className="input-sharp min-h-[34px] py-1 pl-8 pr-7 text-xs"
                  />
                  {curationSearchBySlug[collectionSlug] ? (
                    <button
                      type="button"
                      aria-label="Hapus pencarian kurasi"
                      onClick={() =>
                        setCurationSearchBySlug((prev) => ({
                          ...prev,
                          [collectionSlug]: '',
                        }))
                      }
                      className="absolute right-1.5 top-1/2 inline-flex h-6 w-6 min-h-0 -translate-y-1/2 items-center justify-center text-ink-muted hover:text-ink"
                    >
                      <X size={12} aria-hidden="true" />
                    </button>
                  ) : null}
                </div>

                {/* Daftar Urutan Pilihan */}
                {useVariantCuration && curatedVariantIds.length > 0 ? (
                  <div className="space-y-1.5 rounded-sm border border-line/80 bg-parchment/40 p-2">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                      Urutan Tampil di Beranda
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {curatedVariantIds.map((variantId, orderIdx) => {
                        const opt = variantById.get(variantId);
                        if (!opt) return null;
                        return (
                          <div
                            key={variantId}
                            className="inline-flex items-center gap-1.5 rounded-sm border border-line bg-surface px-2 py-1 text-[11px] text-ink"
                          >
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full border border-neutral-300"
                              style={{ backgroundColor: opt.hexCode }}
                              aria-hidden="true"
                            />
                            <span className="max-w-[120px] truncate font-medium">
                              {orderIdx + 1}. {opt.variantName}
                            </span>
                            <button
                              type="button"
                              disabled={disabled || orderIdx === 0}
                              aria-label={`Geser kiri ${opt.variantName}`}
                              onClick={() =>
                                updateChapterDisplayConfig(
                                  collectionSlug,
                                  chapterIndex,
                                  (prev) => ({
                                    ...prev,
                                    curatedVariantIds: moveArrayItem(
                                      prev.curatedVariantIds ?? [],
                                      orderIdx,
                                      -1
                                    ),
                                  })
                                )
                              }
                              className="inline-flex h-5 w-5 min-h-0 items-center justify-center rounded-[2px] text-ink-muted hover:bg-parchment hover:text-ink disabled:opacity-30"
                            >
                              <ArrowUp size={11} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              disabled={disabled || orderIdx === curatedVariantIds.length - 1}
                              aria-label={`Geser kanan ${opt.variantName}`}
                              onClick={() =>
                                updateChapterDisplayConfig(
                                  collectionSlug,
                                  chapterIndex,
                                  (prev) => ({
                                    ...prev,
                                    curatedVariantIds: moveArrayItem(
                                      prev.curatedVariantIds ?? [],
                                      orderIdx,
                                      1
                                    ),
                                  })
                                )
                              }
                              className="inline-flex h-5 w-5 min-h-0 items-center justify-center rounded-[2px] text-ink-muted hover:bg-parchment hover:text-ink disabled:opacity-30"
                            >
                              <ArrowDown size={11} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              disabled={disabled}
                              aria-label={`Hapus ${opt.variantName}`}
                              onClick={() =>
                                toggleCuratedVariant(collectionSlug, chapterIndex, variantId)
                              }
                              className="inline-flex h-5 w-5 min-h-0 items-center justify-center rounded-[2px] text-rose-700 hover:bg-rose-50"
                            >
                              <X size={11} aria-hidden="true" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : !useVariantCuration && displayConfig.curatedModelSlugs.length > 0 ? (
                  <div className="space-y-1.5 rounded-sm border border-line/80 bg-parchment/40 p-2">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                      Urutan Tampil di Beranda
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {displayConfig.curatedModelSlugs.map((slug, orderIdx) => {
                        const model = modelBySlug.get(slug);
                        if (!model) return null;
                        return (
                          <div
                            key={slug}
                            className="inline-flex items-center gap-1.5 rounded-sm border border-line bg-surface px-2 py-1 text-[11px] text-ink"
                          >
                            <span className="max-w-[140px] truncate font-medium">
                              {orderIdx + 1}. {model.name}
                            </span>
                            <button
                              type="button"
                              disabled={disabled || orderIdx === 0}
                              aria-label={`Naikkan ${model.name}`}
                              onClick={() =>
                                updateChapterDisplayConfig(
                                  collectionSlug,
                                  chapterIndex,
                                  (prev) => ({
                                    ...prev,
                                    curatedModelSlugs: moveArrayItem(
                                      prev.curatedModelSlugs,
                                      orderIdx,
                                      -1
                                    ),
                                  })
                                )
                              }
                              className="inline-flex h-5 w-5 min-h-0 items-center justify-center rounded-[2px] text-ink-muted hover:bg-parchment hover:text-ink disabled:opacity-30"
                            >
                              <ArrowUp size={11} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              disabled={
                                disabled || orderIdx === displayConfig.curatedModelSlugs.length - 1
                              }
                              aria-label={`Turunkan ${model.name}`}
                              onClick={() =>
                                updateChapterDisplayConfig(
                                  collectionSlug,
                                  chapterIndex,
                                  (prev) => ({
                                    ...prev,
                                    curatedModelSlugs: moveArrayItem(
                                      prev.curatedModelSlugs,
                                      orderIdx,
                                      1
                                    ),
                                  })
                                )
                              }
                              className="inline-flex h-5 w-5 min-h-0 items-center justify-center rounded-[2px] text-ink-muted hover:bg-parchment hover:text-ink disabled:opacity-30"
                            >
                              <ArrowDown size={11} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              disabled={disabled}
                              aria-label={`Hapus ${model.name}`}
                              onClick={() => toggleCuratedModel(collectionSlug, chapterIndex, slug)}
                              className="inline-flex h-5 w-5 min-h-0 items-center justify-center rounded-[2px] text-rose-700 hover:bg-rose-50"
                            >
                              <X size={11} aria-hidden="true" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : null}

                {/* Grid Pilihan */}
                <div className="grid max-h-52 grid-cols-1 gap-1.5 overflow-y-auto overflow-x-hidden pr-1 sm:grid-cols-2">
                  {useVariantCuration
                    ? filteredVariants.map((variant) => {
                        const checked = selectedVariantSet.has(variant.variantId);
                        const limitReached = !checked && curatedVariantIds.length >= maxCount;
                        return (
                          <label
                            key={variant.variantId}
                            className={`flex min-w-0 cursor-pointer items-center gap-2 overflow-hidden rounded-sm border px-2 py-1.5 text-xs transition-colors ${
                              checked
                                ? 'border-ink bg-parchment/70 font-medium text-ink'
                                : 'border-line bg-surface text-ink-muted hover:border-line-strong hover:text-ink'
                            } ${limitReached || disabled ? 'cursor-not-allowed opacity-50' : ''}`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={disabled || limitReached}
                              onChange={() =>
                                toggleCuratedVariant(
                                  collectionSlug,
                                  chapterIndex,
                                  variant.variantId
                                )
                              }
                              className="h-3.5 w-3.5 shrink-0 accent-ink"
                            />
                            <div className="h-7 w-7 shrink-0 overflow-hidden rounded-[2px] border border-line bg-stone">
                              <img
                                src={variant.imageUrl}
                                alt={variant.variantName}
                                className="h-full w-full object-cover"
                              />
                            </div>
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full border border-neutral-300"
                              style={{ backgroundColor: variant.hexCode }}
                              aria-hidden="true"
                            />
                            <span className="min-w-0 flex-1 truncate">{variant.variantName}</span>
                          </label>
                        );
                      })
                    : filteredModels.map((model) => {
                        const checked = selectedModelSet.has(model.slug);
                        const limitReached =
                          !checked && displayConfig.curatedModelSlugs.length >= maxCount;
                        const thumbUrl =
                          model.imageUrl ??
                          model.colorVariants.find((v) => v.isActive && v.imageUrl)?.imageUrl ??
                          null;
                        return (
                          <label
                            key={model.id}
                            className={`flex min-w-0 cursor-pointer items-center gap-2 overflow-hidden rounded-sm border px-2 py-1.5 text-xs transition-colors ${
                              checked
                                ? 'border-ink bg-parchment/70 font-medium text-ink'
                                : 'border-line bg-surface text-ink-muted hover:border-line-strong hover:text-ink'
                            } ${limitReached || disabled ? 'cursor-not-allowed opacity-50' : ''}`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={disabled || limitReached}
                              onChange={() =>
                                toggleCuratedModel(collectionSlug, chapterIndex, model.slug)
                              }
                              className="h-3.5 w-3.5 shrink-0 accent-ink"
                            />
                            <div className="h-7 w-7 shrink-0 overflow-hidden rounded-[2px] border border-line bg-stone">
                              {thumbUrl ? (
                                <img
                                  src={thumbUrl}
                                  alt={model.name}
                                  className="h-full w-full object-cover"
                                />
                              ) : null}
                            </div>
                            <span className="min-w-0 flex-1 truncate">{model.name}</span>
                          </label>
                        );
                      })}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-2.5 rounded-sm border border-line bg-parchment/60 px-3.5 py-2.5 text-xs text-ink-muted">
        <Info size={15} aria-hidden="true" className="mt-0.5 shrink-0 text-crimson" />
        <p>
          Tips: selingi mode <strong className="text-ink">Horizontal Runway</strong> dan{' '}
          <strong className="text-ink">Grid 50/50</strong> secara bergantian agar ritme visual
          Beranda tetap seimbang.
        </p>
      </div>

      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-muted">
          Sumber &amp; Tampilan Bab Koleksi
        </p>
        <div className="mt-2 inline-flex rounded-sm border border-line-strong bg-parchment p-1">
          <button
            type="button"
            disabled={disabled}
            onClick={() => setMode('AUTO')}
            className={`min-h-[38px] rounded-sm px-4 text-xs font-semibold transition-colors ${
              value.mode === 'AUTO' ? 'bg-ink text-white' : 'text-ink-muted hover:text-ink'
            }`}
          >
            Otomatis
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => setMode('MANUAL')}
            className={`min-h-[38px] rounded-sm px-4 text-xs font-semibold transition-colors ${
              value.mode === 'MANUAL' ? 'bg-ink text-white' : 'text-ink-muted hover:text-ink'
            }`}
          >
            Kurasi Manual
          </button>
        </div>
        <p className="mt-1.5 text-xs text-ink-muted">
          {value.mode === 'AUTO'
            ? `Otomatis mengambil hingga ${HOMEPAGE_CONFIG_LIMITS.CHAPTERS_MAX_COLLECTIONS} koleksi aktif dari urutan Master Data yang memiliki minimal 5 foto/varian.`
            : `Pilih dan urutkan maksimal ${HOMEPAGE_CONFIG_LIMITS.CHAPTERS_MAX_COLLECTIONS} koleksi. Koleksi dengan < 5 visual otomatis diarahkan ke Capsule Drops agar grid tetap penuh.`}
        </p>
      </div>

      {value.mode === 'AUTO' ? (
        <div className="space-y-2.5 rounded-sm border border-line bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink">
              Susunan Otomatis Saat Ini ({autoChapterBundles.length}/
              {HOMEPAGE_CONFIG_LIMITS.CHAPTERS_MAX_COLLECTIONS})
            </p>
            <span className="rounded-sm border border-line bg-parchment px-2 py-0.5 text-[11px] font-medium text-ink-muted">
              Hanya Baca
            </span>
          </div>

          {autoChapterBundles.length > 0 ? (
            <ul className="space-y-2">
              {autoChapterBundles.map((bundle, idx) => {
                const collectionModels = activeModels
                  .filter(
                    (m) =>
                      m.collection?.slug === bundle.collection.slug ||
                      m.collectionId === bundle.collection.id
                  )
                  .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
                const displayConfig = resolveChapterDisplayConfig(
                  value,
                  bundle.collection.slug,
                  idx
                );
                return (
                  <li
                    key={bundle.collection.id}
                    className="space-y-3 rounded-sm border border-line bg-parchment/35 p-3"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="font-sans text-xs font-semibold text-crimson">
                          0{idx + 1}
                        </span>
                        <div className="h-10 w-10 shrink-0 overflow-hidden rounded-sm border border-line bg-stone">
                          {bundle.tiles[0]?.imageUrl ? (
                            <img
                              src={bundle.tiles[0].imageUrl}
                              alt={bundle.collection.name}
                              className="h-full w-full object-cover"
                            />
                          ) : null}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-ink">
                            {bundle.collection.name}
                          </p>
                          <p className="font-sans text-[11px] text-ink-muted tabular-nums">
                            {bundle.modelCount} model · {bundle.tiles.length} visual
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-sm border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                        {displayConfig.displayMode === 'HORIZONTAL_RUNWAY'
                          ? `Runway (${displayConfig.runwayLimit === 12 ? 'Semua' : displayConfig.runwayLimit})`
                          : 'Grid 50/50'}
                      </span>
                    </div>
                    {renderChapterDisplayControls(bundle.collection.slug, idx, collectionModels)}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="rounded-sm border border-dashed border-line-strong bg-parchment/40 p-3 text-xs text-ink-muted">
              Belum ada koleksi aktif berjumlah ≥ 5 visual untuk Bab Koleksi 50/50.
            </p>
          )}
        </div>
      ) : null}

      {value.mode === 'MANUAL' ? (
        <div className="space-y-3 rounded-sm border border-line bg-surface p-4">
          <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink">
            Daftar Bab Koleksi ({value.collectionSlugs.length}/
            {HOMEPAGE_CONFIG_LIMITS.CHAPTERS_MAX_COLLECTIONS})
          </p>

          {value.collectionSlugs.length < HOMEPAGE_CONFIG_LIMITS.CHAPTERS_MAX_COLLECTIONS ? (
            <div className="flex flex-col gap-2 sm:flex-row">
              <select
                aria-label="Pilih koleksi untuk Bab 50/50"
                disabled={disabled || availableToAdd.length === 0}
                value={pendingSlug}
                onChange={(e) => setPendingSlug(e.target.value)}
                className="input-sharp flex-1"
              >
                <option value="">
                  {availableToAdd.length > 0
                    ? '-- Pilih koleksi aktif --'
                    : 'Semua koleksi aktif sudah dipilih'}
                </option>
                {availableToAdd.map((col) => {
                  const bundle = buildCollectionTiles(col, activeModels);
                  return (
                    <option key={col.id} value={col.slug}>
                      {col.name} ({bundle.tiles.length} visual · {bundle.modelCount} model)
                    </option>
                  );
                })}
              </select>
              <button
                type="button"
                disabled={disabled || !pendingSlug}
                onClick={handleAddCollection}
                className="btn-secondary shrink-0 gap-1.5 px-4"
              >
                <Plus size={15} aria-hidden="true" />
                <span>Tambah</span>
              </button>
            </div>
          ) : null}

          {value.collectionSlugs.length === 0 ? (
            <div className="flex flex-col items-start gap-3 rounded-sm border border-dashed border-line-strong bg-parchment/50 p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-ink-muted">
                Belum ada koleksi yang dipilih. Saat disimpan kosong, Beranda otomatis memakai
                urutan default.
              </p>
              {autoChapterBundles.length > 0 ? (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={handleSeedFromAuto}
                  className="btn-secondary shrink-0 gap-1.5 px-3.5 py-2 text-[11px]"
                >
                  <Copy size={13} aria-hidden="true" />
                  <span>Salin Susunan Otomatis</span>
                </button>
              ) : null}
            </div>
          ) : (
            <ul className="space-y-2.5">
              {value.collectionSlugs.map((slug, index) => {
                const col = collectionBySlug.get(slug);
                const selectedCoverSlug = value.coverModelSlugs[slug] ?? '';
                const bundle = col
                  ? buildCollectionTiles(col, activeModels, selectedCoverSlug)
                  : null;
                const collectionModels = col
                  ? activeModels
                      .filter((m) => m.collection?.slug === col.slug || m.collectionId === col.id)
                      .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
                  : [];
                const leadImage = bundle?.tiles[0]?.imageUrl ?? null;
                const isChapterReady = (bundle?.tiles.length ?? 0) >= 5;

                return (
                  <li
                    key={slug}
                    className="flex flex-col gap-3 rounded-sm border border-line bg-parchment/40 p-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="h-12 w-12 shrink-0 overflow-hidden rounded-sm border border-line bg-stone">
                          {leadImage ? (
                            <img
                              src={leadImage}
                              alt={col?.name ?? slug}
                              className="h-full w-full object-cover"
                            />
                          ) : null}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-sans text-xs font-semibold text-crimson">
                              0{index + 1}
                            </span>
                            <p className="truncate text-sm font-semibold text-ink">
                              {col ? col.name : `Koleksi tidak aktif (${slug})`}
                            </p>
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-2">
                            {col && bundle ? (
                              <>
                                <span className="font-sans text-[11px] text-ink-muted tabular-nums">
                                  {bundle.modelCount} model · {bundle.tiles.length} visual
                                </span>
                                <span
                                  className={`rounded-sm border px-2 py-0.5 text-[11px] font-semibold ${
                                    isChapterReady
                                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                      : 'border-amber-200 bg-amber-50 text-amber-800'
                                  }`}
                                >
                                  {isChapterReady ? 'Siap 50/50' : 'Otomatis ke Capsule Drops'}
                                </span>
                              </>
                            ) : (
                              <span className="rounded-sm border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                                Koleksi nonaktif / terhapus — dilewati otomatis
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          aria-label={`Naikkan ${col?.name ?? slug}`}
                          disabled={disabled || index === 0}
                          onClick={() => handleMove(index, -1)}
                          className="inline-flex h-9 w-9 min-h-0 items-center justify-center rounded-sm border border-line bg-surface text-ink hover:border-ink disabled:opacity-40"
                        >
                          <ArrowUp size={14} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Turunkan ${col?.name ?? slug}`}
                          disabled={disabled || index === value.collectionSlugs.length - 1}
                          onClick={() => handleMove(index, 1)}
                          className="inline-flex h-9 w-9 min-h-0 items-center justify-center rounded-sm border border-line bg-surface text-ink hover:border-ink disabled:opacity-40"
                        >
                          <ArrowDown size={14} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Hapus ${col?.name ?? slug}`}
                          disabled={disabled}
                          onClick={() => handleRemove(slug)}
                          className="inline-flex h-9 w-9 min-h-0 items-center justify-center rounded-sm border border-line bg-surface text-rose-700 hover:border-rose-600 disabled:opacity-40"
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {col && collectionModels.length > 0 ? (
                      <div className="grid gap-1.5 sm:grid-cols-12 sm:items-center">
                        <label
                          htmlFor={`chapter-cover-${slug}`}
                          className="text-xs font-medium text-ink-muted sm:col-span-4"
                        >
                          Model Sampul (Tile Utama)
                        </label>
                        <select
                          id={`chapter-cover-${slug}`}
                          disabled={disabled}
                          value={selectedCoverSlug}
                          onChange={(e) => handleCoverChange(slug, e.target.value)}
                          className="input-sharp sm:col-span-8"
                        >
                          <option value="">Otomatis (Model urutan pertama)</option>
                          {collectionModels.map((model) => (
                            <option key={model.id} value={model.slug}>
                              {model.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : null}

                    {col ? renderChapterDisplayControls(slug, index, collectionModels) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
