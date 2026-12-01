export const MAX_BATCH_FILES = 15;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
export const ALLOWED_IMAGE_EXT_REGEX = /\.(jpe?g|png|webp)$/i;
export const MODEL_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

export interface BatchValidationResult {
  validFiles: File[];
  rejectedFormat: number;
  rejectedSize: number;
  truncatedCount: number;
}

export interface DetectedColor {
  colorName: string;
  colorHex: string;
}

export interface ParsedModelDraft {
  name: string;
  slug: string;
  extractedPrice: number | null;
  detectedColor: DetectedColor | null;
}

export interface ParsedColorVariant {
  name: string;
  hexCode: string;
}

interface ColorKeywordRule {
  keywords: readonly string[];
  name: string;
  hex: string;
}

// Frasa multi-kata diletakkan lebih awal agar "army green", "light grey", dan "abu muda" cocok terlebih dulu.
const COLOR_KEYWORD_RULES: readonly ColorKeywordRule[] = [
  { keywords: ['army green'], name: 'Army Green', hex: '#4B5320' },
  { keywords: ['light grey', 'light gray'], name: 'Light Grey', hex: '#D1D5DB' },
  { keywords: ['abu muda'], name: 'Abu Muda', hex: '#D1D5DB' },
  { keywords: ['dark grey', 'dark gray'], name: 'Dark Grey', hex: '#374151' },
  { keywords: ['abu tua'], name: 'Abu Tua', hex: '#374151' },
  { keywords: ['charcoal'], name: 'Charcoal', hex: '#374151' },
  { keywords: ['army'], name: 'Army', hex: '#4B5320' },
  { keywords: ['olive'], name: 'Olive', hex: '#4B5320' },
  { keywords: ['grey', 'gray'], name: 'Grey', hex: '#9CA3AF' },
  { keywords: ['abu'], name: 'Abu', hex: '#9CA3AF' },
  { keywords: ['misty'], name: 'Misty', hex: '#9CA3AF' },
  { keywords: ['hitam'], name: 'Hitam', hex: '#111111' },
  { keywords: ['black'], name: 'Black', hex: '#111111' },
  { keywords: ['putih'], name: 'Putih', hex: '#FFFFFF' },
  { keywords: ['white'], name: 'White', hex: '#FFFFFF' },
  { keywords: ['navy'], name: 'Navy', hex: '#1F2A44' },
  { keywords: ['maroon'], name: 'Maroon', hex: '#6B1F2A' },
  { keywords: ['cream'], name: 'Cream', hex: '#E5D8C5' },
  { keywords: ['beige'], name: 'Beige', hex: '#E5D8C5' },
  { keywords: ['khaki'], name: 'Khaki', hex: '#E5D8C5' },
  { keywords: ['coklat'], name: 'Coklat', hex: '#5C4033' },
  { keywords: ['brown'], name: 'Brown', hex: '#5C4033' },
  { keywords: ['merah'], name: 'Merah', hex: '#B91C1C' },
  { keywords: ['red'], name: 'Red', hex: '#B91C1C' },
  { keywords: ['biru'], name: 'Biru', hex: '#2563EB' },
  { keywords: ['blue'], name: 'Blue', hex: '#2563EB' },
  { keywords: ['hijau'], name: 'Hijau', hex: '#15803D' },
  { keywords: ['green'], name: 'Green', hex: '#15803D' },
  { keywords: ['pink'], name: 'Pink', hex: '#F472B6' },
  { keywords: ['kuning'], name: 'Kuning', hex: '#EAB308' },
  { keywords: ['yellow'], name: 'Yellow', hex: '#EAB308' },
  { keywords: ['ungu'], name: 'Ungu', hex: '#6D28D9' },
  { keywords: ['purple'], name: 'Purple', hex: '#6D28D9' },
];

export function isSupportedCatalogImage(file: File): boolean {
  if (file.type && ALLOWED_IMAGE_MIME_TYPES.has(file.type.toLowerCase())) {
    return true;
  }
  if (!file.type && file.name && ALLOWED_IMAGE_EXT_REGEX.test(file.name)) {
    return true;
  }
  return false;
}

export function validateImageFilesBatch(
  files: readonly File[],
  remainingSlots: number = MAX_BATCH_FILES
): BatchValidationResult {
  const validCandidates: File[] = [];
  let rejectedFormat = 0;
  let rejectedSize = 0;

  for (const file of files) {
    if (!isSupportedCatalogImage(file)) {
      rejectedFormat += 1;
      continue;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      rejectedSize += 1;
      continue;
    }
    validCandidates.push(file);
  }

  const maxAllowed = Math.max(0, Math.min(MAX_BATCH_FILES, remainingSlots));
  const validFiles = validCandidates.slice(0, maxAllowed);
  const truncatedCount = Math.max(0, validCandidates.length - validFiles.length);

  return {
    validFiles,
    rejectedFormat,
    rejectedSize,
    truncatedCount,
  };
}

