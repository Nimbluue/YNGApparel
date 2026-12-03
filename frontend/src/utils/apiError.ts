import type { ValidationErrorPayload } from '@yng/shared';
import { ApiClientError } from '../services/api';
import { GraphQLClientError } from '../services/graphqlClient';

export interface ParsedApiError {
  message: string;
  details: string[];
}

function extractDetailMessages(source: unknown): string[] {
  if (!source) return [];

  if (Array.isArray(source)) {
    return source
      .map((item) => {
        if (typeof item === 'string') return item;
        if (item && typeof item === 'object' && 'message' in item) {
          return (item as { message?: unknown }).message;
        }
        return null;
      })
      .filter((msg): msg is string => typeof msg === 'string' && msg.trim().length > 0);
  }

  if (typeof source === 'object' && 'errors' in source) {
    const nested = (source as Partial<ValidationErrorPayload>).errors;
    return extractDetailMessages(nested);
  }

  return [];
}

export function extractApiError(err: unknown, fallback: string): ParsedApiError {
  if (err instanceof GraphQLClientError) {
    const details = extractDetailMessages(err.details ?? err.data);
    return {
      message: err.message || fallback,
      details: details.length > 1 ? details : [],
    };
  }

  if (err instanceof ApiClientError) {
    const details = extractDetailMessages(err.data);
    return {
      message: err.message || fallback,
      details: details.length > 1 ? details : [],
    };
  }

  if (err instanceof Error && err.message) {
    return { message: err.message, details: [] };
  }

  return { message: fallback, details: [] };
}

export function getApiErrorMessage(
  err: unknown,
  fallback = 'Terjadi kesalahan. Silakan coba lagi.'
): string {
  return extractApiError(err, fallback).message;
}
