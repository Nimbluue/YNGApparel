import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  isStaffRole,
  isSuperadminRole,
  type CreateUserAddressDto,
  type UserAddressDto,
} from '@yng/shared';
import { motion } from 'framer-motion';
import {
  Heart,
  Lock,
  LogOut,
  Package,
  Pencil,
  Plus,
  Shield,
  Star,
  Trash2,
  User,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AccountAddressDrawer } from '../../components/account/AccountAddressDrawer';
import { AccountOrdersTab } from '../../components/account/AccountOrdersTab';
import { AccountSecurityTab } from '../../components/account/AccountSecurityTab';
import { AccountTeamTab } from '../../components/account/AccountTeamTab';
import { AccountWishlistTab } from '../../components/account/AccountWishlistTab';
import { AdminFeedbackBanner } from '../../components/admin/AdminFeedbackBanner';
import { Button } from '../../components/ui/Button';
import { EditorialBackBar } from '../../components/ui/EditorialBackBar';
import { EmptyState } from '../../components/ui/EmptyState';
import { IconTooltip } from '../../components/ui/IconTooltip';
import { Modal } from '../../components/ui/Modal';
import { PhoneInput } from '../../components/ui/PhoneInput';
import { CardSkeleton } from '../../components/ui/Skeleton';
import { useToast } from '../../components/ui/toastContext';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useWishlist } from '../../context/WishlistContext';
import {
  createAddress,
  deleteAddress,
  listAddresses,
  updateAddress,
  updateProfile,
} from '../../services/accountService';
import { listMyOrders, orderQueryKeys } from '../../services/orderService';
import { extractApiError } from '../../utils/apiError';
import { STUDIO_EASE, TAB_SPRING } from '../../utils/motion';
import { formatWhatsApp } from '../../utils/phone';

const MAX_SAVED_ADDRESSES = 5;
const ACCOUNT_ADDRESSES_QUERY_KEY = ['account', 'addresses'] as const;

interface SectionFeedback {
  variant: 'error' | 'success';
  message: string;
  details?: string[];
}

type AccountTabKey = 'orders' | 'wishlist' | 'profile' | 'security' | 'team';

function resolveAccountTab(rawTab: string | null, canAccessTeam: boolean): AccountTabKey {
  if (rawTab === 'orders') return 'orders';
  if (rawTab === 'wishlist') return 'wishlist';
  if (rawTab === 'security') return 'security';
  if (rawTab === 'team' && canAccessTeam) return 'team';
  return 'profile';
}

