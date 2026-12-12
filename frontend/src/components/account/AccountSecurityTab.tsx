import { isStaffRole } from '@yng/shared';
import { CheckCircle2, Eye, EyeOff, KeyRound, ShieldAlert } from 'lucide-react';
import { useCallback, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { translateLocale, type TranslationKey } from '../../context/publicDictionary';
import { deactivateMyAccount } from '../../services/accountService';
import { changePassword, requestPasswordReset } from '../../services/authService';
import { extractApiError } from '../../utils/apiError';
import { AdminFeedbackBanner } from '../admin/AdminFeedbackBanner';
import { TurnstileWidget } from '../auth/TurnstileWidget';
import { Button } from '../ui/Button';
import { IconTooltip } from '../ui/IconTooltip';
import { Modal } from '../ui/Modal';
import { useToast } from '../ui/toastContext';

const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_BYTES = 72;
const textEncoder = new TextEncoder();

interface SectionFeedback {
  variant: 'error' | 'success';
  message: string;
  details?: string[];
}

interface PasswordInputWithToggleProps {
  id: string;
  label: string;
  autoComplete: string;
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  disabled?: boolean;
  showLabel: string;
  hideLabel: string;
}

function PasswordInputWithToggle({
  id,
  label,
  autoComplete,
  value,
  onChange,
  placeholder,
  disabled = false,
  showLabel,
  hideLabel,
}: PasswordInputWithToggleProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div>
      <label htmlFor={id} className="block text-xs font-semibold text-ink">
        {label}
      </label>
      <div className="relative mt-1.5">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          className="input-sharp pr-10"
          disabled={disabled}
        />
        <div className="absolute right-1.5 top-1/2 -translate-y-1/2">
          <IconTooltip
            label={visible ? hideLabel : showLabel}
            compact
            tooltipAlign="right"
            disabled={disabled}
            onClick={() => setVisible((prev) => !prev)}
            className="h-8 w-8 text-muted hover:bg-parchment hover:text-ink"
          >
            {visible ? (
              <EyeOff size={16} strokeWidth={1.5} aria-hidden="true" />
            ) : (
              <Eye size={16} strokeWidth={1.5} aria-hidden="true" />
            )}
          </IconTooltip>
        </div>
      </div>
    </div>
  );
}

export interface AccountSecurityTabProps {
  forceIndonesian?: boolean;
  hideDeactivateSection?: boolean;
}

/**
 * Tab Keamanan di halaman `/akun` atau panel keamanan native di `/admin/profil`.
 */
