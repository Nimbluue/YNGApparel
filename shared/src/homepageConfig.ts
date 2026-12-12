export const HOMEPAGE_SECTION_IDS = [
  'hero',
  'categories',
  'studio_spotlight',
  'collection_chapters',
  'production_capabilities',
  'capsule_drops',
  'catalog_callout',
  'studio_process',
] as const;

export type HomepageSectionId = (typeof HOMEPAGE_SECTION_IDS)[number];

export type HomepageCurationMode = 'AUTO' | 'MANUAL';

export interface HomepageSectionConfigDto {
  id: HomepageSectionId;
  enabled: boolean;
}

export interface HomepageHeroConfigDto {
  mode: HomepageCurationMode;
  eyebrowId: string;
  eyebrowEn: string;
  headlineId: string;
  headlineEn: string;
  collectionSlugs: string[];
  coverModelSlugs: Record<string, string>;
}

export interface HomepageCategoriesConfigDto {
  mode: HomepageCurationMode;
  categorySlugs: string[];
  coverModelSlugs: Record<string, string>;
}

export const HOMEPAGE_CHAPTER_DISPLAY_MODES = ['GRID_50_50', 'HORIZONTAL_RUNWAY'] as const;

export type HomepageChapterDisplayMode = (typeof HOMEPAGE_CHAPTER_DISPLAY_MODES)[number];

export const HOMEPAGE_RUNWAY_CARD_LIMITS = [4, 6, 8, 12] as const;

export type HomepageRunwayCardLimit = (typeof HOMEPAGE_RUNWAY_CARD_LIMITS)[number];

export const HOMEPAGE_STUDIO_SPOTLIGHT_DISPLAY_MODES = ['HORIZONTAL_RUNWAY', 'GRID_4_COL'] as const;

export type HomepageStudioSpotlightDisplayMode =
  (typeof HOMEPAGE_STUDIO_SPOTLIGHT_DISPLAY_MODES)[number];

export interface HomepageChapterDisplayConfigDto {
  displayMode: HomepageChapterDisplayMode;
  runwayLimit: HomepageRunwayCardLimit;
  curatedModelSlugs: string[];
  curatedVariantIds?: string[];
}

export interface HomepageStudioSpotlightConfigDto {
  titleId: string;
  titleEn: string;
  subtitleId: string;
  subtitleEn: string;
  displayMode: HomepageStudioSpotlightDisplayMode;
  cardLimit: HomepageRunwayCardLimit;
  curatedModelSlugs: string[];
}

export interface HomepageCollectionChaptersConfigDto {
  mode: HomepageCurationMode;
  collectionSlugs: string[];
  coverModelSlugs: Record<string, string>;
  chapterDisplayConfigs?: Record<string, HomepageChapterDisplayConfigDto>;
}

export interface HomepageCatalogCalloutConfigDto {
  titleId: string;
  titleEn: string;
  subtitleId: string;
  subtitleEn: string;
}

export interface HomepageCapsuleDropsConfigDto {
  titleId: string;
  titleEn: string;
}

export interface HomepageConfigDto {
  sections: HomepageSectionConfigDto[];
  hero: HomepageHeroConfigDto;
  categories: HomepageCategoriesConfigDto;
  collectionChapters: HomepageCollectionChaptersConfigDto;
  studioSpotlight: HomepageStudioSpotlightConfigDto;
  capsuleDrops: HomepageCapsuleDropsConfigDto;
  catalogCallout: HomepageCatalogCalloutConfigDto;
}

