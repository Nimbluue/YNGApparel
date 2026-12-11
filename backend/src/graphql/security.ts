import { unwrapResolverError } from '@apollo/server/errors';
import type { ValidationErrorItem } from '@yng/shared';
import type { RequestHandler } from 'express';
import {
  GraphQLError,
  Kind,
  parse,
  type ASTVisitor,
  type FragmentDefinitionNode,
  type GraphQLFormattedError,
  type OperationDefinitionNode,
  type SelectionSetNode,
  type ValidationContext,
  type ValidationRule,
} from 'graphql';
import { ZodError } from 'zod';
import { env } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  authLoginLimiter,
  authOtpLimiter,
  authPasswordLimiter,
  authRegisterLimiter,
  authResetLimiter,
  orderMutationLimiter,
  teamManagementLimiter,
  trackerLimiter,
} from '../middleware/rateLimiter.js';

const INTROSPECTION_ROOT_FIELDS = new Set(['__schema', '__type']);
const SENSITIVE_AUTH_MUTATIONS = new Set([
  'login',
  'loginWithGoogle',
  'register',
  'changePassword',
  'deactivateAccount',
  'deactivateMyAccount',
  'verifyRegistrationOtp',
  'resendRegistrationOtp',
  'requestPasswordReset',
  'resetPassword',
]);
const SENSITIVE_TRACKER_QUERIES = new Set(['trackOrderLookup', 'orderPayments']);
const SENSITIVE_TRACKER_MUTATIONS = new Set(['cancelTrackedOrder']);
const SENSITIVE_ORDER_MUTATIONS = new Set([
  'createOrder',
  'cancelOrder',
  'confirmOrderReceived',
  'resubmitOrderItemDesign',
  'createOrderReview',
]);
const SENSITIVE_TEAM_MUTATIONS = new Set([
  'inviteStaffMember',
  'resendStaffInvite',
  'setTeamMemberStatus',
]);
const ALL_SENSITIVE_MUTATIONS = new Set([
  ...SENSITIVE_AUTH_MUTATIONS,
  ...SENSITIVE_TRACKER_MUTATIONS,
  ...SENSITIVE_ORDER_MUTATIONS,
  ...SENSITIVE_TEAM_MUTATIONS,
]);
const CLIENT_GRAPHQL_CODES = new Set([
  'GRAPHQL_PARSE_FAILED',
  'GRAPHQL_VALIDATION_FAILED',
  'BAD_USER_INPUT',
  'DEPTH_LIMIT_EXCEEDED',
  'INTROSPECTION_DISABLED',
]);

function getSelectionDepth(
  selectionSet: SelectionSetNode | undefined,
  currentDepth: number,
  maxDepth: number,
  context: ValidationContext,
  visitedFragments: ReadonlySet<string>,
  ignoreIntrospectionRoot = false
): void {
  if (!selectionSet) return;

  for (const selection of selectionSet.selections) {
    if (selection.kind === Kind.FIELD) {
      if (ignoreIntrospectionRoot && INTROSPECTION_ROOT_FIELDS.has(selection.name.value)) {
        continue;
      }

      const nextDepth = currentDepth + 1;
      if (nextDepth > maxDepth) {
        context.reportError(
          new GraphQLError(`Kedalaman query GraphQL melebihi batas maksimum (${maxDepth}).`, {
            nodes: [selection],
            extensions: {
              code: 'DEPTH_LIMIT_EXCEEDED',
              httpStatus: 400,
            },
          })
        );
        continue;
      }

      getSelectionDepth(
        selection.selectionSet,
        nextDepth,
        maxDepth,
        context,
        visitedFragments,
        false
      );
      continue;
    }

    if (selection.kind === Kind.INLINE_FRAGMENT) {
      const nextDepth = currentDepth + 1;
      if (nextDepth > maxDepth) {
        context.reportError(
          new GraphQLError(`Kedalaman query GraphQL melebihi batas maksimum (${maxDepth}).`, {
            nodes: [selection],
            extensions: {
              code: 'DEPTH_LIMIT_EXCEEDED',
              httpStatus: 400,
            },
          })
        );
        continue;
      }

      getSelectionDepth(
        selection.selectionSet,
        nextDepth,
        maxDepth,
        context,
        visitedFragments,
        false
      );
      continue;
    }

    if (selection.kind === Kind.FRAGMENT_SPREAD) {
      const fragmentName = selection.name.value;
      if (visitedFragments.has(fragmentName)) {
        continue;
      }
      const fragment = context.getFragment(fragmentName);
      if (!fragment) {
        continue;
      }
      const nextVisited = new Set(visitedFragments);
      nextVisited.add(fragmentName);
      getSelectionDepth(fragment.selectionSet, currentDepth, maxDepth, context, nextVisited, false);
    }
  }
}

