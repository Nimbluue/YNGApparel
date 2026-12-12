import { USER_ROLE } from '@yng/shared';
import ProtectedRoute from './ProtectedRoute';

export default function SuperadminRoute() {
  return (
    <ProtectedRoute
      allowedRoles={[USER_ROLE.SUPERADMIN]}
      forbiddenTitle="Khusus Pemilik Toko (Superadmin)"
      forbiddenMessage="Halaman rekening tujuan, pengaturan sistem kritis, laporan omzet penuh, dan audit log hanya dapat diakses oleh akun Superadmin."
      fallbackTo="/admin/dashboard"
      fallbackLabel="Kembali ke Dashboard Produksi"
    />
  );
}
