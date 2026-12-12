import {
  isStaffRole,
  sanitizeInternalRedirectPath,
  type AuthUserDto,
  type UserRole,
} from '@yng/shared';
import { Eye, EyeOff, MailWarning } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AuthEditorialShell } from '../../components/auth/AuthEditorialShell';
import { GoogleSignInButton } from '../../components/auth/GoogleSignInButton';
import { OtpVerificationCard } from '../../components/auth/OtpVerificationCard';
import { TurnstileWidget } from '../../components/auth/TurnstileWidget';
import { EditorialButton } from '../../components/ui/EditorialButton';
import { IconTooltip } from '../../components/ui/IconTooltip';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { ApiClientError } from '../../services/api';
import { resendRegistrationOtp } from '../../services/authService';
import { GraphQLClientError } from '../../services/graphqlClient';

interface RedirectFromLocation {
  pathname?: string;
  search?: string;
  hash?: string;
}

export interface AuthRedirectState {
  from?: RedirectFromLocation | string;
  registeredMessage?: string;
  registeredEmail?: string;
  statusMessage?: string;
}

const MAX_PASSWORD_BYTES = 72;
const textEncoder = new TextEncoder();

function extractSafeFromPath(state: unknown, search: string): string | null {
  const queryRedirect = sanitizeInternalRedirectPath(new URLSearchParams(search).get('redirect'));
  if (queryRedirect) {
    return queryRedirect;
  }

  if (!state || typeof state !== 'object') {
    return null;
  }

  const rawFrom = (state as AuthRedirectState).from;
  if (typeof rawFrom === 'string') {
    return sanitizeInternalRedirectPath(rawFrom);
  }

  if (rawFrom && typeof rawFrom === 'object' && typeof rawFrom.pathname === 'string') {
    return sanitizeInternalRedirectPath(
      `${rawFrom.pathname}${rawFrom.search ?? ''}${rawFrom.hash ?? ''}`
    );
  }

  return null;
}

function resolvePostLoginTarget(role: UserRole, fromPath: string | null): string {
  if (isStaffRole(role)) {
    if (
      fromPath &&
      (fromPath === '/admin' || fromPath.startsWith('/admin/') || fromPath.startsWith('/admin?'))
    ) {
      return fromPath;
    }
    return '/admin';
  }

  return fromPath ?? '/';
}

