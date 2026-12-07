import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import {
  mountGraphQL,
  type GraphQLServerDependencies,
  type MountedGraphQLServer,
} from './graphql/index.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import {
  createOriginCheck,
  getDevSandboxAllowedOrigins,
  isAllowedRequestOrigin,
} from './middleware/originCheck.js';
import { generalLimiter } from './middleware/rateLimiter.js';
import { type BinaryRouterOptions } from './routes/binaryRoutes.js';
import { createApiRouter } from './routes/index.js';

export interface CreateAppOptions extends GraphQLServerDependencies, BinaryRouterOptions {}

export interface AppInstance extends Express {
  ensureGraphQLStarted: () => Promise<MountedGraphQLServer>;
  stopGraphQL: () => Promise<void>;
}

/**
 * Membangun instance Express lengkap pasca-cutover Gelombang 4:
 * - `/graphql`: seluruh query & mutasi JSON melalui Apollo Server v5 + security guards
 * - `/api/health`: liveness check
 * - `/api/*`: khusus 7 endpoint file biner (5 multipart upload + 2 binary download)
 */
export function createApp(options: CreateAppOptions = {}): AppInstance {
  const appInstance = express() as AppInstance;

  const activeNodeEnv = options.nodeEnv ?? env.nodeEnv;
  const isDevelopment = activeNodeEnv === 'development';
  const isProduction = activeNodeEnv === 'production';
  const extraAllowedOrigins = isDevelopment
    ? getDevSandboxAllowedOrigins(activeNodeEnv, env.port)
    : [];
  const appOriginCheck =
    options.originCheckMiddleware ??
    createOriginCheck({ nodeEnv: activeNodeEnv, extraAllowedOrigins });

  // ASSUMPTION: backend berjalan di belakang reverse proxy (Railway/Render/Fly/Nginx/Vite dev proxy)
  appInstance.set('trust proxy', 1);

  // Non-production melonggarkan CSP & COEP agar Apollo Sandbox pada /graphql termuat di browser lokal;
  // di production tetap memakai konfigurasi helmet() penuh (introspection & landing page mati).
  appInstance.use(
    isProduction
      ? helmet()
      : helmet({
          contentSecurityPolicy: false,
          crossOriginEmbedderPolicy: false,
        })
  );
  appInstance.use(
    cors({
      origin(origin, callback) {
        // Request tanpa header Origin (mis. curl, healthcheck, server-to-server) tidak diblokir CORS
        if (!origin) {
          callback(null, true);
          return;
        }
        callback(
          null,
          isAllowedRequestOrigin(origin, { nodeEnv: activeNodeEnv, extraAllowedOrigins })
        );
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: [
        'Content-Type',
        'Idempotency-Key',
        'Apollo-Require-Preflight',
        'x-apollo-operation-name',
        'x-apollo-operation-id',
      ],
    })
  );
  appInstance.use(cookieParser());
  appInstance.use(express.json({ limit: '1mb' }));
  appInstance.use(express.urlencoded({ extended: false, limit: '1mb' }));

  let mountedGraphQL: MountedGraphQLServer | null = null;
  let graphQLStartPromise: Promise<MountedGraphQLServer> | null = null;

  const ensureGraphQLStarted = async (): Promise<MountedGraphQLServer> => {
    if (mountedGraphQL) {
      return mountedGraphQL;
    }
    if (!graphQLStartPromise) {
      graphQLStartPromise = mountGraphQL(undefined, {
        ...options,
        originCheckMiddleware: appOriginCheck,
      })
        .then((instance) => {
          mountedGraphQL = instance;
          return instance;
        })
        .catch((err: unknown) => {
          graphQLStartPromise = null;
          throw err;
        });
    }
    return graphQLStartPromise;
  };

  const stopGraphQL = async (): Promise<void> => {
    if (graphQLStartPromise && !mountedGraphQL) {
      await graphQLStartPromise.catch(() => undefined);
    }
    if (mountedGraphQL) {
      const active = mountedGraphQL;
      mountedGraphQL = null;
      graphQLStartPromise = null;
      await active.stop();
    }
  };

  appInstance.ensureGraphQLStarted = ensureGraphQLStarted;
  appInstance.stopGraphQL = stopGraphQL;

  appInstance.use('/graphql', (req, res, next) => {
    void ensureGraphQLStarted()
      .then((instance) => instance.middleware(req, res, next))
      .catch(next);
  });

  const apiRouter = createApiRouter({
    designUploadService: options.designUploadService,
    orderService: options.orderService,
    reviewService: options.reviewService,
    trackerService: options.trackerService,
    masterService: options.masterService ?? options.adminMasterService,
    adminOrderService: options.adminOrderService,
    adminReportService: options.adminReportService,
    findUserByUuid: options.findUserByUuid,
    requireAuthMiddleware: options.requireAuthMiddleware,
    uploadLimiterMiddleware: options.uploadLimiterMiddleware,
    trackerLimiterMiddleware: options.trackerLimiterMiddleware,
  });

  if (options.enableGeneralLimiter !== false) {
    appInstance.use('/api', appOriginCheck, generalLimiter, apiRouter);
  } else {
    appInstance.use('/api', appOriginCheck, apiRouter);
  }

  appInstance.use(notFoundHandler);
  appInstance.use(errorHandler);

  return appInstance;
}

const app = createApp();

export function ensureAppGraphQLStarted(): Promise<MountedGraphQLServer> {
  return app.ensureGraphQLStarted();
}

export function stopAppGraphQL(): Promise<void> {
  return app.stopGraphQL();
}

export default app;
