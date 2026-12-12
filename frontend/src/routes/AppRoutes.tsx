import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import AdminLayout from '../layouts/AdminLayout';
import PublicLayout from '../layouts/PublicLayout';
import Catalog from '../pages/Catalog';
import Home from '../pages/Home';
import NotFound from '../pages/NotFound';
import Wishlist from '../pages/Wishlist';
import Account from '../pages/account/Account';
import MyOrderDetail from '../pages/account/MyOrderDetail';
import MyOrders from '../pages/account/MyOrders';
import AdminOrderDetail from '../pages/admin/AdminOrderDetail';
import AdminOrders from '../pages/admin/AdminOrders';
import AdminProfile from '../pages/admin/AdminProfile';
import AdminReviews from '../pages/admin/AdminReviews';
import AdminTeam from '../pages/admin/AdminTeam';
import AuditLogs from '../pages/admin/AuditLogs';
import KanbanBoard from '../pages/admin/KanbanBoard';
import ManualOrder from '../pages/admin/ManualOrder';
import MasterData from '../pages/admin/MasterData';
import PaymentAccounts from '../pages/admin/PaymentAccounts';
import PaymentsQueue from '../pages/admin/PaymentsQueue';
import Reports from '../pages/admin/Reports';
import Settings from '../pages/admin/Settings';
import ForgotPassword from '../pages/auth/ForgotPassword';
import Login from '../pages/auth/Login';
import Register from '../pages/auth/Register';
import ResetPassword from '../pages/auth/ResetPassword';
import Cart from '../pages/custom-lab/Cart';
import Checkout from '../pages/custom-lab/Checkout';
import CustomLab from '../pages/custom-lab/CustomLab';
import PrivacyPolicy from '../pages/legal/PrivacyPolicy';
import TermsOfService from '../pages/legal/TermsOfService';
import TrackDetail from '../pages/track/TrackDetail';
import TrackLookup from '../pages/track/TrackLookup';
import { ScrollToTop } from '../components/ui/ScrollToTop';
import AdminRoute from './AdminRoute';
import ProtectedRoute from './ProtectedRoute';
import SuperadminRoute from './SuperadminRoute';

function RedirectPreservingSearch({ to }: { to: string }) {
  const location = useLocation();
  return <Navigate to={{ pathname: to, search: location.search }} replace />;
}

export default function AppRoutes() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route element={<PublicLayout />}>
          <Route path="/" element={<Home />} />
          <Route path="/katalog" element={<Catalog />} />
          <Route path="/catalog" element={<RedirectPreservingSearch to="/katalog" />} />
          <Route path="/wishlist" element={<Wishlist />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/lupa-sandi" element={<ForgotPassword />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/atur-ulang-sandi" element={<ResetPassword />} />
          <Route path="/kebijakan-privasi" element={<PrivacyPolicy />} />
          <Route path="/privacy-policy" element={<PrivacyPolicy />} />
          <Route path="/syarat-ketentuan" element={<TermsOfService />} />
          <Route path="/terms" element={<TermsOfService />} />
          <Route path="/custom-lab" element={<CustomLab />} />

          {/* Live Tracker — Publik (Tahap 4) */}
          <Route path="/track" element={<TrackLookup />} />
          <Route path="/track/:uuid" element={<TrackDetail />} />
          <Route path="/lacak" element={<RedirectPreservingSearch to="/track" />} />
          <Route path="/lacak/:uuid" element={<TrackDetail />} />

          {/* Alias rute bahasa Inggris ke path kanonik Indonesia */}
          <Route path="/cart" element={<RedirectPreservingSearch to="/keranjang" />} />
          <Route path="/account" element={<RedirectPreservingSearch to="/akun" />} />
          <Route path="/account/orders" element={<RedirectPreservingSearch to="/pesanan" />} />

          {/* Route terlindungi USER */}
          <Route element={<ProtectedRoute />}>
            <Route path="/akun" element={<Account />} />
            <Route path="/keranjang" element={<Cart />} />
            <Route path="/checkout" element={<Checkout />} />
            <Route path="/checkout/sukses" element={<Navigate to="/pesanan" replace />} />
            <Route path="/pesanan" element={<MyOrders />} />
            <Route path="/pesanan/:uuid" element={<MyOrderDetail />} />
          </Route>

          <Route path="*" element={<NotFound />} />
        </Route>

        {/* Admin routes */}
        <Route element={<AdminLayout />}>
          <Route path="/admin" element={<AdminRoute />}>
            <Route index element={<Navigate to="/admin/dashboard" replace />} />
            <Route path="dashboard" element={<KanbanBoard />} />
            <Route path="kanban" element={<Navigate to="/admin/dashboard" replace />} />
            <Route path="orders" element={<AdminOrders />} />
            <Route path="orders/new" element={<ManualOrder />} />
            <Route path="orders/manual" element={<ManualOrder />} />
            <Route path="orders/:uuid" element={<AdminOrderDetail />} />
            <Route path="payments" element={<PaymentsQueue />} />
            <Route path="reviews" element={<AdminReviews />} />
            <Route path="master" element={<MasterData />} />
            <Route path="profil" element={<AdminProfile />} />
            <Route element={<SuperadminRoute />}>
              <Route path="tim" element={<AdminTeam />} />
              <Route path="payment-accounts" element={<PaymentAccounts />} />
              <Route path="rekening" element={<PaymentAccounts />} />
              <Route path="settings" element={<Settings />} />
              <Route path="pengaturan" element={<Settings />} />
              <Route path="reports" element={<Reports />} />
              <Route path="laporan" element={<Reports />} />
              <Route path="audit" element={<AuditLogs />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Route>
        </Route>
      </Routes>
    </>
  );
}
