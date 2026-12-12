import {
  COLLECTION_STATUS,
  HOMEPAGE_CONFIG_LIMITS,
  HOMEPAGE_RUNWAY_CARD_LIMITS,
  type CatalogCategoryDto,
  type CatalogCollectionDto,
  type GarmentModelDto,
  type HomepageRunwayCardLimit,
  type HomepageStudioSpotlightConfigDto,
  type HomepageStudioSpotlightDisplayMode,
} from '@yng/shared';
import { ArrowDown, ArrowUp, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';

interface StudioSpotlightInspectorProps {
  value: HomepageStudioSpotlightConfigDto;
  categories: readonly CatalogCategoryDto[];
  collections: readonly CatalogCollectionDto[];
  models: readonly GarmentModelDto[];
  disabled?: boolean;
  onChange: (next: HomepageStudioSpotlightConfigDto) => void;
}

function moveSlug(items: readonly string[], index: number, delta: -1 | 1): string[] {
  const target = index + delta;
  if (target < 0 || target >= items.length) return [...items];
  const next = [...items];
  const current = next[index];
  const swapped = next[target];
  if (!current || !swapped) return next;
  next[index] = swapped;
  next[target] = current;
  return next;
}

export function StudioSpotlightInspector({
  value,
  categories,
  collections,
  models,
  disabled = false,
  onChange,
}: StudioSpotlightInspectorProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [collectionFilter, setCollectionFilter] = useState('ALL');

  const activeModels = useMemo(
    () =>
      models
        .filter((m) => m.isActive)
        .slice()
        .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id),
    [models]
  );

  const activeCategories = useMemo(
    () =>
      categories
        .filter((c) => c.isActive)
        .slice()
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [categories]
  );

  const activeCollections = useMemo(
    () =>
      collections
        .filter((c) => c.isActive && c.status === COLLECTION_STATUS.ACTIVE)
        .slice()
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [collections]
  );

  const modelBySlug = useMemo(() => new Map(activeModels.map((m) => [m.slug, m])), [activeModels]);

  const filteredModels = useMemo(() => {
    const keyword = searchQuery.trim().toLowerCase();
    return activeModels.filter((model) => {
      if (categoryFilter !== 'ALL' && model.categoryId !== categoryFilter) {
        return false;
      }
      if (collectionFilter !== 'ALL' && model.collectionId !== collectionFilter) {
        return false;
      }
      if (keyword) {
        const hay = `${model.name} ${model.slug} ${model.category?.name ?? ''} ${
          model.collection?.name ?? ''
        }`.toLowerCase();
        if (!hay.includes(keyword)) return false;
      }
      return true;
    });
  }, [activeModels, categoryFilter, collectionFilter, searchQuery]);

  const selectedSet = useMemo(() => new Set(value.curatedModelSlugs), [value.curatedModelSlugs]);

  function toggleModelSlug(slug: string) {
    const exists = selectedSet.has(slug);
    if (exists) {
      onChange({
        ...value,
        curatedModelSlugs: value.curatedModelSlugs.filter((item) => item !== slug),
      });
      return;
    }
    if (value.curatedModelSlugs.length >= HOMEPAGE_CONFIG_LIMITS.STUDIO_SPOTLIGHT_MAX_MODELS) {
      return;
    }
    onChange({
      ...value,
      curatedModelSlugs: [...value.curatedModelSlugs, slug],
    });
  }

  return (
    <div className="space-y-5">
      {/* 1. Judul & Subjudul */}
      <div className="space-y-4 rounded-sm border border-line bg-parchment/30 p-4">
        <div>
          <h3 className="text-sm font-semibold text-ink">
            Judul &amp; Subjudul Seksi (Opsional ID / EN)
          </h3>
          <p className="mt-0.5 text-xs text-ink-muted">
            Kosongkan untuk memakai teks bawaan studio (
            <strong className="text-ink">Pilihan Studio YNG</strong> /{' '}
            <strong className="text-ink">Studio Spotlight</strong>).
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="spotlight-title-id" className="text-xs font-medium text-ink">
                Judul Seksi · ID
              </label>
              <span className="font-sans text-[11px] text-ink-muted tabular-nums">
                {value.titleId.length}/{HOMEPAGE_CONFIG_LIMITS.STUDIO_SPOTLIGHT_TITLE_MAX_LEN}
              </span>
            </div>
            <input
              id="spotlight-title-id"
              type="text"
              maxLength={HOMEPAGE_CONFIG_LIMITS.STUDIO_SPOTLIGHT_TITLE_MAX_LEN}
              disabled={disabled}
              value={value.titleId}
              onChange={(e) => onChange({ ...value, titleId: e.target.value })}
              placeholder="Bawaan: Pilihan Studio YNG"
              className="input-sharp mt-1"
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="spotlight-title-en" className="text-xs font-medium text-ink">
                Judul Seksi · EN
              </label>
              <span className="font-sans text-[11px] text-ink-muted tabular-nums">
                {value.titleEn.length}/{HOMEPAGE_CONFIG_LIMITS.STUDIO_SPOTLIGHT_TITLE_MAX_LEN}
              </span>
            </div>
            <input
              id="spotlight-title-en"
              type="text"
              maxLength={HOMEPAGE_CONFIG_LIMITS.STUDIO_SPOTLIGHT_TITLE_MAX_LEN}
              disabled={disabled}
              value={value.titleEn}
              onChange={(e) => onChange({ ...value, titleEn: e.target.value })}
              placeholder="Default: Studio Spotlight"
              className="input-sharp mt-1"
            />
          </div>

          <div className="sm:col-span-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="spotlight-sub-id" className="text-xs font-medium text-ink">
                Subjudul Seksi · ID
              </label>
              <span className="font-sans text-[11px] text-ink-muted tabular-nums">
                {value.subtitleId.length}/{HOMEPAGE_CONFIG_LIMITS.STUDIO_SPOTLIGHT_SUBTITLE_MAX_LEN}
              </span>
            </div>
            <input
              id="spotlight-sub-id"
              type="text"
              maxLength={HOMEPAGE_CONFIG_LIMITS.STUDIO_SPOTLIGHT_SUBTITLE_MAX_LEN}
              disabled={disabled}
              value={value.subtitleId}
              onChange={(e) => onChange({ ...value, subtitleId: e.target.value })}
              placeholder="Bawaan: Campuran siluet unggulan lintas kategori dan seri siap kustomisasi."
              className="input-sharp mt-1"
            />
          </div>

          <div className="sm:col-span-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="spotlight-sub-en" className="text-xs font-medium text-ink">
                Subjudul Seksi · EN
              </label>
              <span className="font-sans text-[11px] text-ink-muted tabular-nums">
                {value.subtitleEn.length}/{HOMEPAGE_CONFIG_LIMITS.STUDIO_SPOTLIGHT_SUBTITLE_MAX_LEN}
              </span>
            </div>
            <input
              id="spotlight-sub-en"
              type="text"
              maxLength={HOMEPAGE_CONFIG_LIMITS.STUDIO_SPOTLIGHT_SUBTITLE_MAX_LEN}
              disabled={disabled}
              value={value.subtitleEn}
              onChange={(e) => onChange({ ...value, subtitleEn: e.target.value })}
              placeholder="Default: Featured silhouettes curated across categories and signature series."
              className="input-sharp mt-1"
            />
          </div>
        </div>
      </div>

      {/* 2. Mode Tampilan & Batas Kartu */}
      <div className="grid gap-3 rounded-sm border border-line bg-surface p-4 sm:grid-cols-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
            Mode Tampilan
          </p>
          <div className="mt-1.5 grid grid-cols-2 rounded-sm border border-line-strong bg-parchment/40 p-0.5">
            {(
              [
                { id: 'HORIZONTAL_RUNWAY', label: 'Horizontal Runway' },
                { id: 'GRID_4_COL', label: 'Grid Editorial 4 Kolom' },
              ] as const
            ).map((opt) => {
              const isActive = value.displayMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={disabled}
                  onClick={() =>
                    onChange({
                      ...value,
                      displayMode: opt.id as HomepageStudioSpotlightDisplayMode,
                    })
                  }
                  className={`min-h-[36px] rounded-[2px] px-2 py-1 text-[11px] font-semibold transition-colors ${
                    isActive ? 'bg-ink text-white' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
            Batas Kartu Tampil
          </p>
          <div className="mt-1.5 grid grid-cols-4 rounded-sm border border-line-strong bg-parchment/40 p-0.5">
            {HOMEPAGE_RUNWAY_CARD_LIMITS.map((limit) => {
              const isActive = value.cardLimit === limit;
              return (
                <button
                  key={limit}
                  type="button"
                  disabled={disabled}
                  onClick={() =>
                    onChange({
                      ...value,
                      cardLimit: limit as HomepageRunwayCardLimit,
                    })
                  }
                  className={`min-h-[36px] rounded-[2px] px-1.5 py-1 text-[11px] font-semibold tabular-nums transition-colors ${
                    isActive ? 'bg-ink text-white' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {limit === 12 ? 'Semua' : `${limit} kartu`}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 3. Pemilih Model Lintas Koleksi */}
      <div className="space-y-3 rounded-sm border border-line bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-ink">
              Kurasi Model Lintas Koleksi ({value.curatedModelSlugs.length}/
              {HOMEPAGE_CONFIG_LIMITS.STUDIO_SPOTLIGHT_MAX_MODELS})
            </h3>
            <p className="mt-0.5 text-xs text-ink-muted">
              {value.curatedModelSlugs.length === 0
                ? 'Mode Otomatis: Beranda meracik campuran siluet lintas kategori (T-Shirt, Hoodie, Sweatshirt) secara seimbang.'
                : 'Mode Kurasi Manual: Hanya model yang dicentang di bawah yang tampil sesuai urutan pilihan.'}
            </p>
          </div>

          {value.curatedModelSlugs.length > 0 ? (
            <button
              type="button"
              disabled={disabled}
              onClick={() => onChange({ ...value, curatedModelSlugs: [] })}
              className="text-xs font-semibold text-crimson underline underline-offset-2 hover:text-crimson-hover"
            >
              Reset Otomatis
            </button>
          ) : null}
        </div>

        {/* Urutan Pilihan Saat Ini */}
        {value.curatedModelSlugs.length > 0 ? (
          <div className="space-y-1.5 rounded-sm border border-line bg-parchment/45 p-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
              Urutan Tampil di Seksi Ini
            </p>
            <div className="flex flex-wrap gap-1.5">
              {value.curatedModelSlugs.map((slug, idx) => {
                const model = modelBySlug.get(slug);
                return (
                  <div
                    key={slug}
                    className="inline-flex items-center gap-1.5 rounded-sm border border-line bg-surface px-2 py-1 text-[11px] text-ink"
                  >
                    <span className="max-w-[160px] truncate font-medium">
                      {idx + 1}. {model ? model.name : `${slug} (nonaktif)`}
                    </span>
                    <button
                      type="button"
                      disabled={disabled || idx === 0}
                      aria-label={`Naikkan ${model?.name ?? slug}`}
                      onClick={() =>
                        onChange({
                          ...value,
                          curatedModelSlugs: moveSlug(value.curatedModelSlugs, idx, -1),
                        })
                      }
                      className="inline-flex h-5 w-5 min-h-0 items-center justify-center rounded-[2px] text-ink-muted hover:bg-parchment hover:text-ink disabled:opacity-30"
                    >
                      <ArrowUp size={11} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={disabled || idx === value.curatedModelSlugs.length - 1}
                      aria-label={`Turunkan ${model?.name ?? slug}`}
                      onClick={() =>
                        onChange({
                          ...value,
                          curatedModelSlugs: moveSlug(value.curatedModelSlugs, idx, 1),
                        })
                      }
                      className="inline-flex h-5 w-5 min-h-0 items-center justify-center rounded-[2px] text-ink-muted hover:bg-parchment hover:text-ink disabled:opacity-30"
                    >
                      <ArrowDown size={11} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={disabled}
                      aria-label={`Hapus ${model?.name ?? slug}`}
                      onClick={() => toggleModelSlug(slug)}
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

        {/* Filter Pencarian + Kategori + Koleksi */}
        <div className="grid gap-2 sm:grid-cols-3">
          <div className="relative">
            <Search
              size={14}
              aria-hidden="true"
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted"
            />
            <input
              type="text"
              value={searchQuery}
              disabled={disabled}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari model..."
              aria-label="Cari model Pilihan Studio"
              className="input-sharp min-h-[38px] py-1.5 pl-8 pr-7 text-xs"
            />
            {searchQuery ? (
              <button
                type="button"
                aria-label="Hapus pencarian"
                onClick={() => setSearchQuery('')}
                className="absolute right-1.5 top-1/2 inline-flex h-6 w-6 min-h-0 -translate-y-1/2 items-center justify-center text-ink-muted hover:text-ink"
              >
                <X size={12} aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <select
            aria-label="Filter kategori"
            disabled={disabled}
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="input-sharp min-h-[38px] py-1.5 text-xs"
          >
            <option value="ALL">Semua Kategori</option>
            {activeCategories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter koleksi"
            disabled={disabled}
            value={collectionFilter}
            onChange={(e) => setCollectionFilter(e.target.value)}
            className="input-sharp min-h-[38px] py-1.5 text-xs"
          >
            <option value="ALL">Semua Koleksi</option>
            {activeCollections.map((col) => (
              <option key={col.id} value={col.id}>
                {col.name}
              </option>
            ))}
          </select>
        </div>

        {/* Checklist Model */}
        {filteredModels.length === 0 ? (
          <div className="rounded-sm border border-dashed border-line-strong bg-parchment/40 p-4 text-center text-xs text-ink-muted">
            Tidak ada model aktif yang cocok dengan filter saat ini.
          </div>
        ) : (
          <div className="grid max-h-64 grid-cols-1 gap-2 overflow-y-auto overflow-x-hidden pr-1 sm:grid-cols-2">
            {filteredModels.map((model) => {
              const checked = selectedSet.has(model.slug);
              const limitReached =
                !checked &&
                value.curatedModelSlugs.length >=
                  HOMEPAGE_CONFIG_LIMITS.STUDIO_SPOTLIGHT_MAX_MODELS;
              const thumbUrl =
                model.imageUrl ??
                model.colorVariants.find((v) => v.isActive && v.imageUrl)?.imageUrl ??
                null;

              return (
                <label
                  key={model.id}
                  className={`flex min-w-0 cursor-pointer items-center gap-2.5 overflow-hidden rounded-sm border px-2.5 py-2 transition-colors ${
                    checked
                      ? 'border-ink bg-parchment/70'
                      : 'border-line bg-surface hover:border-line-strong'
                  } ${limitReached || disabled ? 'cursor-not-allowed opacity-50' : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={disabled || limitReached}
                    onChange={() => toggleModelSlug(model.slug)}
                    className="h-3.5 w-3.5 shrink-0 accent-ink"
                  />
                  <div className="h-9 w-9 shrink-0 overflow-hidden rounded-sm border border-line bg-stone">
                    {thumbUrl ? (
                      <img src={thumbUrl} alt={model.name} className="h-full w-full object-cover" />
                    ) : null}
                  </div>
                  <div className="min-w-0 flex-1 overflow-hidden">
                    <p className="truncate text-xs font-semibold text-ink">{model.name}</p>
                    <p className="truncate text-[10px] text-ink-muted">
                      {[model.category?.name, model.collection?.name].filter(Boolean).join(' · ') ||
                        model.slug}
                    </p>
                  </div>
                </label>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
