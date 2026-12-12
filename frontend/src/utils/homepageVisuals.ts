import {
  COLLECTION_STATUS,
  HOMEPAGE_CONFIG_LIMITS,
  MODEL_COLOR_MODE,
  resolveChapterDisplayConfig,
  type CatalogCollectionSummaryDto,
  type CollectionStatus,
  type HomepageCategoriesConfigDto,
  type HomepageChapterDisplayMode,
  type HomepageCollectionChaptersConfigDto,
  type HomepageHeroConfigDto,
  type HomepageRunwayCardLimit,
  type HomepageStudioSpotlightConfigDto,
  type HomepageStudioSpotlightDisplayMode,
  type ModelColorMode,
  type ModelColorVariantDto,
  type Rupiah,
} from '@yng/shared';

export interface VisualModelLike {
  id: number;
  slug: string;
  name: string;
  basePrice: Rupiah;
  imageUrl: string | null;
  categoryId: string | null;
  collectionId: string | null;
  collection: CatalogCollectionSummaryDto | null;
  colorMode: ModelColorMode;
  colorVariants: ModelColorVariantDto[];
  sortOrder: number;
}

export interface VisualCollectionLike {
  id: string;
  name: string;
  slug: string;
  status: CollectionStatus;
  sortOrder: number;
}

export interface VisualCategoryLike {
  id: string;
  name: string;
  slug: string;
  sortOrder: number;
  activeModelCount?: number;
}

export interface CollectionVisualTile<TModel extends VisualModelLike = VisualModelLike> {
  key: string;
  model: TModel;
  imageUrl: string;
  title: string;
  href: string;
  variantId?: string;
  variantName?: string;
  variantHex?: string;
}

export interface CuratableVariantOption<TModel extends VisualModelLike = VisualModelLike> {
  variantId: string;
  model: TModel;
  variantName: string;
  hexCode: string;
  imageUrl: string;
  title: string;
  href: string;
}

export interface CollectionVisualBundle<
  TCollection extends VisualCollectionLike = VisualCollectionLike,
  TModel extends VisualModelLike = VisualModelLike,
> {
  collection: TCollection;
  modelCount: number;
  isVariantExpanded: boolean;
  tiles: CollectionVisualTile<TModel>[];
}

export interface ResolvedChapterBundle<
  TCollection extends VisualCollectionLike = VisualCollectionLike,
  TModel extends VisualModelLike = VisualModelLike,
> extends CollectionVisualBundle<TCollection, TModel> {
  displayMode: HomepageChapterDisplayMode;
  runwayLimit: HomepageRunwayCardLimit;
  curatedModelSlugs: string[];
  curatedVariantIds: string[];
  displayTiles: CollectionVisualTile<TModel>[];
  totalVisualCount: number;
  hasMoreItems: boolean;
}

export interface ResolvedStudioSpotlight<TModel extends VisualModelLike = VisualModelLike> {
  displayMode: HomepageStudioSpotlightDisplayMode;
  cardLimit: HomepageRunwayCardLimit;
  isAutoMode: boolean;
  tiles: CollectionVisualTile<TModel>[];
  totalCatalogModels: number;
  hasMoreItems: boolean;
}

export interface ResolvedHeroSlide<TModel extends VisualModelLike = VisualModelLike> {
  id: string;
  slug: string;
  label: string;
  mainTile: CollectionVisualTile<TModel>;
  mosaicTiles: CollectionVisualTile<TModel>[];
}

export type ResolvedCategoryCard<TCategory extends VisualCategoryLike = VisualCategoryLike> =
  TCategory & {
    coverImageUrl: string | null;
  };

export function formatShortCollectionLabel(name: string): string {
  const shortened = name.replace(/\s+(collection|series)$/i, '').trim();
  return shortened || name;
}

