import { Check, Eye, EyeOff, X } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AuthEditorialShell } from '../../components/auth/AuthEditorialShell';
import { EditorialButton } from '../../components/ui/EditorialButton';
import { IconTooltip } from '../../components/ui/IconTooltip';
import { useToast } from '../../components/ui/toastContext';
import { useLanguage } from '../../context/LanguageContext';
import { ApiClientError } from '../../services/api';
import { resetPassword } from '../../services/authService';

const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_BYTES = 72;
const textEncoder = new TextEncoder();

export default function ResetPassword() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { pick, t } = useLanguage();
  const { toast } = useToast();

  const token = (searchParams.get('token') ?? '').trim();
  const isInvite = searchParams.get('invite') === '1';
  const hasValidTokenParam = token.length >= 16;

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const checks = useMemo(() => {
    const byteLength = textEncoder.encode(newPassword).length;
    return {
      minLength: newPassword.length >= MIN_PASSWORD_LENGTH,
      maxBytes: byteLength > 0 && byteLength <= MAX_PASSWORD_BYTES,
      matches: confirmPassword.length > 0 && newPassword === confirmPassword,
    };
  }, [newPassword, confirmPassword]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!hasValidTokenParam) {
      setErrorMessage(
        pick(
          'Tautan pemulihan kata sandi tidak valid atau hilang.',
          'Password reset link is invalid or missing.'
        )
      );
      return;
    }

    if (!checks.minLength) {
      setErrorMessage(
        pick(
          `Kata sandi baru minimal ${MIN_PASSWORD_LENGTH} karakter.`,
          `New password must be at least ${MIN_PASSWORD_LENGTH} characters.`
        )
      );
      return;
    }

    if (textEncoder.encode(newPassword).length > MAX_PASSWORD_BYTES) {
      setErrorMessage(
        pick(
          `Kata sandi baru maksimal ${MAX_PASSWORD_BYTES} byte UTF-8.`,
          `New password cannot exceed ${MAX_PASSWORD_BYTES} UTF-8 bytes.`
        )
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage(
        pick('Konfirmasi kata sandi tidak cocok.', 'Password confirmation does not match.')
      );
      return;
    }

    setSubmitting(true);
    try {
      const response = await resetPassword({ token, newPassword });
      toast(
        isInvite
          ? pick(
              'Akun tim berhasil diaktifkan. Silakan masuk ke Ruang Produksi.',
              'Team account activated successfully. Please sign in to Production Studio.'
            )
          : response.message ||
              pick(
                'Kata sandi berhasil diperbarui. Silakan masuk.',
                'Password updated successfully. Please sign in.'
              ),
        'ok'
      );
      navigate('/login', {
        replace: true,
        state: {
          statusMessage: isInvite
            ? pick(
                'Akun staf tim YNG Apparel Anda telah aktif. Silakan masuk dengan email kerja dan kata sandi baru Anda.',
                'Your YNG Apparel staff account is now active. Sign in with your work email and new password.'
              )
            : pick(
                'Kata sandi Anda telah diperbarui. Silakan masuk dengan kata sandi baru.',
                'Your password has been updated. Please sign in with your new password.'
              ),
        },
      });
    } catch (err: unknown) {
      if (err instanceof ApiClientError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage(
          pick(
            'Gagal mengatur ulang kata sandi. Silakan minta tautan baru.',
            'Failed to reset password. Please request a new link.'
          )
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthEditorialShell
      mode="recovery"
      heading={
        isInvite
          ? pick(
              'Aktivasi Akun Tim YNG Apparel — Atur Kata Sandi Anda',
              'Activate YNG Apparel Team Account — Set Your Password'
            )
          : pick('Atur Ulang Kata Sandi', 'Reset Password')
      }
      subheading={
        isInvite
          ? pick(
              'Buat kata sandi pribadi untuk mengaktifkan akun Staf Admin Anda di Ruang Produksi YNG Apparel.',
              'Create a personal password to activate your Admin Staff account in YNG Apparel Studio.'
            )
          : pick(
              'Buat kata sandi baru yang kuat untuk mengamankan kembali akun YNG Apparel Anda.',
              'Create a strong new password to secure your YNG Apparel account.'
            )
      }
      footer={
        <p>
          <Link
            to="/login"
            className="font-semibold text-ink underline decoration-line-strong underline-offset-4 transition-colors hover:text-crimson hover:decoration-crimson"
          >
            {pick('Kembali ke halaman masuk', 'Back to sign in')}
          </Link>
        </p>
      }
    >
      {!hasValidTokenParam ? (
        <div className="space-y-5">
          <div
            role="alert"
            className="rounded-sm border border-[#DC2626]/25 bg-[#FEE2E2] px-4 py-3.5 text-sm text-[#B91C1C]"
          >
            <p className="font-semibold">
              {isInvite
                ? pick('Tautan aktivasi tim tidak valid', 'Invalid team activation link')
                : pick('Tautan pemulihan tidak valid', 'Invalid reset link')}
            </p>
            <p className="mt-1 text-xs leading-relaxed">
              {isInvite
                ? pick(
                    'Token aktivasi akun tim tidak ditemukan atau kedaluwarsa. Minta Superadmin mengirim ulang undangan dari menu Manajemen Tim.',
                    'The team activation token is missing or expired. Ask the Superadmin to resend the invitation from Team Management.'
                  )
                : pick(
                    'Token pengaturan ulang kata sandi tidak ditemukan atau tidak lengkap. Silakan minta tautan baru.',
                    'The password reset token is missing or incomplete. Please request a new link.'
                  )}
            </p>
          </div>
          <Link to={isInvite ? '/login' : '/lupa-sandi'} className="block">
            <EditorialButton type="button" variant="primary" fullWidth>
              {isInvite
                ? pick('Ke Halaman Masuk', 'Go to Sign In')
                : pick('Minta Tautan Baru', 'Request New Link')}
            </EditorialButton>
          </Link>
        </div>
      ) : (
        <>
          {errorMessage ? (
            <div
              role="alert"
              className="mb-5 rounded-sm border border-[#DC2626]/25 bg-[#FEE2E2] px-4 py-3 text-sm font-medium text-[#B91C1C]"
            >
              {errorMessage}
            </div>
          ) : null}

          <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4" noValidate>
            <div>
              <label htmlFor="reset-new-password" className="block text-sm font-medium text-ink">
                {pick('Kata Sandi Baru', 'New Password')}
              </label>
              <div className="relative mt-1.5">
                <input
                  id="reset-new-password"
                  name="newPassword"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  placeholder={pick('Minimal 8 karakter', 'Minimum 8 characters')}
                  className="input-sharp pr-12"
                  disabled={submitting}
                />
                <div className="absolute right-1.5 top-1/2 -translate-y-1/2">
                  <IconTooltip
                    label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                    compact
                    tooltipAlign="right"
                    ariaPressed={showPassword}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="h-9 w-9 text-neutral-500 hover:bg-parchment hover:text-ink"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                    )}
                  </IconTooltip>
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="reset-confirm-password"
                className="block text-sm font-medium text-ink"
              >
                {pick('Konfirmasi Kata Sandi', 'Confirm New Password')}
              </label>
              <div className="relative mt-1.5">
                <input
                  id="reset-confirm-password"
                  name="confirmPassword"
                  type={showConfirmPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder={pick('Ulangi kata sandi baru', 'Repeat new password')}
                  className="input-sharp pr-12"
                  disabled={submitting}
                />
                <div className="absolute right-1.5 top-1/2 -translate-y-1/2">
                  <IconTooltip
                    label={showConfirmPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                    compact
                    tooltipAlign="right"
                    ariaPressed={showConfirmPassword}
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    className="h-9 w-9 text-neutral-500 hover:bg-parchment hover:text-ink"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                    )}
                  </IconTooltip>
                </div>
              </div>
            </div>

            <ul className="space-y-1.5 rounded-sm border border-line bg-parchment px-3.5 py-3 text-xs">
              <li className="flex items-center gap-2">
                {checks.minLength ? (
                  <Check
                    className="h-3.5 w-3.5 text-[#059669]"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                ) : (
                  <X className="h-3.5 w-3.5 text-muted" strokeWidth={2} aria-hidden="true" />
                )}
                <span className={checks.minLength ? 'text-ink' : 'text-muted'}>
                  {pick('Minimal 8 karakter', 'At least 8 characters')}
                </span>
              </li>
              <li className="flex items-center gap-2">
                {checks.maxBytes ? (
                  <Check
                    className="h-3.5 w-3.5 text-[#059669]"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                ) : (
                  <X className="h-3.5 w-3.5 text-muted" strokeWidth={2} aria-hidden="true" />
                )}
                <span className={checks.maxBytes ? 'text-ink' : 'text-muted'}>
                  {pick('Maksimal 72 byte UTF-8', 'Maximum 72 UTF-8 bytes')}
                </span>
              </li>
              <li className="flex items-center gap-2">
                {checks.matches ? (
                  <Check
                    className="h-3.5 w-3.5 text-[#059669]"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                ) : (
                  <X className="h-3.5 w-3.5 text-muted" strokeWidth={2} aria-hidden="true" />
                )}
                <span className={checks.matches ? 'text-ink' : 'text-muted'}>
                  {pick('Konfirmasi kata sandi cocok', 'Password confirmation matches')}
                </span>
              </li>
            </ul>

            <EditorialButton type="submit" variant="primary" fullWidth loading={submitting}>
              {submitting
                ? pick('Menyimpan Sandi...', 'Saving Password...')
                : pick('Simpan Kata Sandi Baru', 'Save New Password')}
            </EditorialButton>
          </form>
        </>
      )}
    </AuthEditorialShell>
  );
}
