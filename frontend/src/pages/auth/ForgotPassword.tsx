import { isStaffRole } from '@yng/shared';
import { CheckCircle2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { AuthEditorialShell } from '../../components/auth/AuthEditorialShell';
import { TurnstileWidget } from '../../components/auth/TurnstileWidget';
import { EditorialButton } from '../../components/ui/EditorialButton';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { ApiClientError } from '../../services/api';
import { requestPasswordReset } from '../../services/authService';
import type { AuthRedirectState } from './Login';

export default function ForgotPassword() {
  const { user, isGuest, checked } = useAuth();
  const { pick } = useLanguage();
  const location = useLocation();

  const routeState = (location.state as AuthRedirectState | null) ?? null;
  const preservedState = routeState?.from ? { from: routeState.from } : undefined;

  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);
  const [turnstileEnabled, setTurnstileEnabled] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);

  if (checked && !isGuest && user) {
    return <Navigate to={isStaffRole(user.role) ? '/admin' : '/'} replace />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMessage(
        pick('Masukkan alamat email yang valid.', 'Please enter a valid email address.')
      );
      return;
    }

    if (turnstileEnabled && !turnstileToken) {
      setErrorMessage(
        pick(
          'Selesaikan verifikasi keamanan anti-bot terlebih dahulu.',
          'Please complete the anti-bot security check first.'
        )
      );
      return;
    }

    setSubmitting(true);
    try {
      const result = await requestPasswordReset({
        email: trimmedEmail,
        ...(turnstileToken ? { turnstileToken } : {}),
      });
      setSubmittedMessage(
        result.message ||
          pick(
            'Jika email tersebut terdaftar di YNG Apparel, tautan pemulihan kata sandi telah dikirim ke kotak masuk Anda.',
            'If that email is registered at YNG Apparel, a password reset link has been sent to your inbox.'
          )
      );
    } catch (err: unknown) {
      setTurnstileResetKey((prev) => prev + 1);
      if (err instanceof ApiClientError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage(
          pick(
            'Gagal memproses permintaan pemulihan sandi.',
            'Failed to process password reset request.'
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
      heading={pick('Lupa Kata Sandi', 'Forgot Password')}
      subheading={pick(
        'Masukkan email akun Anda untuk menerima tautan pemulihan kata sandi sekali pakai.',
        'Enter your account email to receive a one-time password reset link.'
      )}
      redirectState={preservedState}
      footer={
        <p>
          {pick('Sudah ingat kata sandi?', 'Remembered your password?')}{' '}
          <Link
            to={{ pathname: '/login', search: location.search }}
            state={preservedState}
            className="font-semibold text-ink underline decoration-line-strong underline-offset-4 transition-colors hover:text-crimson hover:decoration-crimson"
          >
            {pick('Kembali ke halaman masuk', 'Back to sign in')}
          </Link>
        </p>
      }
    >
      {submittedMessage ? (
        <div className="space-y-5">
          <div
            role="status"
            className="rounded-sm border border-[#059669]/25 bg-[#ECFDF5] px-4 py-4 text-sm text-[#047857]"
          >
            <div className="flex items-start gap-2.5">
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <div className="space-y-1.5">
                <p className="font-semibold">{pick('Permintaan Diterima', 'Request Received')}</p>
                <p className="text-xs leading-relaxed">{submittedMessage}</p>
                <p className="text-xs text-[#065F46]">
                  {pick(
                    'Tautan berlaku selama 15 menit. Periksa folder spam bila belum terlihat.',
                    'The link expires in 15 minutes. Check your spam folder if needed.'
                  )}
                </p>
              </div>
            </div>
          </div>

          <Link
            to={{ pathname: '/login', search: location.search }}
            state={preservedState}
            className="block"
          >
            <EditorialButton type="button" variant="primary" fullWidth>
              {pick('Kembali ke Halaman Masuk', 'Back to Sign In')}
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

          <form onSubmit={(event) => void handleSubmit(event)} className="space-y-5" noValidate>
            <div>
              <label htmlFor="forgot-email" className="block text-sm font-medium text-ink">
                Email
              </label>
              <input
                id="forgot-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder={pick('nama@email.com', 'name@email.com')}
                className="input-sharp mt-1.5"
                disabled={submitting}
              />
            </div>

            <TurnstileWidget
              onTokenChange={setTurnstileToken}
              resetSignal={turnstileResetKey}
              onStatusChange={setTurnstileEnabled}
            />

            <EditorialButton type="submit" variant="primary" fullWidth loading={submitting}>
              {submitting
                ? pick('Mengirim Tautan...', 'Sending Link...')
                : pick('Kirim Tautan Pemulihan', 'Send Reset Link')}
            </EditorialButton>
          </form>
        </>
      )}
    </AuthEditorialShell>
  );
}
