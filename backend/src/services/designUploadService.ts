import type { DesignUploadResultDto } from '@yng/shared';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileTypeFromBuffer } from 'file-type';
import sharp from 'sharp';
import {
  DEFAULT_MAX_DESIGN_FILE_MB,
  DESIGN_IMAGE_MAX_INPUT_PIXELS,
  STORAGE_BUCKETS,
} from '../config/constants.js';
import { query } from '../config/database.js';
import { AppError } from '../middleware/errorHandler.js';
import * as storageService from './storageService.js';

export type AllowedPublicDesignMime =
  'image/png' | 'image/jpeg' | 'image/webp' | 'image/svg+xml' | 'application/pdf';

type DesignExtension = 'png' | 'jpg' | 'webp' | 'svg' | 'pdf';

const BINARY_MIME_TO_EXT: Readonly<
  Record<string, { mime: AllowedPublicDesignMime; ext: DesignExtension }>
> = {
  'image/png': { mime: 'image/png', ext: 'png' },
  'image/jpeg': { mime: 'image/jpeg', ext: 'jpg' },
  'image/webp': { mime: 'image/webp', ext: 'webp' },
  'application/pdf': { mime: 'application/pdf', ext: 'pdf' },
};

const SVG_CONTAINER_REGEX =
  /^(?:\uFEFF)?(?:<\?xml[\s\S]*?\?>\s*)?(?:<!--[\s\S]*?-->\s*)*<svg[\s>][\s\S]*<\/svg>\s*$/i;
const DANGEROUS_SVG_PATTERNS = [
  /<!DOCTYPE\b/i,
  /<!ENTITY\b/i,
  /<script\b/i,
  /\bon[a-z]+\s*=/i,
  /<foreignObject\b/i,
  /<(?:iframe|object|embed|applet|meta|base|link|set|animate|animateMotion|animateTransform)\b/i,
  /javascript\s*:/i,
  /vbscript\s*:/i,
  /data\s*:\s*(?:text\/html|application\/|image\/svg)/i,
  /(?:xlink:)?href\s*=\s*["']?\s*(?:https?:|\/\/|file:|javascript:|vbscript:|data:)/i,
  /@import\b/i,
  /url\s*\(\s*["']?\s*(?:https?:|\/\/|file:|javascript:|vbscript:|data:)/i,
];
const USER_UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isValidSafeSvg(buffer: Buffer): boolean {
  if (buffer.includes(0)) {
    return false;
  }

  const text = buffer.toString('utf8').trim();
  const looksLikeSvg = /<svg[\s>]/i.test(text) && /<\/svg>\s*$/i.test(text);
  if (!looksLikeSvg) {
    return false;
  }

  for (const pattern of DANGEROUS_SVG_PATTERNS) {
    if (pattern.test(text)) {
      throw new AppError('File SVG mengandung elemen atau skrip aktif yang tidak diizinkan.', 400);
    }
  }

  return SVG_CONTAINER_REGEX.test(text);
}

/**
 * Membersihkan nama file asli pelanggan agar aman untuk metadata DB dan header unduhan.
 */
export function sanitizeDesignFileName(originalName: string, fallbackExt: DesignExtension): string {
  const normalizedSeparators = String(originalName || '')
    .trim()
    .replace(/\\/g, '/');
  const baseName = path.posix.basename(normalizedSeparators);
  const printableOnly = [...baseName]
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
    .join('');
  const cleaned = printableOnly
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[._]+/, '')
    .slice(0, 120);

  if (!cleaned) {
    return `design.${fallbackExt}`;
  }

  return cleaned;
}

export interface DesignUploadDependencies {
  getMaxDesignFileMb?: () => Promise<number>;
  uploadToStorage?: typeof storageService.upload;
}

export async function defaultGetMaxDesignFileMb(queryFn: typeof query = query): Promise<number> {
  const result = await queryFn<{ setting_value: string }>(
    `SELECT setting_value FROM app_settings WHERE setting_key = 'max_design_file_mb' LIMIT 1`
  );
  const parsed = Number.parseInt(result.rows[0]?.setting_value ?? '', 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : DEFAULT_MAX_DESIGN_FILE_MB;
}

/**
 * Membuat service upload file desain pelanggan ke bucket privat `designs` (`carts/<user_uuid>/...`).
 */
export function createDesignUploadService(deps: DesignUploadDependencies = {}) {
  const getMaxDesignFileMb = deps.getMaxDesignFileMb ?? (() => defaultGetMaxDesignFileMb());
  const uploadToStorage = deps.uploadToStorage ?? storageService.upload;

  return {
    async uploadCustomerDesign(input: {
      userUuid: string;
      buffer: Buffer;
      originalName: string;
    }): Promise<DesignUploadResultDto> {
      const { userUuid, buffer, originalName } = input;

      if (!USER_UUID_REGEX.test(userUuid)) {
        throw new AppError('Identitas akun untuk unggahan desain tidak valid.', 400);
      }

      if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
        throw new AppError('File desain tidak boleh kosong.', 400);
      }

      const maxFileMb = await getMaxDesignFileMb();
      const maxBytes = maxFileMb * 1024 * 1024;
      if (buffer.length > maxBytes) {
        throw new AppError(`Ukuran file desain melebihi batas maksimum ${maxFileMb} MB.`, 400);
      }

      const detected = await fileTypeFromBuffer(buffer);
      let mimeType: AllowedPublicDesignMime;
      let ext: DesignExtension;

      if (detected && BINARY_MIME_TO_EXT[detected.mime]) {
        const mapped = BINARY_MIME_TO_EXT[detected.mime];
        mimeType = mapped.mime;
        ext = mapped.ext;
      } else if ((!detected || detected.mime === 'application/xml') && isValidSafeSvg(buffer)) {
        mimeType = 'image/svg+xml';
        ext = 'svg';
      } else {
        throw new AppError(
          'Format file desain tidak didukung. Hanya PNG, JPG, WEBP, SVG, dan PDF asli yang diizinkan.',
          400
        );
      }

      let width: number | null = null;
      let height: number | null = null;

      if (mimeType === 'image/png' || mimeType === 'image/jpeg' || mimeType === 'image/webp') {
        try {
          const metadata = await sharp(buffer, {
            limitInputPixels: DESIGN_IMAGE_MAX_INPUT_PIXELS,
          }).metadata();
          if (!metadata.width || !metadata.height || metadata.width <= 0 || metadata.height <= 0) {
            throw new AppError('Dimensi file gambar desain tidak valid.', 400);
          }
          if (metadata.width * metadata.height > DESIGN_IMAGE_MAX_INPUT_PIXELS) {
            throw new AppError(
              'Dimensi piksel gambar desain melebihi batas aman yang diizinkan.',
              400
            );
          }
          width = metadata.width;
          height = metadata.height;
        } catch (err: unknown) {
          if (err instanceof AppError) {
            throw err;
          }
          throw new AppError('File gambar desain rusak atau gagal dibaca.', 400);
        }
      }

      const randomName = crypto.randomBytes(16).toString('hex');
      const fileRef = `carts/${userUuid}/${randomName}.${ext}`;
      const fileName = sanitizeDesignFileName(originalName, ext);

      await uploadToStorage(STORAGE_BUCKETS.DESIGNS, fileRef, buffer, {
        contentType: mimeType,
        upsert: false,
        cacheControl: '3600',
      });

      return {
        fileRef,
        fileName,
        mimeType,
        sizeBytes: buffer.length,
        width,
        height,
      };
    },
  };
}

export type DesignUploadService = ReturnType<typeof createDesignUploadService>;

export const designUploadService = createDesignUploadService();

export default designUploadService;
