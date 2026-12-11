import {
  isStaffRole,
  sanitizeInternalRedirectPath,
  type AuthUserDto,
  type ValidationErrorItem,
  type ValidationErrorPayload,
} from '@yng/shared';
import { Eye, EyeOff } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AuthEditorialShell } from '../../components/auth/AuthEditorialShell';
import { GoogleSignInButton } from '../../components/auth/GoogleSignInButton';
import { OtpVerificationCard } from '../../components/auth/OtpVerificationCard';
import { TurnstileWidget } from '../../components/auth/TurnstileWidget';
import { EditorialButton } from '../../components/ui/EditorialButton';
import { IconTooltip } from '../../components/ui/IconTooltip';
import { PhoneInput } from '../../components/ui/PhoneInput';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { ApiClientError } from '../../services/api';
import type { AuthRedirectState } from './Login';

const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_BYTES = 72;
const textEncoder = new TextEncoder();

function extractValidationErrors(data: unknown): ValidationErrorItem[] {
  if (!data || typeof data !== 'object' || !('errors' in data)) {
    return [];
  }
  const errors = (data as ValidationErrorPayload).errors;
  return Array.isArray(errors) ? errors : [];
}

function isLikelyIndonesianWhatsApp(raw: string): boolean {
  const digits = raw.replace(/[^0-9]/g, '');
  if (!digits) return false;
  let normalized = digits;
  if (digits.startsWith('0')) {
    normalized = `62${digits.slice(1)}`;
  } else if (digits.startsWith('8')) {
    normalized = `62${digits}`;
  }
  return /^62[0-9]{7,15}$/.test(normalized);
}

function extractRedirectTarget(state: AuthRedirectState | null, search: string): string {
  const queryRedirect = sanitizeInternalRedirectPath(new URLSearchParams(search).get('redirect'));
  if (queryRedirect) return queryRedirect;
  if (state?.from) {
    if (typeof state.from === 'string') {
      return sanitizeInternalRedirectPath(state.from) ?? '/';
    }
    if (typeof state.from === 'object' && typeof state.from.pathname === 'string') {
      return (
        sanitizeInternalRedirectPath(
          `${state.from.pathname}${state.from.search ?? ''}${state.from.hash ?? ''}`
        ) ?? '/'
      );
    }
  }
  return '/';
}