export const HOMEPAGE_CONFIG_LIMITS = {
  EYEBROW_MAX_LEN: 32,
  HEADLINE_MAX_LEN: 42,
  CAPSULE_TITLE_MAX_LEN: 64,
  CALLOUT_TITLE_MAX_LEN: 64,
  CALLOUT_SUBTITLE_MAX_LEN: 140,
  STUDIO_SPOTLIGHT_TITLE_MAX_LEN: 64,
  STUDIO_SPOTLIGHT_SUBTITLE_MAX_LEN: 140,
  HERO_MAX_COLLECTIONS: 5,
  CATEGORIES_MAX_ITEMS: 3,
  CHAPTERS_MAX_COLLECTIONS: 6,
  CHAPTER_CURATED_MAX_MODELS: 12,
  CHAPTER_CURATED_MAX_VARIANTS: 12,
  STUDIO_SPOTLIGHT_MAX_MODELS: 12,
  SLUG_MAX_LEN: 120,
} as const;

export const DEFAULT_HOMEPAGE_CONFIG: HomepageConfigDto = {
  sections: HOMEPAGE_SECTION_IDS.map((id) => ({ id, enabled: true })),
  hero: {
    mode: 'AUTO',
    eyebrowId: '',
    eyebrowEn: '',
    headlineId: '',
    headlineEn: '',
    collectionSlugs: [],
    coverModelSlugs: {},
  },
  categories: {
    mode: 'AUTO',
    categorySlugs: [],
    coverModelSlugs: {},
  },
  collectionChapters: {
    mode: 'AUTO',
    collectionSlugs: [],
    coverModelSlugs: {},
  },
  studioSpotlight: {
    titleId: '',
    titleEn: '',
    subtitleId: '',
    subtitleEn: '',
    displayMode: 'HORIZONTAL_RUNWAY',
    cardLimit: 8,
    curatedModelSlugs: [],
  },
  capsuleDrops: {
    titleId: '',
    titleEn: '',
  },
  catalogCallout: {
    titleId: '',
    titleEn: '',
    subtitleId: '',
    subtitleEn: '',
  },
};

const VALID_SECTION_ID_SET = new Set<string>(HOMEPAGE_SECTION_IDS);
const FORBIDDEN_RECORD_KEYS = new Set<string>(['__proto__', 'constructor', 'prototype']);

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeBoundedText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLength);
}

function normalizeCurationMode(value: unknown): HomepageCurationMode {
  return value === 'MANUAL' ? 'MANUAL' : 'AUTO';
}

function normalizeSlugArray(value: unknown, maxCount: number): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: string[] = [];

  for (const item of value) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed || trimmed.length > HOMEPAGE_CONFIG_LIMITS.SLUG_MAX_LEN) continue;
    if (seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
    if (result.length >= maxCount) break;
  }

  return result;
}

function normalizeCoverModelSlugs(value: unknown): Record<string, string> {
  if (!isPlainRecord(value)) return {};
  const result: Record<string, string> = {};

  for (const [rawKey, rawVal] of Object.entries(value)) {
    const key = rawKey.trim();
    if (!key || FORBIDDEN_RECORD_KEYS.has(key)) continue;
    if (key.length > HOMEPAGE_CONFIG_LIMITS.SLUG_MAX_LEN) continue;
    if (typeof rawVal !== 'string') continue;
    const val = rawVal.trim();
    if (!val || val.length > HOMEPAGE_CONFIG_LIMITS.SLUG_MAX_LEN) continue;
    result[key] = val;
  }

  return result;
}

export function getDefaultChapterDisplayMode(index: number): HomepageChapterDisplayMode {
  return index === 0 ? 'HORIZONTAL_RUNWAY' : 'GRID_50_50';
}

function normalizeChapterDisplayMode(
  value: unknown,
  fallback: HomepageChapterDisplayMode = 'GRID_50_50'
): HomepageChapterDisplayMode {
  if (value === 'HORIZONTAL_RUNWAY' || value === 'GRID_50_50') {
    return value;
  }
  return fallback;
}

export function normalizeRunwayLimit(
  value: unknown,
  fallback: HomepageRunwayCardLimit = 6
): HomepageRunwayCardLimit {
  const num = typeof value === 'number' ? value : Number(value);
  if (num === 4 || num === 6 || num === 8 || num === 12) {
    return num;
  }
  if (num === 5) {
    return 6;
  }
  return fallback;
}

