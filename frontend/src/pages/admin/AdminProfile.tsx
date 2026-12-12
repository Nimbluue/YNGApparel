import { isSuperadminRole } from '@yng/shared';
import { Lock } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AccountSecurityTab } from '../../components/account/AccountSecurityTab';
import { AdminFeedbackBanner } from '../../components/admin/AdminFeedbackBanner';
import { Button } from '../../components/ui/Button';
import { PhoneInput } from '../../components/ui/PhoneInput';
import { useToast } from '../../components/ui/toastContext';
import { useAuth } from '../../context/AuthContext';
import { updateProfile } from '../../services/accountService';
import { extractApiError } from '../../utils/apiError';

interface ProfileFeedback {
  variant: 'error' | 'success';
  message: string;
  details?: string[];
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
  return (emailPrefix.slice(0, 2) || 'AD').toUpperCase();
}

/**
 * Halaman Profil & Keamanan native di dalam ruang kerja Admin (`/admin/profil`).
 */
export default function AdminProfile() {
  const { user, setUser } = useAuth();
  const { toast } = useToast();

  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [whatsapp, setWhatsapp] = useState(user?.whatsapp ?? '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<ProfileFeedback | null>(null);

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

  const isSuperadmin = isSuperadminRole(user?.role);
  const roleLabel = isSuperadmin ? 'Superadmin' : 'Staf Admin';
  const initials = getInitials(user?.fullName, user?.email);

  async function handleProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !isProfileDirty) return;
    setProfileFeedback(null);

    const trimmedName = fullName.trim();
    const trimmedWa = whatsapp.trim();

    if (trimmedName.length < 2) {
      setProfileFeedback({
        variant: 'error',
        message: 'Nama lengkap minimal 2 karakter.',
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
      const successMsg = 'Profil akun berhasil disimpan.';
      toast(successMsg, 'ok');
      setProfileFeedback({ variant: 'success', message: successMsg });
    } catch (err: unknown) {
      const parsed = extractApiError(err, 'Gagal memperbarui profil.');
      setProfileFeedback({ variant: 'error', message: parsed.message, details: parsed.details });
    } finally {
      setSavingProfile(false);
    }
  }

  return (
    <div className="space-y-10">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
        <div className="flex min-w-0 items-center gap-3.5">
          <div
            aria-hidden="true"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-ink font-display text-sm font-semibold tracking-wider text-bone"
          >
            {initials}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate font-display text-2xl font-semibold text-ink">
                {user?.fullName || roleLabel}
              </h1>
              <span
                className={`shrink-0 rounded-[2px] border px-2 py-0.5 font-sans text-[10px] font-semibold uppercase tracking-[0.06em] ${
                  isSuperadmin
                    ? 'border-ink bg-ink text-bone'
                    : 'border-line bg-parchment text-ink-muted'
                }`}
              >
                {roleLabel}
              </span>
            </div>
            <p className="mt-0.5 truncate text-xs text-ink-muted">{user?.email ?? '-'}</p>
          </div>
        </div>
      </header>

      {/* Seksi 1 — Informasi Profil */}
      <section>
        <div className="border-b border-line pb-4">
          <h2 className="font-display text-lg font-semibold text-ink">Informasi Profil</h2>
          <p className="mt-1 text-xs leading-relaxed text-ink-muted">
            Perbarui nama tampilan dan nomor telepon aktif akun ruang produksi Anda.
          </p>
        </div>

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
          className="mt-5 max-w-2xl space-y-5"
          noValidate
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="admin-profile-email" className="block text-xs font-semibold text-ink">
                Alamat Email
              </label>
              <div className="relative mt-1.5">
                <input
                  id="admin-profile-email"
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
              <p className="mt-1 text-[11px] text-ink-muted">
                Email akun bersifat tetap sebagai identitas autentikasi dan audit log.
              </p>
            </div>

            <div>
              <label
                htmlFor="admin-profile-fullname"
                className="block text-xs font-semibold text-ink"
              >
                Nama Lengkap
              </label>
              <input
                id="admin-profile-fullname"
                type="text"
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                className="input-sharp mt-1.5"
                disabled={savingProfile}
              />
            </div>

            <div>
              <PhoneInput
                id="admin-profile-phone"
                label="Nomor Telepon"
                optionalLabel="Opsional"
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
              {savingProfile ? 'Menyimpan...' : 'Simpan Profil'}
            </Button>
          </div>
        </form>
      </section>

      {/* Seksi 2 — Keamanan, Kata Sandi & Tautan Google */}
      <section className="border-t border-line pt-8">
        <AccountSecurityTab forceIndonesian hideDeactivateSection />
      </section>
    </div>
  );
}
