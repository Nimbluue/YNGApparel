import { GraphQLError, GraphQLScalarType, Kind, type ValueNode } from 'graphql';

const FORBIDDEN_OBJECT_KEYS = new Set<string>(['__proto__', 'constructor', 'prototype']);

function badUserInput(message: string): GraphQLError {
  return new GraphQLError(message, {
    extensions: {
      code: 'BAD_USER_INPUT',
      httpStatus: 400,
    },
  });
}

function assertSafeKey(key: string): void {
  if (FORBIDDEN_OBJECT_KEYS.has(key)) {
    throw badUserInput(`Kunci objek "${key}" tidak diizinkan pada JSONObject.`);
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value) as unknown;
  return proto === Object.prototype || proto === null;
}

function sanitizeJsonValue(value: unknown, depth = 0): unknown {
  if (depth > 32) {
    throw badUserInput('Struktur JSONObject terlalu dalam.');
  }

  if (value === null || typeof value === 'string' || typeof value === 'boolean') {
    return value;
  }

  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw badUserInput('Nilai angka pada JSONObject harus valid dan terbatas.');
    }
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeJsonValue(item, depth + 1));
  }

  if (!isPlainObject(value)) {
    throw badUserInput('Nilai JSONObject hanya mendukung tipe JSON standar.');
  }

  const sanitized: Record<string, unknown> = {};
  for (const key of Object.getOwnPropertyNames(value)) {
    assertSafeKey(key);
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !descriptor.enumerable) continue;
    Object.defineProperty(sanitized, key, {
      value: sanitizeJsonValue(descriptor.value, depth + 1),
      enumerable: true,
      writable: true,
      configurable: true,
    });
  }

  return sanitized;
}

function assertSafePlainObject(value: unknown): Record<string, unknown> {
  if (!isPlainObject(value)) {
    throw badUserInput('Input JSONObject harus berupa plain object JSON.');
  }
  return sanitizeJsonValue(value, 0) as Record<string, unknown>;
}

function parseLiteralValue(
  ast: ValueNode,
  variables?: Record<string, unknown> | null,
  depth = 0
): unknown {
  if (depth > 32) {
    throw badUserInput('Literal JSONObject terlalu dalam.');
  }

  switch (ast.kind) {
    case Kind.STRING:
    case Kind.BOOLEAN:
      return ast.value;
    case Kind.INT:
    case Kind.FLOAT: {
      const parsed = Number(ast.value);
      if (!Number.isFinite(parsed)) {
        throw badUserInput('Angka literal pada JSONObject tidak valid.');
      }
      return parsed;
    }
    case Kind.NULL:
      return null;
    case Kind.LIST:
      return ast.values.map((item) => parseLiteralValue(item, variables, depth + 1));
    case Kind.VARIABLE: {
      const varValue = variables?.[ast.name.value];
      return varValue === undefined ? null : sanitizeJsonValue(varValue, depth + 1);
    }
    case Kind.OBJECT: {
      const result: Record<string, unknown> = {};
      for (const field of ast.fields) {
        const key = field.name.value;
        assertSafeKey(key);
        Object.defineProperty(result, key, {
          value: parseLiteralValue(field.value, variables, depth + 1),
          enumerable: true,
          writable: true,
          configurable: true,
        });
      }
      return result;
    }
    default:
      throw badUserInput('Literal JSONObject tidak valid.');
  }
}

function parseSafeIntegerValue(value: unknown, scalarName: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    throw badUserInput(`Nilai ${scalarName} harus berupa bilangan bulat aman (integer).`);
  }
  return value;
}

function parseSafeIntegerLiteral(ast: ValueNode, scalarName: string): number {
  if (ast.kind !== Kind.INT) {
    throw badUserInput(`Literal ${scalarName} harus berupa bilangan bulat (integer).`);
  }
  const parsed = Number(ast.value);
  if (!Number.isSafeInteger(parsed)) {
    throw badUserInput(`Nilai ${scalarName} melebihi batas bilangan bulat aman.`);
  }
  return parsed;
}

/**
 * Custom scalar `JSONObject` dengan proteksi ketat anti-prototype-pollution.
 */
export const JSONObjectScalar = new GraphQLScalarType<
  Record<string, unknown>,
  Record<string, unknown>
>({
  name: 'JSONObject',
  description: 'Objek JSON key-value datar/bersarang tanpa kunci prototype pollution.',
  serialize(value) {
    return assertSafePlainObject(value);
  },
  parseValue(value) {
    return assertSafePlainObject(value);
  },
  parseLiteral(ast, variables) {
    if (ast.kind !== Kind.OBJECT) {
      throw badUserInput('Literal JSONObject harus berupa objek.');
    }
    return parseLiteralValue(ast, variables, 0) as Record<string, unknown>;
  },
});

/**
 * Custom scalar `Rupiah` untuk nominal rupiah bilangan bulat aman (mendukung angka di atas batas Int 32-bit).
 */
export const RupiahScalar = new GraphQLScalarType<number, number>({
  name: 'Rupiah',
  description: 'Nominal uang integer rupiah bulat.',
  serialize(value) {
    return parseSafeIntegerValue(value, 'Rupiah');
  },
  parseValue(value) {
    return parseSafeIntegerValue(value, 'Rupiah');
  },
  parseLiteral(ast) {
    return parseSafeIntegerLiteral(ast, 'Rupiah');
  },
});

/**
 * Custom scalar `SafeInt` untuk ID numerik BIGINT yang tetap aman di JavaScript (`Number.isSafeInteger`).
 */
export const SafeIntScalar = new GraphQLScalarType<number, number>({
  name: 'SafeInt',
  description: 'Bilangan bulat aman (safe integer) untuk ID dan kuantitas.',
  serialize(value) {
    return parseSafeIntegerValue(value, 'SafeInt');
  },
  parseValue(value) {
    return parseSafeIntegerValue(value, 'SafeInt');
  },
  parseLiteral(ast) {
    return parseSafeIntegerLiteral(ast, 'SafeInt');
  },
});
