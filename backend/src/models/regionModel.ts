import { AppError } from '../middleware/errorHandler.js';

export interface RawRegionItem {
  id: string;
  name: string;
}

export interface RegionRepository {
  fetchProvinces: () => Promise<RawRegionItem[]>;
  fetchRegencies: (provinceId: string) => Promise<RawRegionItem[]>;
  fetchDistricts: (regencyId: string) => Promise<RawRegionItem[]>;
}

export interface CreateRegionModelOptions {
  baseUrl?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

const DEFAULT_REGION_API_BASE_URL = 'https://www.emsifa.com/api-wilayah-indonesia/api';
const DEFAULT_TIMEOUT_MS = 4_000;
const REGION_ID_REGEX = /^\d{1,10}$/;
const REGION_UNAVAILABLE_MESSAGE =
  'Layanan data wilayah Indonesia sedang tidak tersedia. Silakan ketik alamat secara manual.';

function assertSafeRegionId(rawId: string): string {
  const trimmed = String(rawId ?? '').trim();
  if (!REGION_ID_REGEX.test(trimmed)) {
    throw new AppError('Parameter ID wilayah tidak valid.', 400);
  }
  return trimmed;
}

function isValidRawRegionItem(value: unknown): value is RawRegionItem {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { id?: unknown }).id === 'string' &&
    typeof (value as { name?: unknown }).name === 'string'
  );
}

/**
 * Membangun model klien HTTP ringan untuk mengambil daftar provinsi, kota/kabupaten, dan kecamatan Indonesia.
 */
export function createRegionModel(options: CreateRegionModelOptions = {}): RegionRepository {
  const baseUrl = (options.baseUrl ?? DEFAULT_REGION_API_BASE_URL).replace(/\/+$/, '');
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;

  async function fetchRegionJson(url: string): Promise<RawRegionItem[]> {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
    }, timeoutMs);

    try {
      const response = await fetchImpl(url, {
        signal: controller.signal,
        redirect: 'error',
        headers: {
          Accept: 'application/json',
        },
      });

      if (!response.ok) {
        throw new AppError(REGION_UNAVAILABLE_MESSAGE, 503);
      }

      const payload: unknown = await response.json();
      if (!Array.isArray(payload) || !payload.every(isValidRawRegionItem)) {
        throw new AppError(REGION_UNAVAILABLE_MESSAGE, 503);
      }

      return payload.map((item) => ({
        id: item.id.trim(),
        name: item.name.trim(),
      }));
    } catch (err: unknown) {
      if (err instanceof AppError) {
        throw err;
      }
      throw new AppError(REGION_UNAVAILABLE_MESSAGE, 503);
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    fetchProvinces: () => fetchRegionJson(`${baseUrl}/provinces.json`),
    fetchRegencies: async (provinceId: string) =>
      fetchRegionJson(
        `${baseUrl}/regencies/${encodeURIComponent(assertSafeRegionId(provinceId))}.json`
      ),
    fetchDistricts: async (regencyId: string) =>
      fetchRegionJson(
        `${baseUrl}/districts/${encodeURIComponent(assertSafeRegionId(regencyId))}.json`
      ),
  };
}

export default createRegionModel();
