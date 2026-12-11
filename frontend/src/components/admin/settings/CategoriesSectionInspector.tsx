import {
  HOMEPAGE_CONFIG_LIMITS,
  type CatalogCategoryDto,
  type GarmentModelDto,
  type HomepageCategoriesConfigDto,
  type HomepageCurationMode,
} from '@yng/shared';
import { ArrowDown, ArrowUp, Copy, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { getAutoCategories, resolveCategoryCoverImage } from '../../../utils/homepageVisuals';

interface CategoriesSectionInspectorProps {
  value: HomepageCategoriesConfigDto;
  categories: readonly CatalogCategoryDto[];
  models: readonly GarmentModelDto[];
  disabled?: boolean;
  onChange: (next: HomepageCategoriesConfigDto) => void;
}

export function CategoriesSectionInspector({
  value,
  categories,
  models,
  disabled = false,
  onChange,
}: CategoriesSectionInspectorProps) {
  const [pendingSlug, setPendingSlug] = useState('');

  const activeModels = useMemo(() => models.filter((m) => m.isActive), [models]);

  const activeCategories = useMemo(
    () =>
      categories
        .filter((cat) => cat.isActive)
        .slice()
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    [categories]
  );

  const autoCategories = useMemo(
    () => getAutoCategories(activeCategories, activeModels),
    [activeCategories, activeModels]
  );

  const categoryBySlug = useMemo(
    () => new Map(activeCategories.map((cat) => [cat.slug, cat])),
    [activeCategories]
  );

  const availableToAdd = useMemo(
    () => activeCategories.filter((cat) => !value.categorySlugs.includes(cat.slug)),
    [activeCategories, value.categorySlugs]
  );

  function setMode(mode: HomepageCurationMode) {
    if (mode === 'MANUAL' && value.categorySlugs.length === 0 && autoCategories.length > 0) {
      onChange({
        ...value,
        mode,
        categorySlugs: autoCategories.map((cat) => cat.slug),
      });
      return;
    }
    onChange({ ...value, mode });
  }

  function handleSeedFromAuto() {
    if (autoCategories.length === 0) return;
    onChange({
      ...value,
      categorySlugs: autoCategories.map((cat) => cat.slug),
    });
  }

  function handleAddCategory() {
    if (!pendingSlug || value.categorySlugs.length >= HOMEPAGE_CONFIG_LIMITS.CATEGORIES_MAX_ITEMS) {
      return;
    }
    if (value.categorySlugs.includes(pendingSlug)) return;
    onChange({
      ...value,
      categorySlugs: [...value.categorySlugs, pendingSlug],
    });
    setPendingSlug('');
  }

  function handleMove(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= value.categorySlugs.length) return;
    const nextSlugs = [...value.categorySlugs];
    const current = nextSlugs[index];
    const swapped = nextSlugs[target];
    if (!current || !swapped) return;
    nextSlugs[index] = swapped;
    nextSlugs[target] = current;
    onChange({ ...value, categorySlugs: nextSlugs });
  }

  function handleRemove(slug: string) {
    const nextCover = { ...value.coverModelSlugs };
    delete nextCover[slug];
    onChange({
      ...value,
      categorySlugs: value.categorySlugs.filter((item) => item !== slug),
      coverModelSlugs: nextCover,
    });
  }

  function handleCoverChange(categorySlug: string, modelSlug: string) {
    const nextCover = { ...value.coverModelSlugs };
    if (!modelSlug) {
      delete nextCover[categorySlug];
    } else {
      nextCover[categorySlug] = modelSlug;
    }
    onChange({ ...value, coverModelSlugs: nextCover });
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-muted">
          Sumber Strip 3 Kategori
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
            ? `Otomatis mengambil ${HOMEPAGE_CONFIG_LIMITS.CATEGORIES_MAX_ITEMS} kategori aktif teratas sesuai urutan Master Data.`
            : `Pilih dan urutkan maksimal ${HOMEPAGE_CONFIG_LIMITS.CATEGORIES_MAX_ITEMS} kategori aktif serta tentukan model sampul per kartu.`}
        </p>
      </div>

      {value.mode === 'AUTO' ? (
        <div className="space-y-2.5 rounded-sm border border-line bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink">
              Susunan Otomatis Saat Ini ({autoCategories.length}/
              {HOMEPAGE_CONFIG_LIMITS.CATEGORIES_MAX_ITEMS})
            </p>
            <span className="rounded-sm border border-line bg-parchment px-2 py-0.5 text-[11px] font-medium text-ink-muted">
              Hanya Baca
            </span>
          </div>

          {autoCategories.length > 0 ? (
            <ul className="space-y-2">
              {autoCategories.map((cat, idx) => (
                <li
                  key={cat.id}
                  className="flex items-center justify-between gap-3 rounded-sm border border-line bg-parchment/35 px-3 py-2"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="font-sans text-xs font-semibold text-crimson">0{idx + 1}</span>
                    <div className="h-10 w-10 shrink-0 overflow-hidden rounded-sm border border-line bg-stone">
                      {cat.coverImageUrl ? (
                        <img
                          src={cat.coverImageUrl}
                          alt={cat.name}
                          className="h-full w-full object-cover"
                        />
                      ) : null}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">{cat.name}</p>
                      <p className="font-sans text-[11px] text-ink-muted tabular-nums">
                        {cat.activeModelCount ?? 0} model aktif
                      </p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-sm border border-dashed border-line-strong bg-parchment/40 p-3 text-xs text-ink-muted">
              Belum ada kategori aktif di Master Data.
            </p>
          )}
        </div>
      ) : null}

      {value.mode === 'MANUAL' ? (
        <div className="space-y-3 rounded-sm border border-line bg-surface p-4">
          <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink">
            Kategori Unggulan ({value.categorySlugs.length}/
            {HOMEPAGE_CONFIG_LIMITS.CATEGORIES_MAX_ITEMS})
          </p>

          {value.categorySlugs.length < HOMEPAGE_CONFIG_LIMITS.CATEGORIES_MAX_ITEMS ? (
            <div className="flex flex-col gap-2 sm:flex-row">
              <select
                aria-label="Pilih kategori aktif"
                disabled={disabled || availableToAdd.length === 0}
                value={pendingSlug}
                onChange={(e) => setPendingSlug(e.target.value)}
                className="input-sharp flex-1"
              >
                <option value="">
                  {availableToAdd.length > 0
                    ? '-- Pilih kategori aktif --'
                    : 'Semua kategori aktif sudah dipilih'}
                </option>
                {availableToAdd.map((cat) => (
                  <option key={cat.id} value={cat.slug}>
                    {cat.name} ({cat.activeModelCount ?? 0} model)
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={disabled || !pendingSlug}
                onClick={handleAddCategory}
                className="btn-secondary shrink-0 gap-1.5 px-4"
              >
                <Plus size={15} aria-hidden="true" />
                <span>Tambah</span>
              </button>
            </div>
          ) : null}

          {value.categorySlugs.length === 0 ? (
            <div className="flex flex-col items-start gap-3 rounded-sm border border-dashed border-line-strong bg-parchment/50 p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-ink-muted">
                Belum ada kategori yang dipilih. Saat disimpan kosong, Beranda memakai urutan
                otomatis.
              </p>
              {autoCategories.length > 0 ? (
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
              {value.categorySlugs.map((slug, index) => {
                const cat = categoryBySlug.get(slug);
                const selectedCoverSlug = value.coverModelSlugs[slug] ?? '';
                const categoryModels = cat
                  ? activeModels
                      .filter((m) => m.categoryId === cat.id)
                      .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
                  : [];
                const coverUrl = cat
                  ? resolveCategoryCoverImage(cat, categoryModels, selectedCoverSlug)
                  : null;

                return (
                  <li
                    key={slug}
                    className="flex flex-col gap-3 rounded-sm border border-line bg-parchment/40 p-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="h-12 w-12 shrink-0 overflow-hidden rounded-sm border border-line bg-stone">
                          {coverUrl ? (
                            <img
                              src={coverUrl}
                              alt={cat?.name ?? slug}
                              className="h-full w-full object-cover"
                            />
                          ) : null}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-sans text-xs font-semibold text-crimson">
                              0{index + 1}
                            </span>
                            <p className="truncate text-sm font-semibold text-ink">
                              {cat ? cat.name : `Kategori tidak aktif (${slug})`}
                            </p>
                          </div>
                          {cat ? (
                            <p className="mt-1 font-sans text-[11px] text-ink-muted tabular-nums">
                              {cat.activeModelCount ?? categoryModels.length} model aktif
                            </p>
                          ) : (
                            <span className="mt-1 inline-block rounded-sm border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                              Kategori nonaktif / terhapus â€” diisi otomatis
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          aria-label={`Naikkan ${cat?.name ?? slug}`}
                          disabled={disabled || index === 0}
                          onClick={() => handleMove(index, -1)}
                          className="inline-flex h-9 w-9 min-h-0 items-center justify-center rounded-sm border border-line bg-surface text-ink hover:border-ink disabled:opacity-40"
                        >
                          <ArrowUp size={14} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Turunkan ${cat?.name ?? slug}`}
                          disabled={disabled || index === value.categorySlugs.length - 1}
                          onClick={() => handleMove(index, 1)}
                          className="inline-flex h-9 w-9 min-h-0 items-center justify-center rounded-sm border border-line bg-surface text-ink hover:border-ink disabled:opacity-40"
                        >
                          <ArrowDown size={14} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Hapus ${cat?.name ?? slug}`}
                          disabled={disabled}
                          onClick={() => handleRemove(slug)}
                          className="inline-flex h-9 w-9 min-h-0 items-center justify-center rounded-sm border border-line bg-surface text-rose-700 hover:border-rose-600 disabled:opacity-40"
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {cat && categoryModels.length > 0 ? (
                      <div className="grid gap-1.5 sm:grid-cols-12 sm:items-center">
                        <label
                          htmlFor={`cat-cover-${slug}`}
                          className="text-xs font-medium text-ink-muted sm:col-span-4"
                        >
                          Model Sampul Kategori
                        </label>
                        <select
                          id={`cat-cover-${slug}`}
                          disabled={disabled}
                          value={selectedCoverSlug}
                          onChange={(e) => handleCoverChange(slug, e.target.value)}
                          className="input-sharp sm:col-span-8"
                        >
                          <option value="">Otomatis (Model pertama yang berfoto)</option>
                          {categoryModels.map((model) => (
                            <option key={model.id} value={model.slug}>
                              {model.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : null}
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
