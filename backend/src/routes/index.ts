import type { HealthStatusDto } from '@yng/shared';
import { Router } from 'express';
import { env } from '../config/env.js';
import { sendSuccess } from '../utils/response.js';
import { createBinaryRouter, type BinaryRouterOptions } from './binaryRoutes.js';

/**
 * Router `/api` pasca-cutover Gelombang 4:
 * hanya memasang healthcheck dan 10 endpoint file biner REST, sedangkan seluruh operasi JSON berada di `/graphql`.
 */
export function createApiRouter(options: BinaryRouterOptions = {}): Router {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return sendSuccess<HealthStatusDto>(res, {
      message: 'Server YNG Apparel aktif.',
      data: {
        status: 'ok',
        env: env.nodeEnv,
        timestamp: new Date().toISOString(),
      },
    });
  });

  router.use('/', createBinaryRouter(options));

  return router;
}

export default createApiRouter();
