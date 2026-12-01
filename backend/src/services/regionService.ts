import type { RegionOptionDto } from '@yng/shared';
import regionModel, { type RawRegionItem, type RegionRepository } from '../models/regionModel.js';

export const REGION_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

const ALWAYS_UPPERCASE_ACRONYMS = new Set(['DKI', 'DIY', 'NAD', 'NTB', 'NTT']);
const ROMAN_NUMERAL_REGEX = /^(II|III|IV|VI|VII|VIII|IX|XI|XII)$/i;
const LOWERCASE_CONNECTORS = new Set(['dan', 'di', 'ke', 'dari']);

function toTitleSegment(segment: string, isFirstToken: boolean): string {
  if (!segment) return segment;
  const upper = segment.toUpperCase();
  const lower = segment.toLowerCase();

  if (ALWAYS_UPPERCASE_ACRONYMS.has(upper)) {
    return upper;
  }

  if (isFirstToken && upper === 'DI') {
    return 'DI';
  }

  if (ROMAN_NUMERAL_REGEX.test(upper)) {
    return upper;
  }

  if (!isFirstToken && LOWERCASE_CONNECTORS.has(lower)) {
    return lower;
  }

  return `${lower.charAt(0).toUpperCase()}${lower.slice(1)}`;
}

function formatRegionToken(token: string, tokenIndex: number): string {
  const match = /^([("'[]*)(.+?)([)"'.,\]]*)$/.exec(token);
  if (!match) {
    return toTitleSegment(token, tokenIndex === 0);
  }

  const leading = match[1] ?? '';
  const core = match[2] ?? token;
  const trailing = match[3] ?? '';

  const formattedCore = core
    .split(/([-/])/)
    .map((part, partIndex) => {
      if (part === '-' || part === '/') {
        return part;
      }
      return toTitleSegment(part, tokenIndex === 0 && partIndex === 0);
    })
    .join('');

  return `${leading}${formattedCore}${trailing}`;
}

/**
 * Mengubah nama wilayah ALL CAPS dari sumber eksternal menjadi Title Case Indonesia yang rapi.
 */
export function formatIndonesianRegionName(raw: string): string {
  const collapsed = raw.trim().replace(/\s+/g, ' ');
  if (!collapsed) return '';

  return collapsed
    .split(' ')
    .map((token, idx) => formatRegionToken(token, idx))
    .join(' ');
}

export interface RegionService {
  listProvinces: () => Promise<RegionOptionDto[]>;
  listRegencies: (provinceId: string) => Promise<RegionOptionDto[]>;
  listDistricts: (regencyId: string) => Promise<RegionOptionDto[]>;
  clearCache: () => void;
}

export interface CreateRegionServiceOptions {
  ttlMs?: number;
  nowFn?: () => number;
}

interface RegionCacheEntry {
  data: RegionOptionDto[];
  expiresAt: number;
}

/**
 * Membangun service wilayah Indonesia dengan cache in-memory 24 jam dan coalescing request paralel.
 */
export function createRegionService(
  repo: RegionRepository = regionModel,
  options: CreateRegionServiceOptions = {}
): RegionService {
  const ttlMs = options.ttlMs ?? REGION_CACHE_TTL_MS;
  const nowFn = options.nowFn ?? Date.now;

  const cache = new Map<string, RegionCacheEntry>();
  const inFlight = new Map<string, Promise<RegionOptionDto[]>>();

  async function getCachedOrFetch(
    cacheKey: string,
    fetcher: () => Promise<RawRegionItem[]>
  ): Promise<RegionOptionDto[]> {
    const now = nowFn();
    const cached = cache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return cached.data;
    }

    const pending = inFlight.get(cacheKey);
    if (pending) {
      return pending;
    }

    const task = (async () => {
      const rawItems = await fetcher();
      const formatted = rawItems
        .map((item) => ({
          id: item.id,
          name: formatIndonesianRegionName(item.name),
        }))
        .sort((a, b) => a.name.localeCompare(b.name, 'id'));

      cache.set(cacheKey, {
        data: formatted,
        expiresAt: nowFn() + ttlMs,
      });

      return formatted;
    })();

    inFlight.set(cacheKey, task);
    try {
      return await task;
    } finally {
      inFlight.delete(cacheKey);
    }
  }

  return {
    listProvinces: () => getCachedOrFetch('provinces', () => repo.fetchProvinces()),
    listRegencies: (provinceId: string) =>
      getCachedOrFetch(`regencies:${provinceId}`, () => repo.fetchRegencies(provinceId)),
    listDistricts: (regencyId: string) =>
      getCachedOrFetch(`districts:${regencyId}`, () => repo.fetchDistricts(regencyId)),
    clearCache: () => {
      cache.clear();
      inFlight.clear();
    },
  };
}

export default createRegionService();
