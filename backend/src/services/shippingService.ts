import {
  FULFILLMENT_TYPE,
  SHIPPING_CONFIG_LIMITS,
  SHIPPING_METHOD,
  SHIPPING_RATE_SOURCE,
  normalizeShippingConfig,
  type CreateOrderRequestDto,
  type FulfillmentType,
  type Rupiah,
  type ShippingCalculationResultDto,
  type ShippingConfigDto,
  type ShippingMethod,
  type ShippingRateOptionDto,
  type ShippingRatesInputDto,
  type ShippingZoneRateDto,
} from '@yng/shared';
import { query } from '../config/database.js';
import { env } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';

export interface CartShippingWeightItem {
  cartItemUuid: string;
  modelId: number;
  modelName: string;
  weightGram: number;
  totalQuantity: number;
}

export interface ResolvedUserShippingAddress {
  addressUuid: string;
  provinceName: string;
  cityName: string;
  districtName: string;
}

export interface ShippingRepository {
  getShippingConfig(): Promise<ShippingConfigDto>;
  getCartItemsWeightsForUser(
    userId: number,
    cartItemUuids?: readonly string[]
  ): Promise<CartShippingWeightItem[]>;
  findUserAddressByUuid(
    userId: number,
    addressUuid: string
  ): Promise<ResolvedUserShippingAddress | null>;
}

export interface ShippingServiceDeps {
  shippingRepo?: ShippingRepository;
  fetchImpl?: typeof fetch;
  apiKey?: string;
  apiBaseUrl?: string;
  apiTimeoutMs?: number;
}

export interface AuthoritativeShippingResolution {
  fulfillmentType: FulfillmentType;
  shippingMethod: ShippingMethod;
  courierCode: string;
  shippingService: string;
  shippingEtd: string;
  shippingFee: Rupiah;
  totalWeightGram: number;
  chargeableWeightKg: number;
}

interface CartConfigSizeJson {
  sizeId?: number;
  qty?: number;
}

interface CartConfigJson {
  sizes?: CartConfigSizeJson[];
}

function sumCartConfigQty(config: unknown): number {
  if (!config || typeof config !== 'object') {
    return 0;
  }
  const sizes = (config as CartConfigJson).sizes;
  if (!Array.isArray(sizes)) {
    return 0;
  }
  let total = 0;
  for (const s of sizes) {
    const qty = Number(s?.qty ?? 0);
    if (Number.isFinite(qty) && qty > 0) {
      total += Math.round(qty);
    }
  }
  return total;
}

export const shippingModel: ShippingRepository = {
  async getShippingConfig(): Promise<ShippingConfigDto> {
    const res = await query<{ shipping_config: unknown }>(
      `SELECT shipping_config
       FROM app_settings
       WHERE setting_key = 'shipping_config'
       LIMIT 1`
    );
    return normalizeShippingConfig(res.rows[0]?.shipping_config);
  },

  async getCartItemsWeightsForUser(
    userId: number,
    cartItemUuids?: readonly string[]
  ): Promise<CartShippingWeightItem[]> {
    const hasFilter = Array.isArray(cartItemUuids) && cartItemUuids.length > 0;
    const uniqueUuids = hasFilter ? [...new Set(cartItemUuids)] : [];
    const res = hasFilter
      ? await query<{
          cart_item_uuid: string;
          model_id: number;
          model_name: string;
          weight_gram: number;
          config: unknown;
        }>(
          `SELECT ci.cart_item_uuid,
                  ci.model_id,
                  gm.name AS model_name,
                  gm.weight_gram,
                  ci.config
           FROM cart_items ci
           INNER JOIN garment_models gm ON gm.id = ci.model_id
           WHERE ci.user_id = $1
             AND ci.cart_item_uuid = ANY($2::uuid[])
           ORDER BY ci.created_at ASC, ci.id ASC`,
          [userId, uniqueUuids]
        )
      : await query<{
          cart_item_uuid: string;
          model_id: number;
          model_name: string;
          weight_gram: number;
          config: unknown;
        }>(
          `SELECT ci.cart_item_uuid,
                  ci.model_id,
                  gm.name AS model_name,
                  gm.weight_gram,
                  ci.config
           FROM cart_items ci
           INNER JOIN garment_models gm ON gm.id = ci.model_id
           WHERE ci.user_id = $1
           ORDER BY ci.created_at ASC, ci.id ASC`,
          [userId]
        );

    return res.rows.map((row) => ({
      cartItemUuid: row.cart_item_uuid,
      modelId: Number(row.model_id),
      modelName: row.model_name,
      weightGram:
        typeof row.weight_gram === 'number' && Number.isFinite(row.weight_gram)
          ? Math.max(SHIPPING_CONFIG_LIMITS.MIN_MODEL_WEIGHT_GRAM, Math.round(row.weight_gram))
          : SHIPPING_CONFIG_LIMITS.DEFAULT_MODEL_WEIGHT_GRAM,
      totalQuantity: sumCartConfigQty(row.config),
    }));
  },

  async findUserAddressByUuid(
    userId: number,
    addressUuid: string
  ): Promise<ResolvedUserShippingAddress | null> {
    const res = await query<{
      address_uuid: string;
      province_name: string;
      city_name: string;
      district_name: string;
    }>(
      `SELECT address_uuid, province_name, city_name, district_name
       FROM user_addresses
       WHERE address_uuid = $1
         AND user_id = $2
       LIMIT 1`,
      [addressUuid, userId]
    );
    const row = res.rows[0];
    if (!row) {
      return null;
    }
    return {
      addressUuid: row.address_uuid,
      provinceName: row.province_name,
      cityName: row.city_name,
      districtName: row.district_name,
    };
  },
};

