import {
  COLLECTION_STATUS,
  type CatalogCategoryDto,
  type CatalogCollectionDto,
  type GarmentModelDto,
  type HomepageConfigDto,
  type HomepageSectionId,
} from '@yng/shared';
import { ArrowRight, Layers, Lock, Package, PenTool, Printer, Tag, Truck } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  PUBLIC_DICTIONARIES,
  type Locale,
  type TranslationKey,
} from '../../../context/publicDictionary';
import { formatRupiah } from '../../../utils/formatRupiah';
import {
  resolveHomepageCategories,
  resolveHomepageCollectionChapters,
  resolveHomepageHeroSlides,
  resolveHomepageStudioSpotlight,
} from '../../../utils/homepageVisuals';

interface SectionLivePreviewProps {
  sectionId: HomepageSectionId;
  title: string;
  description: string;
  config: HomepageConfigDto;
  categories: readonly CatalogCategoryDto[];
  collections: readonly CatalogCollectionDto[];
  models: readonly GarmentModelDto[];
  previewLocale: Locale;
  onChangePreviewLocale: (locale: Locale) => void;
}

function translate(
  locale: Locale,
  key: TranslationKey,
  vars?: Record<string, string | number>
): string {
  let template = PUBLIC_DICTIONARIES[locale][key] ?? PUBLIC_DICTIONARIES.id[key];
  if (!vars) return template;
  for (const [k, v] of Object.entries(vars)) {
    template = template.replaceAll(`{${k}}`, String(v));
  }
  return template;
}

