import { Router } from 'express';
import {
  createRegionController,
  provinceIdParamSchema,
  regencyIdParamSchema,
} from '../controllers/regionController.js';
import { validate } from '../middleware/validate.js';
import type { RegionService } from '../services/regionService.js';

export interface RegionRouterOptions {
  regionService?: RegionService;
}

/**
 * Membangun router publik read-only untuk data wilayah Indonesia (`/api/regions/*`).
 */
export function createRegionRouter(options: RegionRouterOptions = {}): Router {
  const router = Router();
  const regionController = createRegionController(options.regionService);

  router.get('/provinces', regionController.listProvinces);
  router.get(
    '/regencies/:provinceId',
    validate({ params: provinceIdParamSchema }),
    regionController.listRegencies
  );
  router.get(
    '/districts/:regencyId',
    validate({ params: regencyIdParamSchema }),
    regionController.listDistricts
  );

  return router;
}

export default createRegionRouter();
