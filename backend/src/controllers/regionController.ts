import type { RegionOptionDto } from '@yng/shared';
import type { RequestHandler } from 'express';
import { z } from 'zod';
import regionService, { type RegionService } from '../services/regionService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const provinceIdParamSchema = z
  .object({
    provinceId: z
      .string({
        required_error: 'ID provinsi wajib diisi.',
        invalid_type_error: 'ID provinsi harus berupa teks.',
      })
      .trim()
      .regex(/^[0-9]{2}$/, 'ID provinsi harus berupa 2 digit angka.'),
  })
  .strict();

export const regencyIdParamSchema = z
  .object({
    regencyId: z
      .string({
        required_error: 'ID kota/kabupaten wajib diisi.',
        invalid_type_error: 'ID kota/kabupaten harus berupa teks.',
      })
      .trim()
      .regex(/^[0-9]{4}$/, 'ID kota/kabupaten harus berupa 4 digit angka.'),
  })
  .strict();

export interface RegionController {
  listProvinces: RequestHandler;
  listRegencies: RequestHandler;
  listDistricts: RequestHandler;
}

/**
 * Membangun controller proxy wilayah administratif Indonesia (read-only).
 */
export function createRegionController(service: RegionService = regionService): RegionController {
  return {
    listProvinces: asyncHandler(async (_req, res) => {
      const data = await service.listProvinces();
      return sendSuccess<RegionOptionDto[]>(res, {
        message: 'Daftar provinsi berhasil dimuat.',
        data,
      });
    }),

    listRegencies: asyncHandler(async (req, res) => {
      const provinceId = String(req.params.provinceId ?? '');
      const data = await service.listRegencies(provinceId);
      return sendSuccess<RegionOptionDto[]>(res, {
        message: 'Daftar kota/kabupaten berhasil dimuat.',
        data,
      });
    }),

    listDistricts: asyncHandler(async (req, res) => {
      const regencyId = String(req.params.regencyId ?? '');
      const data = await service.listDistricts(regencyId);
      return sendSuccess<RegionOptionDto[]>(res, {
        message: 'Daftar kecamatan berhasil dimuat.',
        data,
      });
    }),
  };
}