function getPreferredModelTile<TModel extends VisualModelLike>(
  model: TModel
): CollectionVisualTile<TModel> | null {
  if (model.imageUrl) {
    return {
      key: `model-${model.id}`,
      model,
      imageUrl: model.imageUrl,
      title: model.name,
      href: `/custom-lab?model=${encodeURIComponent(model.slug)}`,
    };
  }
  const activeVariant = [...model.colorVariants]
    .filter((variant) => variant.isActive && Boolean(variant.imageUrl))
    .sort((a, b) => a.sortOrder - b.sortOrder)[0];
  if (activeVariant?.imageUrl) {
    return {
      key: `variant-${model.id}-${activeVariant.id}`,
      model,
      imageUrl: activeVariant.imageUrl,
      title: `${model.name} — ${activeVariant.name}`,
      href: `/custom-lab?model=${encodeURIComponent(model.slug)}&color=${encodeURIComponent(activeVariant.name)}`,
      variantId: activeVariant.id,
      variantName: activeVariant.name,
      variantHex: activeVariant.hexCode,
    };
  }
  return null;
}

export function getCollectionVariantOptions<TModel extends VisualModelLike>(
  collectionModels: readonly TModel[]
): CuratableVariantOption<TModel>[] {
  const options: CuratableVariantOption<TModel>[] = [];
  const seenIds = new Set<string>();

  for (const model of collectionModels) {
    const activeVariants = [...model.colorVariants]
      .filter((variant) => variant.isActive && Boolean(variant.imageUrl))
      .sort((a, b) => a.sortOrder - b.sortOrder);

    for (const variant of activeVariants) {
      if (!variant.imageUrl || seenIds.has(variant.id)) continue;
      seenIds.add(variant.id);
      options.push({
        variantId: variant.id,
        model,
        variantName: variant.name,
        hexCode: variant.hexCode,
        imageUrl: variant.imageUrl,
        title: `${model.name} — ${variant.name}`,
        href: `/custom-lab?model=${encodeURIComponent(model.slug)}&color=${encodeURIComponent(variant.name)}`,
      });
    }
  }

  return options;
}

/**
 * Membangun daftar ubin visual unik per koleksi berdasarkan `imageUrl`.
 * - Jika `coverModelSlug` valid untuk koleksi ini, model tersebut ditempatkan sebagai `tiles[0]` (Main Stage / Feature Tile)
 *   dan `imageUrl`-nya ditandai agar tidak pernah terduplikasi ke grid `2×2` (`tiles.slice(1, 5)`).
 * - Jika model dalam koleksi < 5, mengekspansi varian warna aktif berfoto unik
 *   agar seri minimalis tetap tampil kaya tanpa duplikasi foto.
 */
export function buildCollectionTiles<
  TCollection extends VisualCollectionLike,
  TModel extends VisualModelLike,
>(
  collection: TCollection,
  models: readonly TModel[],
  coverModelSlug?: string | null
): CollectionVisualBundle<TCollection, TModel> {
  const matchedModels = models
    .filter(
      (model) => model.collection?.slug === collection.slug || model.collectionId === collection.id
    )
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);

  const seenImageUrls = new Set<string>();
  const tiles: CollectionVisualTile<TModel>[] = [];

  if (coverModelSlug) {
    const coverModel = matchedModels.find((m) => m.slug === coverModelSlug);
    if (coverModel) {
      const coverTile = getPreferredModelTile(coverModel);
      if (coverTile) {
        seenImageUrls.add(coverTile.imageUrl);
        tiles.push(coverTile);
      }
    }
  }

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
          variantId: variant.id,
          variantName: variant.name,
          variantHex: variant.hexCode,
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

/**
 * Menentukan URL foto sampul kategori:
 * memprioritaskan `coverModelSlug` bila valid & milik kategori tersebut, lalu fallback ke model aktif pertama yang berfoto.
 */
export function resolveCategoryCoverImage<TModel extends VisualModelLike>(
  category: VisualCategoryLike,
  models: readonly TModel[],
  coverModelSlug?: string | null
): string | null {
  const categoryModels = models
    .filter((model) => model.categoryId === category.id)
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);

  if (coverModelSlug) {
    const coverModel = categoryModels.find((model) => model.slug === coverModelSlug);
    if (coverModel) {
      const tile = getPreferredModelTile(coverModel);
      if (tile) return tile.imageUrl;
    }
  }

  for (const model of categoryModels) {
    if (model.imageUrl) return model.imageUrl;
  }

  for (const model of categoryModels) {
    const tile = getPreferredModelTile(model);
    if (tile) return tile.imageUrl;
  }

  return null;
}