export function AccountSecurityTab({
  forceIndonesian = false,
  hideDeactivateSection = false,
}: AccountSecurityTabProps = {}) {
  const { user, setUser } = useAuth();
  const { t: ctxT, pick: ctxPick } = useLanguage();
  const t = useCallback(
    (key: TranslationKey, vars?: Record<string, string | number>) =>
      forceIndonesian ? translateLocale('id', key, vars) : ctxT(key, vars),
    [ctxT, forceIndonesian]
  );
  const pick = useCallback(
    <T,>(idVal: T, enVal: T): T => (forceIndonesian ? idVal : ctxPick(idVal, enVal)),
    [ctxPick, forceIndonesian]
  );
  const { toast } = useToast();
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<SectionFeedback | null>(null);

  const [sendingResetLink, setSendingResetLink] = useState(false);
  const [resetLinkFeedback, setResetLinkFeedback] = useState<SectionFeedback | null>(null);
  const [turnstileEnabled, setTurnstileEnabled] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);

  const [deactivateModalOpen, setDeactivateModalOpen] = useState(false);
  const [deactivateAgreed, setDeactivateAgreed] = useState(false);
  const [deactivatePassword, setDeactivatePassword] = useState('');
  const [deactivateConfirmationText, setDeactivateConfirmationText] = useState('');
  const [deactivating, setDeactivating] = useState(false);
  const [deactivateFeedback, setDeactivateFeedback] = useState<SectionFeedback | null>(null);

  const hasLocalPassword = user?.hasLocalPassword ?? true;
  const googleLinked = user?.googleLinked ?? false;

  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordFeedback(null);

    if (!currentPassword) {
      setPasswordFeedback({
        variant: 'error',
        message: pick('Kata sandi saat ini wajib diisi.', 'Current password is required.'),
      });
      return;
    }

    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      setPasswordFeedback({
        variant: 'error',
        message: pick(
          `Kata sandi baru minimal ${MIN_PASSWORD_LENGTH} karakter.`,
          `New password must be at least ${MIN_PASSWORD_LENGTH} characters.`
        ),
      });
      return;
    }

    if (
      textEncoder.encode(currentPassword).length > MAX_PASSWORD_BYTES ||
      textEncoder.encode(newPassword).length > MAX_PASSWORD_BYTES
    ) {
      setPasswordFeedback({
        variant: 'error',
        message: pick(
          `Kata sandi maksimal ${MAX_PASSWORD_BYTES} byte UTF-8.`,
          `Password cannot exceed ${MAX_PASSWORD_BYTES} UTF-8 bytes.`
        ),
      });
      return;
    }

    if (newPassword !== confirmNewPassword) {
      setPasswordFeedback({
        variant: 'error',
        message: pick(
          'Konfirmasi kata sandi baru tidak cocok.',
          'New password confirmation does not match.'
        ),
      });
      return;
    }

    setSavingPassword(true);
    try {
      const updatedUser = await changePassword({
        currentPassword,
        newPassword,
      });
      setUser(updatedUser);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      const successMessage = pick(
        'Kata sandi berhasil diperbarui. Sesi di perangkat lain telah dicabut.',
        'Password updated. Active sessions on other devices have been signed out.'
      );
      setPasswordFeedback({
        variant: 'success',
        message: successMessage,
      });
      toast(successMessage, 'ok');
    } catch (err: unknown) {
      const parsed = extractApiError(
        err,
        pick('Gagal memperbarui kata sandi.', 'Failed to update password.')
      );
      setPasswordFeedback({ variant: 'error', message: parsed.message, details: parsed.details });
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleSendCreatePasswordLink() {
    if (!user?.email || sendingResetLink) return;
    setResetLinkFeedback(null);

    if (turnstileEnabled && !turnstileToken) {
      setResetLinkFeedback({
        variant: 'error',
        message: pick(
          'Selesaikan verifikasi keamanan anti-bot terlebih dahulu.',
          'Please complete the anti-bot security check first.'
        ),
      });
      return;
    }

    setSendingResetLink(true);
    try {
      const result = await requestPasswordReset({
        email: user.email,
        ...(turnstileToken ? { turnstileToken } : {}),
      });
      setResetLinkFeedback({
        variant: 'success',
        message: result.message,
      });
      toast(
        pick(
          'Tautan pengaturan kata sandi telah dikirim ke email Anda.',
          'Password setup link sent to your email.'
        ),
        'ok'
      );
    } catch (err: unknown) {
      const parsed = extractApiError(
        err,
        pick('Gagal mengirim tautan pengaturan kata sandi.', 'Failed to send password setup link.')
      );
      setResetLinkFeedback({ variant: 'error', message: parsed.message, details: parsed.details });
    } finally {
      setSendingResetLink(false);
      setTurnstileResetKey((prev) => prev + 1);
    }
  }

  function closeDeactivateModal() {
    if (deactivating) return;
    setDeactivateModalOpen(false);
    setDeactivateAgreed(false);
    setDeactivatePassword('');
    setDeactivateConfirmationText('');
    setDeactivateFeedback(null);
  }

  async function handleDeactivateSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setDeactivateFeedback(null);

    if (!deactivateAgreed) {
      setDeactivateFeedback({
        variant: 'error',
        message: pick(
          'Centang konfirmasi persetujuan sebelum menonaktifkan akun.',
          'Check the confirmation box before deactivating your account.'
        ),
      });
      return;
    }

    if (hasLocalPassword) {
      if (!deactivatePassword) {
        setDeactivateFeedback({
          variant: 'error',
          message: pick(
            'Masukkan kata sandi saat ini untuk konfirmasi.',
            'Enter your current password to confirm.'
          ),
        });
        return;
      }

      if (textEncoder.encode(deactivatePassword).length > MAX_PASSWORD_BYTES) {
        setDeactivateFeedback({
          variant: 'error',
          message: pick(
            `Kata sandi maksimal ${MAX_PASSWORD_BYTES} byte UTF-8.`,
            `Password cannot exceed ${MAX_PASSWORD_BYTES} UTF-8 bytes.`
          ),
        });
        return;
      }
    } else {
      const normalizedConfirm = deactivateConfirmationText.trim().toUpperCase();
      if (normalizedConfirm !== 'NONAKTIFKAN' && normalizedConfirm !== 'DEACTIVATE') {
        setDeactivateFeedback({
          variant: 'error',
          message: pick(
            'Ketik "NONAKTIFKAN" untuk mengonfirmasi penonaktifan akun Google Anda.',
            'Type "DEACTIVATE" to confirm deactivating your Google account.'
          ),
        });
        return;
      }
    }

    setDeactivating(true);
    try {
      await deactivateMyAccount(
        hasLocalPassword
          ? { currentPassword: deactivatePassword }
          : { confirmationText: deactivateConfirmationText.trim() }
      );
      setDeactivateModalOpen(false);
      setUser(null);
      navigate('/login', {
        replace: true,
        state: {
          statusMessage: pick(
            'Akun Anda telah dinonaktifkan. Semua sesi telah berakhir.',
            'Your account has been deactivated. All sessions have ended.'
          ),
        },
      });
    } catch (err: unknown) {
      const parsed = extractApiError(
        err,
        pick('Gagal menonaktifkan akun.', 'Failed to deactivate account.')
      );
      setDeactivateFeedback({ variant: 'error', message: parsed.message, details: parsed.details });
    } finally {
      setDeactivating(false);
    }
  }

  return (
    <div className="space-y-10">
      {/* Status Metode Masuk & Tautan Google */}
      <section>
        <div className="border-b border-line pb-4">
          <h2 className="font-display text-lg font-semibold text-ink">
            {pick('Metode Masuk & Tautan Google', 'Sign-In Methods & Google Link')}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            {pick(
              'Pantau metode autentikasi yang terhubung ke akun YNG Apparel Anda.',
              'Review authentication methods connected to your YNG Apparel account.'
            )}
          </p>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="flex items-start justify-between gap-3 rounded-[2px] border border-line bg-parchment/50 p-4">
            <div className="min-w-0 space-y-1">
              <p className="font-display text-xs font-semibold uppercase tracking-[0.06em] text-ink">
                Google OAuth
              </p>
              <p className="text-xs leading-relaxed text-muted">
                {googleLinked
                  ? pick(
                      'Akun ini terhubung dengan akun Google Anda untuk masuk 1 klik.',
                      'This account is linked to your Google account for 1-click sign in.'
                    )
                  : pick(
                      'Belum tertaut. Masuk dengan Google memakai email yang sama untuk menautkan otomatis.',
                      'Not linked yet. Sign in with Google using the same email to link automatically.'
                    )}
              </p>
            </div>
            {googleLinked ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-[2px] border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-sans text-[10px] font-semibold uppercase tracking-[0.06em] text-status-ok">
                <CheckCircle2 size={12} strokeWidth={1.75} aria-hidden="true" />
                {pick('Terhubung dengan Google', 'Connected with Google')}
              </span>
            ) : (
              <span className="inline-flex shrink-0 items-center rounded-[2px] border border-line bg-white px-2 py-0.5 font-sans text-[10px] font-semibold uppercase tracking-[0.06em] text-muted">
                {pick('Belum Terhubung', 'Not Linked')}
              </span>
            )}
          </div>

          <div className="flex items-start justify-between gap-3 rounded-[2px] border border-line bg-parchment/50 p-4">
            <div className="min-w-0 space-y-1">
              <p className="font-display text-xs font-semibold uppercase tracking-[0.06em] text-ink">
                {pick('Kata Sandi Lokal', 'Local Password')}
              </p>
              <p className="text-xs leading-relaxed text-muted">
                {hasLocalPassword
                  ? pick(
                      'Kata sandi lokal aktif untuk masuk dengan email.',
                      'Local password is active for email sign in.'
                    )
                  : pick(
                      'Akun ini masuk melalui Google dan belum memiliki kata sandi lokal.',
                      'This account signs in via Google and has no local password yet.'
                    )}
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-[2px] border border-line bg-white px-2 py-0.5 font-sans text-[10px] font-semibold uppercase tracking-[0.06em] text-ink">
              <KeyRound size={12} strokeWidth={1.5} aria-hidden="true" />
              {hasLocalPassword ? pick('Aktif', 'Active') : pick('Google-Only', 'Google-Only')}
            </span>
          </div>
        </div>
      </section>

      <section className="border-t border-line pt-8">
        <div className="border-b border-line pb-4">
          <h2 className="font-display text-lg font-semibold text-ink">
            {hasLocalPassword
              ? t('account.securityTitle')
              : pick('Atur Kata Sandi Lokal (Opsional)', 'Create a Local Password (Optional)')}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            {hasLocalPassword
              ? t('account.securitySubtitle')
              : pick(
                  'Anda tetap bisa masuk dengan Google kapan saja. Jika ingin juga masuk memakai email dan kata sandi, kirim tautan pembuatan kata sandi ke email Anda.',
                  'You can always sign in with Google. If you also want to sign in with email and password, send a password setup link to your email.'
                )}
          </p>
        </div>

        {hasLocalPassword ? (
          <>
            {passwordFeedback ? (
              <div className="mt-4">
                <AdminFeedbackBanner
                  variant={passwordFeedback.variant}
                  message={passwordFeedback.message}
                  details={passwordFeedback.details}
                  onDismiss={() => setPasswordFeedback(null)}
                />
              </div>
            ) : null}

            <form
              onSubmit={(event) => void handlePasswordSubmit(event)}
              className="mt-5 max-w-xl space-y-4"
              noValidate
            >
              <PasswordInputWithToggle
                id="sec-pw-current"
                label={t('account.currentPassword')}
                autoComplete="current-password"
                value={currentPassword}
                onChange={setCurrentPassword}
                disabled={savingPassword}
                showLabel={t('account.showPassword')}
                hideLabel={t('account.hidePassword')}
              />

              <div className="grid gap-4 sm:grid-cols-2">
                <PasswordInputWithToggle
                  id="sec-pw-new"
                  label={t('account.newPassword')}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={setNewPassword}
                  placeholder={t('account.newPasswordPlaceholder')}
                  disabled={savingPassword}
                  showLabel={t('account.showPassword')}
                  hideLabel={t('account.hidePassword')}
                />

                <PasswordInputWithToggle
                  id="sec-pw-confirm"
                  label={t('account.confirmNewPassword')}
                  autoComplete="new-password"
                  value={confirmNewPassword}
                  onChange={setConfirmNewPassword}
                  disabled={savingPassword}
                  showLabel={t('account.showPassword')}
                  hideLabel={t('account.hidePassword')}
                />
              </div>

              <div className="pt-1">
                <Button
                  type="submit"
                  variant="primary"
                  loading={savingPassword}
                  className="w-full sm:w-auto"
                >
                  {savingPassword ? t('account.updating') : t('account.updatePassword')}
                </Button>
              </div>
            </form>
          </>
        ) : (
          <div className="mt-5 max-w-xl space-y-4">
            {resetLinkFeedback ? (
              <AdminFeedbackBanner
                variant={resetLinkFeedback.variant}
                message={resetLinkFeedback.message}
                details={resetLinkFeedback.details}
                onDismiss={() => setResetLinkFeedback(null)}
              />
            ) : null}

            <TurnstileWidget
              onTokenChange={setTurnstileToken}
              resetSignal={turnstileResetKey}
              onStatusChange={setTurnstileEnabled}
            />

            <Button
              type="button"
              variant="secondary"
              loading={sendingResetLink}
              onClick={() => void handleSendCreatePasswordLink()}
              className="w-full sm:w-auto"
            >
              {sendingResetLink
                ? pick('Mengirim Tautan...', 'Sending Link...')
                : pick(
                    'Kirim Tautan Buat Kata Sandi via Email',
                    'Send Create Password Link via Email'
                  )}
            </Button>
          </div>
        )}
      </section>

      {!hideDeactivateSection ? (
        <section className="border-t border-line pt-8">
          <div className="rounded-[2px] border border-crimson/35 bg-crimson-soft/30 p-5 sm:p-6">
            <div className="flex items-start gap-3 border-b border-crimson/20 pb-4">
              <ShieldAlert
                size={18}
                strokeWidth={1.6}
                aria-hidden="true"
                className="mt-0.5 shrink-0 text-crimson"
              />
              <div>
                <h2 className="font-display text-lg font-semibold text-crimson">
                  {t('account.deactivateTitle')}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-neutral-700">
                  {pick(
                    'Zona Berbahaya · Penonaktifan Akun Mandiri',
                    'Danger Zone · Self-Service Account Deactivation'
                  )}
                </p>
              </div>
            </div>

            {isStaffRole(user?.role) ? (
              <p className="mt-4 text-sm leading-relaxed text-neutral-700">
                {t('account.deactivateAdminNotice')}
              </p>
            ) : (
              <div className="mt-4 space-y-4">
                <p className="text-sm leading-relaxed text-neutral-700">
                  {t('account.deactivateBody')}
                </p>

                <button
                  type="button"
                  onClick={() => {
                    setDeactivateFeedback(null);
                    setDeactivateAgreed(false);
                    setDeactivatePassword('');
                    setDeactivateConfirmationText('');
                    setDeactivateModalOpen(true);
                  }}
                  className="inline-flex min-h-touch w-full items-center justify-center rounded-[2px] border border-crimson bg-white px-5 py-2.5 font-display text-xs font-semibold uppercase tracking-[0.08em] text-crimson transition-colors hover:bg-crimson hover:text-white sm:w-auto"
                >
                  {t('account.deactivateButton')}
                </button>
              </div>
            )}
          </div>
        </section>
      ) : null}

      <Modal
        open={deactivateModalOpen}
        onClose={closeDeactivateModal}
        title={t('account.deactivateTitle')}
        description={pick(
          'Tindakan ini segera mencabut seluruh sesi login Anda.',
          'This action immediately revokes all your active sign-in sessions.'
        )}
        size="md"
      >
        <form
          onSubmit={(event) => void handleDeactivateSubmit(event)}
          className="space-y-4"
          noValidate
        >
          <div className="rounded-[2px] border border-line bg-parchment/70 p-3.5 text-xs leading-relaxed text-neutral-700">
            <p>
              {pick(
                'Demi integritas pembukuan dan riwayat produksi, catatan pesanan yang sudah tercatat tetap disimpan secara aman dan tidak dihapus. Akun hanya dapat dinonaktifkan apabila tidak ada pesanan aktif atau proses refund yang masih berjalan.',
                'For accounting and production audit integrity, historical order records remain securely archived and are not deleted. Your account can only be deactivated once all active orders and pending refunds are completed.'
              )}
            </p>
          </div>

          {deactivateFeedback ? (
            <AdminFeedbackBanner
              variant={deactivateFeedback.variant}
              message={deactivateFeedback.message}
              details={deactivateFeedback.details}
              onDismiss={() => setDeactivateFeedback(null)}
            />
          ) : null}

          <label className="flex min-h-touch cursor-pointer items-start gap-2.5 text-sm text-ink">
            <input
              type="checkbox"
              checked={deactivateAgreed}
              onChange={(event) => setDeactivateAgreed(event.target.checked)}
              className="mt-1 h-4 w-4 shrink-0 accent-crimson"
              disabled={deactivating}
            />
            <span>{t('account.deactivateAgree')}</span>
          </label>

          {hasLocalPassword ? (
            <PasswordInputWithToggle
              id="sec-deactivate-password"
              label={t('account.deactivateConfirmPassword')}
              autoComplete="current-password"
              value={deactivatePassword}
              onChange={setDeactivatePassword}
              placeholder={t('account.deactivateConfirmPasswordPlaceholder')}
              disabled={deactivating}
              showLabel={t('account.showPassword')}
              hideLabel={t('account.hidePassword')}
            />
          ) : (
            <div>
              <label
                htmlFor="sec-deactivate-confirm-text"
                className="block text-xs font-semibold text-ink"
              >
                {pick('Ketik "NONAKTIFKAN" untuk konfirmasi', 'Type "DEACTIVATE" to confirm')}
              </label>
              <input
                id="sec-deactivate-confirm-text"
                type="text"
                value={deactivateConfirmationText}
                onChange={(event) => setDeactivateConfirmationText(event.target.value)}
                placeholder={pick('NONAKTIFKAN', 'DEACTIVATE')}
                className="input-sharp mt-1.5 uppercase"
                disabled={deactivating}
              />
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={closeDeactivateModal}
              disabled={deactivating}
              className="w-full sm:w-auto"
            >
              {t('account.cancel')}
            </Button>
            <Button
              type="submit"
              variant="danger"
              size="sm"
              loading={deactivating}
              className="w-full sm:w-auto"
            >
              {deactivating ? t('account.processing') : t('account.deactivateConfirmButton')}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
