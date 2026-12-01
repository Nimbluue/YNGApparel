import { USER_ROLE } from '@yng/shared';
import { Eye, EyeOff } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { deactivateAccount } from '../../services/accountService';
import { changePassword } from '../../services/authService';
import { extractApiError } from '../../utils/apiError';
import { AdminFeedbackBanner } from '../admin/AdminFeedbackBanner';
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
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          disabled={disabled}
          aria-label={visible ? hideLabel : showLabel}
          className="absolute right-1.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-sm text-muted transition-colors hover:bg-surface hover:text-ink disabled:opacity-40"
        >
          {visible ? (
            <EyeOff size={16} strokeWidth={1.5} aria-hidden="true" />
          ) : (
            <Eye size={16} strokeWidth={1.5} aria-hidden="true" />
          )}
        </button>
      </div>
    </div>
  );
}

/**
 * Tab Keamanan di halaman `/akun` — terfokus pada pembaruan kata sandi dan penonaktifan akun.
 */
export function AccountSecurityTab() {
  const { user, setUser } = useAuth();
  const { t, pick } = useLanguage();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<SectionFeedback | null>(null);

  const [showDeactivateConfirm, setShowDeactivateConfirm] = useState(false);
  const [deactivateAgreed, setDeactivateAgreed] = useState(false);
  const [deactivatePassword, setDeactivatePassword] = useState('');
  const [deactivating, setDeactivating] = useState(false);
  const [deactivateFeedback, setDeactivateFeedback] = useState<SectionFeedback | null>(null);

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

    setDeactivating(true);
    try {
      await deactivateAccount({ currentPassword: deactivatePassword });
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
    <div className="space-y-6">
      <section className="rounded-sm border border-line bg-white p-5 sm:p-6">
        <div className="border-b border-line pb-4">
          <h2 className="font-display text-lg font-semibold text-ink">
            {t('account.securityTitle')}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-muted">{t('account.securitySubtitle')}</p>
        </div>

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
            <button
              type="submit"
              className="btn-primary w-full rounded-sm sm:w-auto"
              disabled={savingPassword}
            >
              {savingPassword ? t('account.updating') : t('account.updatePassword')}
            </button>
          </div>
        </form>
      </section>

      <section className="rounded-sm border border-red-200 bg-white p-5 sm:p-6">
        <div className="border-b border-line pb-4">
          <h2 className="font-display text-lg font-semibold text-status-err">
            {t('account.deactivateTitle')}
          </h2>
        </div>

        {user?.role === USER_ROLE.ADMIN ? (
          <p className="mt-4 text-sm leading-relaxed text-neutral-600">
            {t('account.deactivateAdminNotice')}
          </p>
        ) : (
          <div className="mt-4 space-y-4">
            <p className="text-sm leading-relaxed text-neutral-600">
              {t('account.deactivateBody')}
            </p>

            {deactivateFeedback ? (
              <AdminFeedbackBanner
                variant={deactivateFeedback.variant}
                message={deactivateFeedback.message}
                details={deactivateFeedback.details}
                onDismiss={() => setDeactivateFeedback(null)}
              />
            ) : null}

            {!showDeactivateConfirm ? (
              <button
                type="button"
                onClick={() => {
                  setDeactivateFeedback(null);
                  setShowDeactivateConfirm(true);
                }}
                className="inline-flex min-h-touch w-full items-center justify-center rounded-sm border border-status-err px-5 py-2.5 font-display text-xs font-semibold text-status-err transition-colors hover:bg-status-err hover:text-white sm:w-auto"
              >
                {t('account.deactivateButton')}
              </button>
            ) : (
              <form
                onSubmit={(event) => void handleDeactivateSubmit(event)}
                className="space-y-4 rounded-sm border border-red-200 bg-red-50/40 p-4"
                noValidate
              >
                <label className="flex min-h-touch cursor-pointer items-start gap-2.5 text-sm text-ink">
                  <input
                    type="checkbox"
                    checked={deactivateAgreed}
                    onChange={(event) => setDeactivateAgreed(event.target.checked)}
                    className="mt-1 h-4 w-4 shrink-0 accent-ink"
                    disabled={deactivating}
                  />
                  <span>{t('account.deactivateAgree')}</span>
                </label>

                <div className="max-w-sm">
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
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="submit"
                    disabled={deactivating}
                    className="inline-flex min-h-touch w-full items-center justify-center rounded-sm border border-status-err bg-status-err px-5 py-2.5 font-display text-xs font-semibold text-white disabled:opacity-40 sm:w-auto"
                  >
                    {deactivating ? t('account.processing') : t('account.deactivateConfirmButton')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowDeactivateConfirm(false);
                      setDeactivateAgreed(false);
                      setDeactivatePassword('');
                      setDeactivateFeedback(null);
                    }}
                    disabled={deactivating}
                    className="btn-secondary w-full rounded-sm sm:w-auto"
                  >
                    {t('account.cancel')}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
