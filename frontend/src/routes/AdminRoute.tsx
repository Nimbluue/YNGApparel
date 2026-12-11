import { STAFF_ROLES } from '@yng/shared';
import ProtectedRoute from './ProtectedRoute';

export default function AdminRoute() {
  return (
    <ProtectedRoute
      allowedRoles={STAFF_ROLES}
      forbiddenTitle="Akses Ruang Produksi Ditolak"
      forbiddenMessage="Halaman ini hanya tersedia untuk staf operasional dan pemilik toko YNG Apparel."
    />
  );
}
