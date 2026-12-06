export interface ShippingZoneRateDto {
  provinceId: string;
  provinceName: string;
  regRatePerKg: number;
  expressRatePerKg: number;
  etdReg: string;
  etdExpress: string;
}

export interface ShippingConfigDto {
  originLabel: string;
  originCityId: string | null;
  packagingWeightGram: number;
  enablePickup: boolean;
  pickupAddress: string;
  pickupHours: string;
  defaultRatePerKg: number;
  zoneRates: ShippingZoneRateDto[];
}

export interface PublicShippingConfigDto {
  originLabel: string;
  packagingWeightGram: number;
  enablePickup: boolean;
  pickupAddress: string;
  pickupHours: string;
}

export const SHIPPING_CONFIG_LIMITS = {
  MIN_MODEL_WEIGHT_GRAM: 50,
  MAX_MODEL_WEIGHT_GRAM: 10000,
  DEFAULT_MODEL_WEIGHT_GRAM: 250,
  MIN_PACKAGING_WEIGHT_GRAM: 0,
  MAX_PACKAGING_WEIGHT_GRAM: 5000,
  MIN_RATE_PER_KG: 1000,
  MAX_RATE_PER_KG: 500000,
  MAX_ZONE_RATES: 50,
  ORIGIN_LABEL_MAX_LEN: 120,
  ORIGIN_CITY_ID_MAX_LEN: 40,
  PICKUP_ADDRESS_MAX_LEN: 300,
  PICKUP_HOURS_MAX_LEN: 120,
  PROVINCE_NAME_MAX_LEN: 100,
  ETD_MAX_LEN: 40,
} as const;

export const DEFAULT_ZONE_RATES: ShippingZoneRateDto[] = [
  {
    provinceId: '21',
    provinceName: 'Kepulauan Riau',
    regRatePerKg: 12000,
    expressRatePerKg: 22000,
    etdReg: '1-2 hari',
    etdExpress: '1 hari',
  },
  {
    provinceId: '14',
    provinceName: 'Riau',
    regRatePerKg: 19000,
    expressRatePerKg: 31000,
    etdReg: '2-3 hari',
    etdExpress: '1-2 hari',
  },
  {
    provinceId: '12',
    provinceName: 'Sumatera Utara',
    regRatePerKg: 24000,
    expressRatePerKg: 38000,
    etdReg: '2-4 hari',
    etdExpress: '1-2 hari',
  },
  {
    provinceId: '13',
    provinceName: 'Sumatera Barat',
    regRatePerKg: 23000,
    expressRatePerKg: 36000,
    etdReg: '2-4 hari',
    etdExpress: '1-2 hari',
  },
  {
    provinceId: '16',
    provinceName: 'Sumatera Selatan',
    regRatePerKg: 23000,
    expressRatePerKg: 37000,
    etdReg: '2-4 hari',
    etdExpress: '1-2 hari',
  },
  {
    provinceId: '18',
    provinceName: 'Lampung',
    regRatePerKg: 24000,
    expressRatePerKg: 38000,
    etdReg: '2-4 hari',
    etdExpress: '1-2 hari',
  },
  {
    provinceId: '31',
    provinceName: 'DKI Jakarta',
    regRatePerKg: 22000,
    expressRatePerKg: 35000,
    etdReg: '2-3 hari',
    etdExpress: '1 hari',
  },
  {
    provinceId: '32',
    provinceName: 'Jawa Barat',
    regRatePerKg: 24000,
    expressRatePerKg: 38000,
    etdReg: '2-4 hari',
    etdExpress: '1-2 hari',
  },
  {
    provinceId: '36',
    provinceName: 'Banten',
    regRatePerKg: 24000,
    expressRatePerKg: 38000,
    etdReg: '2-4 hari',
    etdExpress: '1-2 hari',
  },
  {
    provinceId: '33',
    provinceName: 'Jawa Tengah',
    regRatePerKg: 26000,
    expressRatePerKg: 42000,
    etdReg: '3-4 hari',
    etdExpress: '1-2 hari',
  },
  {
    provinceId: '34',
    provinceName: 'DI Yogyakarta',
    regRatePerKg: 26000,
    expressRatePerKg: 42000,
    etdReg: '3-4 hari',
    etdExpress: '1-2 hari',
  },
  {
    provinceId: '35',
    provinceName: 'Jawa Timur',
    regRatePerKg: 28000,
    expressRatePerKg: 45000,
    etdReg: '3-5 hari',
    etdExpress: '1-2 hari',
  },
  {
    provinceId: '51',
    provinceName: 'Bali',
    regRatePerKg: 32000,
    expressRatePerKg: 50000,
    etdReg: '3-5 hari',
    etdExpress: '2 hari',
  },
  {
    provinceId: '61',
    provinceName: 'Kalimantan Barat',
    regRatePerKg: 30000,
    expressRatePerKg: 48000,
    etdReg: '3-5 hari',
    etdExpress: '2 hari',
  },
  {
    provinceId: '64',
    provinceName: 'Kalimantan Timur',
    regRatePerKg: 36000,
    expressRatePerKg: 56000,
    etdReg: '4-6 hari',
    etdExpress: '2-3 hari',
  },
  {
    provinceId: '73',
    provinceName: 'Sulawesi Selatan',
    regRatePerKg: 38000,
    expressRatePerKg: 58000,
    etdReg: '4-6 hari',
    etdExpress: '2-3 hari',
  },
  {
    provinceId: '94',
    provinceName: 'Papua',
    regRatePerKg: 65000,
    expressRatePerKg: 95000,
    etdReg: '6-10 hari',
    etdExpress: '3-5 hari',
  },
];