function normalizeStudioSpotlightDisplayMode(
  value: unknown,
  fallback: HomepageStudioSpotlightDisplayMode = 'HORIZONTAL_RUNWAY'
): HomepageStudioSpotlightDisplayMode {
  if (value === 'HORIZONTAL_RUNWAY' || value === 'GRID_4_COL') {
    return value;
  }
  return fallback;
}

function normalizeChapterDisplayConfigs(
  value: unknown
): Record<string, HomepageChapterDisplayConfigDto> {
  if (!isPlainRecord(value)) return {};
  const result: Record<string, HomepageChapterDisplayConfigDto> = {};

  for (const [rawKey, rawVal] of Object.entries(value)) {
    const key = rawKey.trim();
    if (!key || FORBIDDEN_RECORD_KEYS.has(key)) continue;
    if (key.length > HOMEPAGE_CONFIG_LIMITS.SLUG_MAX_LEN) continue;
    if (!isPlainRecord(rawVal)) continue;

    const curatedVariantIds = normalizeSlugArray(
      rawVal.curatedVariantIds,
      HOMEPAGE_CONFIG_LIMITS.CHAPTER_CURATED_MAX_VARIANTS
    );

    result[key] = {
      displayMode: normalizeChapterDisplayMode(rawVal.displayMode, 'GRID_50_50'),
      runwayLimit: normalizeRunwayLimit(rawVal.runwayLimit),
      curatedModelSlugs: normalizeSlugArray(
        rawVal.curatedModelSlugs,
        HOMEPAGE_CONFIG_LIMITS.CHAPTER_CURATED_MAX_MODELS
      ),
      ...(curatedVariantIds.length > 0 ? { curatedVariantIds } : {}),
    };
  }

  return result;
}

export function resolveChapterDisplayConfig(
  config: HomepageCollectionChaptersConfigDto,
  collectionSlug: string,
  chapterIndex: number
): HomepageChapterDisplayConfigDto {
  const defaultMode = getDefaultChapterDisplayMode(chapterIndex);
  const rawEntry = config.chapterDisplayConfigs?.[collectionSlug];
  if (!rawEntry) {
    return {
      displayMode: defaultMode,
      runwayLimit: 6,
      curatedModelSlugs: [],
    };
  }
  const curatedVariantIds = normalizeSlugArray(
    rawEntry.curatedVariantIds,
    HOMEPAGE_CONFIG_LIMITS.CHAPTER_CURATED_MAX_VARIANTS
  );
  return {
    displayMode: normalizeChapterDisplayMode(rawEntry.displayMode, defaultMode),
    runwayLimit: normalizeRunwayLimit(rawEntry.runwayLimit),
    curatedModelSlugs: normalizeSlugArray(
      rawEntry.curatedModelSlugs,
      HOMEPAGE_CONFIG_LIMITS.CHAPTER_CURATED_MAX_MODELS
    ),
    ...(curatedVariantIds.length > 0 ? { curatedVariantIds } : {}),
  };
}

/**
 * Mengembalikan salinan baru DEFAULT_HOMEPAGE_CONFIG agar mutasi state lokal tidak mencemari konstanta kanonis.
 */
export function cloneDefaultHomepageConfig(): HomepageConfigDto {
  return {
    sections: DEFAULT_HOMEPAGE_CONFIG.sections.map((section) => ({ ...section })),
    hero: {
      ...DEFAULT_HOMEPAGE_CONFIG.hero,
      collectionSlugs: [],
      coverModelSlugs: {},
    },
    categories: {
      ...DEFAULT_HOMEPAGE_CONFIG.categories,
      categorySlugs: [],
      coverModelSlugs: {},
    },
    collectionChapters: {
      ...DEFAULT_HOMEPAGE_CONFIG.collectionChapters,
      collectionSlugs: [],
      coverModelSlugs: {},
    },
    studioSpotlight: {
      ...DEFAULT_HOMEPAGE_CONFIG.studioSpotlight,
      curatedModelSlugs: [],
    },
    capsuleDrops: {
      ...DEFAULT_HOMEPAGE_CONFIG.capsuleDrops,
    },
    catalogCallout: {
      ...DEFAULT_HOMEPAGE_CONFIG.catalogCallout,
    },
  };
}

