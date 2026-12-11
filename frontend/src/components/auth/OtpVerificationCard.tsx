import type { AuthUserDto } from '@yng/shared';
import { ArrowLeft, MailCheck, RefreshCw } from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { ApiClientError } from '../../services/api';
import { resendRegistrationOtp } from '../../services/authService';
import { EditorialButton } from '../ui/EditorialButton';
import { TurnstileWidget } from './TurnstileWidget';

const OTP_LENGTH = 6;

export interface OtpVerificationCardProps {
  email: string;
  initialCooldownSeconds?: number;
  onVerified: (user: AuthUserDto) => void;
  onBack?: () => void;
  backLabel?: string;
}

export function OtpVerificationCard({
  email,
  initialCooldownSeconds = 60,
  onVerified,
  onBack,
  backLabel,
}: OtpVerificationCardProps) {
  const { verifyRegistrationOtp } = useAuth();
  const { pick } = useLanguage();

  const [digits, setDigits] = useState<string[]>(() => Array(OTP_LENGTH).fill(''));
  const [cooldown, setCooldown] = useState<number>(Math.max(0, initialCooldownSeconds));
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [turnstileEnabled, setTurnstileEnabled] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    setCooldown(Math.max(0, initialCooldownSeconds));
  }, [initialCooldownSeconds]);

  useEffect(() => {
    inputRefs.current[0]?.focus();
  }, [email]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const codeValue = digits.join('');

  function handleDigitChange(index: number, rawValue: string) {
    const clean = rawValue.replace(/\D/g, '');
    setErrorMessage(null);

    if (!clean) {
      setDigits((prev) => {
        const next = [...prev];
        next[index] = '';
        return next;
      });
      return;
    }

    if (clean.length > 1) {
      const nextDigits = [...digits];
      for (let offset = 0; offset < clean.length && index + offset < OTP_LENGTH; offset += 1) {
        nextDigits[index + offset] = clean[offset] ?? '';
      }
      setDigits(nextDigits);
      const focusIdx = Math.min(OTP_LENGTH - 1, index + clean.length);
      inputRefs.current[focusIdx]?.focus();
      return;
    }

    setDigits((prev) => {
      const next = [...prev];
      next[index] = clean;
      return next;
    });

    if (index < OTP_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  }

  function handleKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Backspace') {
      if (digits[index]) {
        setDigits((prev) => {
          const next = [...prev];
          next[index] = '';
          return next;
        });
      } else if (index > 0) {
        inputRefs.current[index - 1]?.focus();
      }
      return;
    }

    if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault();
      inputRefs.current[index - 1]?.focus();
    } else if (event.key === 'ArrowRight' && index < OTP_LENGTH - 1) {
      event.preventDefault();
      inputRefs.current[index + 1]?.focus();
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    const pasted = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, OTP_LENGTH);
    if (!pasted) return;
    event.preventDefault();
    const nextDigits = Array.from({ length: OTP_LENGTH }, (_, i) => pasted[i] ?? '');
    setDigits(nextDigits);
    setErrorMessage(null);
    const focusIdx = Math.min(OTP_LENGTH - 1, pasted.length);
    inputRefs.current[focusIdx]?.focus();
  }

  async function handleVerify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    if (codeValue.length !== OTP_LENGTH) {
      setErrorMessage(
        pick('Masukkan 6 digit kode OTP secara lengkap.', 'Please enter the full 6-digit OTP code.')
      );
      return;
    }

    setSubmitting(true);
    try {
      const verifiedUser = await verifyRegistrationOtp(email, codeValue);
      onVerified(verifiedUser);
    } catch (err: unknown) {
      if (err instanceof ApiClientError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage(
          pick(
            'Verifikasi OTP gagal. Silakan coba lagi.',
            'OTP verification failed. Please try again.'
          )
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResend() {
    if (resending || cooldown > 0) return;
    if (turnstileEnabled && !turnstileToken) {
      setErrorMessage(
        pick(
          'Selesaikan verifikasi keamanan anti-bot terlebih dahulu sebelum mengirim ulang OTP.',
          'Please complete the anti-bot security check before resending OTP.'
        )
      );
      return;
    }

    setErrorMessage(null);
    setStatusMessage(null);
    setResending(true);

    try {
      const response = await resendRegistrationOtp({
        email,
        ...(turnstileToken ? { turnstileToken } : {}),
      });
      setCooldown(response.cooldownSeconds || 60);
      setDigits(Array(OTP_LENGTH).fill(''));
      setStatusMessage(
        pick(
          `Kode OTP baru telah dikirim ke ${email}.`,
          `A new OTP code has been sent to ${email}.`
        )
      );
      inputRefs.current[0]?.focus();
    } catch (err: unknown) {
      if (err instanceof ApiClientError) {
        setErrorMessage(err.message);
        const retryAfter =
          err.data &&
          typeof err.data === 'object' &&
          'retryAfterSeconds' in err.data &&
          typeof (err.data as { retryAfterSeconds?: unknown }).retryAfterSeconds === 'number'
            ? (err.data as { retryAfterSeconds: number }).retryAfterSeconds
            : null;
        if (retryAfter && retryAfter > 0) {
          setCooldown(retryAfter);
        }
      } else {
        setErrorMessage(pick('Gagal mengirim ulang kode OTP.', 'Failed to resend OTP code.'));
      }
    } finally {
      setResending(false);
      setTurnstileResetKey((prev) => prev + 1);
    }
  }

  return (
    <div className="space-y-5">
      <div className="rounded-sm border border-line bg-parchment px-4 py-3.5 text-sm">
        <div className="flex items-start gap-2.5">
          <MailCheck
            className="mt-0.5 h-4 w-4 shrink-0 text-ink"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <div className="min-w-0 space-y-1">
            <p className="font-medium text-ink">
              {pick(
                'Kode verifikasi 6 digit telah dikirim ke:',
                'A 6-digit verification code was sent to:'
              )}
            </p>
            <p className="break-all font-sans text-xs font-semibold text-ink">{email}</p>
            <p className="text-xs text-muted">
              {pick(
                'Kode berlaku selama 10 menit. Periksa folder spam bila email belum terlihat.',
                'The code is valid for 10 minutes. Check spam if you do not see it.'
              )}
            </p>
          </div>
        </div>
      </div>

      {statusMessage ? (
        <div
          role="status"
          className="rounded-sm border border-[#059669]/25 bg-[#ECFDF5] px-4 py-3 text-sm font-medium text-[#047857]"
        >
          {statusMessage}
        </div>
      ) : null}

      {errorMessage ? (
        <div
          role="alert"
          className="rounded-sm border border-[#DC2626]/25 bg-[#FEE2E2] px-4 py-3 text-sm font-medium text-[#B91C1C]"
        >
          {errorMessage}
        </div>
      ) : null}

      <form onSubmit={(event) => void handleVerify(event)} className="space-y-5" noValidate>
        <div>
          <label htmlFor="otp-digit-0" className="block text-sm font-medium text-ink">
            {pick('Kode OTP 6 Digit', '6-Digit OTP Code')}
          </label>
          <div className="mt-2 grid grid-cols-6 gap-2 sm:gap-2.5">
            {digits.map((digit, index) => (
              <input
                key={index}
                id={`otp-digit-${index}`}
                ref={(el) => {
                  inputRefs.current[index] = el;
                }}
                type="text"
                inputMode="numeric"
                autoComplete={index === 0 ? 'one-time-code' : 'off'}
                maxLength={OTP_LENGTH}
                value={digit}
                onChange={(event) => handleDigitChange(index, event.target.value)}
                onKeyDown={(event) => handleKeyDown(index, event)}
                onPaste={handlePaste}
                disabled={submitting}
                aria-label={pick(`Digit OTP ke-${index + 1}`, `OTP digit ${index + 1}`)}
                className="h-12 w-full rounded-[2px] border border-line-strong bg-surface text-center font-display text-lg font-semibold text-ink tabular-nums transition-colors focus:border-ink focus:outline-none focus-visible:ring-1 focus-visible:ring-ink disabled:opacity-50"
              />
            ))}
          </div>
        </div>

        <EditorialButton
          type="submit"
          variant="primary"
          fullWidth
          loading={submitting}
          disabled={codeValue.length !== OTP_LENGTH}
        >
          {submitting
            ? pick('Memverifikasi...', 'Verifying...')
            : pick('Verifikasi & Masuk', 'Verify & Sign In')}
        </EditorialButton>
      </form>

      <div className="space-y-3 border-t border-line pt-4">
        <TurnstileWidget
          onTokenChange={setTurnstileToken}
          resetSignal={turnstileResetKey}
          onStatusChange={setTurnstileEnabled}
        />
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <button
            type="button"
            disabled={resending || cooldown > 0}
            onClick={() => void handleResend()}
            className="inline-flex min-h-touch items-center gap-1.5 font-semibold text-ink transition-colors hover:text-crimson disabled:cursor-not-allowed disabled:text-muted"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${resending ? 'animate-spin' : ''}`}
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span>
              {cooldown > 0
                ? pick(`Kirim Ulang Kode (${cooldown}d)`, `Resend Code (${cooldown}s)`)
                : resending
                  ? pick('Mengirim ulang...', 'Resending...')
                  : pick('Kirim Ulang Kode', 'Resend Code')}
            </span>
          </button>

          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex min-h-touch items-center gap-1 font-medium text-muted transition-colors hover:text-ink"
            >
              <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>{backLabel ?? pick('Ubah Data / Kembali', 'Change Details / Back')}</span>
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
