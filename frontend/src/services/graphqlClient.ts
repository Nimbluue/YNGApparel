import api, { ApiClientError } from './api';

export interface GraphQLErrorExtensions {
  code?: string;
  httpStatus?: number;
  details?: unknown;
}

export interface GraphQLErrorPayloadItem {
  message?: string;
  extensions?: GraphQLErrorExtensions;
}

export interface GraphQLResponsePayload<TData> {
  data?: TData | null;
  errors?: GraphQLErrorPayloadItem[];
  message?: string;
}

export interface GraphQLRequestOptions<TVariables = Record<string, unknown>> {
  query: string;
  variables?: TVariables;
  operationName?: string;
  signal?: AbortSignal;
}

export class GraphQLClientError extends ApiClientError {
  code: string;
  httpStatus: number;
  details: unknown;

  constructor(message: string, code = 'GRAPHQL_ERROR', httpStatus = 400, details: unknown = null) {
    const normalizedData = Array.isArray(details) ? { errors: details } : (details ?? null);
    super(message, httpStatus, normalizedData);
    this.name = 'GraphQLClientError';
    this.code = code;
    this.httpStatus = httpStatus;
    this.details = details;
  }
}

const PUBLIC_AUTH_PROBE_OPERATIONS = new Set([
  'Me',
  'PublicAuthConfig',
  'Login',
  'LoginWithGoogle',
  'Register',
  'VerifyRegistrationOtp',
  'ResendRegistrationOtp',
  'RequestPasswordReset',
  'ResetPassword',
]);

function resolveGraphQLBaseUrl(rawBaseUrl: string | undefined): string {
  const trimmed = String(rawBaseUrl ?? '')
    .trim()
    .replace(/\/+$/, '');
  if (!trimmed || trimmed === '/api') {
    return '';
  }
  if (trimmed.endsWith('/api')) {
    return trimmed.slice(0, -4);
  }
  return trimmed;
}

function mapHttpStatusToFallbackCode(status: number): string {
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

function dispatchAuthEvents(httpStatus: number, operationName?: string, code?: string): void {
  if (typeof window === 'undefined') return;
  const isPublicProbe = Boolean(operationName && PUBLIC_AUTH_PROBE_OPERATIONS.has(operationName));
  const isPasswordCheckFailure =
    (operationName === 'DeactivateMyAccount' || operationName === 'DeactivateAccount') &&
    code === 'INVALID_PASSWORD';
  if (httpStatus === 401 && !isPublicProbe && !isPasswordCheckFailure) {
    window.dispatchEvent(new CustomEvent('yng:unauthorized'));
  }
  if (httpStatus === 403 && !isPublicProbe) {
    window.dispatchEvent(new CustomEvent('yng:forbidden'));
  }
}

export async function graphqlRequest<
  TData,
  TVariables extends Record<string, unknown> = Record<string, unknown>,
>(options: GraphQLRequestOptions<TVariables>): Promise<TData> {
  const response = await api.post<GraphQLResponsePayload<TData>>(
    '/graphql',
    {
      query: options.query,
      ...(options.variables !== undefined ? { variables: options.variables } : {}),
      ...(options.operationName ? { operationName: options.operationName } : {}),
    },
    {
      baseURL: resolveGraphQLBaseUrl(api.defaults.baseURL),
      signal: options.signal,
      validateStatus: () => true,
    }
  );

  const payload = response.data;
  const firstError =
    payload && Array.isArray(payload.errors) && payload.errors.length > 0
      ? payload.errors[0]
      : null;

  if (firstError) {
    const ext = firstError.extensions;
    const httpStatus =
      typeof ext?.httpStatus === 'number'
        ? ext.httpStatus
        : response.status >= 400
          ? response.status
          : 400;
    const code =
      typeof ext?.code === 'string' && ext.code.trim().length > 0
        ? ext.code
        : mapHttpStatusToFallbackCode(httpStatus);
    const details = ext?.details ?? null;
    const message =
      typeof firstError.message === 'string' && firstError.message.trim().length > 0
        ? firstError.message
        : 'Permintaan GraphQL gagal diproses.';

    dispatchAuthEvents(httpStatus, options.operationName, code);
    throw new GraphQLClientError(message, code, httpStatus, details);
  }

  if (response.status >= 400) {
    const fallbackMessage =
      payload && typeof payload.message === 'string' && payload.message.trim().length > 0
        ? payload.message
        : 'Gagal memproses permintaan ke server.';
    dispatchAuthEvents(response.status, options.operationName);
    throw new GraphQLClientError(
      fallbackMessage,
      mapHttpStatusToFallbackCode(response.status),
      response.status,
      null
    );
  }

  if (!payload || payload.data === undefined || payload.data === null) {
    throw new GraphQLClientError(
      'Respons server GraphQL tidak memuat data.',
      'INTERNAL_SERVER_ERROR',
      response.status >= 400 ? response.status : 500,
      null
    );
  }

  return payload.data;
}