export function normalizeProvinceNameForMatch(value: string | null | undefined): string {
  if (!value) return '';
  return value
    .trim()
    .toLowerCase()
    .replace(/^provinsi\s+/i, '')
    .replace(/^daerah khusus ibukota\s+/i, 'dki ')
    .replace(/^daerah istimewa\s+/i, 'di ')
    .replace(/\s+/g, ' ');
}

export function findZoneRate(
  zoneRates: readonly ShippingZoneRateDto[],
  destination: { provinceId?: string | null; provinceName?: string | null }
): ShippingZoneRateDto | null {
  const pid = destination.provinceId?.trim();
  if (pid) {
    const byId = zoneRates.find((z) => z.provinceId.trim().toLowerCase() === pid.toLowerCase());
    if (byId) return byId;
  }

  const normalizedName = normalizeProvinceNameForMatch(destination.provinceName);
  if (normalizedName) {
    const byExact = zoneRates.find(
      (z) => normalizeProvinceNameForMatch(z.provinceName) === normalizedName
    );
    if (byExact) return byExact;

    const byPartial = zoneRates.find((z) => {
      const zn = normalizeProvinceNameForMatch(z.provinceName);
      return zn.length > 0 && (normalizedName.includes(zn) || zn.includes(normalizedName));
    });
    if (byPartial) return byPartial;
  }

  return null;
}

export function calculateOrderWeightGram(
  items: ReadonlyArray<{ weightGram: number; quantity: number }>,
  packagingWeightGram: number
): {
  itemsWeightGram: number;
  packagingWeightGram: number;
  totalWeightGram: number;
  chargeableWeightKg: number;
} {
  let itemsWeightGram = 0;
  for (const item of items) {
    const qty = Math.max(0, Math.round(Number(item.quantity)));
    const weight = Math.max(0, Math.round(Number(item.weightGram)));
    itemsWeightGram += weight * qty;
  }

  const safePackaging = itemsWeightGram > 0 ? Math.max(0, Math.round(packagingWeightGram)) : 0;
  const totalWeightGram = itemsWeightGram + safePackaging;
  const chargeableWeightKg = Math.max(1, Math.ceil(totalWeightGram / 1000));

  return {
    itemsWeightGram,
    packagingWeightGram: safePackaging,
    totalWeightGram,
    chargeableWeightKg,
  };
}

interface ExternalRateItem {
  code?: unknown;
  name?: unknown;
  service?: unknown;
  description?: unknown;
  cost?: unknown;
  etd?: unknown;
}

function mapExternalCourierCode(rawCode: string): string | null {
  const normalized = rawCode.trim().toUpperCase();
  if (normalized === 'JNE') return 'JNE';
  if (normalized === 'JNT' || normalized === 'J&T') return 'JNT';
  if (normalized === 'SICEPAT') return 'SICEPAT';
  return null;
}