/**
 * Daftar koleksi yang terpilih secara otomatis untuk Hero (maks. 5 koleksi >= 5 visual unik).
 */
export function getAutoHeroCollectionBundles<
  TCollection extends VisualCollectionLike,
  TModel extends VisualModelLike,
>(
  collections: readonly TCollection[],
  models: readonly TModel[]
): CollectionVisualBundle<TCollection, TModel>[] {
  return collections
    .filter((col) => col.status === COLLECTION_STATUS.ACTIVE)
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((col) => buildCollectionTiles(col, models))
    .filter((bundle) => bundle.tiles.length >= 5)
    .sort(
      (a, b) => b.tiles.length - a.tiles.length || a.collection.sortOrder - b.collection.sortOrder
    )
    .slice(0, HOMEPAGE_CONFIG_LIMITS.HERO_MAX_COLLECTIONS);
}

/**
 * Menyelesaikan daftar slide Hero (hingga 5 koleksi) untuk mode AUTO maupun MANUAL,
 * lengkap dengan resilient backfill dan fallback model unik bila belum ada koleksi >= 5 visual.
 */
export function resolveHomepageHeroSlides<
  TCollection extends VisualCollectionLike,
  TModel extends VisualModelLike,
>(
  heroConfig: HomepageHeroConfigDto,
  collections: readonly TCollection[],
  models: readonly TModel[],
  fallbackLabel: string
): ResolvedHeroSlide<TModel>[] {
  const activeCollections = collections
    .filter((col) => col.status === COLLECTION_STATUS.ACTIVE)
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const autoQualified = activeCollections
    .map((col) => buildCollectionTiles(col, models))
    .filter((bundle) => bundle.tiles.length >= 5)
    .sort(
      (a, b) => b.tiles.length - a.tiles.length || a.collection.sortOrder - b.collection.sortOrder
    );

  let chosen: CollectionVisualBundle<TCollection, TModel>[] = [];
  if (heroConfig.mode === 'MANUAL' && heroConfig.collectionSlugs.length > 0) {
    const activeBySlug = new Map(activeCollections.map((c) => [c.slug, c]));
    const chosenIds = new Set<string>();
    let missingOrIneligible = 0;

    for (const slug of heroConfig.collectionSlugs) {
      const col = activeBySlug.get(slug);
      if (!col || chosenIds.has(col.id)) {
        missingOrIneligible += 1;
        continue;
      }
      const bundle = buildCollectionTiles(col, models, heroConfig.coverModelSlugs[slug]);
      if (bundle.tiles.length >= 5) {
        chosen.push(bundle);
        chosenIds.add(col.id);
      } else {
        missingOrIneligible += 1;
      }
    }

    if (chosen.length === 0) {
      chosen = autoQualified.slice(0, HOMEPAGE_CONFIG_LIMITS.HERO_MAX_COLLECTIONS);
    } else if (missingOrIneligible > 0) {
      const targetCount = Math.min(
        HOMEPAGE_CONFIG_LIMITS.HERO_MAX_COLLECTIONS,
        chosen.length + missingOrIneligible
      );
      for (const candidate of autoQualified) {
        if (chosen.length >= targetCount) break;
        if (!chosenIds.has(candidate.collection.id)) {
          chosen.push(candidate);
          chosenIds.add(candidate.collection.id);
        }
      }
    }
  } else {
    chosen = autoQualified.slice(0, HOMEPAGE_CONFIG_LIMITS.HERO_MAX_COLLECTIONS);
  }

  if (chosen.length > 0) {
    return chosen.slice(0, HOMEPAGE_CONFIG_LIMITS.HERO_MAX_COLLECTIONS).map((bundle) => ({
      id: bundle.collection.id,
      slug: bundle.collection.slug,
      label: formatShortCollectionLabel(bundle.collection.name),
      mainTile: bundle.tiles[0],
      mosaicTiles: bundle.tiles.slice(1, 5),
    }));
  }

  const fallbackSeen = new Set<string>();
  const fallbackTiles: CollectionVisualTile<TModel>[] = [];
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
      slug: 'studio-showcase',
      label: fallbackLabel,
      mainTile: fallbackTiles[0],
      mosaicTiles: fallbackTiles.slice(1, 5),
    },
  ];
}