export function SectionLivePreview({
  sectionId,
  title,
  description,
  config,
  categories,
  collections,
  models,
  previewLocale,
  onChangePreviewLocale,
}: SectionLivePreviewProps) {
  const [heroPreviewIndex, setHeroPreviewIndex] = useState(0);

  const activeModels = useMemo(() => models.filter((m) => m.isActive), [models]);
  const activeCategories = useMemo(() => categories.filter((c) => c.isActive), [categories]);
  const activeCollections = useMemo(
    () => collections.filter((c) => c.isActive && c.status === COLLECTION_STATUS.ACTIVE),
    [collections]
  );

  const heroSlides = useMemo(
    () =>
      resolveHomepageHeroSlides(
        config.hero,
        activeCollections,
        activeModels,
        translate(previewLocale, 'home.hero.eyebrowShort')
      ),
    [activeCollections, activeModels, config.hero, previewLocale]
  );

  const resolvedCategories = useMemo(
    () => resolveHomepageCategories(config.categories, activeCategories, activeModels),
    [activeCategories, activeModels, config.categories]
  );

  const { majorChapters, capsuleDrops } = useMemo(
    () =>
      resolveHomepageCollectionChapters(config.collectionChapters, activeCollections, activeModels),
    [activeCollections, activeModels, config.collectionChapters]
  );

  const studioSpotlight = useMemo(
    () => resolveHomepageStudioSpotlight(config.studioSpotlight, activeModels, activeCategories),
    [activeCategories, activeModels, config.studioSpotlight]
  );

  const safeHeroIdx = heroSlides.length > 0 ? heroPreviewIndex % heroSlides.length : 0;
  const activeHeroSlide = heroSlides[safeHeroIdx] ?? null;

  const heroEyebrow =
    (previewLocale === 'en' ? config.hero.eyebrowEn : config.hero.eyebrowId).trim() ||
    translate(previewLocale, 'home.hero.eyebrowShort');
  const heroHeadline =
    (previewLocale === 'en' ? config.hero.headlineEn : config.hero.headlineId).trim() ||
    translate(previewLocale, 'home.hero.displayHeadline');

  const capsuleHeading =
    (previewLocale === 'en' ? config.capsuleDrops.titleEn : config.capsuleDrops.titleId).trim() ||
    translate(previewLocale, 'home.capsule.heading');

  const calloutTitle =
    (previewLocale === 'en'
      ? config.catalogCallout.titleEn
      : config.catalogCallout.titleId
    ).trim() ||
    translate(previewLocale, 'home.callout.title', {
      count: activeModels.length > 0 ? activeModels.length : 79,
    });
  const calloutSubtitle =
    (previewLocale === 'en'
      ? config.catalogCallout.subtitleEn
      : config.catalogCallout.subtitleId
    ).trim() || translate(previewLocale, 'home.callout.subtitle');

  const spotlightTitle =
    (previewLocale === 'en'
      ? config.studioSpotlight.titleEn
      : config.studioSpotlight.titleId
    ).trim() || translate(previewLocale, 'home.studioSpotlight.title');
  const spotlightSubtitle =
    (previewLocale === 'en'
      ? config.studioSpotlight.subtitleEn
      : config.studioSpotlight.subtitleId
    ).trim() || translate(previewLocale, 'home.studioSpotlight.subtitle');

  return (
    <div className="rounded-sm border border-line bg-parchment/45 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-sans text-[11px] font-semibold uppercase tracking-[0.06em] text-ink">
              <span className="h-1.5 w-1.5 rounded-full bg-crimson" aria-hidden="true" />
              <span>Pratinjau Langsung</span>
            </span>
            <span className="text-ink-muted">·</span>
            <p className="truncate font-display text-sm font-semibold text-ink">{title}</p>
          </div>
          <p className="mt-0.5 text-xs text-ink-muted">{description}</p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-sm border border-line bg-surface px-2 py-1 text-[11px] font-medium text-ink-muted">
            <Lock size={11} aria-hidden="true" />
            <span className="hidden sm:inline">Struktur Terkunci</span>
          </span>

          <div
            role="group"
            aria-label="Bahasa pratinjau"
            className="inline-flex rounded-sm border border-line-strong bg-surface p-0.5"
          >
            <button
              type="button"
              onClick={() => onChangePreviewLocale('id')}
              className={`min-h-[26px] rounded-[2px] px-2 font-sans text-[11px] font-semibold transition-colors ${
                previewLocale === 'id' ? 'bg-ink text-white' : 'text-ink-muted hover:text-ink'
              }`}
            >
              ID
            </button>
            <button
              type="button"
              onClick={() => onChangePreviewLocale('en')}
              className={`min-h-[26px] rounded-[2px] px-2 font-sans text-[11px] font-semibold transition-colors ${
                previewLocale === 'en' ? 'bg-ink text-white' : 'text-ink-muted hover:text-ink'
              }`}
            >
              EN
            </button>
          </div>
        </div>
      </div>

      {/* 1. Hero Full-Bleed & Mosaic 2x2 */}
      {sectionId === 'hero' ? (
        activeHeroSlide ? (
          <div className="overflow-hidden rounded-sm border border-white/10 bg-obsidian text-white">
            <div className="grid grid-cols-1 sm:grid-cols-12">
              <div className="relative min-h-[210px] overflow-hidden bg-obsidian sm:col-span-7 sm:min-h-[240px]">
                <img
                  src={activeHeroSlide.mainTile.imageUrl}
                  alt={activeHeroSlide.mainTile.title}
                  className="h-full w-full object-cover object-center"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-obsidian/95 via-obsidian/65 to-transparent"
                />
                <div className="absolute inset-x-0 bottom-0 z-10 flex min-w-0 flex-col items-start gap-2 p-4">
                  <p className="font-sans text-[10px] font-medium uppercase tracking-[0.14em] text-white/75">
                    {heroEyebrow}
                  </p>
                  <p className="font-display text-lg font-extrabold leading-[1.02] tracking-[-0.03em] text-white sm:text-xl">
                    {heroHeadline}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="rounded-sm bg-crimson px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-white">
                      {translate(previewLocale, 'home.hero.ctaLabShort')}
                    </span>
                    <span className="rounded-sm border border-white/60 bg-obsidian/45 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-white">
                      {translate(previewLocale, 'home.hero.ctaCatalogShort')}
                    </span>
                  </div>

                  {heroSlides.length > 1 ? (
                    <div className="flex max-w-full flex-nowrap items-center gap-1.5 overflow-x-auto pt-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                      {heroSlides.map((slide, idx) => {
                        const isActive = idx === safeHeroIdx;
                        return (
                          <button
                            key={slide.id}
                            type="button"
                            onClick={() => setHeroPreviewIndex(idx)}
                            className={`min-h-[26px] shrink-0 whitespace-nowrap rounded-sm border px-2 py-0.5 font-sans text-[10px] font-semibold tracking-[0.04em] transition-colors ${
                              isActive
                                ? 'border-crimson bg-crimson text-white'
                                : 'border-white/25 bg-obsidian/75 text-white/80 hover:border-white/60 hover:text-white'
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

              <div className="grid aspect-square grid-cols-2 grid-rows-2 gap-[2px] bg-obsidian sm:col-span-5 sm:aspect-auto sm:h-[240px]">
                {activeHeroSlide.mosaicTiles.map((tile) => (
                  <div key={tile.key} className="overflow-hidden bg-obsidian-elevated">
                    <img
                      src={tile.imageUrl}
                      alt={tile.title}
                      className="h-full w-full object-cover object-center"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-sm border border-dashed border-line-strong bg-surface p-6 text-center text-xs text-ink-muted">
            Belum ada model atau koleksi aktif berfoto untuk pratinjau Hero.
          </div>
        )
      ) : null}

      {/* 2. Strip 3 Kategori */}
      {sectionId === 'categories' ? (
        resolvedCategories.length > 0 ? (
          <div className="rounded-sm border border-line bg-parchment p-3">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <p className="font-display text-sm font-bold text-ink">
                {translate(previewLocale, 'home.categoryHeading')}
              </p>
              <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                {translate(previewLocale, 'home.viewAll')}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {resolvedCategories.map((cat) => (
                <div
                  key={cat.id}
                  className="relative aspect-square overflow-hidden rounded-sm bg-obsidian"
                >
                  {cat.coverImageUrl ? (
                    <img
                      src={cat.coverImageUrl}
                      alt={cat.name}
                      className="h-full w-full object-cover object-center"
                    />
                  ) : (
                    <div className="h-full w-full bg-obsidian-elevated" />
                  )}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-obsidian/85 via-obsidian/20 to-transparent"
                  />
                  <div className="absolute inset-x-0 bottom-0 p-2.5">
                    <p className="truncate font-display text-xs font-bold uppercase tracking-[0.05em] text-white">
                      {cat.name}
                    </p>
                    <p className="font-sans text-[10px] text-white/80 tabular-nums">
                      {cat.activeModelCount ?? 0} model
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="rounded-sm border border-dashed border-line-strong bg-surface p-6 text-center text-xs text-ink-muted">
            Belum ada kategori aktif untuk dipratinjau.
          </div>
        )
      ) : null}

      {/* 3. Kurasi Pilihan Studio */}
      {sectionId === 'studio_spotlight' ? (
        studioSpotlight.tiles.length > 0 ? (
          <div className="space-y-2.5 rounded-sm border border-line bg-parchment p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-sans text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
                  {translate(previewLocale, 'home.studioSpotlight.eyebrow')}
                </p>
                <p className="truncate font-display text-sm font-bold uppercase text-ink">
                  {spotlightTitle}
                </p>
                <p className="truncate text-[11px] text-ink-muted">{spotlightSubtitle}</p>
              </div>
              <span className="shrink-0 rounded-sm bg-obsidian px-2 py-0.5 text-[10px] font-semibold text-white">
                {studioSpotlight.displayMode === 'HORIZONTAL_RUNWAY'
                  ? `Runway · ${studioSpotlight.tiles.length} kartu`
                  : `Grid 4 Kolom · ${studioSpotlight.tiles.length} kartu`}
              </span>
            </div>

            {studioSpotlight.displayMode === 'HORIZONTAL_RUNWAY' ? (
              <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                {studioSpotlight.tiles.map((tile) => (
                  <div
                    key={tile.key}
                    className="w-24 shrink-0 rounded-sm border border-line bg-surface p-1"
                  >
                    <div className="aspect-[4/5] overflow-hidden rounded-[2px] bg-stone">
                      <img
                        src={tile.imageUrl}
                        alt={tile.title}
                        className="h-full w-full object-cover object-center"
                      />
                    </div>
                    <p className="mt-1 truncate text-[10px] font-medium text-ink">{tile.title}</p>
                    <p className="font-sans text-[9px] text-ink-muted tabular-nums">
                      {formatRupiah(tile.model.basePrice)}
                    </p>
                  </div>
                ))}
                {studioSpotlight.hasMoreItems ? (
                  <div className="flex w-24 shrink-0 flex-col justify-between rounded-sm bg-obsidian p-2 text-white">
                    <span className="h-[2px] w-4 bg-crimson" />
                    <p className="font-display text-[10px] font-bold uppercase leading-tight">
                      Explore All {studioSpotlight.totalCatalogModels} →
                    </p>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {studioSpotlight.tiles.map((tile) => (
                  <div key={tile.key} className="rounded-sm border border-line bg-surface p-1">
                    <div className="aspect-square overflow-hidden rounded-[2px] bg-stone">
                      <img
                        src={tile.imageUrl}
                        alt={tile.title}
                        className="h-full w-full object-cover object-center"
                      />
                    </div>
                    <p className="mt-1 truncate text-[10px] font-medium text-ink">{tile.title}</p>
                    <p className="font-sans text-[9px] text-ink-muted tabular-nums">
                      {formatRupiah(tile.model.basePrice)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-sm border border-dashed border-line-strong bg-surface p-6 text-center text-xs text-ink-muted">
            Belum ada model aktif berfoto untuk dipratinjau.
          </div>
        )
      ) : null}

      {/* 4. Bab Koleksi (Runway & Grid 50/50) */}
      {sectionId === 'collection_chapters' ? (
        majorChapters.length > 0 ? (
          <div className="max-h-[420px] space-y-4 overflow-y-auto rounded-sm border border-line bg-parchment p-3">
            {majorChapters.map((chapter, idx) => {
              if (chapter.displayMode === 'HORIZONTAL_RUNWAY') {
                return (
                  <div
                    key={chapter.collection.id}
                    className="space-y-2 rounded-sm border border-line bg-surface p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="font-display text-xs font-bold uppercase text-ink">
                          {chapter.collection.name}
                        </p>
                        <p className="font-sans text-[10px] text-ink-muted tabular-nums">
                          Horizontal Runway · {chapter.displayTiles.length} kartu (batas{' '}
                          {chapter.runwayLimit === 12 ? 'Semua' : chapter.runwayLimit})
                        </p>
                      </div>
                      <span className="rounded-sm bg-obsidian px-2 py-0.5 text-[10px] font-semibold text-white">
                        Runway
                      </span>
                    </div>
                    <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                      {chapter.displayTiles.map((tile) => (
                        <div
                          key={tile.key}
                          className="w-24 shrink-0 rounded-sm border border-line p-1"
                        >
                          <div className="aspect-[4/5] overflow-hidden rounded-[2px] bg-stone">
                            <img
                              src={tile.imageUrl}
                              alt={tile.title}
                              className="h-full w-full object-cover object-center"
                            />
                          </div>
                          <p className="mt-1 truncate text-[10px] font-medium text-ink">
                            {tile.title}
                          </p>
                          <p className="font-sans text-[9px] text-ink-muted tabular-nums">
                            {formatRupiah(tile.model.basePrice)}
                          </p>
                        </div>
                      ))}
                      {chapter.hasMoreItems ? (
                        <div className="flex w-24 shrink-0 flex-col justify-between rounded-sm bg-obsidian p-2 text-white">
                          <span className="h-[2px] w-4 bg-crimson" />
                          <p className="font-display text-[10px] font-bold uppercase leading-tight">
                            Explore All{' '}
                            {chapter.isVariantExpanded
                              ? chapter.totalVisualCount
                              : chapter.modelCount}{' '}
                            →
                          </p>
                        </div>
                      ) : null}
                    </div>
                  </div>
                );
              }

              const featureTile = chapter.displayTiles[0];
              const gridTiles = chapter.displayTiles.slice(1, 5);
              const reverse = idx % 2 === 1;
              return (
                <div key={chapter.collection.id} className="grid grid-cols-2 gap-2.5">
                  <div
                    className={`relative min-h-[150px] overflow-hidden rounded-sm bg-obsidian ${
                      reverse ? 'order-2' : 'order-1'
                    }`}
                  >
                    {featureTile ? (
                      <img
                        src={featureTile.imageUrl}
                        alt={chapter.collection.name}
                        className="h-full w-full object-cover object-center"
                      />
                    ) : null}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-obsidian/90 via-obsidian/35 to-transparent"
                    />
                    <div className="absolute inset-x-0 bottom-0 p-3">
                      <p className="truncate font-display text-sm font-bold uppercase text-white">
                        {chapter.collection.name}
                      </p>
                      <p className="mt-0.5 font-sans text-[10px] text-white/80 tabular-nums">
                        {chapter.isVariantExpanded
                          ? `${chapter.tiles.length} warna`
                          : `${chapter.modelCount} model`}
                      </p>
                    </div>
                  </div>

                  <div className={`grid grid-cols-2 gap-1.5 ${reverse ? 'order-1' : 'order-2'}`}>
                    {gridTiles.map((tile) => (
                      <div key={tile.key} className="rounded-sm bg-surface p-1">
                        <div className="aspect-square overflow-hidden rounded-[2px] bg-stone">
                          <img
                            src={tile.imageUrl}
                            alt={tile.title}
                            className="h-full w-full object-cover object-center"
                          />
                        </div>
                        <p className="mt-1 truncate text-[10px] font-medium text-ink">
                          {tile.title}
                        </p>
                        <p className="font-sans text-[9px] text-ink-muted tabular-nums">
                          {formatRupiah(tile.model.basePrice)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-sm border border-dashed border-line-strong bg-surface p-6 text-center text-xs text-ink-muted">
            Belum ada koleksi aktif dengan minimal 5 visual unik untuk Bab Koleksi.
          </div>
        )
      ) : null}

      {/* 5. Pita Keunggulan Produksi & Grosir 12+ */}
      {sectionId === 'production_capabilities' ? (
        <div className="space-y-3 rounded-sm border border-line bg-parchment p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
            <div>
              <p className="font-sans text-[10px] font-semibold uppercase tracking-[0.08em] text-crimson">
                {translate(previewLocale, 'home.capabilities.eyebrow')}
              </p>
              <p className="font-display text-sm font-bold text-ink">
                {translate(previewLocale, 'home.capabilities.title')}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="rounded-sm bg-crimson px-2.5 py-1 text-[10px] font-semibold text-white">
                {translate(previewLocale, 'home.capabilities.ctaLab')} →
              </span>
              <span className="rounded-sm border border-ink bg-surface px-2.5 py-1 text-[10px] font-semibold text-ink">
                {translate(previewLocale, 'home.capabilities.ctaCatalog')} →
              </span>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div className="rounded-sm border border-line bg-surface p-2.5">
              <div className="flex items-center gap-1.5 text-crimson">
                <Tag size={13} aria-hidden="true" />
                <span className="text-[10px] font-semibold uppercase">
                  {translate(previewLocale, 'home.capabilities.card1Badge')}
                </span>
              </div>
              <p className="mt-1 font-display text-xs font-bold text-ink">
                {translate(previewLocale, 'home.capabilities.card1Title')}
              </p>
              <p className="mt-0.5 text-[10px] leading-relaxed text-ink-muted">
                {translate(previewLocale, 'home.capabilities.card1Body')}
              </p>
            </div>
            <div className="rounded-sm border border-line bg-surface p-2.5">
              <div className="flex items-center gap-1.5 text-crimson">
                <Printer size={13} aria-hidden="true" />
                <span className="text-[10px] font-semibold uppercase">
                  {translate(previewLocale, 'home.capabilities.card2Badge')}
                </span>
              </div>
              <p className="mt-1 font-display text-xs font-bold text-ink">
                {translate(previewLocale, 'home.capabilities.card2Title')}
              </p>
              <p className="mt-0.5 text-[10px] leading-relaxed text-ink-muted">
                {translate(previewLocale, 'home.capabilities.card2Body')}
              </p>
            </div>
            <div className="rounded-sm border border-line bg-surface p-2.5">
              <div className="flex items-center gap-1.5 text-crimson">
                <Package size={13} aria-hidden="true" />
                <span className="text-[10px] font-semibold uppercase">
                  {translate(previewLocale, 'home.capabilities.card3Badge')}
                </span>
              </div>
              <p className="mt-1 font-display text-xs font-bold text-ink">
                {translate(previewLocale, 'home.capabilities.card3Title')}
              </p>
              <p className="mt-0.5 text-[10px] leading-relaxed text-ink-muted">
                {translate(previewLocale, 'home.capabilities.card3Body')}
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {/* 4. Capsule & Limited Drops */}
      {sectionId === 'capsule_drops' ? (
        capsuleDrops.length > 0 ? (
          <div className="rounded-sm border border-line bg-parchment p-3">
            <p className="mb-2.5 font-display text-sm font-bold text-ink">{capsuleHeading}</p>
            {capsuleDrops.length === 1 ? (
              <div className="grid grid-cols-12 overflow-hidden rounded-sm border border-line bg-obsidian text-white">
                <div
                  className={`col-span-7 grid ${capsuleDrops[0].tiles.length === 1 ? 'grid-cols-1' : 'grid-cols-2'} gap-[2px] bg-obsidian-elevated`}
                >
                  {capsuleDrops[0].tiles.map((tile) => (
                    <div key={tile.key} className="aspect-[4/3] overflow-hidden">
                      <img
                        src={tile.imageUrl}
                        alt={tile.title}
                        className="h-full w-full object-cover object-center"
                      />
                    </div>
                  ))}
                </div>
                <div className="col-span-5 flex flex-col justify-between gap-2 p-3">
                  <div className="flex items-center gap-1.5">
                    <span className="h-[2px] w-4 bg-crimson" />
                    <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-neutral-300">
                      {translate(previewLocale, 'home.capsule.badge')}
                    </span>
                  </div>
                  <div>
                    <p className="font-display text-sm font-bold uppercase text-white">
                      {capsuleDrops[0].collection.name}
                    </p>
                    <p className="font-sans text-[10px] text-neutral-300 tabular-nums">
                      {capsuleDrops[0].tiles.length} visual
                    </p>
                  </div>
                  <span className="inline-flex w-fit items-center gap-1 rounded-sm bg-crimson px-2.5 py-1 text-[10px] font-semibold uppercase text-white">
                    <span>{translate(previewLocale, 'home.chapters.exploreSeries')}</span>
                    <ArrowRight size={11} aria-hidden="true" />
                  </span>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {capsuleDrops.map((drop) => (
                  <div
                    key={drop.collection.id}
                    className="relative aspect-[4/3] overflow-hidden rounded-sm bg-obsidian"
                  >
                    {drop.tiles[0] ? (
                      <img
                        src={drop.tiles[0].imageUrl}
                        alt={drop.collection.name}
                        className="h-full w-full object-cover object-center"
                      />
                    ) : null}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-obsidian/90 via-obsidian/30 to-transparent"
                    />
                    <div className="absolute inset-x-0 bottom-0 p-2.5">
                      <p className="truncate font-display text-xs font-bold uppercase text-white">
                        {drop.collection.name}
                      </p>
                      <p className="font-sans text-[10px] text-white/80 tabular-nums">
                        {drop.tiles.length} visual
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-sm border border-dashed border-line-strong bg-surface p-5 text-center text-xs text-ink-muted">
            Saat ini belum ada koleksi aktif berjumlah 1–4 visual. Judul kustom di bawah tetap
            tersimpan untuk rilis berikutnya.
          </div>
        )
      ) : null}

      {/* 5. Pita Ajakan Katalog */}
      {sectionId === 'catalog_callout' ? (
        <div className="flex flex-col justify-between gap-4 rounded-sm border border-white/10 bg-obsidian px-5 py-5 text-white sm:flex-row sm:items-center">
          <div className="min-w-0 space-y-1.5">
            <div className="flex items-center gap-2">
              <span aria-hidden="true" className="h-[2px] w-5 bg-crimson" />
              <p className="font-sans text-[10px] font-semibold uppercase tracking-[0.1em] text-neutral-300">
                {translate(previewLocale, 'home.callout.eyebrow')}
              </p>
            </div>
            <p className="font-display text-lg font-extrabold leading-tight tracking-[-0.02em] text-white">
              {calloutTitle}
            </p>
            <p className="text-xs leading-relaxed text-neutral-300">{calloutSubtitle}</p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-sm bg-crimson px-4 py-2 font-display text-[11px] font-semibold uppercase tracking-[0.06em] text-white">
            <span>{translate(previewLocale, 'home.callout.cta')}</span>
            <ArrowRight size={13} aria-hidden="true" />
          </span>
        </div>
      ) : null}

      {/* 6. Proses Studio */}
      {sectionId === 'studio_process' ? (
        <div className="grid grid-cols-1 gap-4 rounded-[2px] border border-line bg-parchment p-4 md:grid-cols-3 md:gap-0 md:divide-x md:divide-line">
          <div className="flex items-start gap-2.5 md:pr-4">
            <Layers size={16} strokeWidth={1.5} className="mt-0.5 shrink-0 text-crimson" />
            <div>
              <p className="font-display text-xs font-bold text-ink">
                {translate(previewLocale, 'home.step1Title')}
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">
                {translate(previewLocale, 'home.step1Body')}
              </p>
            </div>
          </div>
          <div className="flex items-start gap-2.5 md:px-4">
            <PenTool size={16} strokeWidth={1.5} className="mt-0.5 shrink-0 text-crimson" />
            <div>
              <p className="font-display text-xs font-bold text-ink">
                {translate(previewLocale, 'home.step2Title')}
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">
                {translate(previewLocale, 'home.step2Body')}
              </p>
            </div>
          </div>
          <div className="flex items-start gap-2.5 md:pl-4">
            <Truck size={16} strokeWidth={1.5} className="mt-0.5 shrink-0 text-crimson" />
            <div>
              <p className="font-display text-xs font-bold text-ink">
                {translate(previewLocale, 'home.step3Title')}
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">
                {translate(previewLocale, 'home.step3Body')}
              </p>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