export default function Register() {
  const { user, isGuest, checked, register, loginWithGoogle } = useAuth();
  const { t, pick } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();

  const routeState = (location.state as AuthRedirectState | null) ?? null;
  const preservedState = routeState?.from ? { from: routeState.from } : undefined;

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<ValidationErrorItem[]>([]);
  const [turnstileEnabled, setTurnstileEnabled] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [pendingOtp, setPendingOtp] = useState<{
    email: string;
    cooldownSeconds: number;
  } | null>(null);

  if (checked && !isGuest && user) {
    return <Navigate to={isStaffRole(user.role) ? '/admin' : '/'} replace />;
  }

  function handleVerified(verifiedUser: AuthUserDto) {
    const target = isStaffRole(verifiedUser.role)
      ? '/admin'
      : extractRedirectTarget(routeState, location.search);
    navigate(target, { replace: true });
  }

  async function handleGoogleCredential(idToken: string) {
    setErrorMessage(null);
    setFieldErrors([]);
    setSubmitting(true);
    try {
      const loggedInUser = await loginWithGoogle(idToken, true);
      handleVerified(loggedInUser);
    } catch (err: unknown) {
      if (err instanceof ApiClientError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage(
          pick(
            'Gagal mendaftar dengan Google. Silakan coba lagi.',
            'Google sign up failed. Please try again.'
          )
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setFieldErrors([]);

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();
    const trimmedWa = whatsapp.trim();

    if (trimmedName.length < 2) {
      setErrorMessage(
        pick('Nama lengkap minimal 2 karakter.', 'Full name must be at least 2 characters.')
      );
      return;
    }

    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMessage(
        pick('Masukkan alamat email yang valid.', 'Please enter a valid email address.')
      );
      return;
    }

    if (!isLikelyIndonesianWhatsApp(trimmedWa)) {
      setErrorMessage(
        pick(
          'Format nomor telepon tidak valid. Pastikan nomor diawali kode negara atau angka aktif.',
          'Invalid phone number format. Please enter a valid mobile number.'
        )
      );
      return;
    }

    if (password.length < MIN_PASSWORD_LENGTH) {
      setErrorMessage(
        pick(
          `Password minimal ${MIN_PASSWORD_LENGTH} karakter.`,
          `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`
        )
      );
      return;
    }

    if (textEncoder.encode(password).length > MAX_PASSWORD_BYTES) {
      setErrorMessage(
        pick(
          `Password maksimal ${MAX_PASSWORD_BYTES} byte UTF-8 (karakter simbol/emoji memakan lebih banyak byte).`,
          `Password cannot exceed ${MAX_PASSWORD_BYTES} UTF-8 bytes (symbols/emoji take extra bytes).`
        )
      );
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage(
        pick('Konfirmasi password tidak cocok.', 'Password confirmation does not match.')
      );
      return;
    }

    if (!acceptedTerms) {
      setErrorMessage(
        pick(
          'Centang persetujuan Syarat & Ketentuan serta Kebijakan Privasi terlebih dahulu.',
          'Please agree to the Terms & Conditions and Privacy Policy first.'
        )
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
      const result = await register({
        fullName: trimmedName,
        email: trimmedEmail,
        whatsapp: trimmedWa,
        password,
        acceptedTerms: true,
        ...(turnstileToken ? { turnstileToken } : {}),
      });

      setPendingOtp({
        email: result.email || trimmedEmail.toLowerCase(),
        cooldownSeconds: result.cooldownSeconds || 60,
      });
    } catch (err: unknown) {
      setTurnstileResetKey((prev) => prev + 1);
      if (err instanceof ApiClientError) {
        setErrorMessage(err.message);
        setFieldErrors(extractValidationErrors(err.data));
      } else {
        setErrorMessage(
          pick('Pendaftaran gagal. Silakan coba lagi.', 'Registration failed. Please try again.')
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthEditorialShell
      mode="register"
      heading={
        pendingOtp ? pick('Verifikasi Email Anda', 'Verify Your Email') : t('auth.registerHeading')
      }
      subheading={
        pendingOtp
          ? pick(
              'Masukkan kode OTP 6 digit untuk mengaktifkan akun dan langsung masuk.',
              'Enter the 6-digit OTP code to activate your account and sign in.'
            )
          : t('auth.registerSubheading')
      }
      redirectState={preservedState}
      footer={
        <p>
          {t('auth.hasAccount')}{' '}
          <Link
            to={{ pathname: '/login', search: location.search }}
            state={preservedState}
            className="font-semibold text-ink underline decoration-neutral-300 underline-offset-4 transition-colors hover:decoration-ink"
          >
            {t('auth.loginLink')}
          </Link>
        </p>
      }
    >
      {pendingOtp ? (
        <OtpVerificationCard
          email={pendingOtp.email}
          initialCooldownSeconds={pendingOtp.cooldownSeconds}
          onVerified={handleVerified}
          onBack={() => setPendingOtp(null)}
          backLabel={pick('Edit Data Pendaftaran', 'Edit Registration Details')}
        />
      ) : (
        <>
          {errorMessage ? (
            <div
              role="alert"
              className="mb-5 rounded-sm border border-red-200 bg-red-50 px-4 py-3 text-sm text-status-err"
            >
              <p className="font-medium">{errorMessage}</p>
              {fieldErrors.length > 1 ? (
                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs">
                  {fieldErrors.map((item, index) => (
                    <li key={`${item.field}-${index}`}>{item.message}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}

          <GoogleSignInButton
            mode="register"
            disabled={submitting}
            onCredential={handleGoogleCredential}
            onError={(msg) => setErrorMessage(msg)}
          />

          <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4" noValidate>
            <div>
              <label htmlFor="register-fullname" className="block text-sm font-medium text-ink">
                {pick('Nama Lengkap', 'Full Name')}
              </label>
              <input
                id="register-fullname"
                name="fullName"
                type="text"
                autoComplete="name"
                required
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                placeholder="Budi Santoso"
                className="input-sharp mt-1.5"
                disabled={submitting}
              />
            </div>

            <div>
              <label htmlFor="register-email" className="block text-sm font-medium text-ink">
                Email
              </label>
              <input
                id="register-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="budi@email.com"
                className="input-sharp mt-1.5"
                disabled={submitting}
              />
            </div>

            <div>
              <PhoneInput
                id="register-whatsapp"
                name="whatsapp"
                label={pick('Nomor Telepon', 'Phone Number')}
                value={whatsapp}
                onChange={setWhatsapp}
                required
                disabled={submitting}
              />
            </div>

            <div>
              <label htmlFor="register-password" className="block text-sm font-medium text-ink">
                Password
              </label>
              <div className="relative mt-1.5">
                <input
                  id="register-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder={pick(
                    'Minimal 8 karakter (maks 72 byte)',
                    'Minimum 8 characters (max 72 bytes)'
                  )}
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
                htmlFor="register-confirm-password"
                className="block text-sm font-medium text-ink"
              >
                {pick('Konfirmasi Password', 'Confirm Password')}
              </label>
              <div className="relative mt-1.5">
                <input
                  id="register-confirm-password"
                  name="confirmPassword"
                  type={showConfirmPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder={pick('Ulangi password', 'Repeat password')}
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

            <label className="flex min-h-touch cursor-pointer items-start gap-2.5 pt-1 text-xs leading-relaxed text-ink">
              <input
                id="register-accepted-terms"
                type="checkbox"
                checked={acceptedTerms}
                onChange={(event) => setAcceptedTerms(event.target.checked)}
                disabled={submitting}
                className="mt-0.5 h-4 w-4 shrink-0 accent-ink"
              />
              <span>
                {pick('Saya menyetujui ', 'I agree to the ')}
                <Link
                  to="/syarat-ketentuan"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-ink underline decoration-line-strong underline-offset-4 hover:text-crimson hover:decoration-crimson"
                >
                  {pick('Syarat & Ketentuan', 'Terms & Conditions')}
                </Link>
                {pick(' dan ', ' and ')}
                <Link
                  to="/kebijakan-privasi"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-ink underline decoration-line-strong underline-offset-4 hover:text-crimson hover:decoration-crimson"
                >
                  {pick('Kebijakan Privasi', 'Privacy Policy')}
                </Link>
                {pick(' YNG Apparel.', ' of YNG Apparel.')}
              </span>
            </label>

            <TurnstileWidget
              onTokenChange={setTurnstileToken}
              resetSignal={turnstileResetKey}
              onStatusChange={setTurnstileEnabled}
            />

            <EditorialButton
              type="submit"
              variant="primary"
              fullWidth
              loading={submitting}
              disabled={!acceptedTerms || submitting}
              className="mt-2"
            >
              {submitting ? t('auth.registerSubmitting') : t('auth.registerSubmit')}
            </EditorialButton>
          </form>
        </>
      )}
    </AuthEditorialShell>
  );
}