/**
 * Daftar 3 kategori teratas otomatis beserta cover image-nya.
 */
export function getAutoCategories<
  TCategory extends VisualCategoryLike,
  TModel extends VisualModelLike,
>(categories: readonly TCategory[], models: readonly TModel[]): ResolvedCategoryCard<TCategory>[] {
  return [...categories]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .slice(0, HOMEPAGE_CONFIG_LIMITS.CATEGORIES_MAX_ITEMS)
    .map((category) => ({
      ...category,
      coverImageUrl: resolveCategoryCoverImage(category, models, null),
    }));
}

/**
 * Menyelesaikan Strip 3 Kategori (AUTO / MANUAL + resilient backfill + cover model override).
 */
export function resolveHomepageCategories<
  TCategory extends VisualCategoryLike,
  TModel extends VisualModelLike,
>(
  categoriesConfig: HomepageCategoriesConfigDto,
  categories: readonly TCategory[],
  models: readonly TModel[]
): ResolvedCategoryCard<TCategory>[] {
  const sorted = [...categories].sort((a, b) => a.sortOrder - b.sortOrder);
  const { mode, categorySlugs, coverModelSlugs } = categoriesConfig;

  let selected = sorted.slice(0, HOMEPAGE_CONFIG_LIMITS.CATEGORIES_MAX_ITEMS);
  if (mode === 'MANUAL' && categorySlugs.length > 0) {
    const bySlug = new Map(sorted.map((cat) => [cat.slug, cat]));
    const chosen: TCategory[] = [];
    const chosenIds = new Set<string>();
    let missingCount = 0;

    for (const slug of categorySlugs) {
      const match = bySlug.get(slug);
      if (match && !chosenIds.has(match.id)) {
        chosen.push(match);
        chosenIds.add(match.id);
      } else if (!match) {
        missingCount += 1;
      }
    }

    if (chosen.length === 0) {
      selected = sorted.slice(0, HOMEPAGE_CONFIG_LIMITS.CATEGORIES_MAX_ITEMS);
    } else {
      const targetCount = Math.min(
        HOMEPAGE_CONFIG_LIMITS.CATEGORIES_MAX_ITEMS,
        Math.max(chosen.length, chosen.length + missingCount)
      );
      for (const cat of sorted) {
        if (chosen.length >= targetCount) break;
        if (!chosenIds.has(cat.id)) {
          chosen.push(cat);
          chosenIds.add(cat.id);
        }
      }
      selected = chosen.slice(0, HOMEPAGE_CONFIG_LIMITS.CATEGORIES_MAX_ITEMS);
    }
  }

  return selected.map((category) => ({
    ...category,
    coverImageUrl: resolveCategoryCoverImage(
      category,
      models,
      mode === 'MANUAL' ? coverModelSlugs[category.slug] : null
    ),
  }));
}

/**
 * Daftar koleksi yang terpilih otomatis untuk Bab Koleksi 50/50 (maks. 6 koleksi >= 5 visual).
 */
export function getAutoChapterCollectionBundles<
  TCollection extends VisualCollectionLike,
  TModel extends VisualModelLike,
>(
  collections: readonly TCollection[],
  models: readonly TModel[]
): CollectionVisualBundle<TCollection, TModel>[] {
  return collections
    .filter((col) => col.status === COLLECTION_STATUS.ACTIVE)
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((col) => buildCollectionTiles(col, models))
    .filter((bundle) => bundle.tiles.length >= 5)
    .slice(0, HOMEPAGE_CONFIG_LIMITS.CHAPTERS_MAX_COLLECTIONS);
}