/**
 * Menormalkan daftar seksi Beranda:
 * - Memaksa `hero` selalu di indeks 0 dengan `enabled: true`
 * - Deduplikasi ID seksi
 * - Melengkapi seluruh 8 ID seksi kanonis yang hilang dengan `enabled: true`
 */
export function normalizeHomepageSections(rawSections: unknown): HomepageSectionConfigDto[] {
  const seen = new Set<HomepageSectionId>(['hero']);
  const orderedRest: HomepageSectionConfigDto[] = [];

  if (Array.isArray(rawSections)) {
    for (const item of rawSections) {
      if (!isPlainRecord(item)) continue;
      const rawId = item.id;
      if (typeof rawId !== 'string' || !VALID_SECTION_ID_SET.has(rawId)) continue;
      const id = rawId as HomepageSectionId;
      if (id === 'hero' || seen.has(id)) continue;
      seen.add(id);
      orderedRest.push({
        id,
        enabled: typeof item.enabled === 'boolean' ? item.enabled : true,
      });
    }
  }

  for (const id of HOMEPAGE_SECTION_IDS) {
    if (!seen.has(id)) {
      seen.add(id);
      orderedRest.push({ id, enabled: true });
    }
  }

  return [{ id: 'hero', enabled: true }, ...orderedRest];
}

/**
 * Menormalkan payload `homepage_config` (termasuk objek kosong `{}` dari DB lama)
 * menjadi `HomepageConfigDto` yang utuh, aman, dan sesuai guardrail.
 */