export default function Login() {
  const { user, isGuest, checked, login, loginWithGoogle } = useAuth();
  const { t, pick } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();

  const routeState = (location.state as AuthRedirectState | null) ?? null;
  const fromPath = extractSafeFromPath(routeState, location.search);
  const preservedState = routeState?.from ? { from: routeState.from } : undefined;

  const [email, setEmail] = useState(routeState?.registeredEmail ?? '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [otpView, setOtpView] = useState<{ email: string; cooldownSeconds: number } | null>(null);
  const [openingOtp, setOpeningOtp] = useState(false);
  const [turnstileEnabled, setTurnstileEnabled] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);

  if (checked && !isGuest && user) {
    return <Navigate to={resolvePostLoginTarget(user.role, fromPath)} replace />;
  }

  function handleVerifiedLogin(verifiedUser: AuthUserDto) {
    const target = resolvePostLoginTarget(verifiedUser.role, fromPath);
    navigate(target, { replace: true });
  }

  async function handleGoogleCredential(idToken: string) {
    setErrorMessage(null);
    setUnverifiedEmail(null);
    setSubmitting(true);
    try {
      const loggedInUser = await loginWithGoogle(idToken, true);
      const target = resolvePostLoginTarget(loggedInUser.role, fromPath);
      navigate(target, { replace: true });
    } catch (err: unknown) {
      if (err instanceof ApiClientError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage(
          pick(
            'Gagal masuk dengan Google. Silakan coba lagi.',
            'Google sign in failed. Please try again.'
          )
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleOpenOtpVerification() {
    if (!unverifiedEmail || openingOtp) return;
    if (turnstileEnabled && !turnstileToken) {
      setOtpView({ email: unverifiedEmail, cooldownSeconds: 0 });
      return;
    }

    setOpeningOtp(true);
    let cooldownSeconds = 0;
    try {
      const res = await resendRegistrationOtp({
        email: unverifiedEmail,
        ...(turnstileToken ? { turnstileToken } : {}),
      });
      cooldownSeconds = res.cooldownSeconds || 60;
    } catch (err: unknown) {
      if (
        err instanceof ApiClientError &&
        err.data &&
        typeof err.data === 'object' &&
        'retryAfterSeconds' in err.data &&
        typeof (err.data as { retryAfterSeconds?: unknown }).retryAfterSeconds === 'number'
      ) {
        cooldownSeconds = (err.data as { retryAfterSeconds: number }).retryAfterSeconds;
      }
    } finally {
      setOpeningOtp(false);
      setTurnstileResetKey((prev) => prev + 1);
      setOtpView({ email: unverifiedEmail, cooldownSeconds });
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setUnverifiedEmail(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMessage(pick('Email wajib diisi.', 'Email is required.'));
      return;
    }

    if (!password) {
      setErrorMessage(pick('Password wajib diisi.', 'Password is required.'));
      return;
    }

    if (textEncoder.encode(password).length > MAX_PASSWORD_BYTES) {
      setErrorMessage(
        pick(
          `Password maksimal ${MAX_PASSWORD_BYTES} byte UTF-8.`,
          `Password cannot exceed ${MAX_PASSWORD_BYTES} UTF-8 bytes.`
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
      const loggedInUser = await login(trimmedEmail, password, turnstileToken);
      const target = resolvePostLoginTarget(loggedInUser.role, fromPath);
      navigate(target, { replace: true });
    } catch (err: unknown) {
      setTurnstileResetKey((prev) => prev + 1);
      if (err instanceof GraphQLClientError && err.code === 'EMAIL_NOT_VERIFIED') {
        const payloadEmail =
          err.details &&
          typeof err.details === 'object' &&
          'email' in err.details &&
          typeof (err.details as { email?: unknown }).email === 'string'
            ? (err.details as { email: string }).email
            : trimmedEmail.toLowerCase();
        setUnverifiedEmail(payloadEmail);
        setErrorMessage(err.message);
      } else if (err instanceof ApiClientError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage(
          pick('Gagal masuk. Silakan coba lagi.', 'Sign in failed. Please try again.')
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthEditorialShell
      mode="login"
      heading={
        otpView ? pick('Verifikasi Email Anda', 'Verify Your Email') : t('auth.loginHeading')
      }
      subheading={
        otpView
          ? pick(
              'Masukkan kode OTP 6 digit untuk menyelesaikan verifikasi email akun Anda.',
              'Enter the 6-digit OTP code to verify your email address.'
            )
          : t('auth.loginSubheading')
      }
      redirectState={preservedState}
      footer={
        <div className="space-y-2.5">
          <p>
            {t('auth.noAccount')}{' '}
            <Link
              to={{ pathname: '/register', search: location.search }}
              state={preservedState}
              className="font-semibold text-ink underline decoration-line-strong underline-offset-4 transition-colors hover:text-crimson hover:decoration-crimson"
            >
              {t('auth.registerLink')}
            </Link>
          </p>
          <p className="text-xs text-muted">
            {pick('Sudah memesan tanpa login?', 'Ordered without an account?')}{' '}
            <Link
              to="/lacak"
              className="font-semibold text-ink underline decoration-line-strong underline-offset-4 transition-colors hover:text-crimson hover:decoration-crimson"
            >
              {t('nav.trackInvoice')}
            </Link>
          </p>
        </div>
      }
    >
      {otpView ? (
        <OtpVerificationCard
          email={otpView.email}
          initialCooldownSeconds={otpView.cooldownSeconds}
          onVerified={handleVerifiedLogin}
          onBack={() => setOtpView(null)}
          backLabel={pick('Kembali ke Login', 'Back to Sign In')}
        />
      ) : (
        <>
          {routeState?.registeredMessage ? (
            <div
              role="status"
              className="mb-5 rounded-sm border border-[#059669]/25 bg-[#D1FAE5] px-4 py-3 text-sm font-medium text-[#047857]"
            >
              {routeState.registeredMessage}
            </div>
          ) : null}

          {routeState?.statusMessage ? (
            <div
              role="status"
              className="mb-5 rounded-sm border border-line bg-parchment px-4 py-3 text-sm text-ink"
            >
              {routeState.statusMessage}
            </div>
          ) : null}

          {unverifiedEmail ? (
            <div
              role="alert"
              className="mb-5 space-y-3 rounded-sm border border-[#D97706]/35 bg-[#FFFBEB] px-4 py-3.5 text-sm text-[#92400E]"
            >
              <div className="flex items-start gap-2.5">
                <MailWarning
                  className="mt-0.5 h-4 w-4 shrink-0"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <p className="font-semibold">
                    {pick('Email belum diverifikasi', 'Email not verified yet')}
                  </p>
                  <p className="text-xs leading-relaxed">
                    {errorMessage ??
                      pick(
                        'Silakan verifikasi email dengan kode OTP 6 digit sebelum masuk.',
                        'Please verify your email with the 6-digit OTP code before signing in.'
                      )}
                  </p>
                </div>
              </div>
              <EditorialButton
                type="button"
                variant="secondary"
                size="sm"
                loading={openingOtp}
                onClick={() => void handleOpenOtpVerification()}
              >
                {openingOtp
                  ? pick('Mengirim kode...', 'Sending code...')
                  : pick('Masukkan / Kirim Ulang Kode OTP', 'Enter / Resend OTP Code')}
              </EditorialButton>
            </div>
          ) : errorMessage ? (
            <div
              role="alert"
              className="mb-5 rounded-sm border border-[#DC2626]/25 bg-[#FEE2E2] px-4 py-3 text-sm font-medium text-[#B91C1C]"
            >
              {errorMessage}
            </div>
          ) : null}

          <form onSubmit={(event) => void handleSubmit(event)} className="space-y-5" noValidate>
            <div>
              <label htmlFor="login-email" className="block text-sm font-medium text-ink">
                Email
              </label>
              <input
                id="login-email"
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

            <div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="login-password" className="block text-sm font-medium text-ink">
                  Password
                </label>
                <Link
                  to={{ pathname: '/lupa-sandi', search: location.search }}
                  state={preservedState}
                  className="text-xs font-medium text-muted underline decoration-line-strong underline-offset-4 transition-colors hover:text-ink hover:decoration-ink"
                >
                  {pick('Lupa kata sandi?', 'Forgot password?')}
                </Link>
              </div>
              <div className="relative mt-1.5">
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder={pick('Masukkan password', 'Enter password')}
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

            <TurnstileWidget
              onTokenChange={setTurnstileToken}
              resetSignal={turnstileResetKey}
              onStatusChange={setTurnstileEnabled}
            />

            <EditorialButton type="submit" variant="primary" fullWidth loading={submitting}>
              {submitting ? t('auth.loginSubmitting') : t('auth.loginSubmit')}
            </EditorialButton>
          </form>

          <GoogleSignInButton
            mode="login"
            disabled={submitting}
            onCredential={handleGoogleCredential}
            onError={(msg) => setErrorMessage(msg)}
          />
        </>
      )}
    </AuthEditorialShell>
  );
}