function parseExternalApiOptions(payload: unknown): ShippingRateOptionDto[] {
  if (!payload || typeof payload !== 'object') {
    return [];
  }
  const obj = payload as Record<string, unknown>;
  const rawList = Array.isArray(obj['data'])
    ? obj['data']
    : Array.isArray((obj['rajaongkir'] as Record<string, unknown> | undefined)?.['results'])
      ? ((obj['rajaongkir'] as Record<string, unknown>)['results'] as unknown[])
      : [];

  const parsed: ShippingRateOptionDto[] = [];
  for (const entry of rawList) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as ExternalRateItem;

    // Handle nested costs[] (classic RajaOngkir shape) or flat Komerce v1 shape
    if (Array.isArray((entry as { costs?: unknown }).costs)) {
      const courierCode = mapExternalCourierCode(String(item.code ?? ''));
      if (!courierCode) continue;
      const courierName =
        typeof item.name === 'string' && item.name.trim() ? item.name.trim() : courierCode;
      for (const costEntry of (entry as { costs: unknown[] }).costs) {
        if (!costEntry || typeof costEntry !== 'object') continue;
        const c = costEntry as {
          service?: unknown;
          description?: unknown;
          cost?: Array<{ value?: unknown; etd?: unknown }>;
        };
        const firstCost = Array.isArray(c.cost) ? c.cost[0] : undefined;
        const value = Math.round(Number(firstCost?.value ?? 0));
        const serviceCode = String(c.service ?? '')
          .trim()
          .toUpperCase();
        if (!serviceCode || !Number.isFinite(value) || value <= 0) continue;
        const etdRaw = String(firstCost?.etd ?? '2-4 hari').trim();
        parsed.push({
          method: SHIPPING_METHOD.COURIER,
          courierCode,
          courierName,
          serviceCode,
          serviceName:
            typeof c.description === 'string' && c.description.trim()
              ? c.description.trim()
              : serviceCode,
          cost: value,
          etd: /hari/i.test(etdRaw) ? etdRaw : `${etdRaw} hari`,
          source: SHIPPING_RATE_SOURCE.API,
        });
      }
      continue;
    }

    const courierCode = mapExternalCourierCode(String(item.code ?? ''));
    const serviceCode = String(item.service ?? '')
      .trim()
      .toUpperCase();
    const costValue = Math.round(Number(item.cost ?? 0));
    if (!courierCode || !serviceCode || !Number.isFinite(costValue) || costValue <= 0) {
      continue;
    }
    const etdRaw = String(item.etd ?? '2-4 hari').trim();
    parsed.push({
      method: SHIPPING_METHOD.COURIER,
      courierCode,
      courierName:
        typeof item.name === 'string' && item.name.trim() ? item.name.trim() : courierCode,
      serviceCode,
      serviceName:
        typeof item.description === 'string' && item.description.trim()
          ? item.description.trim()
          : serviceCode,
      cost: costValue,
      etd: /hari/i.test(etdRaw) ? etdRaw : `${etdRaw} hari`,
      source: SHIPPING_RATE_SOURCE.API,
    });
  }

  return parsed;
}