export function normalizeHomepageConfig(raw: unknown): HomepageConfigDto {
  if (!isPlainRecord(raw)) {
    return cloneDefaultHomepageConfig();
  }

  const rawHero = isPlainRecord(raw.hero) ? raw.hero : {};
  const rawCategories = isPlainRecord(raw.categories) ? raw.categories : {};
  const rawChapters = isPlainRecord(raw.collectionChapters) ? raw.collectionChapters : {};
  const rawStudioSpotlight = isPlainRecord(raw.studioSpotlight) ? raw.studioSpotlight : {};
  const rawCapsule = isPlainRecord(raw.capsuleDrops) ? raw.capsuleDrops : {};
  const rawCallout = isPlainRecord(raw.catalogCallout) ? raw.catalogCallout : {};

  const normalizedChapterDisplayConfigs = normalizeChapterDisplayConfigs(
    rawChapters.chapterDisplayConfigs
  );

  return {
    sections: normalizeHomepageSections(raw.sections),
    hero: {
      mode: normalizeCurationMode(rawHero.mode),
      eyebrowId: normalizeBoundedText(rawHero.eyebrowId, HOMEPAGE_CONFIG_LIMITS.EYEBROW_MAX_LEN),
      eyebrowEn: normalizeBoundedText(rawHero.eyebrowEn, HOMEPAGE_CONFIG_LIMITS.EYEBROW_MAX_LEN),
      headlineId: normalizeBoundedText(rawHero.headlineId, HOMEPAGE_CONFIG_LIMITS.HEADLINE_MAX_LEN),
      headlineEn: normalizeBoundedText(rawHero.headlineEn, HOMEPAGE_CONFIG_LIMITS.HEADLINE_MAX_LEN),
      collectionSlugs: normalizeSlugArray(
        rawHero.collectionSlugs,
        HOMEPAGE_CONFIG_LIMITS.HERO_MAX_COLLECTIONS
      ),
      coverModelSlugs: normalizeCoverModelSlugs(rawHero.coverModelSlugs),
    },
    categories: {
      mode: normalizeCurationMode(rawCategories.mode),
      categorySlugs: normalizeSlugArray(
        rawCategories.categorySlugs,
        HOMEPAGE_CONFIG_LIMITS.CATEGORIES_MAX_ITEMS
      ),
      coverModelSlugs: normalizeCoverModelSlugs(rawCategories.coverModelSlugs),
    },
    collectionChapters: {
      mode: normalizeCurationMode(rawChapters.mode),
      collectionSlugs: normalizeSlugArray(
        rawChapters.collectionSlugs,
        HOMEPAGE_CONFIG_LIMITS.CHAPTERS_MAX_COLLECTIONS
      ),
      coverModelSlugs: normalizeCoverModelSlugs(rawChapters.coverModelSlugs),
      ...(Object.keys(normalizedChapterDisplayConfigs).length > 0
        ? { chapterDisplayConfigs: normalizedChapterDisplayConfigs }
        : {}),
    },
    studioSpotlight: {
      titleId: normalizeBoundedText(
        rawStudioSpotlight.titleId,
        HOMEPAGE_CONFIG_LIMITS.STUDIO_SPOTLIGHT_TITLE_MAX_LEN
      ),
      titleEn: normalizeBoundedText(
        rawStudioSpotlight.titleEn,
        HOMEPAGE_CONFIG_LIMITS.STUDIO_SPOTLIGHT_TITLE_MAX_LEN
      ),
      subtitleId: normalizeBoundedText(
        rawStudioSpotlight.subtitleId,
        HOMEPAGE_CONFIG_LIMITS.STUDIO_SPOTLIGHT_SUBTITLE_MAX_LEN
      ),
      subtitleEn: normalizeBoundedText(
        rawStudioSpotlight.subtitleEn,
        HOMEPAGE_CONFIG_LIMITS.STUDIO_SPOTLIGHT_SUBTITLE_MAX_LEN
      ),
      displayMode: normalizeStudioSpotlightDisplayMode(
        rawStudioSpotlight.displayMode,
        'HORIZONTAL_RUNWAY'
      ),
      cardLimit: normalizeRunwayLimit(rawStudioSpotlight.cardLimit, 8),
      curatedModelSlugs: normalizeSlugArray(
        rawStudioSpotlight.curatedModelSlugs,
        HOMEPAGE_CONFIG_LIMITS.STUDIO_SPOTLIGHT_MAX_MODELS
      ),
    },
    capsuleDrops: {
      titleId: normalizeBoundedText(
        rawCapsule.titleId,
        HOMEPAGE_CONFIG_LIMITS.CAPSULE_TITLE_MAX_LEN
      ),
      titleEn: normalizeBoundedText(
        rawCapsule.titleEn,
        HOMEPAGE_CONFIG_LIMITS.CAPSULE_TITLE_MAX_LEN
      ),
    },
    catalogCallout: {
      titleId: normalizeBoundedText(
        rawCallout.titleId,
        HOMEPAGE_CONFIG_LIMITS.CALLOUT_TITLE_MAX_LEN
      ),
      titleEn: normalizeBoundedText(
        rawCallout.titleEn,
        HOMEPAGE_CONFIG_LIMITS.CALLOUT_TITLE_MAX_LEN
      ),
      subtitleId: normalizeBoundedText(
        rawCallout.subtitleId,
        HOMEPAGE_CONFIG_LIMITS.CALLOUT_SUBTITLE_MAX_LEN
      ),
      subtitleEn: normalizeBoundedText(
        rawCallout.subtitleEn,
        HOMEPAGE_CONFIG_LIMITS.CALLOUT_SUBTITLE_MAX_LEN
      ),
    },
  };
}