/**
 * AST Validation Rule untuk menolak query bersarang ekstrem (*nested DoS*)
 * sebelum eksekusi resolver berlangsung.
 */
export function createDepthLimitRule(maxDepth = 8): ValidationRule {
  return (context: ValidationContext): ASTVisitor => ({
    OperationDefinition(operation) {
      getSelectionDepth(operation.selectionSet, 0, maxDepth, context, new Set(), true);
    },
  });
}

function mapHttpStatusToGraphQLCode(status: number): string {
  switch (status) {
    case 400:
      return 'BAD_USER_INPUT';
    case 401:
      return 'UNAUTHENTICATED';
    case 403:
      return 'FORBIDDEN';
    case 404:
      return 'NOT_FOUND';
    case 409:
      return 'CONFLICT';
    case 429:
      return 'TOO_MANY_REQUESTS';
    default:
      return 'INTERNAL_SERVER_ERROR';
  }
}

function extractAppErrorDetails(data: unknown): unknown {
  if (data === null || data === undefined) {
    return undefined;
  }
  if (typeof data === 'object' && 'errors' in data) {
    const nested = (data as { errors?: unknown }).errors;
    return nested !== undefined ? nested : undefined;
  }
  return data;
}

function formatZodValidationDetails(error: ZodError): ValidationErrorItem[] {
  return error.issues.map((issue) => ({
    field: issue.path.length > 0 ? issue.path.join('.') : 'input',
    message: issue.message,
  }));
}

/**
 * Custom `formatError` Apollo Server yang memetakan `AppError` & `ZodError` secara konsisten
 * dan menyamarkan seluruh error internal / PostgreSQL mentah di non-development.
 */
export function createGraphQLFormatError(nodeEnv = env.nodeEnv) {
  const isDev = nodeEnv === 'development';

  return (formattedError: GraphQLFormattedError, error: unknown): GraphQLFormattedError => {
    const unwrapped = unwrapResolverError(error);
    const rawExtensions = formattedError.extensions ?? {};
    const stacktrace =
      isDev && Array.isArray(rawExtensions.stacktrace) ? rawExtensions.stacktrace : undefined;

    if (unwrapped instanceof ZodError) {
      const details = formatZodValidationDetails(unwrapped);
      return {
        message: details[0]?.message || 'Data permintaan tidak valid.',
        locations: formattedError.locations,
        path: formattedError.path,
        extensions: {
          code: 'BAD_USER_INPUT',
          httpStatus: 400,
          details,
          ...(stacktrace ? { stacktrace } : {}),
        },
      };
    }

    if (unwrapped instanceof AppError) {
      if (unwrapped.status >= 500) {
        console.error('[GraphQL Error]', unwrapped.message);
        return {
          message: 'Terjadi kesalahan pada server.',
          locations: formattedError.locations,
          path: formattedError.path,
          extensions: {
            code: 'INTERNAL_SERVER_ERROR',
            httpStatus: 500,
            ...(stacktrace ? { stacktrace } : {}),
          },
        };
      }

      const details = extractAppErrorDetails(unwrapped.data);
      const resolvedCode = unwrapped.code?.trim() || mapHttpStatusToGraphQLCode(unwrapped.status);
      return {
        message: unwrapped.message,
        locations: formattedError.locations,
        path: formattedError.path,
        extensions: {
          code: resolvedCode,
          httpStatus: unwrapped.status,
          ...(details !== undefined ? { details } : {}),
          ...(stacktrace ? { stacktrace } : {}),
        },
      };
    }

    const existingCode = typeof rawExtensions.code === 'string' ? rawExtensions.code : '';
    const isClientGraphQLError =
      CLIENT_GRAPHQL_CODES.has(existingCode) ||
      (error instanceof GraphQLError &&
        unwrapped === error &&
        existingCode !== 'INTERNAL_SERVER_ERROR');

    if (isClientGraphQLError) {
      const resolvedCode =
        existingCode === 'GRAPHQL_VALIDATION_FAILED' &&
        formattedError.message.startsWith('Kedalaman query GraphQL melebihi batas maksimum')
          ? 'DEPTH_LIMIT_EXCEEDED'
          : existingCode || 'BAD_USER_INPUT';
      const httpStatus =
        typeof rawExtensions.httpStatus === 'number' ? rawExtensions.httpStatus : 400;
      return {
        message: formattedError.message,
        locations: formattedError.locations,
        path: formattedError.path,
        extensions: {
          code: resolvedCode,
          httpStatus,
          ...(rawExtensions.details !== undefined ? { details: rawExtensions.details } : {}),
          ...(stacktrace ? { stacktrace } : {}),
        },
      };
    }

    if (isDev) {
      console.error('[GraphQL Error]', unwrapped);
    } else {
      const safeLog = unwrapped instanceof Error ? unwrapped.message : 'Unknown GraphQL error';
      console.error('[GraphQL Error]', safeLog);
    }

    return {
      message: 'Terjadi kesalahan pada server.',
      locations: formattedError.locations,
      path: formattedError.path,
      extensions: {
        code: 'INTERNAL_SERVER_ERROR',
        httpStatus: 500,
        ...(stacktrace ? { stacktrace } : {}),
      },
    };
  };
}

