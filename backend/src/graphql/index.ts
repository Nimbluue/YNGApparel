import { ApolloServer } from '@apollo/server';
import { ApolloServerPluginLandingPageDisabled } from '@apollo/server/plugin/disabled';
import { expressMiddleware } from '@as-integrations/express4';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { Router, type Express, type RequestHandler } from 'express';
import helmet from 'helmet';
import { env } from '../config/env.js';
import { errorHandler, notFoundHandler } from '../middleware/errorHandler.js';
import { createOriginCheck, isAllowedRequestOrigin } from '../middleware/originCheck.js';
import { generalLimiter } from '../middleware/rateLimiter.js';
import type { FindUserByUuidFn } from '../types/auth.js';
import { createGraphQLContextFactory, type GraphQLContext } from './context.js';
import { createGraphQLResolvers, type GraphQLResolverDeps, typeDefs } from './schema.js';
import {
  createDepthLimitRule,
  createGraphQLFormatError,
  createGraphQLOperationRateLimiter,
  type GraphQLOperationRateLimiterOptions,
} from './security.js';

export interface GraphQLServerDependencies
  extends GraphQLResolverDeps, GraphQLOperationRateLimiterOptions {
  findUserByUuid?: FindUserByUuidFn;
  nodeEnv?: string;
  maxDepth?: number;
  enableGeneralLimiter?: boolean;
  originCheckMiddleware?: RequestHandler;
}

export interface MountedGraphQLServer {
  apolloServer: ApolloServer<GraphQLContext>;
  middleware: RequestHandler;
  stop: () => Promise<void>;
}

/**
 * Membangun instance `ApolloServer<GraphQLContext>` dengan proteksi depth limit,
 * `formatError` tersamar, dan penonaktifan introspection + landing page di production.
 */
export function createApolloGraphQLServer(
  deps: GraphQLServerDependencies = {}
): ApolloServer<GraphQLContext> {
  const activeNodeEnv = deps.nodeEnv ?? env.nodeEnv;
  const isProduction = activeNodeEnv === 'production';
  const isDevelopment = activeNodeEnv === 'development';

  return new ApolloServer<GraphQLContext>({
    typeDefs,
    resolvers: createGraphQLResolvers(deps),
    validationRules: [createDepthLimitRule(deps.maxDepth ?? 8)],
    introspection: !isProduction,
    includeStacktraceInErrorResponses: isDevelopment,
    formatError: createGraphQLFormatError(activeNodeEnv),
    plugins: isProduction ? [ApolloServerPluginLandingPageDisabled()] : [],
  });
}

/**
 * Menjalankan `apolloServer.start()`, membungkus middleware keamanan Express (`/graphql`),
 * dan memasangkannya ke Express app/router bila diberikan.
 */
export async function mountGraphQL(
  target?: Express,
  deps: GraphQLServerDependencies = {}
): Promise<MountedGraphQLServer> {
  const apolloServer = createApolloGraphQLServer(deps);
  await apolloServer.start();

  const activeNodeEnv = deps.nodeEnv ?? env.nodeEnv;
  const router = Router();
  router.use(deps.originCheckMiddleware ?? createOriginCheck({ nodeEnv: activeNodeEnv }));
  if (deps.enableGeneralLimiter !== false) {
    router.use(generalLimiter);
  }
  router.use(
    createGraphQLOperationRateLimiter({
      loginLimiter: deps.loginLimiter,
      registerLimiter: deps.registerLimiter,
      passwordLimiter: deps.passwordLimiter,
      otpLimiter: deps.otpLimiter,
      passwordResetLimiter: deps.passwordResetLimiter,
      trackerLimiter: deps.trackerLimiter,
      orderMutationLimiter: deps.orderMutationLimiter,
      teamManagementLimiter: deps.teamManagementLimiter,
    })
  );
  router.use(
    expressMiddleware<GraphQLContext>(apolloServer, {
      context: createGraphQLContextFactory(deps.findUserByUuid),
    })
  );

  if (target) {
    target.use('/graphql', router);
  }

  return {
    apolloServer,
    middleware: router,
    stop: async () => {
      await apolloServer.stop();
    },
  };
}

/**
 * Helper Express app terisolasi khusus pengujian Supertest / Vitest tanpa meninggalkan handle terbuka.
 */
export async function createGraphQLTestApp(deps: GraphQLServerDependencies = {}) {
  const testApp: Express = express();
  testApp.set('trust proxy', 1);
  testApp.use(helmet());
  testApp.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          callback(null, true);
          return;
        }
        callback(null, isAllowedRequestOrigin(origin, { nodeEnv: deps.nodeEnv ?? env.nodeEnv }));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Idempotency-Key', 'Apollo-Require-Preflight'],
    })
  );
  testApp.use(cookieParser());
  testApp.use(express.json({ limit: '1mb' }));
  testApp.use(express.urlencoded({ extended: false, limit: '1mb' }));

  const mounted = await mountGraphQL(testApp, {
    enableGeneralLimiter: false,
    ...deps,
  });

  testApp.use(notFoundHandler);
  testApp.use(errorHandler);

  return {
    app: testApp,
    apolloServer: mounted.apolloServer,
    stop: mounted.stop,
  };
}