function buildZoneTableCourierOptions(
  chargeableWeightKg: number,
  config: ShippingConfigDto,
  destination: { provinceId?: string | null; provinceName?: string | null }
): ShippingRateOptionDto[] {
  const zone = findZoneRate(config.zoneRates, destination);
  const baseRegPerKg = zone ? zone.regRatePerKg : config.defaultRatePerKg;
  const baseExpPerKg = zone
    ? zone.expressRatePerKg
    : Math.max(baseRegPerKg, Math.round((config.defaultRatePerKg * 150) / 100));
  const etdReg = zone ? zone.etdReg : '3-5 hari';
  const etdExp = zone ? zone.etdExpress : '1-2 hari';

  const jntPerKg = Math.max(1000, baseRegPerKg - 1000);
  const sicepatRegPerKg = Math.max(1000, baseRegPerKg - 1500);
  const sicepatBestPerKg = Math.max(1000, baseExpPerKg - 1000);

  return [
    {
      method: SHIPPING_METHOD.COURIER,
      courierCode: 'SICEPAT',
      courierName: 'SiCepat Ekspres',
      serviceCode: 'REG',
      serviceName: 'SiCepat Reguler',
      cost: Math.round(sicepatRegPerKg * chargeableWeightKg),
      etd: etdReg,
      source: SHIPPING_RATE_SOURCE.ZONE_TABLE,
    },
    {
      method: SHIPPING_METHOD.COURIER,
      courierCode: 'JNT',
      courierName: 'J&T Express',
      serviceCode: 'EZ',
      serviceName: 'J&T EZ (Reguler)',
      cost: Math.round(jntPerKg * chargeableWeightKg),
      etd: etdReg,
      source: SHIPPING_RATE_SOURCE.ZONE_TABLE,
    },
    {
      method: SHIPPING_METHOD.COURIER,
      courierCode: 'JNE',
      courierName: 'JNE Express',
      serviceCode: 'REG',
      serviceName: 'JNE Reguler',
      cost: Math.round(baseRegPerKg * chargeableWeightKg),
      etd: etdReg,
      source: SHIPPING_RATE_SOURCE.ZONE_TABLE,
    },
    {
      method: SHIPPING_METHOD.COURIER,
      courierCode: 'SICEPAT',
      courierName: 'SiCepat Ekspres',
      serviceCode: 'BEST',
      serviceName: 'SiCepat BEST (Besok Sampai)',
      cost: Math.round(sicepatBestPerKg * chargeableWeightKg),
      etd: etdExp,
      source: SHIPPING_RATE_SOURCE.ZONE_TABLE,
    },
    {
      method: SHIPPING_METHOD.COURIER,
      courierName: 'JNE Express',
      courierCode: 'JNE',
      serviceCode: 'YES',
      serviceName: 'JNE YES (Yakin Esok Sampai)',
      cost: Math.round(baseExpPerKg * chargeableWeightKg),
      etd: etdExp,
      source: SHIPPING_RATE_SOURCE.ZONE_TABLE,
    },
  ];
}

export function buildPickupShippingOption(): ShippingRateOptionDto {
  return {
    method: SHIPPING_METHOD.PICKUP,
    courierCode: 'PICKUP',
    courierName: 'Ambil di Workshop',
    serviceCode: 'SELF_PICKUP',
    serviceName: 'Ambil Sendiri di Workshop',
    cost: 0,
    etd: 'Siap diambil setelah QC selesai',
    source: SHIPPING_RATE_SOURCE.PICKUP,
  };
}