function collectRootFieldNames(
  selectionSet: SelectionSetNode,
  fragments: ReadonlyMap<string, FragmentDefinitionNode>,
  visited: ReadonlySet<string>,
  target: string[]
): void {
  for (const selection of selectionSet.selections) {
    if (selection.kind === Kind.FIELD) {
      target.push(selection.name.value);
      continue;
    }
    if (selection.kind === Kind.INLINE_FRAGMENT) {
      collectRootFieldNames(selection.selectionSet, fragments, visited, target);
      continue;
    }
    if (selection.kind === Kind.FRAGMENT_SPREAD) {
      const fragmentName = selection.name.value;
      if (visited.has(fragmentName)) continue;
      const fragment = fragments.get(fragmentName);
      if (!fragment) continue;
      const nextVisited = new Set(visited);
      nextVisited.add(fragmentName);
      collectRootFieldNames(fragment.selectionSet, fragments, nextVisited, target);
    }
  }
}

function resolveCandidateOperations(
  query: string,
  operationName?: string
): {
  operations: OperationDefinitionNode[];
  fragments: ReadonlyMap<string, FragmentDefinitionNode>;
} | null {
  try {
    const document = parse(query);
    const operations: OperationDefinitionNode[] = [];
    const fragments = new Map<string, FragmentDefinitionNode>();

    for (const def of document.definitions) {
      if (def.kind === Kind.OPERATION_DEFINITION) {
        operations.push(def);
      } else if (def.kind === Kind.FRAGMENT_DEFINITION) {
        fragments.set(def.name.value, def);
      }
    }

    if (operations.length === 0) return null;

    const trimmedOpName = operationName?.trim();
    if (trimmedOpName) {
      const matched = operations.find((op) => op.name?.value === trimmedOpName);
      if (matched) {
        return { operations: [matched], fragments };
      }
      // Jika operationName tidak cocok (mis. operasi anonim + spoofing operationName),
      // tetap inspeksi seluruh operasi dalam dokumen agar rate limiter tidak bisa dilewati.
    }

    return { operations, fragments };
  } catch {
    return null;
  }
}

export interface GraphQLOperationRateLimiterOptions {
  loginLimiter?: RequestHandler;
  registerLimiter?: RequestHandler;
  passwordLimiter?: RequestHandler;
  otpLimiter?: RequestHandler;
  passwordResetLimiter?: RequestHandler;
  trackerLimiter?: RequestHandler;
  orderMutationLimiter?: RequestHandler;
  teamManagementLimiter?: RequestHandler;
}

/**
 * Middleware rate limiter proporsional khusus operasi sensitif (autentikasi, tracker, mutasi order, & tim)
 * berdasarkan field root AST agar tidak bisa dilewati dengan mengganti `operationName`, request GET,
 * array batching, maupun aliasing, sementara query katalog normal tetap bebas tanpa hambatan.
 */