export function formatBatchValidationWarning(result: BatchValidationResult): string | null {
  const parts: string[] = [];
  if (result.rejectedFormat > 0) {
    parts.push(`${result.rejectedFormat} file bukan JPG/PNG/WebP`);
  }
  if (result.rejectedSize > 0) {
    parts.push(`${result.rejectedSize} file melebihi 5 MB`);
  }
  if (result.truncatedCount > 0) {
    parts.push(`${result.truncatedCount} file melebihi batas ${MAX_BATCH_FILES} foto`);
  }
  if (parts.length === 0) {
    return null;
  }
  return `Sebagian file dilewati: ${parts.join(', ')}.`;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function detectColorFromText(text: string): DetectedColor | null {
  const normalized = text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalized) {
    return null;
  }

  for (const rule of COLOR_KEYWORD_RULES) {
    for (const kw of rule.keywords) {
      const pattern = new RegExp(`(^|[^a-z0-9])${escapeRegExp(kw)}([^a-z0-9]|$)`, 'i');
      if (pattern.test(normalized)) {
        return {
          colorName: rule.name,
          colorHex: rule.hex,
        };
      }
    }
  }

  return null;
}

export function slugifyModelName(value: string): string {
  const slug = value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[\s/_]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');

  return slug.slice(0, 120).replace(/-+$/g, '');
}

export function generateUniqueSlug(baseNameOrSlug: string, usedSlugs: Set<string>): string {
  let baseSlug = slugifyModelName(baseNameOrSlug);
  if (baseSlug.length < 2) {
    baseSlug = baseSlug ? `${baseSlug}-model` : 'model-baru';
  }

  let candidate = baseSlug;
  let suffixNum = 2;
  while (usedSlugs.has(candidate)) {
    const suffix = `-${suffixNum}`;
    const trimmedBase = baseSlug.slice(0, Math.max(1, 120 - suffix.length)).replace(/-+$/g, '');
    candidate = `${trimmedBase || 'm'}${suffix}`;
    suffixNum += 1;
  }

  usedSlugs.add(candidate);
  return candidate;
}

function cleanFilenameBase(rawFileName: string): {
  cleanName: string;
  extractedPrice: number | null;
} {
  let working = rawFileName.replace(/\.[a-z0-9]+$/i, '');

  // Ekstrak harga seperti "- Rp 149.000", "Rp 89.000", "Rp.149000", "IDR 120.000"
  let extractedPrice: number | null = null;
  const priceMatch = working.match(
    /(?:^|[\s\-_([])(?:rp\.?|idr)\s*([\d]{1,3}(?:[.,]\d{3})+|\d{4,8})\b/i
  );
  if (priceMatch?.[1]) {
    const digitsOnly = priceMatch[1].replace(/[.,]/g, '');
    const parsed = Number.parseInt(digitsOnly, 10);
    if (Number.isSafeInteger(parsed) && parsed > 0 && parsed <= 999_999_999) {
      extractedPrice = parsed;
    }
    working = working.replace(
      /(?:[-–—_]*\s*)?(?:rp\.?|idr)\s*([\d]{1,3}(?:[.,]\d{3})+|\d{4,8})\b/gi,
      ' '
    );
  }

  // Hapus tag promo/diskon dalam kurung siku & kurung biasa
  working = working.replace(/\[[^\]]*\]/g, ' ');
  working = working.replace(
    /\([^)]*(?:off|diskon|discount|promo|sale|best\s*seller|new|terlaris|hot|\d+%)[^)]*\)/gi,
    ' '
  );
  working = working.replace(/\(\s*\d+\s*\)\s*$/g, ' ');

  // Rapikan underscore, tanda hubung berdiri sendiri / ganda, serta spasi berlebih
  working = working
    .replace(/_+/g, ' ')
    .replace(/(^|\s)[-–—]+(\s|$)/g, ' ')
    .replace(/--+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[-–—.,\s]+|[-–—.,\s]+$/g, '')
    .trim();

  if (!working) {
    working = 'Model Baru';
  }

  return {
    cleanName: working.slice(0, 150).trim(),
    extractedPrice,
  };
}

export function parseFilenameToModelDraft(
  fileName: string,
  usedSlugs: Set<string>
): ParsedModelDraft {
  const { cleanName, extractedPrice } = cleanFilenameBase(fileName);
  const detectedColor = detectColorFromText(cleanName);
  const slug = generateUniqueSlug(cleanName, usedSlugs);

  return {
    name: cleanName.length >= 2 ? cleanName : 'Model Baru',
    slug,
    extractedPrice,
    detectedColor,
  };
}

export function parseFilenameToColorVariant(
  fileName: string,
  usedLowerNames: Set<string>
): ParsedColorVariant {
  const { cleanName } = cleanFilenameBase(fileName);
  const detected = detectColorFromText(cleanName);

  const baseName = (detected?.colorName ?? cleanName).slice(0, 50).trim() || 'Warna';
  const hexCode = detected?.colorHex ?? '#111111';

  let candidateName = baseName;
  let suffixNum = 2;
  while (usedLowerNames.has(candidateName.toLowerCase())) {
    const suffix = ` ${suffixNum}`;
    const trimmedBase = baseName.slice(0, Math.max(1, 50 - suffix.length)).trim();
    candidateName = `${trimmedBase}${suffix}`;
    suffixNum += 1;
  }

  usedLowerNames.add(candidateName.toLowerCase());
  return {
    name: candidateName,
    hexCode,
  };
}

export async function runWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  if (items.length === 0) {
    return [];
  }

  const workerCount = Math.max(1, Math.min(concurrency, items.length));
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function runWorker() {
    while (nextIndex < items.length) {
      const currentIndex = nextIndex;
      nextIndex += 1;
      results[currentIndex] = await worker(items[currentIndex]!, currentIndex);
    }
  }

  await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
  return results;
}