/**
 * Menyelesaikan Bab Koleksi (Grid 50/50 Asimetris & Horizontal Runway) serta Capsule Drops (koleksi 1-4 visual).
 * Kualifikasi (>= 5 visual) dihitung dari bundel koleksi penuh terlebih dahulu sebelum pemotongan kurasi/runwayLimit
 * agar pemilihan batas 4 kartu tidak memindahkan koleksi utama ke Capsule Drops.
 */
export function resolveHomepageCollectionChapters<
  TCollection extends VisualCollectionLike,
  TModel extends VisualModelLike,
>(
  chaptersConfig: HomepageCollectionChaptersConfigDto,
  collections: readonly TCollection[],
  models: readonly TModel[]
): {
  majorChapters: ResolvedChapterBundle<TCollection, TModel>[];
  capsuleDrops: CollectionVisualBundle<TCollection, TModel>[];
} {
  const { mode, collectionSlugs, coverModelSlugs } = chaptersConfig;

  const allBundles = collections
    .filter((col) => col.status === COLLECTION_STATUS.ACTIVE)
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((collection) =>
      buildCollectionTiles(
        collection,
        models,
        mode === 'MANUAL' ? coverModelSlugs[collection.slug] : null
      )
    );

  const capsuleDrops = allBundles.filter(
    (bundle) => bundle.tiles.length >= 1 && bundle.tiles.length < 5
  );

  const autoQualified = allBundles.filter((bundle) => bundle.tiles.length >= 5);

  let selectedMajor: CollectionVisualBundle<TCollection, TModel>[];
  if (mode !== 'MANUAL' || collectionSlugs.length === 0) {
    selectedMajor = autoQualified.slice(0, HOMEPAGE_CONFIG_LIMITS.CHAPTERS_MAX_COLLECTIONS);
  } else {
    const qualifiedBySlug = new Map(
      autoQualified.map((bundle) => [bundle.collection.slug, bundle])
    );
    const chosen: CollectionVisualBundle<TCollection, TModel>[] = [];
    const chosenIds = new Set<string>();
    let skippedCount = 0;

    for (const slug of collectionSlugs) {
      const match = qualifiedBySlug.get(slug);
      if (match && !chosenIds.has(match.collection.id)) {
        chosen.push(match);
        chosenIds.add(match.collection.id);
      } else {
        skippedCount += 1;
      }
    }

    if (chosen.length === 0) {
      selectedMajor = autoQualified.slice(0, HOMEPAGE_CONFIG_LIMITS.CHAPTERS_MAX_COLLECTIONS);
    } else {
      if (skippedCount > 0) {
        const targetCount = Math.min(
          HOMEPAGE_CONFIG_LIMITS.CHAPTERS_MAX_COLLECTIONS,
          chosen.length + skippedCount
        );
        for (const candidate of autoQualified) {
          if (chosen.length >= targetCount) break;
          if (!chosenIds.has(candidate.collection.id)) {
            chosen.push(candidate);
            chosenIds.add(candidate.collection.id);
          }
        }
      }
      selectedMajor = chosen.slice(0, HOMEPAGE_CONFIG_LIMITS.CHAPTERS_MAX_COLLECTIONS);
    }
  }

  const majorChapters: ResolvedChapterBundle<TCollection, TModel>[] = selectedMajor.map(
    (bundle, index) => {
      const displayConfig = resolveChapterDisplayConfig(
        chaptersConfig,
        bundle.collection.slug,
        index
      );
      const collectionModels = models
        .filter(
          (model) =>
            model.collection?.slug === bundle.collection.slug ||
            model.collectionId === bundle.collection.id
        )
        .slice()
        .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);

      const curatedVariantIds = displayConfig.curatedVariantIds ?? [];
      const variantOptions = getCollectionVariantOptions(collectionModels);
      const variantById = new Map(variantOptions.map((opt) => [opt.variantId, opt]));

      const curatedTiles: CollectionVisualTile<TModel>[] = [];
      const seenCuratedKeys = new Set<string>();
      const seenCuratedUrls = new Set<string>();

      if (collectionModels.length <= 2 && curatedVariantIds.length > 0) {
        for (const variantId of curatedVariantIds) {
          const opt = variantById.get(variantId);
          if (!opt) continue;
          const tileKey = `variant-${opt.model.id}-${opt.variantId}`;
          if (seenCuratedKeys.has(tileKey) || seenCuratedUrls.has(opt.imageUrl)) continue;
          seenCuratedKeys.add(tileKey);
          seenCuratedUrls.add(opt.imageUrl);
          curatedTiles.push({
            key: tileKey,
            model: opt.model,
            imageUrl: opt.imageUrl,
            title: opt.title,
            href: opt.href,
            variantId: opt.variantId,
            variantName: opt.variantName,
            variantHex: opt.hexCode,
          });
        }
      }

      if (curatedTiles.length === 0 && displayConfig.curatedModelSlugs.length > 0) {
        for (const slug of displayConfig.curatedModelSlugs) {
          const model = collectionModels.find((m) => m.slug === slug);
          if (!model) continue;
          const tile = getPreferredModelTile(model);
          if (!tile || seenCuratedUrls.has(tile.imageUrl)) continue;
          seenCuratedKeys.add(tile.key);
          seenCuratedUrls.add(tile.imageUrl);
          curatedTiles.push(tile);
        }
      }

      let displayTiles: CollectionVisualTile<TModel>[];
      if (displayConfig.displayMode === 'HORIZONTAL_RUNWAY') {
        const source = curatedTiles.length > 0 ? curatedTiles : bundle.tiles;
        displayTiles = source.slice(0, displayConfig.runwayLimit);
      } else {
        const coverSlug = mode === 'MANUAL' ? coverModelSlugs[bundle.collection.slug] : null;
        const coverModel = coverSlug
          ? collectionModels.find((m) => m.slug === coverSlug)
          : undefined;
        const coverTile = coverModel ? getPreferredModelTile(coverModel) : null;
        const featureTile = coverTile ?? curatedTiles[0] ?? bundle.tiles[0];

        if (!featureTile) {
          displayTiles = bundle.tiles.slice(0, 5);
        } else {
          const gridPool: CollectionVisualTile<TModel>[] = [];
          const usedKeys = new Set<string>([featureTile.key]);
          const usedUrls = new Set<string>([featureTile.imageUrl]);

          for (const tile of curatedTiles) {
            if (gridPool.length >= 4) break;
            if (usedKeys.has(tile.key) || usedUrls.has(tile.imageUrl)) continue;
            usedKeys.add(tile.key);
            usedUrls.add(tile.imageUrl);
            gridPool.push(tile);
          }

          for (const tile of bundle.tiles) {
            if (gridPool.length >= 4) break;
            if (usedKeys.has(tile.key) || usedUrls.has(tile.imageUrl)) continue;
            usedKeys.add(tile.key);
            usedUrls.add(tile.imageUrl);
            gridPool.push(tile);
          }

          displayTiles = [featureTile, ...gridPool];
        }
      }

      const totalVisualCount = bundle.tiles.length;
      const totalAvailableCount = Math.max(bundle.modelCount, totalVisualCount);
      const hasMoreItems =
        displayConfig.displayMode === 'HORIZONTAL_RUNWAY' &&
        totalAvailableCount > displayTiles.length;

      return {
        ...bundle,
        displayMode: displayConfig.displayMode,
        runwayLimit: displayConfig.runwayLimit,
        curatedModelSlugs: displayConfig.curatedModelSlugs,
        curatedVariantIds,
        displayTiles,
        totalVisualCount,
        hasMoreItems,
      };
    }
  );

  return {
    majorChapters,
    capsuleDrops,
  };
}