export function createGraphQLOperationRateLimiter(
  options: GraphQLOperationRateLimiterOptions = {}
): RequestHandler {
  const loginLimiter = options.loginLimiter ?? authLoginLimiter;
  const registerLimiter = options.registerLimiter ?? authRegisterLimiter;
  const passwordLimiter = options.passwordLimiter ?? authPasswordLimiter;
  const otpLimiter = options.otpLimiter ?? authOtpLimiter;
  const passwordResetLimiter =
    options.passwordResetLimiter ?? options.passwordLimiter ?? authResetLimiter;
  const activeTrackerLimiter = options.trackerLimiter ?? trackerLimiter;
  const activeOrderMutationLimiter = options.orderMutationLimiter ?? orderMutationLimiter;
  const activeTeamManagementLimiter = options.teamManagementLimiter ?? teamManagementLimiter;

  return (req, res, next) => {
    if (req.method === 'POST' && Array.isArray(req.body)) {
      return res.status(400).json({
        errors: [
          {
            message: 'Batching permintaan GraphQL tidak diizinkan.',
            extensions: {
              code: 'BAD_USER_INPUT',
              httpStatus: 400,
            },
          },
        ],
        data: null,
      });
    }

    let rawQuery: unknown;
    let rawOperationName: unknown;

    if (req.method === 'POST' && req.body && typeof req.body === 'object') {
      const body = req.body as { query?: unknown; operationName?: unknown };
      rawQuery = body.query;
      rawOperationName = body.operationName;
    } else if (req.method === 'GET' && req.query && typeof req.query === 'object') {
      const queryParams = req.query as { query?: unknown; operationName?: unknown };
      rawQuery = queryParams.query;
      rawOperationName = queryParams.operationName;
    } else {
      return next();
    }

    if (typeof rawQuery !== 'string') {
      return next();
    }

    const operationName = typeof rawOperationName === 'string' ? rawOperationName : undefined;
    const resolved = resolveCandidateOperations(rawQuery, operationName);
    if (!resolved) {
      return next();
    }

    const sensitiveTrackerQueries: string[] = [];
    const sensitiveMutations: string[] = [];

    for (const op of resolved.operations) {
      const rootFields: string[] = [];
      collectRootFieldNames(op.selectionSet, resolved.fragments, new Set(), rootFields);

      if (op.operation === 'query') {
        for (const fieldName of rootFields) {
          if (SENSITIVE_TRACKER_QUERIES.has(fieldName)) {
            sensitiveTrackerQueries.push(fieldName);
          }
        }
      } else if (op.operation === 'mutation') {
        for (const fieldName of rootFields) {
          if (ALL_SENSITIVE_MUTATIONS.has(fieldName)) {
            sensitiveMutations.push(fieldName);
          }
        }
      }
    }

    if (sensitiveMutations.length === 0 && sensitiveTrackerQueries.length === 0) {
      return next();
    }

    if (sensitiveTrackerQueries.length > 1) {
      return res.status(400).json({
        errors: [
          {
            message: 'Operasi pelacakan sensitif tidak boleh digabung dalam satu permintaan.',
            extensions: {
              code: 'BAD_USER_INPUT',
              httpStatus: 400,
            },
          },
        ],
        data: null,
      });
    }

    // Cegah penggabungan/aliasing banyak mutasi sensitif dalam satu request HTTP.
    if (sensitiveMutations.length > 1) {
      return res.status(400).json({
        errors: [
          {
            message: 'Operasi sensitif tidak boleh digabung dalam satu permintaan.',
            extensions: {
              code: 'BAD_USER_INPUT',
              httpStatus: 400,
            },
          },
        ],
        data: null,
      });
    }

    if (sensitiveMutations.length === 1) {
      const opField = sensitiveMutations[0];
      if (opField === 'login' || opField === 'loginWithGoogle') {
        return loginLimiter(req, res, next);
      }
      if (opField === 'register') {
        return registerLimiter(req, res, next);
      }
      if (
        opField === 'changePassword' ||
        opField === 'deactivateAccount' ||
        opField === 'deactivateMyAccount'
      ) {
        return passwordLimiter(req, res, next);
      }
      if (opField === 'verifyRegistrationOtp' || opField === 'resendRegistrationOtp') {
        return otpLimiter(req, res, next);
      }
      if (opField === 'requestPasswordReset' || opField === 'resetPassword') {
        return passwordResetLimiter(req, res, next);
      }
      if (SENSITIVE_TRACKER_MUTATIONS.has(opField)) {
        return activeTrackerLimiter(req, res, next);
      }
      if (SENSITIVE_TEAM_MUTATIONS.has(opField)) {
        return activeTeamManagementLimiter(req, res, next);
      }
      return activeOrderMutationLimiter(req, res, next);
    }

    return activeTrackerLimiter(req, res, next);
  };
}
