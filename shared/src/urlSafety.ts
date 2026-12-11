// eslint-disable-next-line no-control-regex -- Sengaja menolak seluruh ASCII control characters (\u0000-\u001F, \u007F) untuk mencegah bypass URL parser
const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/;
const DANGEROUS_SCHEME_REGEX = /(?:^|[^a-zA-Z0-9+.-])(?:javascript|data|vbscript)\s*:/i;

/**
 * Memvalidasi dan menormalkan path redirect internal agar kebal terhadap Open Redirect
 * (termasuk bypass backslash `/\evil.com`, tab `\t`, protokol-relative `//`, dan skema berbahaya).
 * Mengembalikan path internal yang aman (dimulai `/`) atau `null` bila tidak valid.
 */
export function sanitizeInternalRedirectPath(candidate: string | null | undefined): string | null {
  if (!candidate || typeof candidate !== 'string') {
    return null;
  }

  if (CONTROL_CHAR_REGEX.test(candidate) || candidate.includes('\\')) {
    return null;
  }

  if (!candidate.startsWith('/') || candidate.startsWith('//')) {
    return null;
  }

  if (DANGEROUS_SCHEME_REGEX.test(candidate)) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate, 'https://yng.local');
  } catch {
    return null;
  }

  if (
    parsed.origin !== 'https://yng.local' ||
    !parsed.pathname.startsWith('/') ||
    parsed.pathname.startsWith('//')
  ) {
    return null;
  }

  if (
    parsed.pathname === '/login' ||
    parsed.pathname === '/register' ||
    parsed.pathname === '/lupa-sandi' ||
    parsed.pathname === '/forgot-password' ||
    parsed.pathname === '/reset-password' ||
    parsed.pathname === '/atur-ulang-sandi'
  ) {
    return null;
  }

  return `${parsed.pathname}${parsed.search}${parsed.hash}`;
}
