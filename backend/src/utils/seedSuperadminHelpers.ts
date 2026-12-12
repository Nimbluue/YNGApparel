import { z } from 'zod';
import { ADMIN_PASSWORD_MIN_LENGTH, PASSWORD_MAX_BYTES } from '../config/constants.js';
import { normalizeWhatsApp } from './phone.js';

export interface SuperadminSeedValues {
  email: string;
  password: string;
  name: string;
  phone: string | null;
}

const superadminEnvSchema = z.object({
  SUPERADMIN_EMAIL: z
    .string({ required_error: 'SUPERADMIN_EMAIL wajib diisi.' })
    .trim()
    .min(1, 'SUPERADMIN_EMAIL wajib diisi.')
    .max(150, 'SUPERADMIN_EMAIL maksimal 150 karakter.')
    .email('Format SUPERADMIN_EMAIL tidak valid.')
    .transform((val) => val.toLowerCase()),
  SUPERADMIN_PASSWORD: z
    .string({ required_error: 'SUPERADMIN_PASSWORD wajib diisi.' })
    .min(
      ADMIN_PASSWORD_MIN_LENGTH,
      `SUPERADMIN_PASSWORD minimal ${ADMIN_PASSWORD_MIN_LENGTH} karakter.`
    )
    .refine(
      (val) => Buffer.byteLength(val, 'utf8') <= PASSWORD_MAX_BYTES,
      `SUPERADMIN_PASSWORD maksimal ${PASSWORD_MAX_BYTES} byte (batas implementasi bcrypt).`
    ),
  SUPERADMIN_NAME: z
    .string({ required_error: 'SUPERADMIN_NAME wajib diisi.' })
    .trim()
    .min(2, 'SUPERADMIN_NAME minimal 2 karakter.')
    .max(150, 'SUPERADMIN_NAME maksimal 150 karakter.'),
  SUPERADMIN_PHONE: z.string().trim().max(30, 'SUPERADMIN_PHONE maksimal 30 karakter.').optional(),
});

/**
 * Membaca & memvalidasi variabel lingkungan `SUPERADMIN_*` (fungsi murni, tanpa DB).
 * Melempar `Error` berpesan Indonesia jika tidak valid. Tidak pernah menyertakan password di pesan.
 */
export function parseSuperadminEnv(env: Record<string, string | undefined>): SuperadminSeedValues {
  const parsed = superadminEnvSchema.safeParse({
    SUPERADMIN_EMAIL: env.SUPERADMIN_EMAIL,
    SUPERADMIN_PASSWORD: env.SUPERADMIN_PASSWORD,
    SUPERADMIN_NAME: env.SUPERADMIN_NAME,
    SUPERADMIN_PHONE: env.SUPERADMIN_PHONE === '' ? undefined : env.SUPERADMIN_PHONE,
  });
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? 'Konfigurasi SUPERADMIN_* tidak valid.');
  }

  const rawPhone = parsed.data.SUPERADMIN_PHONE;
  let phone: string | null = null;
  if (rawPhone) {
    phone = normalizeWhatsApp(rawPhone);
    if (!phone) {
      throw new Error('Format SUPERADMIN_PHONE tidak valid. Gunakan awalan 08 atau 62.');
    }
  }

  return {
    email: parsed.data.SUPERADMIN_EMAIL,
    password: parsed.data.SUPERADMIN_PASSWORD,
    name: parsed.data.SUPERADMIN_NAME,
    phone,
  };
}
