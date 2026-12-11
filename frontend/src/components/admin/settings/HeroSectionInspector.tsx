import {
  COLLECTION_STATUS,
  HOMEPAGE_CONFIG_LIMITS,
  type CatalogCollectionDto,
  type GarmentModelDto,
  type HomepageCurationMode,
  type HomepageHeroConfigDto,
} from '@yng/shared';
import { ArrowDown, ArrowUp, Copy, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { buildCollectionTiles, getAutoHeroCollectionBundles } from '../../../utils/homepageVisuals';

interface HeroSectionInspectorProps {
  value: HomepageHeroConfigDto;
  collections: readonly CatalogCollectionDto[];
  models: readonly GarmentModelDto[];
  disabled?: boolean;
  onChange: (next: HomepageHeroConfigDto) => void;
}

export function HeroSectionInspector({
  value,
  collections,
  models,
  disabled = false,
  onChange,
}: HeroSectionInspectorProps) {
  const [pendingSlug, setPendingSlug] = useState('');

  const activeModels = useMemo(() => models.filter((m) => m.isActive), [models]);

  const activeCollections = useMemo(
    () =>
      collections
        .filter((c) => c.isActive && c.status === COLLECTION_STATUS.ACTIVE)
        .slice()
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    [collections]
  );

  const autoHeroBundles = useMemo(
    () => getAutoHeroCollectionBundles(activeCollections, activeModels),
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
    if (mode === 'MANUAL' && value.collectionSlugs.length === 0 && autoHeroBundles.length > 0) {
      onChange({
        ...value,
        mode,
        collectionSlugs: autoHeroBundles.map((b) => b.collection.slug),
      });
      return;
    }
    onChange({ ...value, mode });
  }

  function handleSeedFromAuto() {
    if (autoHeroBundles.length === 0) return;
    onChange({
      ...value,
      collectionSlugs: autoHeroBundles.map((b) => b.collection.slug),
    });
  }

  function handleAddCollection() {
    if (
      !pendingSlug ||
      value.collectionSlugs.length >= HOMEPAGE_CONFIG_LIMITS.HERO_MAX_COLLECTIONS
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
    const nextSlugs = [...value.collectionSlugs];
    const current = nextSlugs[index];
    const swapped = nextSlugs[target];
    if (!current || !swapped) return;
    nextSlugs[index] = swapped;
    nextSlugs[target] = current;
    onChange({ ...value, collectionSlugs: nextSlugs });
  }

  function handleRemove(slug: string) {
    const nextCover = { ...value.coverModelSlugs };
    delete nextCover[slug];
    onChange({
      ...value,
      collectionSlugs: value.collectionSlugs.filter((item) => item !== slug),
      coverModelSlugs: nextCover,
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

  return (
    <div className="space-y-5">
      {/* Mode Kurasi */}
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-muted">
          Sumber Koleksi Sorotan Hero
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
            ? `Otomatis mengambil hingga ${HOMEPAGE_CONFIG_LIMITS.HERO_MAX_COLLECTIONS} koleksi teratas dari urutan Master Data yang memiliki minimal 5 foto/varian.`
            : `Pilih maksimal ${HOMEPAGE_CONFIG_LIMITS.HERO_MAX_COLLECTIONS} koleksi aktif terurut beserta model sampul utama (tiles[0]) pada panggung Hero.`}
        </p>
      </div>

      {/* Transparansi Mode Otomatis */}
      {value.mode === 'AUTO' ? (
        <div className="space-y-2.5 rounded-sm border border-line bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink">
              Susunan Otomatis Saat Ini ({autoHeroBundles.length}/
              {HOMEPAGE_CONFIG_LIMITS.HERO_MAX_COLLECTIONS})
            </p>
            <span className="rounded-sm border border-line bg-parchment px-2 py-0.5 text-[11px] font-medium text-ink-muted">
              Hanya Baca
            </span>
          </div>

          {autoHeroBundles.length > 0 ? (
            <ul className="space-y-2">
              {autoHeroBundles.map((bundle, idx) => (
                <li
                  key={bundle.collection.id}
                  className="flex items-center justify-between gap-3 rounded-sm border border-line bg-parchment/35 px-3 py-2"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="font-sans text-xs font-semibold text-crimson">0{idx + 1}</span>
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
                        {bundle.modelCount} model Â· {bundle.tiles.length} visual
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-sm border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                    Siap Hero
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-sm border border-dashed border-line-strong bg-parchment/40 p-3 text-xs text-ink-muted">
              Belum ada koleksi aktif dengan â‰¥ 5 visual unik. Sistem otomatis menampilkan model
              aktif terbaik sebagai fallback Hero.
            </p>
          )}
        </div>
      ) : null}

      {/* Override Teks Singkat ID / EN */}
      <div className="space-y-4 rounded-sm border border-line bg-parchment/30 p-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink">
            Teks Headline Hero (Opsional)
          </p>
          <p className="mt-0.5 text-xs text-ink-muted">
            Kosongkan untuk memakai teks bawaan studio. Batas karakter dikunci agar tipografi tidak
            pecah.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="hero-eyebrow-id" className="text-xs font-medium text-ink">
                Label Kecil (Eyebrow) Â· ID
              </label>
              <span className="font-sans text-[11px] text-ink-muted tabular-nums">
                {value.eyebrowId.length}/{HOMEPAGE_CONFIG_LIMITS.EYEBROW_MAX_LEN}
              </span>
            </div>
            <input
              id="hero-eyebrow-id"
              type="text"
              maxLength={HOMEPAGE_CONFIG_LIMITS.EYEBROW_MAX_LEN}
              disabled={disabled}
              value={value.eyebrowId}
              onChange={(e) => onChange({ ...value, eyebrowId: e.target.value })}
              placeholder="Bawaan: YNG STUDIO"
              className="input-sharp mt-1"
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="hero-eyebrow-en" className="text-xs font-medium text-ink">
                Label Kecil (Eyebrow) Â· EN
              </label>
              <span className="font-sans text-[11px] text-ink-muted tabular-nums">
                {value.eyebrowEn.length}/{HOMEPAGE_CONFIG_LIMITS.EYEBROW_MAX_LEN}
              </span>
            </div>
            <input
              id="hero-eyebrow-en"
              type="text"
              maxLength={HOMEPAGE_CONFIG_LIMITS.EYEBROW_MAX_LEN}
              disabled={disabled}
              value={value.eyebrowEn}
              onChange={(e) => onChange({ ...value, eyebrowEn: e.target.value })}
              placeholder="Default: YNG STUDIO"
              className="input-sharp mt-1"
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="hero-headline-id" className="text-xs font-medium text-ink">
                Headline Utama Â· ID
              </label>
              <span className="font-sans text-[11px] text-ink-muted tabular-nums">
                {value.headlineId.length}/{HOMEPAGE_CONFIG_LIMITS.HEADLINE_MAX_LEN}
              </span>
            </div>
            <input
              id="hero-headline-id"
              type="text"
              maxLength={HOMEPAGE_CONFIG_LIMITS.HEADLINE_MAX_LEN}
              disabled={disabled}
              value={value.headlineId}
              onChange={(e) => onChange({ ...value, headlineId: e.target.value })}
              placeholder="Bawaan: STREETWEAR, KUSTOM."
              className="input-sharp mt-1"
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="hero-headline-en" className="text-xs font-medium text-ink">
                Headline Utama Â· EN
              </label>
              <span className="font-sans text-[11px] text-ink-muted tabular-nums">
                {value.headlineEn.length}/{HOMEPAGE_CONFIG_LIMITS.HEADLINE_MAX_LEN}
              </span>
            </div>
            <input
              id="hero-headline-en"
              type="text"
              maxLength={HOMEPAGE_CONFIG_LIMITS.HEADLINE_MAX_LEN}
              disabled={disabled}
              value={value.headlineEn}
              onChange={(e) => onChange({ ...value, headlineEn: e.target.value })}
              placeholder="Default: STREETWEAR, CUSTOMIZED."
              className="input-sharp mt-1"
            />
          </div>
        </div>
      </div>

      {/* Kurasi Manual Koleksi Hero */}
      {value.mode === 'MANUAL' ? (
        <div className="space-y-3 rounded-sm border border-line bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink">
                Koleksi Sorotan Hero ({value.collectionSlugs.length}/
                {HOMEPAGE_CONFIG_LIMITS.HERO_MAX_COLLECTIONS})
              </p>
              <p className="mt-0.5 text-xs text-ink-muted">
                Setiap slide Hero butuh minimal 5 visual unik (1 utama + 4 mosaic) agar tanpa ruang
                kosong.
              </p>
            </div>
          </div>

          {value.collectionSlugs.length < HOMEPAGE_CONFIG_LIMITS.HERO_MAX_COLLECTIONS ? (
            <div className="flex flex-col gap-2 sm:flex-row">
              <select
                aria-label="Pilih koleksi untuk Hero"
                disabled={disabled || availableToAdd.length === 0}
                value={pendingSlug}
                onChange={(e) => setPendingSlug(e.target.value)}
                className="input-sharp flex-1"
              >
                <option value="">
                  {availableToAdd.length > 0
                    ? '-- Pilih koleksi aktif untuk ditambahkan --'
                    : 'Semua koleksi aktif sudah dipilih'}
                </option>
                {availableToAdd.map((col) => {
                  const bundle = buildCollectionTiles(col, activeModels);
                  return (
                    <option key={col.id} value={col.slug}>
                      {col.name} ({bundle.tiles.length} visual Â· {bundle.modelCount} model)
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
                susunan otomatis.
              </p>
              {autoHeroBundles.length > 0 ? (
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
                const isHeroReady = (bundle?.tiles.length ?? 0) >= 5;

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
                                  {bundle.modelCount} model Â· {bundle.tiles.length} visual
                                </span>
                                <span
                                  className={`rounded-sm border px-2 py-0.5 text-[11px] font-semibold ${
                                    isHeroReady
                                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                      : 'border-amber-200 bg-amber-50 text-amber-800'
                                  }`}
                                >
                                  {isHeroReady
                                    ? 'Siap Hero'
                                    : 'Kurang dari 5 visual â€” dilewati otomatis'}
                                </span>
                              </>
                            ) : (
                              <span className="rounded-sm border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                                Koleksi nonaktif / terhapus â€” dilewati otomatis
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
                          htmlFor={`hero-cover-${slug}`}
                          className="text-xs font-medium text-ink-muted sm:col-span-4"
                        >
                          Model Sampul Utama
                        </label>
                        <select
                          id={`hero-cover-${slug}`}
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