export const DEFAULT_SHIPPING_CONFIG: ShippingConfigDto = {
  originLabel: 'Batam (Workshop YNG Apparel)',
  originCityId: null,
  packagingWeightGram: 150,
  enablePickup: true,
  pickupAddress: 'Workshop YNG Apparel, Batam, Kepulauan Riau',
  pickupHours: 'Senin - Sabtu, 09.00 - 17.00 WIB',
  defaultRatePerKg: 32000,
  zoneRates: DEFAULT_ZONE_RATES.map((zone) => ({ ...zone })),
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toBoundedInt(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  const rounded = Math.round(value);
  if (rounded < min || rounded > max) {
    return fallback;
  }
  return rounded;
}

function toBoundedText(value: unknown, fallback: string, maxLen: number): string {
  if (typeof value !== 'string') {
    return fallback;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed.slice(0, maxLen) : fallback;
}

function normalizeZoneRates(raw: unknown): ShippingZoneRateDto[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_ZONE_RATES.map((zone) => ({ ...zone }));
  }

  const seenIds = new Set<string>();
  const normalized: ShippingZoneRateDto[] = [];

  for (const entry of raw) {
    if (!isRecord(entry)) {
      continue;
    }
    const provinceId =
      typeof entry['provinceId'] === 'string' ? entry['provinceId'].trim().slice(0, 20) : '';
    const provinceName =
      typeof entry['provinceName'] === 'string'
        ? entry['provinceName'].trim().slice(0, SHIPPING_CONFIG_LIMITS.PROVINCE_NAME_MAX_LEN)
        : '';

    if (!provinceId || !provinceName || seenIds.has(provinceId)) {
      continue;
    }
    seenIds.add(provinceId);

    const regRatePerKg = toBoundedInt(
      entry['regRatePerKg'],
      DEFAULT_SHIPPING_CONFIG.defaultRatePerKg,
      SHIPPING_CONFIG_LIMITS.MIN_RATE_PER_KG,
      SHIPPING_CONFIG_LIMITS.MAX_RATE_PER_KG
    );
    const expressRaw = toBoundedInt(
      entry['expressRatePerKg'],
      Math.round((regRatePerKg * 150) / 100),
      SHIPPING_CONFIG_LIMITS.MIN_RATE_PER_KG,
      SHIPPING_CONFIG_LIMITS.MAX_RATE_PER_KG
    );
    const expressRatePerKg = Math.max(regRatePerKg, expressRaw);

    normalized.push({
      provinceId,
      provinceName,
      regRatePerKg,
      expressRatePerKg,
      etdReg: toBoundedText(entry['etdReg'], '2-4 hari', SHIPPING_CONFIG_LIMITS.ETD_MAX_LEN),
      etdExpress: toBoundedText(
        entry['etdExpress'],
        '1-2 hari',
        SHIPPING_CONFIG_LIMITS.ETD_MAX_LEN
      ),
    });

    if (normalized.length >= SHIPPING_CONFIG_LIMITS.MAX_ZONE_RATES) {
      break;
    }
  }

  return normalized.length > 0 ? normalized : DEFAULT_ZONE_RATES.map((zone) => ({ ...zone }));
}

export function normalizeShippingConfig(raw: unknown): ShippingConfigDto {
  if (!isRecord(raw) || Object.keys(raw).length === 0) {
    return {
      ...DEFAULT_SHIPPING_CONFIG,
      zoneRates: DEFAULT_ZONE_RATES.map((zone) => ({ ...zone })),
    };
  }

  const originCityIdRaw =
    typeof raw['originCityId'] === 'string'
      ? raw['originCityId'].trim().slice(0, SHIPPING_CONFIG_LIMITS.ORIGIN_CITY_ID_MAX_LEN)
      : '';

  return {
    originLabel: toBoundedText(
      raw['originLabel'],
      DEFAULT_SHIPPING_CONFIG.originLabel,
      SHIPPING_CONFIG_LIMITS.ORIGIN_LABEL_MAX_LEN
    ),
    originCityId: originCityIdRaw.length > 0 ? originCityIdRaw : null,
    packagingWeightGram: toBoundedInt(
      raw['packagingWeightGram'],
      DEFAULT_SHIPPING_CONFIG.packagingWeightGram,
      SHIPPING_CONFIG_LIMITS.MIN_PACKAGING_WEIGHT_GRAM,
      SHIPPING_CONFIG_LIMITS.MAX_PACKAGING_WEIGHT_GRAM
    ),
    enablePickup:
      typeof raw['enablePickup'] === 'boolean'
        ? raw['enablePickup']
        : DEFAULT_SHIPPING_CONFIG.enablePickup,
    pickupAddress: toBoundedText(
      raw['pickupAddress'],
      DEFAULT_SHIPPING_CONFIG.pickupAddress,
      SHIPPING_CONFIG_LIMITS.PICKUP_ADDRESS_MAX_LEN
    ),
    pickupHours: toBoundedText(
      raw['pickupHours'],
      DEFAULT_SHIPPING_CONFIG.pickupHours,
      SHIPPING_CONFIG_LIMITS.PICKUP_HOURS_MAX_LEN
    ),
    defaultRatePerKg: toBoundedInt(
      raw['defaultRatePerKg'],
      DEFAULT_SHIPPING_CONFIG.defaultRatePerKg,
      SHIPPING_CONFIG_LIMITS.MIN_RATE_PER_KG,
      SHIPPING_CONFIG_LIMITS.MAX_RATE_PER_KG
    ),
    zoneRates: normalizeZoneRates(raw['zoneRates']),
  };
}

export function toPublicShippingConfig(config: ShippingConfigDto): PublicShippingConfigDto {
  return {
    originLabel: config.originLabel,
    packagingWeightGram: config.packagingWeightGram,
    enablePickup: config.enablePickup,
    pickupAddress: config.pickupAddress,
    pickupHours: config.pickupHours,
  };
}
