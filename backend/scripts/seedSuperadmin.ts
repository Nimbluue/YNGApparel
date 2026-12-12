import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { USER_ROLE } from '@yng/shared';
import bcrypt from 'bcrypt';
import { BCRYPT_SALT_ROUNDS } from '../src/config/constants.js';
import { parseSuperadminEnv } from '../src/utils/seedSuperadminHelpers.js';

export { parseSuperadminEnv };

/**
 * Upsert akun SUPERADMIN dari SUPERADMIN_EMAIL / SUPERADMIN_PASSWORD / SUPERADMIN_NAME
 * (opsional SUPERADMIN_PHONE) yang dibaca dari process.env saat dieksekusi.
 * Password tidak pernah dicetak.
 */
async function main(): Promise<void> {
  // Import dinamis agar mengimpor file ini di test tidak membuka koneksi DB.
  const { closePool, query } = await import('../src/config/database.js');
  try {
    const { email, password, name, phone } = parseSuperadminEnv(process.env);
    const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

    const result = await query<{ id: number; user_uuid: string; inserted: boolean }>(
      `INSERT INTO users (
         role, full_name, email, whatsapp, password_hash,
         is_active, email_verified_at, has_local_password
       )
       VALUES ($1, $2, $3, $4, $5, TRUE, NOW(), TRUE)
       ON CONFLICT (lower(email)) DO UPDATE
         SET role = EXCLUDED.role,
             full_name = EXCLUDED.full_name,
             whatsapp = COALESCE(EXCLUDED.whatsapp, users.whatsapp),
             password_hash = EXCLUDED.password_hash,
             is_active = TRUE,
             deactivated_at = NULL,
             email_verified_at = COALESCE(users.email_verified_at, NOW()),
             has_local_password = TRUE,
             token_version = users.token_version + 1,
             updated_at = NOW()
       RETURNING id, user_uuid, (xmax = 0) AS inserted`,
      [USER_ROLE.SUPERADMIN, name, email, phone, passwordHash]
    );

    const row = result.rows[0];
    console.log(
      `[seed:superadmin] Akun SUPERADMIN ${row?.inserted ? 'dibuat' : 'diperbarui'}: ${email} (uuid=${row?.user_uuid}).`
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[seed:superadmin] Gagal:', message);
    process.exitCode = 1;
  } finally {
    await closePool();
  }
}

const isDirectRun =
  process.argv[1] !== undefined &&
  path.resolve(fileURLToPath(import.meta.url)) === path.resolve(process.argv[1]);

if (isDirectRun) {
  void main();
}