export function createShippingService(deps: ShippingServiceDeps = {}) {
  const shippingRepo = deps.shippingRepo ?? shippingModel;
  const fetchImpl = deps.fetchImpl ?? globalThis.fetch;
  const apiKey = deps.apiKey ?? env.shippingApiKey;
  const apiBaseUrl = (deps.apiBaseUrl ?? env.shippingApiBaseUrl).replace(/\/+$/, '');
  const apiTimeoutMs = deps.apiTimeoutMs ?? env.shippingApiTimeoutMs;

  async function tryFetchExternalCourierOptions(input: {
    originCityId: string;
    destinationId: string;
    totalWeightGram: number;
  }): Promise<ShippingRateOptionDto[]> {
    if (!apiKey || !fetchImpl) {
      return [];
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), apiTimeoutMs);

    try {
      const body = new URLSearchParams({
        origin: input.originCityId,
        destination: input.destinationId,
        weight: String(Math.max(1000, input.totalWeightGram)),
        courier: 'jne:jnt:sicepat',
      });

      const response = await fetchImpl(`${apiBaseUrl}/calculate/domestic-cost`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          key: apiKey,
        },
        body: body.toString(),
        signal: controller.signal,
      });

      if (!response.ok) {
        return [];
      }

      const json = (await response.json()) as unknown;
      return parseExternalApiOptions(json);
    } catch {
      // Fallback mulus ke tabel zona lokal bila API eksternal timeout atau gagal
      return [];
    } finally {
      clearTimeout(timeoutId);
    }
  }

  async function getShippingOptions(input: {
    itemsWeightGram: number;
    packagingWeightGram?: number;
    provinceId?: string | null;
    provinceName?: string | null;
    regencyId?: string | null;
    districtId?: string | null;
    shippingConfig?: ShippingConfigDto;
  }): Promise<ShippingCalculationResultDto> {
    const config = input.shippingConfig ?? (await shippingRepo.getShippingConfig());
    const weightStats = calculateOrderWeightGram(
      [{ weightGram: input.itemsWeightGram, quantity: 1 }],
      input.packagingWeightGram ?? config.packagingWeightGram
    );

    const options: ShippingRateOptionDto[] = [];
    if (config.enablePickup) {
      options.push(buildPickupShippingOption());
    }

    const hasDestination = Boolean(
      input.provinceId?.trim() ||
      input.provinceName?.trim() ||
      input.regencyId?.trim() ||
      input.districtId?.trim()
    );

    if (hasDestination) {
      const destinationId = input.districtId?.trim() || input.regencyId?.trim() || '';
      let courierOptions: ShippingRateOptionDto[] = [];

      if (apiKey && config.originCityId && destinationId) {
        courierOptions = await tryFetchExternalCourierOptions({
          originCityId: config.originCityId,
          destinationId,
          totalWeightGram: weightStats.totalWeightGram,
        });
      }

      if (courierOptions.length === 0) {
        courierOptions = buildZoneTableCourierOptions(weightStats.chargeableWeightKg, config, {
          provinceId: input.provinceId,
          provinceName: input.provinceName,
        });
      }

      options.push(...courierOptions);
    }

    return {
      itemsWeightGram: weightStats.itemsWeightGram,
      packagingWeightGram: weightStats.packagingWeightGram,
      totalWeightGram: weightStats.totalWeightGram,
      chargeableWeightKg: weightStats.chargeableWeightKg,
      originLabel: config.originLabel,
      pickupAddress: config.enablePickup ? config.pickupAddress : null,
      pickupHours: config.enablePickup ? config.pickupHours : null,
      options,
    };
  }

  async function getCartShippingRates(
    userId: number,
    input: ShippingRatesInputDto
  ): Promise<ShippingCalculationResultDto> {
    const requestedUuids =
      input.cartItemUuids && input.cartItemUuids.length > 0
        ? [...new Set(input.cartItemUuids)]
        : [];

    const [cartItems, config, savedAddress] = await Promise.all([
      shippingRepo.getCartItemsWeightsForUser(
        userId,
        requestedUuids.length > 0 ? requestedUuids : undefined
      ),
      shippingRepo.getShippingConfig(),
      input.addressUuid
        ? shippingRepo.findUserAddressByUuid(userId, input.addressUuid)
        : Promise.resolve(null),
    ]);

    if (input.addressUuid && !savedAddress) {
      throw new AppError('Alamat tersimpan tidak ditemukan.', 404);
    }

    if (requestedUuids.length > 0 && cartItems.length !== requestedUuids.length) {
      throw new AppError(
        'Sebagian item keranjang yang dipilih tidak ditemukan atau bukan milik Anda.',
        404
      );
    }

    if (cartItems.length === 0) {
      throw new AppError('Keranjang belanja Anda masih kosong.', 400);
    }

    const weightStats = calculateOrderWeightGram(
      cartItems.map((item) => ({ weightGram: item.weightGram, quantity: item.totalQuantity })),
      config.packagingWeightGram
    );

    const effectiveProvinceName = input.provinceName?.trim() || savedAddress?.provinceName || null;

    return getShippingOptions({
      itemsWeightGram: weightStats.itemsWeightGram,
      packagingWeightGram: weightStats.packagingWeightGram,
      provinceId: input.provinceId ?? null,
      provinceName: effectiveProvinceName,
      regencyId: input.regencyId ?? null,
      districtId: input.districtId ?? null,
      shippingConfig: config,
    });
  }

  async function resolveAuthoritativeShippingSelection(input: {
    userId: number;
    payload: CreateOrderRequestDto;
  }): Promise<AuthoritativeShippingResolution> {
    const { userId, payload } = input;
    const requestedMethod: ShippingMethod =
      payload.shippingMethod ??
      (payload.fulfillmentType === FULFILLMENT_TYPE.PICKUP
        ? SHIPPING_METHOD.PICKUP
        : SHIPPING_METHOD.COURIER);

    if (
      payload.shippingMethod &&
      payload.fulfillmentType &&
      ((payload.shippingMethod === SHIPPING_METHOD.PICKUP &&
        payload.fulfillmentType !== FULFILLMENT_TYPE.PICKUP) ||
        (payload.shippingMethod === SHIPPING_METHOD.COURIER &&
          payload.fulfillmentType !== FULFILLMENT_TYPE.SHIP))
    ) {
      throw new AppError('Metode pengiriman dan jenis pemenuhan pesanan tidak konsisten.', 400);
    }

    const effectiveFulfillmentType: FulfillmentType =
      requestedMethod === SHIPPING_METHOD.PICKUP ? FULFILLMENT_TYPE.PICKUP : FULFILLMENT_TYPE.SHIP;

    const uniqueUuids = [...new Set(payload.cartItemUuids)];
    const [cartItems, config, savedAddress] = await Promise.all([
      shippingRepo.getCartItemsWeightsForUser(userId, uniqueUuids),
      shippingRepo.getShippingConfig(),
      effectiveFulfillmentType === FULFILLMENT_TYPE.SHIP && payload.addressUuid
        ? shippingRepo.findUserAddressByUuid(userId, payload.addressUuid)
        : Promise.resolve(null),
    ]);

    if (cartItems.length !== uniqueUuids.length) {
      throw new AppError(
        'Sebagian item keranjang yang dipilih tidak ditemukan atau bukan milik Anda.',
        404
      );
    }

    if (
      effectiveFulfillmentType === FULFILLMENT_TYPE.SHIP &&
      payload.addressUuid &&
      !savedAddress
    ) {
      throw new AppError('Alamat tersimpan tidak ditemukan.', 404);
    }

    const weightStats = calculateOrderWeightGram(
      cartItems.map((item) => ({ weightGram: item.weightGram, quantity: item.totalQuantity })),
      config.packagingWeightGram
    );

    if (requestedMethod === SHIPPING_METHOD.PICKUP) {
      if (!config.enablePickup) {
        throw new AppError('Pengambilan langsung di workshop sedang dinonaktifkan.', 400);
      }
      const pickupOption = buildPickupShippingOption();
      return {
        fulfillmentType: FULFILLMENT_TYPE.PICKUP,
        shippingMethod: SHIPPING_METHOD.PICKUP,
        courierCode: pickupOption.courierCode,
        shippingService: pickupOption.serviceCode,
        shippingEtd: pickupOption.etd,
        shippingFee: 0,
        totalWeightGram: weightStats.totalWeightGram,
        chargeableWeightKg: weightStats.chargeableWeightKg,
      };
    }

    const effectiveProvinceId =
      payload.provinceId?.trim() || payload.address?.provinceId?.trim() || null;
    const effectiveRegencyId =
      payload.regencyId?.trim() || payload.address?.regencyId?.trim() || null;
    const effectiveDistrictId =
      payload.districtId?.trim() || payload.address?.districtId?.trim() || null;
    const effectiveProvinceName =
      savedAddress?.provinceName?.trim() || payload.address?.provinceName?.trim() || null;

    if (!effectiveProvinceName && !effectiveProvinceId) {
      throw new AppError('Tujuan alamat pengiriman wajib dilengkapi untuk layanan kurir.', 400);
    }

    const rawCourierCode = payload.courierCode?.trim().toUpperCase() || '';
    const rawServiceCode =
      (payload.serviceCode ?? payload.shippingService)?.trim().toUpperCase() || '';
    if (!rawCourierCode || !rawServiceCode) {
      throw new AppError('Pilihan kurir dan layanan pengiriman wajib dipilih.', 400);
    }

    const calculation = await getShippingOptions({
      itemsWeightGram: weightStats.itemsWeightGram,
      packagingWeightGram: weightStats.packagingWeightGram,
      provinceId: effectiveProvinceId,
      provinceName: effectiveProvinceName,
      regencyId: effectiveRegencyId,
      districtId: effectiveDistrictId,
      shippingConfig: config,
    });

    const matchedOption = calculation.options.find(
      (opt) =>
        opt.method === SHIPPING_METHOD.COURIER &&
        opt.courierCode.toUpperCase() === rawCourierCode &&
        opt.serviceCode.toUpperCase() === rawServiceCode
    );

    if (!matchedOption) {
      throw new AppError('Layanan kurir yang dipilih tidak tersedia untuk tujuan tersebut.', 400);
    }

    return {
      fulfillmentType: FULFILLMENT_TYPE.SHIP,
      shippingMethod: SHIPPING_METHOD.COURIER,
      courierCode: matchedOption.courierCode,
      shippingService: matchedOption.serviceCode,
      shippingEtd: matchedOption.etd,
      shippingFee: matchedOption.cost,
      totalWeightGram: calculation.totalWeightGram,
      chargeableWeightKg: calculation.chargeableWeightKg,
    };
  }

  return {
    getShippingConfig: () => shippingRepo.getShippingConfig(),
    calculateOrderWeightGram,
    getShippingOptions,
    getCartShippingRates,
    resolveAuthoritativeShippingSelection,
  };
}

export type ShippingService = ReturnType<typeof createShippingService>;

export const shippingService = createShippingService();

export default shippingService;
