import {
  COLLECTION_STATUS,
  normalizeHomepageConfig,
  type CatalogCategoryDto,
  type CatalogCollectionDto,
  type GarmentModelDto,
  type HomepageConfigDto,
  type HomepageSectionId,
} from '@yng/shared';
import { ArrowRight, Layers, Package, PenTool, Printer, Tag, Truck, X } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  PUBLIC_DICTIONARIES,
  type Locale,
  type TranslationKey,
} from '../../../context/publicDictionary';
import { useBodyScrollLock } from '../../../hooks/useBodyScrollLock';
import { useEscapeKey } from '../../../hooks/useEscapeKey';
import { formatRupiah } from '../../../utils/formatRupiah';
import {
  resolveHomepageCategories,
  resolveHomepageCollectionChapters,
  resolveHomepageHeroSlides,
  resolveHomepageStudioSpotlight,
} from '../../../utils/homepageVisuals';

interface HomepageDraftPreviewModalProps {
  open: boolean;
  draft: HomepageConfigDto;
  categories: readonly CatalogCategoryDto[];
  collections: readonly CatalogCollectionDto[];
  models: readonly GarmentModelDto[];
  initialLocale: Locale;
  onClose: () => void;
}

function tFor(locale: Locale, key: TranslationKey, vars?: Record<string, string | number>): string {
  let template = PUBLIC_DICTIONARIES[locale][key] ?? PUBLIC_DICTIONARIES.id[key];
  if (!vars) return template;
  for (const [k, v] of Object.entries(vars)) {
    template = template.replaceAll(`{${k}}`, String(v));
  }
  return template;
}