/**
 * Menyelesaikan seksi `Kurasi Pilihan Studio` lintas koleksi & kategori.
 * - Jika `curatedModelSlugs` diisi, tampilkan tepat model pilihan sesuai urutan (maks `cardLimit`).
 * - Jika kosong (otomatis), racik campuran lintas kategori & koleksi (prioritas variasi T-Shirt, Hoodie, Sweatshirt).
 */
export function resolveHomepageStudioSpotlight<
  TCategory extends VisualCategoryLike,
  TModel extends VisualModelLike,
>(
  spotlightConfig: HomepageStudioSpotlightConfigDto,
  models: readonly TModel[],
  categories: readonly TCategory[] = []
): ResolvedStudioSpotlight<TModel> {
  const sortedModels = models.slice().sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  const modelBySlug = new Map(sortedModels.map((m) => [m.slug, m]));
  const limit = spotlightConfig.cardLimit;

  const manualTiles: CollectionVisualTile<TModel>[] = [];
  const seenKeys = new Set<string>();
  const seenUrls = new Set<string>();

  for (const slug of spotlightConfig.curatedModelSlugs) {
    if (manualTiles.length >= limit) break;
    const model = modelBySlug.get(slug);
    if (!model) continue;
    const tile = getPreferredModelTile(model);
    if (!tile || seenKeys.has(tile.key) || seenUrls.has(tile.imageUrl)) continue;
    seenKeys.add(tile.key);
    seenUrls.add(tile.imageUrl);
    manualTiles.push(tile);
  }

  if (manualTiles.length > 0) {
    return {
      displayMode: spotlightConfig.displayMode,
      cardLimit: limit,
      isAutoMode: false,
      tiles: manualTiles,
      totalCatalogModels: sortedModels.length,
      hasMoreItems: sortedModels.length > manualTiles.length,
    };
  }

  // Mode otomatis: round-robin lintas kategori (utamakan T-Shirt, Hoodie, Sweatshirt) + hindari koleksi berulang berturut-turut
  const categoryNameById = new Map(
    categories.map((cat) => [cat.id, cat.name.trim().toLowerCase()])
  );
  const priorityOrder = ['t-shirt', 'hoodie', 'sweatshirt', 'polo', 'raglan', 'kids'];

  const buckets = new Map<string, CollectionVisualTile<TModel>[]>();
  for (const model of sortedModels) {
    const tile = getPreferredModelTile(model);
    if (!tile) continue;
    const catKey = model.categoryId
      ? (categoryNameById.get(model.categoryId) ?? model.categoryId)
      : 'other';
    const list = buckets.get(catKey) ?? [];
    list.push(tile);
    buckets.set(catKey, list);
  }

  const orderedBucketKeys = Array.from(buckets.keys()).sort((a, b) => {
    const idxA = priorityOrder.findIndex((p) => a.includes(p));
    const idxB = priorityOrder.findIndex((p) => b.includes(p));
    const rankA = idxA === -1 ? 99 : idxA;
    const rankB = idxB === -1 ? 99 : idxB;
    return rankA - rankB || a.localeCompare(b);
  });

  const autoTiles: CollectionVisualTile<TModel>[] = [];
  const autoSeenUrls = new Set<string>();
  const autoSeenIds = new Set<number>();
  let addedInPass = true;

  while (autoTiles.length < limit && addedInPass) {
    addedInPass = false;
    for (const bucketKey of orderedBucketKeys) {
      if (autoTiles.length >= limit) break;
      const queue = buckets.get(bucketKey);
      if (!queue || queue.length === 0) continue;

      const lastColId = autoTiles[autoTiles.length - 1]?.model.collectionId ?? null;
      let pickIdx = queue.findIndex(
        (cand) =>
          !autoSeenIds.has(cand.model.id) &&
          !autoSeenUrls.has(cand.imageUrl) &&
          (lastColId === null || cand.model.collectionId !== lastColId)
      );
      if (pickIdx === -1) {
        pickIdx = queue.findIndex(
          (cand) => !autoSeenIds.has(cand.model.id) && !autoSeenUrls.has(cand.imageUrl)
        );
      }
      if (pickIdx !== -1) {
        const [picked] = queue.splice(pickIdx, 1);
        if (picked) {
          autoSeenIds.add(picked.model.id);
          autoSeenUrls.add(picked.imageUrl);
          autoTiles.push(picked);
          addedInPass = true;
        }
      }
    }
  }

  return {
    displayMode: spotlightConfig.displayMode,
    cardLimit: limit,
    isAutoMode: true,
    tiles: autoTiles,
    totalCatalogModels: sortedModels.length,
    hasMoreItems: sortedModels.length > autoTiles.length,
  };
}