function getInitials(fullName?: string | null, email?: string | null): string {
  const cleaned = (fullName ?? '').trim();
  if (cleaned) {
    const parts = cleaned.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0]!.charAt(0)}${parts[parts.length - 1]!.charAt(0)}`.toUpperCase();
    }
    return cleaned.slice(0, 2).toUpperCase();
  }
  const emailPrefix = (email ?? '').split('@')[0]?.trim() ?? '';
  return (emailPrefix.slice(0, 2) || 'YN').toUpperCase();
}

export default function Account() {
  const { user, setUser, logout } = useAuth();
  const { t, pick } = useLanguage();
  const { count: wishlistCount } = useWishlist();
  const { toast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const canManageTeam = isSuperadminRole(user?.role);
  const activeTab = resolveAccountTab(searchParams.get('tab'), canManageTeam);

  function handleSelectTab(nextTab: AccountTabKey) {
    const nextParams = new URLSearchParams(searchParams);
    if (nextTab === 'profile') {
      nextParams.delete('tab');
    } else {
      nextParams.set('tab', nextTab);
    }
    setSearchParams(nextParams);
  }

  // Data ringkasan akun (alamat & total pesanan)
  const addressesQuery = useQuery({
    queryKey: ACCOUNT_ADDRESSES_QUERY_KEY,
    queryFn: listAddresses,
  });

  const ordersSummaryQuery = useQuery({
    queryKey: orderQueryKeys.list(1, 10),
    queryFn: () => listMyOrders(1, 10),
  });

  const addresses = useMemo(() => addressesQuery.data ?? [], [addressesQuery.data]);
  const ordersTotal = ordersSummaryQuery.data?.meta.total ?? 0;

  // 01. Informasi Profil
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [whatsapp, setWhatsapp] = useState(user?.whatsapp ?? '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<SectionFeedback | null>(null);

  useEffect(() => {
    if (user) {
      setFullName(user.fullName);
      setWhatsapp(user.whatsapp ?? '');
    }
  }, [user]);

  const isProfileDirty = useMemo(() => {
    if (!user) return false;
    return (
      fullName.trim() !== user.fullName.trim() || whatsapp.trim() !== (user.whatsapp ?? '').trim()
    );
  }, [fullName, user, whatsapp]);

  async function handleProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !isProfileDirty) return;
    setProfileFeedback(null);

    const trimmedName = fullName.trim();
    const trimmedWa = whatsapp.trim();

    if (trimmedName.length < 2) {
      setProfileFeedback({
        variant: 'error',
        message: pick(
          'Nama lengkap minimal 2 karakter.',
          'Full name must be at least 2 characters.'
        ),
      });
      return;
    }

    if (!isStaffRole(user.role) && !user.googleLinked && !trimmedWa) {
      setProfileFeedback({
        variant: 'error',
        message: pick(
          'Nomor telepon wajib diisi untuk akun pelanggan.',
          'Phone number is required for customer accounts.'
        ),
      });
      return;
    }

    setSavingProfile(true);
    try {
      const updated = await updateProfile({
        fullName: trimmedName,
        whatsapp: trimmedWa ? trimmedWa : null,
      });
      setUser(updated);
      toast(t('account.profileSaved'), 'ok');
      setProfileFeedback({
        variant: 'success',
        message: t('account.profileSaved'),
      });
    } catch (err: unknown) {
      const parsed = extractApiError(
        err,
        pick('Gagal memperbarui profil.', 'Failed to update profile.')
      );
      setProfileFeedback({ variant: 'error', message: parsed.message, details: parsed.details });
    } finally {
      setSavingProfile(false);
    }
  }

  // 02. Buku Alamat (Slide-Over Drawer + Konfirmasi Hapus Modal)
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingAddress, setEditingAddress] = useState<UserAddressDto | null>(null);
  const [savingAddress, setSavingAddress] = useState(false);
  const [drawerError, setDrawerError] = useState<{ message: string; details?: string[] } | null>(
    null
  );
  const [busyAddressUuid, setBusyAddressUuid] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UserAddressDto | null>(null);
  const [addressFeedback, setAddressFeedback] = useState<SectionFeedback | null>(null);

  const isAddressLimitReached = addresses.length >= MAX_SAVED_ADDRESSES;

  function openCreateAddressDrawer() {
    if (isAddressLimitReached) return;
    setDrawerError(null);
    setAddressFeedback(null);
    setEditingAddress(null);
    setDrawerOpen(true);
  }

  function openEditAddressDrawer(addr: UserAddressDto) {
    setDrawerError(null);
    setAddressFeedback(null);
    setEditingAddress(addr);
    setDrawerOpen(true);
  }

  async function handleSaveAddress(payload: CreateUserAddressDto) {
    setSavingAddress(true);
    setDrawerError(null);
    try {
      if (editingAddress) {
        await updateAddress(editingAddress.addressUuid, payload);
        toast(
          pick(
            `Alamat "${payload.label}" berhasil diperbarui.`,
            `Address "${payload.label}" updated.`
          ),
          'ok'
        );
      } else {
        await createAddress(payload);
        toast(
          pick(`Alamat "${payload.label}" berhasil disimpan.`, `Address "${payload.label}" saved.`),
          'ok'
        );
      }
      setDrawerOpen(false);
      setEditingAddress(null);
      await queryClient.invalidateQueries({ queryKey: ACCOUNT_ADDRESSES_QUERY_KEY });
    } catch (err: unknown) {
      const parsed = extractApiError(
        err,
        pick('Gagal menyimpan alamat.', 'Failed to save address.')
      );
      setDrawerError({ message: parsed.message, details: parsed.details });
    } finally {
      setSavingAddress(false);
    }
  }

  async function handleSetDefaultAddress(addr: UserAddressDto) {
    setBusyAddressUuid(addr.addressUuid);
    setAddressFeedback(null);
    try {
      await updateAddress(addr.addressUuid, { isDefault: true });
      toast(
        pick(
          `"${addr.label}" ditetapkan sebagai alamat utama.`,
          `"${addr.label}" set as default address.`
        ),
        'ok'
      );
      await queryClient.invalidateQueries({ queryKey: ACCOUNT_ADDRESSES_QUERY_KEY });
    } catch (err: unknown) {
      const parsed = extractApiError(
        err,
        pick('Gagal menetapkan alamat utama.', 'Failed to set default address.')
      );
      setAddressFeedback({ variant: 'error', message: parsed.message, details: parsed.details });
    } finally {
      setBusyAddressUuid(null);
    }
  }

  async function handleConfirmDeleteAddress() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setBusyAddressUuid(target.addressUuid);
    setAddressFeedback(null);
    try {
      await deleteAddress(target.addressUuid);
      setDeleteTarget(null);
      if (editingAddress?.addressUuid === target.addressUuid) {
        setDrawerOpen(false);
        setEditingAddress(null);
      }
      toast(
        pick(`Alamat "${target.label}" berhasil dihapus.`, `Address "${target.label}" deleted.`),
        'ok'
      );
      await queryClient.invalidateQueries({ queryKey: ACCOUNT_ADDRESSES_QUERY_KEY });
    } catch (err: unknown) {
      const parsed = extractApiError(
        err,
        pick('Gagal menghapus alamat.', 'Failed to delete address.')
      );
      setDeleteTarget(null);
      setAddressFeedback({ variant: 'error', message: parsed.message, details: parsed.details });
    } finally {
      setBusyAddressUuid(null);
    }
  }

  async function handleLogout() {
    await logout();
    toast(t('account.logoutSuccess'), 'ok');
    navigate('/', { replace: true });
  }

  const navItems = useMemo(() => {
    const baseItems: Array<{
      key: AccountTabKey;
      label: string;
      icon: typeof User;
      badge?: number;
      subLabel?: string;
    }> = [
      { key: 'orders', label: t('account.myOrders'), icon: Package },
      {
        key: 'wishlist',
        label: t('account.tabWishlist'),
        icon: Heart,
        badge: wishlistCount,
      },
      { key: 'profile', label: t('account.tabProfileAddress'), icon: User },
      { key: 'security', label: t('account.tabSecurity'), icon: Shield },
    ];
    if (canManageTeam) {
      baseItems.push({
        key: 'team',
        label: t('account.tabTeam'),
        icon: Users,
        subLabel: t('account.teamRoleBadge'),
      });
    }
    return baseItems;
  }, [canManageTeam, t, wishlistCount]);

  const initials = getInitials(user?.fullName, user?.email);

  return (
    <div className="account-page space-y-6 pb-10">
      <EditorialBackBar
        fallbackTo="/"
        breadcrumbs={[{ label: t('breadcrumb.home'), to: '/' }, { label: t('breadcrumb.account') }]}
      />

      <header className="border-b border-line pb-5">
        <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">
          {t('account.hubEyebrow')}
        </p>
        <h1 className="mt-1.5 font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
          {t('account.hubTitle')}
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted">
          {t('account.hubSubtitle')}
        </p>
      </header>

      {/* Header Identitas & Tab Navigasi Horizontal Mobile (< lg) — Architectural Flush-Rail */}
      <div className="space-y-4 lg:hidden">
        <div className="flex items-center justify-between gap-3 border-b border-line pb-4">
          <div className="flex min-w-0 items-center gap-3">
            <div
              aria-hidden="true"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ink font-display text-xs font-semibold tracking-wider text-bone"
            >
              {initials}
            </div>
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-semibold text-ink">
                {user?.fullName ?? '-'}
              </p>
              <p className="truncate text-xs text-muted">{user?.email ?? '-'}</p>
              <p className="mt-0.5 font-sans text-[11px] text-muted tabular-nums">
                {t('account.ordersCountLabel', { count: ordersTotal })} ·{' '}
                {t('account.addressesCountLabel', { count: addresses.length })}
              </p>
            </div>
          </div>

          <IconTooltip
            label={t('account.logout')}
            compact
            tooltipAlign="right"
            onClick={() => void handleLogout()}
            className="h-9 w-9 shrink-0 border border-line bg-white text-ink hover:border-crimson hover:bg-crimson-soft hover:text-crimson"
          >
            <LogOut size={16} strokeWidth={1.5} aria-hidden="true" />
          </IconTooltip>
        </div>

        <nav
          aria-label={t('account.navAriaLabel')}
          className="flex items-center gap-5 overflow-x-auto border-b border-line [scrollbar-width:none]"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isCurrent = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleSelectTab(item.key)}
                aria-current={isCurrent ? 'page' : undefined}
                className={`relative inline-flex min-h-touch shrink-0 items-center gap-2 whitespace-nowrap pb-3 text-xs font-semibold uppercase tracking-[0.08em] transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-ink ${
                  isCurrent ? 'text-ink' : 'text-muted hover:text-ink'
                }`}
              >
                <Icon size={15} strokeWidth={1.5} aria-hidden="true" />
                <span>{item.label}</span>
                {typeof item.badge === 'number' && item.badge > 0 ? (
                  <span className="inline-flex h-4 min-w-[18px] items-center justify-center rounded-[2px] bg-crimson px-1 font-sans text-[10px] font-semibold text-white tabular-nums">
                    {item.badge}
                  </span>
                ) : null}
                {isCurrent ? (
                  <motion.span
                    layoutId="account-mobile-tab-indicator"
                    transition={TAB_SPRING}
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[2px] bg-crimson"
                  />
                ) : null}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Tata Letak 2 Kolom Desktop — Architectural Flush-Rail Studio */}
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[248px_1fr] lg:gap-10">
        {/* Flush-Rail Kiri Sticky (Desktop — Menyatu dengan Kanvas, Hairline Vertical Divider) */}
        <aside className="hidden lg:sticky lg:top-24 lg:block lg:border-r lg:border-line lg:pr-6">
          <div className="border-b border-line pb-5">
            <div className="flex items-center gap-3">
              <div
                aria-hidden="true"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ink font-display text-xs font-semibold tracking-wider text-bone"
              >
                {initials}
              </div>
              <div className="min-w-0">
                <p className="truncate font-display text-sm font-semibold text-ink">
                  {user?.fullName ?? '-'}
                </p>
                <p className="truncate text-xs text-muted">{user?.email ?? '-'}</p>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-line pt-3 font-sans text-[11px] font-medium text-muted tabular-nums">
              <span>{t('account.ordersCountLabel', { count: ordersTotal })}</span>
              <span>{t('account.addressesCountLabel', { count: addresses.length })}</span>
            </div>
          </div>

          <nav aria-label={t('account.navAriaLabel')} className="space-y-0.5 py-3">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isCurrent = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleSelectTab(item.key)}
                  aria-current={isCurrent ? 'page' : undefined}
                  className={`relative flex min-h-touch w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-xs uppercase tracking-[0.08em] transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-ink ${
                    isCurrent ? 'font-semibold text-ink' : 'font-medium text-muted hover:text-ink'
                  }`}
                >
                  {isCurrent ? (
                    <motion.span
                      layoutId="account-flush-rail-indicator"
                      transition={TAB_SPRING}
                      aria-hidden="true"
                      className="absolute inset-y-1.5 left-0 w-[2.5px] bg-crimson"
                    />
                  ) : null}
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Icon size={16} strokeWidth={1.5} aria-hidden="true" className="shrink-0" />
                    <span className="min-w-0">
                      <span className="block truncate">{item.label}</span>
                      {item.subLabel ? (
                        <span className="block font-sans text-[10px] font-medium tracking-[0.06em] text-crimson">
                          {item.subLabel}
                        </span>
                      ) : null}
                    </span>
                  </span>
                  {typeof item.badge === 'number' && item.badge > 0 ? (
                    <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-[2px] bg-crimson px-1.5 font-sans text-[10px] font-semibold text-white tabular-nums">
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>

          <div className="border-t border-line pt-3">
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="flex min-h-touch w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium uppercase tracking-[0.08em] text-muted transition-colors hover:text-crimson focus:outline-none focus-visible:ring-1 focus-visible:ring-ink"
            >
              <LogOut size={16} strokeWidth={1.5} aria-hidden="true" className="shrink-0" />
              <span>{t('account.logout')}</span>
            </button>
          </div>
        </aside>

        {/* Konten Kanan Aktif — Terbuka Tanpa Card-in-Card */}
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: STUDIO_EASE }}
          className="min-w-0"
        >
          {activeTab === 'orders' ? <AccountOrdersTab /> : null}
          {activeTab === 'wishlist' ? <AccountWishlistTab /> : null}
          {activeTab === 'security' ? <AccountSecurityTab /> : null}
          {activeTab === 'team' && canManageTeam ? <AccountTeamTab /> : null}

          {activeTab === 'profile' ? (
            <div className="space-y-10">
              {/* Seksi 1 — Informasi Profil */}
              <section>
                <div className="border-b border-line pb-4">
                  <h2 className="font-display text-lg font-semibold text-ink">
                    {t('account.profileSectionTitle')}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    {t('account.profileSectionSubtitle')}
                  </p>
                </div>

                {!isStaffRole(user?.role) && !user?.whatsapp ? (
                  <div className="mt-4 rounded-[2px] border border-line-strong bg-parchment/80 px-4 py-3 text-xs leading-relaxed text-ink">
                    <p className="font-semibold">
                      {pick(
                        'Lengkapi Nomor Telepon / WhatsApp Aktif Anda',
                        'Complete Your Active Phone / WhatsApp Number'
                      )}
                    </p>
                    <p className="mt-0.5 text-muted">
                      {pick(
                        'Akun Google Anda belum memiliki nomor telepon. Tambahkan nomor WhatsApp aktif di bawah ini agar proses checkout, pengiriman kurir, dan verifikasi Live Tracker lebih cepat.',
                        'Your Google account does not have a phone number yet. Add an active WhatsApp number below for smoother checkout, courier delivery, and Live Tracker verification.'
                      )}
                    </p>
                  </div>
                ) : null}

                {profileFeedback ? (
                  <div className="mt-4">
                    <AdminFeedbackBanner
                      variant={profileFeedback.variant}
                      message={profileFeedback.message}
                      details={profileFeedback.details}
                      onDismiss={() => setProfileFeedback(null)}
                    />
                  </div>
                ) : null}

                <form
                  onSubmit={(event) => void handleProfileSubmit(event)}
                  className="mt-5 space-y-5"
                  noValidate
                >
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label htmlFor="acc-email" className="block text-xs font-semibold text-ink">
                        {t('account.emailLabel')}
                      </label>
                      <div className="relative mt-1.5">
                        <input
                          id="acc-email"
                          type="email"
                          value={user?.email ?? ''}
                          disabled
                          className="input-sharp bg-stone/60 pr-10 text-ink-muted"
                        />
                        <Lock
                          size={15}
                          strokeWidth={1.5}
                          aria-hidden="true"
                          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted"
                        />
                      </div>
                      <p className="mt-1 text-[11px] text-muted">
                        {t('account.emailReadonlyHint')}
                      </p>
                    </div>

                    <div>
                      <label
                        htmlFor="acc-fullname"
                        className="block text-xs font-semibold text-ink"
                      >
                        {t('account.fullName')}
                      </label>
                      <input
                        id="acc-fullname"
                        type="text"
                        value={fullName}
                        onChange={(event) => setFullName(event.target.value)}
                        className="input-sharp mt-1.5"
                        disabled={savingProfile}
                      />
                    </div>

                    <div>
                      <PhoneInput
                        id="acc-whatsapp"
                        label={t('account.whatsapp')}
                        optionalLabel={
                          isStaffRole(user?.role) || user?.googleLinked
                            ? t('account.optional')
                            : undefined
                        }
                        value={whatsapp}
                        onChange={setWhatsapp}
                        disabled={savingProfile}
                      />
                    </div>
                  </div>

                  <div className="flex justify-end border-t border-line pt-4">
                    <Button
                      type="submit"
                      variant="primary"
                      loading={savingProfile}
                      disabled={!isProfileDirty || savingProfile}
                      className="w-full sm:w-auto"
                    >
                      {savingProfile ? t('account.saving') : t('account.saveProfile')}
                    </Button>
                  </div>
                </form>
              </section>

              {/* Seksi 2 — Buku Alamat */}
              <section className="border-t border-line pt-8">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h2 className="font-display text-lg font-semibold text-ink">
                        {t('account.addressBookTitle')}
                      </h2>
                      <span className="rounded-[2px] border border-line bg-surface px-2 py-0.5 font-sans text-[11px] font-semibold text-ink tabular-nums">
                        {addresses.length}/{MAX_SAVED_ADDRESSES}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-muted">
                      {t('account.addressBookSubtitle', { max: MAX_SAVED_ADDRESSES })}
                    </p>
                  </div>

                  <IconTooltip
                    label={t('account.addressLimitTooltip', { max: MAX_SAVED_ADDRESSES })}
                    hideTooltip={!isAddressLimitReached}
                    showTooltipWhenDisabled
                    disabled={isAddressLimitReached}
                    compact
                    tooltipPosition="top"
                    tooltipAlign="right"
                    onClick={openCreateAddressDrawer}
                    className="inline-flex h-10 items-center gap-1.5 rounded-[2px] border border-ink bg-ink px-4 font-display text-xs font-medium uppercase tracking-[0.08em] text-white transition-colors hover:border-crimson hover:bg-crimson"
                  >
                    <Plus size={15} strokeWidth={1.75} aria-hidden="true" />
                    <span>{t('account.addAddress')}</span>
                  </IconTooltip>
                </div>

                {addressFeedback ? (
                  <div className="mt-4">
                    <AdminFeedbackBanner
                      variant={addressFeedback.variant}
                      message={addressFeedback.message}
                      details={addressFeedback.details}
                      onDismiss={() => setAddressFeedback(null)}
                    />
                  </div>
                ) : null}

                <div className="mt-5">
                  {addressesQuery.isLoading ? (
                    <div className="grid gap-4 md:grid-cols-2">
                      <CardSkeleton />
                      <CardSkeleton />
                    </div>
                  ) : addressesQuery.error ? (
                    <AdminFeedbackBanner
                      variant="error"
                      message={
                        extractApiError(
                          addressesQuery.error,
                          pick(
                            'Gagal memuat daftar alamat tersimpan.',
                            'Failed to load saved addresses.'
                          )
                        ).message
                      }
                    />
                  ) : addresses.length === 0 ? (
                    <EmptyState
                      eyebrow={null}
                      title={t('account.noAddressesTitle')}
                      description={t('account.noAddressesBody')}
                      action={
                        <button
                          type="button"
                          onClick={openCreateAddressDrawer}
                          className="btn-primary inline-flex items-center gap-2 rounded-sm"
                        >
                          <Plus size={15} strokeWidth={1.75} aria-hidden="true" />
                          <span>{t('account.addFirstAddress')}</span>
                        </button>
                      }
                    />
                  ) : (
                    <div className="grid gap-4 md:grid-cols-2">
                      {addresses.map((addr) => {
                        const isBusy = busyAddressUuid === addr.addressUuid;
                        return (
                          <article
                            key={addr.addressUuid}
                            className={`flex min-w-0 flex-col justify-between rounded-sm border p-4 transition-colors ${
                              addr.isDefault
                                ? 'border-ink bg-surface'
                                : 'border-line bg-parchment/70'
                            }`}
                          >
                            <div className="min-w-0 space-y-2 break-words">
                              <div className="flex items-start justify-between gap-2">
                                <h3 className="font-display text-base font-semibold text-ink">
                                  {addr.label}
                                </h3>
                                {addr.isDefault ? (
                                  <span className="shrink-0 rounded-sm border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-sans text-[10px] font-semibold uppercase tracking-[0.06em] text-status-ok">
                                    {t('account.defaultBadge')}
                                  </span>
                                ) : null}
                              </div>

                              <p className="text-sm font-medium text-ink">
                                {addr.recipientName} <span className="text-muted">·</span>{' '}
                                <span className="tabular-price text-xs text-muted">
                                  {formatWhatsApp(addr.recipientWhatsapp)}
                                </span>
                              </p>

                              <p className="text-xs leading-relaxed text-neutral-600">
                                {addr.fullAddress}
                              </p>

                              <p className="text-xs text-muted">
                                {addr.districtName}, {addr.cityName}, {addr.provinceName} ·{' '}
                                <span className="tabular-price text-ink">{addr.postalCode}</span>
                              </p>
                            </div>

                            <div className="mt-4 flex items-center justify-end gap-1.5 border-t border-line pt-3">
                              {!addr.isDefault ? (
                                <IconTooltip
                                  label={t('account.actionSetDefault')}
                                  compact
                                  tooltipPosition="top"
                                  disabled={isBusy}
                                  onClick={() => void handleSetDefaultAddress(addr)}
                                  className="h-8 w-8 rounded-sm border border-line bg-white text-ink hover:border-ink"
                                >
                                  <Star size={14} strokeWidth={1.5} aria-hidden="true" />
                                </IconTooltip>
                              ) : null}

                              <IconTooltip
                                label={t('account.actionEdit')}
                                compact
                                tooltipPosition="top"
                                disabled={isBusy}
                                onClick={() => openEditAddressDrawer(addr)}
                                className="h-8 w-8 rounded-sm border border-line bg-white text-ink hover:border-ink"
                              >
                                <Pencil size={14} strokeWidth={1.5} aria-hidden="true" />
                              </IconTooltip>

                              <IconTooltip
                                label={t('account.actionDelete')}
                                compact
                                tooltipPosition="top"
                                tooltipAlign="right"
                                disabled={isBusy}
                                onClick={() => setDeleteTarget(addr)}
                                className="h-8 w-8 rounded-sm border border-line bg-surface text-crimson hover:border-crimson hover:bg-crimson-soft"
                              >
                                <Trash2 size={14} strokeWidth={1.5} aria-hidden="true" />
                              </IconTooltip>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>
            </div>
          ) : null}
        </motion.div>
      </div>

      {/* Slide-Over Drawer Tambah / Edit Alamat */}
      <AccountAddressDrawer
        open={drawerOpen}
        editingAddress={editingAddress}
        saving={savingAddress}
        serverError={drawerError}
        onDismissServerError={() => setDrawerError(null)}
        onClose={() => {
          if (!savingAddress) {
            setDrawerOpen(false);
            setEditingAddress(null);
            setDrawerError(null);
          }
        }}
        onSubmit={handleSaveAddress}
      />

      {/* Modal Konfirmasi Hapus Alamat */}
      <Modal
        open={deleteTarget !== null}
        onClose={() => {
          if (!busyAddressUuid) setDeleteTarget(null);
        }}
        size="sm"
        title={t('account.deleteModalTitle')}
        description={
          deleteTarget
            ? t('account.deleteModalDescription', { label: deleteTarget.label })
            : undefined
        }
        footer={
          <>
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              disabled={Boolean(busyAddressUuid)}
              className="btn-secondary rounded-sm px-4 py-2 text-xs"
            >
              {t('account.cancel')}
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmDeleteAddress()}
              disabled={Boolean(busyAddressUuid)}
              className="btn-crimson px-4 py-2 text-xs"
            >
              {busyAddressUuid ? t('account.deleting') : t('account.deleteConfirm')}
            </button>
          </>
        }
      >
        {deleteTarget ? (
          <div className="rounded-sm border border-line bg-parchment p-3 text-xs leading-relaxed text-neutral-700">
            <p className="font-semibold text-ink">{deleteTarget.recipientName}</p>
            <p className="mt-0.5">{deleteTarget.fullAddress}</p>
            <p className="mt-0.5 text-muted">
              {deleteTarget.districtName}, {deleteTarget.cityName}, {deleteTarget.provinceName}{' '}
              {deleteTarget.postalCode}
            </p>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