export function HomepageDraftPreviewModal({
  open,
  draft,
  categories,
  collections,
  models,
  initialLocale,
  onClose,
}: HomepageDraftPreviewModalProps) {
  const [locale, setLocale] = useState<Locale>(initialLocale);
  const [heroIdx, setHeroIdx] = useState(0);

  useEffect(() => {
    if (open) {
      setLocale(initialLocale);
    }
  }, [initialLocale, open]);

  useBodyScrollLock(open);
  useEscapeKey(open, onClose);

  const normalizedDraft = useMemo(() => normalizeHomepageConfig(draft), [draft]);
  const activeModels = useMemo(() => models.filter((m) => m.isActive), [models]);
  const activeCategories = useMemo(() => categories.filter((c) => c.isActive), [categories]);
  const activeCollections = useMemo(
    () => collections.filter((c) => c.isActive && c.status === COLLECTION_STATUS.ACTIVE),
    [collections]
  );

  const heroSlides = useMemo(
    () =>
      resolveHomepageHeroSlides(
        normalizedDraft.hero,
        activeCollections,
        activeModels,
        tFor(locale, 'home.hero.eyebrowShort')
      ),
    [activeCollections, activeModels, locale, normalizedDraft.hero]
  );

  const resolvedCategories = useMemo(
    () => resolveHomepageCategories(normalizedDraft.categories, activeCategories, activeModels),
    [activeCategories, activeModels, normalizedDraft.categories]
  );

  const { majorChapters, capsuleDrops } = useMemo(
    () =>
      resolveHomepageCollectionChapters(
        normalizedDraft.collectionChapters,
        activeCollections,
        activeModels
      ),
    [activeCollections, activeModels, normalizedDraft.collectionChapters]
  );

  const studioSpotlight = useMemo(
    () =>
      resolveHomepageStudioSpotlight(
        normalizedDraft.studioSpotlight,
        activeModels,
        activeCategories
      ),
    [activeCategories, activeModels, normalizedDraft.studioSpotlight]
  );

  if (!open) return null;

  const safeHeroIdx = heroSlides.length > 0 ? heroIdx % heroSlides.length : 0;
  const activeSlide = heroSlides[safeHeroIdx] ?? null;

  const heroEyebrow =
    (locale === 'en' ? normalizedDraft.hero.eyebrowEn : normalizedDraft.hero.eyebrowId).trim() ||
    tFor(locale, 'home.hero.eyebrowShort');
  const heroHeadline =
    (locale === 'en' ? normalizedDraft.hero.headlineEn : normalizedDraft.hero.headlineId).trim() ||
    tFor(locale, 'home.hero.displayHeadline');
  const capsuleHeading =
    (locale === 'en'
      ? normalizedDraft.capsuleDrops.titleEn
      : normalizedDraft.capsuleDrops.titleId
    ).trim() || tFor(locale, 'home.capsule.heading');
  const calloutTitle =
    (locale === 'en'
      ? normalizedDraft.catalogCallout.titleEn
      : normalizedDraft.catalogCallout.titleId
    ).trim() ||
    tFor(locale, 'home.callout.title', {
      count: activeModels.length > 0 ? activeModels.length : 79,
    });
  const calloutSubtitle =
    (locale === 'en'
      ? normalizedDraft.catalogCallout.subtitleEn
      : normalizedDraft.catalogCallout.subtitleId
    ).trim() || tFor(locale, 'home.callout.subtitle');
  const spotlightTitle =
    (locale === 'en'
      ? normalizedDraft.studioSpotlight.titleEn
      : normalizedDraft.studioSpotlight.titleId
    ).trim() || tFor(locale, 'home.studioSpotlight.title');
  const spotlightSubtitle =
    (locale === 'en'
      ? normalizedDraft.studioSpotlight.subtitleEn
      : normalizedDraft.studioSpotlight.subtitleId
    ).trim() || tFor(locale, 'home.studioSpotlight.subtitle');

  const enabledSections = normalizedDraft.sections.filter((section) => {
    if (section.id === 'hero') return true;
    if (!section.enabled) return false;
    if (section.id === 'studio_spotlight') return studioSpotlight.tiles.length > 0;
    if (section.id === 'collection_chapters') return majorChapters.length > 0;
    if (section.id === 'capsule_drops') return capsuleDrops.length > 0;
    return true;
  });

  const firstNonHeroSectionId = enabledSections.find((s) => s.id !== 'hero')?.id ?? null;

  function formatSubtitle(modelCount: number, isVariantExpanded: boolean, tileLen: number): string {
    if (isVariantExpanded) {
      return tFor(locale, tileLen === 1 ? 'home.count.colorSingular' : 'home.count.colorPlural', {
        count: tileLen,
      });
    }
    return tFor(locale, modelCount === 1 ? 'home.count.modelSingular' : 'home.count.modelPlural', {
      count: modelCount,
    });
  }

  function renderDraftSection(sectionId: HomepageSectionId): ReactNode {
    const needsTopPadding = sectionId === firstNonHeroSectionId;

    switch (sectionId) {
      case 'hero':
        return activeSlide ? (
          <section
            key="hero"
            className="w-full overflow-hidden border-b border-white/10 bg-obsidian text-white"
          >
            <div className="grid w-full grid-cols-1 items-stretch lg:min-h-[460px] lg:grid-cols-12">
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-obsidian sm:aspect-[16/10] lg:col-span-7 lg:aspect-auto lg:h-full">
                <img
                  src={activeSlide.mainTile.imageUrl}
                  alt={activeSlide.mainTile.title}
                  className="h-full w-full object-cover object-center"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-obsidian/95 via-obsidian/65 to-transparent"
                />
                <div className="absolute inset-x-0 bottom-0 z-10 flex w-full max-w-xl min-w-0 flex-col items-start gap-3.5 p-6 sm:p-8 lg:p-10">
                  <p className="font-sans text-xs font-medium uppercase tracking-[0.14em] text-white/75">
                    {heroEyebrow}
                  </p>
                  <h2 className="font-display text-3xl font-extrabold leading-[0.98] tracking-[-0.035em] text-white sm:text-4xl lg:text-5xl">
                    {heroHeadline}
                  </h2>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <span className="rounded-sm bg-crimson px-5 py-2.5 font-display text-xs font-semibold uppercase tracking-[0.08em] text-white">
                      {tFor(locale, 'home.hero.ctaLabShort')}
                    </span>
                    <span className="rounded-sm border border-white/70 bg-obsidian/40 px-5 py-2.5 font-display text-xs font-semibold uppercase tracking-[0.08em] text-white">
                      {tFor(locale, 'home.hero.ctaCatalogShort')}
                    </span>
                  </div>

                  {heroSlides.length > 1 ? (
                    <div className="flex max-w-full flex-nowrap items-center gap-2 overflow-x-auto pb-0.5 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                      {heroSlides.map((slide, idx) => {
                        const isActive = idx === safeHeroIdx;
                        return (
                          <button
                            key={slide.id}
                            type="button"
                            onClick={() => setHeroIdx(idx)}
                            className={`min-h-[36px] shrink-0 whitespace-nowrap rounded-sm border px-3 py-1.5 font-sans text-xs font-semibold tracking-[0.06em] transition-colors ${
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

              <div className="relative grid aspect-square grid-cols-2 grid-rows-2 gap-[2px] overflow-hidden bg-obsidian lg:col-span-5 lg:aspect-auto lg:h-full">
                {activeSlide.mosaicTiles.map((tile) => (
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
          </section>
        ) : null;

      case 'categories':
        return resolvedCategories.length > 0 ? (
          <section key="categories" className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
              <h3 className="font-display text-2xl font-bold tracking-[-0.025em] text-ink">
                {tFor(locale, 'home.categoryHeading')}
              </h3>
              <span className="font-sans text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted">
                {tFor(locale, 'home.viewAll')}
              </span>
            </div>
            <div
              className={
                resolvedCategories.length === 1
                  ? 'mx-auto grid max-w-md grid-cols-1 gap-4'
                  : resolvedCategories.length === 2
                    ? 'mx-auto grid max-w-3xl grid-cols-1 gap-4 sm:grid-cols-2'
                    : 'grid grid-cols-1 gap-4 sm:grid-cols-3'
              }
            >
              {resolvedCategories.map((cat) => (
                <div
                  key={cat.id}
                  className="relative aspect-square w-full overflow-hidden rounded-sm bg-obsidian"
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
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-obsidian/80 via-obsidian/20 to-transparent"
                  />
                  <div className="absolute inset-x-0 bottom-0 p-5">
                    <p className="font-display text-lg font-bold uppercase tracking-[0.06em] text-white">
                      {cat.name}
                    </p>
                    <p className="mt-1 font-sans text-xs text-white/80 tabular-nums">
                      {tFor(
                        locale,
                        (cat.activeModelCount ?? 0) === 1
                          ? 'home.count.modelSingular'
                          : 'home.count.modelPlural',
                        { count: cat.activeModelCount ?? 0 }
                      )}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ) : null;

      case 'studio_spotlight':
        return studioSpotlight.tiles.length > 0 ? (
          <section
            key="studio_spotlight"
            className={`mx-auto max-w-6xl px-4 pb-10 sm:px-6 lg:px-8 ${
              needsTopPadding ? 'pt-10' : ''
            }`}
          >
            <div className="mb-4 flex flex-wrap items-end justify-between gap-2 border-b border-line pb-3">
              <div>
                <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                  {tFor(locale, 'home.studioSpotlight.eyebrow')}
                </p>
                <h3 className="mt-1 font-display text-2xl font-bold uppercase tracking-tight text-ink">
                  {spotlightTitle}
                </h3>
                <p className="font-sans text-xs text-ink-muted">{spotlightSubtitle}</p>
              </div>
              <span className="font-sans text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted">
                {tFor(locale, 'home.studioSpotlight.viewAll')} →
              </span>
            </div>

            {studioSpotlight.displayMode === 'HORIZONTAL_RUNWAY' ? (
              <div className="no-scrollbar flex gap-4 overflow-x-auto pb-2">
                {studioSpotlight.tiles.map((tile) => (
                  <div
                    key={tile.key}
                    className="w-48 shrink-0 rounded-sm border border-line bg-surface p-2"
                  >
                    <div className="aspect-[4/5] w-full overflow-hidden rounded-sm bg-stone">
                      <img
                        src={tile.imageUrl}
                        alt={tile.title}
                        className="h-full w-full object-cover object-center"
                      />
                    </div>
                    <p className="mt-2 truncate font-sans text-sm font-medium text-ink">
                      {tile.title}
                    </p>
                    <p className="mt-0.5 font-sans text-xs text-ink-muted tabular-nums">
                      {formatRupiah(tile.model.basePrice)}
                    </p>
                  </div>
                ))}
                {studioSpotlight.hasMoreItems ? (
                  <div className="flex w-48 shrink-0 flex-col justify-between rounded-sm bg-obsidian p-4 text-white">
                    <span className="h-[2px] w-5 bg-crimson" />
                    <p className="font-display text-lg font-bold uppercase leading-tight">
                      Explore All {studioSpotlight.totalCatalogModels} Models →
                    </p>
                    <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-white/75">
                      {tFor(locale, 'home.studioSpotlight.viewAll')}
                    </span>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                {studioSpotlight.tiles.map((tile) => (
                  <div key={tile.key} className="rounded-sm border border-line bg-surface p-2">
                    <div className="aspect-square w-full overflow-hidden rounded-sm bg-stone">
                      <img
                        src={tile.imageUrl}
                        alt={tile.title}
                        className="h-full w-full object-cover object-center"
                      />
                    </div>
                    <p className="mt-2 truncate font-sans text-sm font-medium text-ink">
                      {tile.title}
                    </p>
                    <p className="mt-0.5 font-sans text-xs text-ink-muted tabular-nums">
                      {formatRupiah(tile.model.basePrice)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        ) : null;

      case 'collection_chapters':
        return (
          <section
            key="collection_chapters"
            className={`space-y-10 pb-10 ${needsTopPadding ? 'pt-10' : ''}`}
          >
            {majorChapters.map((chapter, idx) => {
              if (chapter.displayMode === 'HORIZONTAL_RUNWAY') {
                return (
                  <div
                    key={chapter.collection.id}
                    className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8"
                  >
                    <div className="mb-4 flex flex-wrap items-end justify-between gap-2 border-b border-line pb-3">
                      <div>
                        <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                          {tFor(locale, 'home.chapters.eyebrow')}
                        </p>
                        <h3 className="mt-1 font-display text-2xl font-bold uppercase tracking-tight text-ink">
                          {chapter.collection.name}
                        </h3>
                        <p className="font-sans text-xs text-ink-muted tabular-nums">
                          {formatSubtitle(
                            chapter.modelCount,
                            chapter.isVariantExpanded,
                            chapter.tiles.length
                          )}
                        </p>
                      </div>
                      <span className="font-sans text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted">
                        {tFor(locale, 'home.chapters.exploreSeries')} →
                      </span>
                    </div>

                    <div className="no-scrollbar flex gap-4 overflow-x-auto pb-2">
                      {chapter.displayTiles.map((tile) => (
                        <div
                          key={tile.key}
                          className="w-48 shrink-0 rounded-sm border border-line bg-surface p-2"
                        >
                          <div className="aspect-[4/5] w-full overflow-hidden rounded-sm bg-stone">
                            <img
                              src={tile.imageUrl}
                              alt={tile.title}
                              className="h-full w-full object-cover object-center"
                            />
                          </div>
                          <p className="mt-2 truncate font-sans text-sm font-medium text-ink">
                            {tile.title}
                          </p>
                          <p className="mt-0.5 font-sans text-xs text-ink-muted tabular-nums">
                            {formatRupiah(tile.model.basePrice)}
                          </p>
                        </div>
                      ))}

                      {chapter.hasMoreItems ? (
                        <div className="flex w-48 shrink-0 flex-col justify-between rounded-sm bg-obsidian p-4 text-white">
                          <span className="h-[2px] w-5 bg-crimson" />
                          <p className="font-display text-lg font-bold uppercase leading-tight">
                            {chapter.isVariantExpanded
                              ? `Explore All ${chapter.totalVisualCount} Colors →`
                              : `Explore All ${chapter.modelCount} Models →`}
                          </p>
                          <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-white/75">
                            {tFor(locale, 'home.chapters.exploreSeries')}
                          </span>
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
                <div key={chapter.collection.id} className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
                  <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-2">
                    <div
                      className={`relative min-h-[300px] overflow-hidden rounded-sm bg-obsidian ${
                        reverse ? 'lg:order-2' : 'lg:order-1'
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
                      <div className="absolute inset-x-0 bottom-0 flex flex-col items-start gap-1.5 p-6">
                        <h3 className="font-display text-2xl font-bold uppercase tracking-tight text-white">
                          {chapter.collection.name}
                        </h3>
                        <p className="font-sans text-xs text-white/80 tabular-nums">
                          {formatSubtitle(
                            chapter.modelCount,
                            chapter.isVariantExpanded,
                            chapter.tiles.length
                          )}
                        </p>
                      </div>
                    </div>

                    <div
                      className={`grid grid-cols-2 gap-4 ${reverse ? 'lg:order-1' : 'lg:order-2'}`}
                    >
                      {gridTiles.map((tile) => (
                        <div key={tile.key} className="flex flex-col">
                          <div className="aspect-square w-full overflow-hidden rounded-sm bg-stone">
                            <img
                              src={tile.imageUrl}
                              alt={tile.title}
                              className="h-full w-full object-cover object-center"
                            />
                          </div>
                          <p className="mt-2 truncate font-sans text-sm font-medium text-ink">
                            {tile.title}
                          </p>
                          <p className="mt-0.5 font-sans text-xs text-ink-muted tabular-nums">
                            {formatRupiah(tile.model.basePrice)}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </section>
        );

      case 'production_capabilities':
        return (
          <section
            key="production_capabilities"
            className={`mx-auto max-w-6xl px-4 pb-10 sm:px-6 lg:px-8 ${
              needsTopPadding ? 'pt-10' : ''
            }`}
          >
            <div className="rounded-sm border border-line bg-surface p-6 sm:p-8">
              <div className="flex flex-col justify-between gap-4 border-b border-line pb-5 md:flex-row md:items-end">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span aria-hidden="true" className="h-[2px] w-5 bg-crimson" />
                    <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                      {tFor(locale, 'home.capabilities.eyebrow')}
                    </p>
                  </div>
                  <h3 className="font-display text-2xl font-bold tracking-tight text-ink">
                    {tFor(locale, 'home.capabilities.title')}
                  </h3>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="rounded-sm bg-crimson px-4 py-2 font-display text-xs font-semibold uppercase tracking-[0.06em] text-white">
                    {tFor(locale, 'home.capabilities.ctaLab')} →
                  </span>
                  <span className="rounded-sm border border-ink px-4 py-2 font-display text-xs font-semibold uppercase tracking-[0.06em] text-ink">
                    {tFor(locale, 'home.capabilities.ctaCatalog')} →
                  </span>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="rounded-sm border border-line bg-parchment/50 p-4">
                  <div className="flex items-center gap-2 text-crimson">
                    <Tag size={15} aria-hidden="true" />
                    <span className="text-[11px] font-semibold uppercase tracking-[0.06em]">
                      {tFor(locale, 'home.capabilities.card1Badge')}
                    </span>
                  </div>
                  <p className="mt-2 font-display text-base font-bold text-ink">
                    {tFor(locale, 'home.capabilities.card1Title')}
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
                    {tFor(locale, 'home.capabilities.card1Body')}
                  </p>
                </div>

                <div className="rounded-sm border border-line bg-parchment/50 p-4">
                  <div className="flex items-center gap-2 text-crimson">
                    <Printer size={15} aria-hidden="true" />
                    <span className="text-[11px] font-semibold uppercase tracking-[0.06em]">
                      {tFor(locale, 'home.capabilities.card2Badge')}
                    </span>
                  </div>
                  <p className="mt-2 font-display text-base font-bold text-ink">
                    {tFor(locale, 'home.capabilities.card2Title')}
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
                    {tFor(locale, 'home.capabilities.card2Body')}
                  </p>
                </div>

                <div className="rounded-sm border border-line bg-parchment/50 p-4">
                  <div className="flex items-center gap-2 text-crimson">
                    <Package size={15} aria-hidden="true" />
                    <span className="text-[11px] font-semibold uppercase tracking-[0.06em]">
                      {tFor(locale, 'home.capabilities.card3Badge')}
                    </span>
                  </div>
                  <p className="mt-2 font-display text-base font-bold text-ink">
                    {tFor(locale, 'home.capabilities.card3Title')}
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
                    {tFor(locale, 'home.capabilities.card3Body')}
                  </p>
                </div>
              </div>
            </div>
          </section>
        );

      case 'capsule_drops':
        return (
          <section
            key="capsule_drops"
            className={`mx-auto max-w-6xl px-4 pb-10 sm:px-6 lg:px-8 ${
              needsTopPadding ? 'pt-10' : ''
            }`}
          >
            <h3 className="mb-4 font-display text-xl font-bold tracking-[-0.02em] text-ink">
              {capsuleHeading}
            </h3>
            {capsuleDrops.length === 1 ? (
              <div className="grid grid-cols-1 overflow-hidden rounded-sm border border-line bg-obsidian text-white md:h-[260px] md:grid-cols-12">
                <div
                  className={`grid ${
                    capsuleDrops[0].tiles.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
                  } gap-[2px] overflow-hidden bg-obsidian-elevated md:col-span-7`}
                >
                  {capsuleDrops[0].tiles.map((tile) => (
                    <div
                      key={tile.key}
                      className="aspect-[4/3] overflow-hidden md:aspect-auto md:h-full"
                    >
                      <img
                        src={tile.imageUrl}
                        alt={tile.title}
                        className="h-full w-full object-cover object-center"
                      />
                    </div>
                  ))}
                </div>
                <div className="flex flex-col justify-between gap-3 p-6 md:col-span-5">
                  <div className="flex items-center gap-2">
                    <span className="h-[2px] w-5 bg-crimson" />
                    <span className="text-xs font-semibold uppercase tracking-[0.1em] text-neutral-300">
                      {tFor(locale, 'home.capsule.badge')}
                    </span>
                  </div>
                  <div>
                    <p className="font-display text-2xl font-bold uppercase text-white">
                      {capsuleDrops[0].collection.name}
                    </p>
                    <p className="mt-1 font-sans text-xs text-neutral-300 tabular-nums">
                      {formatSubtitle(
                        capsuleDrops[0].modelCount,
                        capsuleDrops[0].isVariantExpanded,
                        capsuleDrops[0].tiles.length
                      )}
                    </p>
                  </div>
                  <span className="inline-flex w-fit items-center gap-1.5 rounded-sm bg-crimson px-4 py-2 text-xs font-semibold uppercase text-white">
                    <span>{tFor(locale, 'home.chapters.exploreSeries')}</span>
                    <ArrowRight size={14} aria-hidden="true" />
                  </span>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {capsuleDrops.map((drop) => (
                  <div
                    key={drop.collection.id}
                    className="relative aspect-[4/3] w-full overflow-hidden rounded-sm bg-obsidian"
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
                    <div className="absolute inset-x-0 bottom-0 p-4">
                      <p className="font-display text-lg font-bold uppercase text-white">
                        {drop.collection.name}
                      </p>
                      <p className="mt-0.5 font-sans text-xs text-white/80 tabular-nums">
                        {formatSubtitle(drop.modelCount, drop.isVariantExpanded, drop.tiles.length)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        );

      case 'catalog_callout':
        return (
          <section
            key="catalog_callout"
            className={`mx-auto max-w-6xl px-4 pb-10 sm:px-6 lg:px-8 ${
              needsTopPadding ? 'pt-10' : ''
            }`}
          >
            <div className="flex flex-col gap-5 rounded-sm border border-white/10 bg-obsidian px-6 py-8 text-white md:flex-row md:items-center md:justify-between">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <span aria-hidden="true" className="h-[2px] w-6 bg-crimson" />
                  <p className="font-sans text-xs font-semibold uppercase tracking-[0.1em] text-neutral-300">
                    {tFor(locale, 'home.callout.eyebrow')}
                  </p>
                </div>
                <h3 className="font-display text-2xl font-extrabold tracking-[-0.03em] text-white">
                  {calloutTitle}
                </h3>
                <p className="max-w-xl text-sm leading-relaxed text-neutral-300">
                  {calloutSubtitle}
                </p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-2 rounded-sm bg-crimson px-6 py-3 font-display text-xs font-semibold uppercase tracking-[0.08em] text-white">
                <span>{tFor(locale, 'home.callout.cta')}</span>
                <ArrowRight size={15} aria-hidden="true" />
              </span>
            </div>
          </section>
        );

      case 'studio_process':
        return (
          <section
            key="studio_process"
            className={`mx-auto max-w-6xl px-4 pb-12 sm:px-6 lg:px-8 ${
              needsTopPadding ? 'pt-10' : ''
            }`}
          >
            <div className="grid grid-cols-1 gap-6 border-t border-line pt-8 md:grid-cols-3 md:gap-0 md:divide-x md:divide-line">
              <div className="flex items-start gap-3 md:pr-6">
                <Layers size={18} strokeWidth={1.5} className="mt-0.5 shrink-0 text-crimson" />
                <div>
                  <p className="font-display text-sm font-bold text-ink">
                    {tFor(locale, 'home.step1Title')}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                    {tFor(locale, 'home.step1Body')}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3 md:px-6">
                <PenTool size={18} strokeWidth={1.5} className="mt-0.5 shrink-0 text-crimson" />
                <div>
                  <p className="font-display text-sm font-bold text-ink">
                    {tFor(locale, 'home.step2Title')}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                    {tFor(locale, 'home.step2Body')}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3 md:pl-6">
                <Truck size={18} strokeWidth={1.5} className="mt-0.5 shrink-0 text-crimson" />
                <div>
                  <p className="font-display text-sm font-bold text-ink">
                    {tFor(locale, 'home.step3Title')}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                    {tFor(locale, 'home.step3Body')}
                  </p>
                </div>
              </div>
            </div>
          </section>
        );
    }
  }

  if (!open || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      data-lenis-prevent
      role="dialog"
      aria-modal="true"
      aria-label="Pratinjau Draf Beranda (Belum Diterbitkan)"
      onClick={onClose}
      className="fixed inset-0 z-[999] flex items-center justify-center bg-black/70 p-3 backdrop-blur-[2px] sm:p-6"
    >
      <div
        data-lenis-prevent
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-6xl flex-col overflow-hidden rounded-sm border border-white/15 bg-parchment shadow-2xl"
      >
        {/* Header Obsidian */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-obsidian px-4 py-3 text-white sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="h-2 w-2 rounded-full bg-amber-400" aria-hidden="true" />
            <h2 className="font-display text-sm font-semibold tracking-tight text-white sm:text-base">
              Pratinjau Draf Beranda (Belum Diterbitkan)
            </h2>
          </div>

          <div className="flex items-center gap-2.5">
            <div
              role="group"
              aria-label="Pilih bahasa pratinjau draf"
              className="inline-flex rounded-sm border border-white/20 bg-obsidian-elevated p-0.5"
            >
              <button
                type="button"
                onClick={() => setLocale('id')}
                className={`min-h-[30px] rounded-[2px] px-2.5 font-sans text-xs font-semibold transition-colors ${
                  locale === 'id' ? 'bg-crimson text-white' : 'text-white/70 hover:text-white'
                }`}
              >
                ID
              </button>
              <button
                type="button"
                onClick={() => setLocale('en')}
                className={`min-h-[30px] rounded-[2px] px-2.5 font-sans text-xs font-semibold transition-colors ${
                  locale === 'en' ? 'bg-crimson text-white' : 'text-white/70 hover:text-white'
                }`}
              >
                EN
              </button>
            </div>

            <button
              type="button"
              aria-label="Tutup pratinjau draf"
              onClick={onClose}
              className="inline-flex h-9 w-9 min-h-0 items-center justify-center rounded-sm border border-white/20 text-white/80 transition-colors hover:border-white hover:text-white"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Scrollable Full Preview */}
        <div className="flex-1 overflow-y-auto bg-parchment">
          {enabledSections.map((section) => renderDraftSection(section.id))}
        </div>
      </div>
    </div>,
    document.body
  );
}
