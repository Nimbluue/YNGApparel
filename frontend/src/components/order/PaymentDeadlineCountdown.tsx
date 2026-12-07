import { Clock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { formatLocalizedWibDateTime } from '../../utils/localizedLabels';

interface PaymentDeadlineCountdownProps {
  deadlineAt: string;
  variant?: 'badge' | 'banner';
}

function formatRemainingDuration(
  msRemaining: number,
  pick: (idText: string, enText: string) => string
): string {
  if (msRemaining <= 0) {
    return pick('Waktu pembayaran habis', 'Payment window expired');
  }
  const totalMinutes = Math.floor(msRemaining / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0) {
    return pick(`tersisa ${hours} jam ${minutes} menit`, `${hours}h ${minutes}m remaining`);
  }
  const safeMinutes = Math.max(1, minutes);
  return pick(`tersisa ${safeMinutes} menit`, `${safeMinutes}m remaining`);
}

export function PaymentDeadlineCountdown({
  deadlineAt,
  variant = 'banner',
}: PaymentDeadlineCountdownProps) {
  const { locale, pick } = useLanguage();
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [deadlineAt]);

  const targetMs = Date.parse(deadlineAt);
  if (Number.isNaN(targetMs)) {
    return null;
  }

  const remainingMs = targetMs - nowMs;
  const expired = remainingMs <= 0;
  const formattedDeadline = formatLocalizedWibDateTime(deadlineAt, locale);
  const remainingLabel = formatRemainingDuration(remainingMs, pick);

  if (variant === 'badge') {
    return (
      <span
        className={`tabular-price inline-flex min-h-[32px] items-center gap-1.5 rounded-sm border px-3 py-1 font-mono text-xs font-semibold ${
          expired
            ? 'border-crimson/40 bg-crimson-soft text-crimson'
            : 'border-amber-300 bg-amber-50 text-status-warn'
        }`}
      >
        <Clock size={13} strokeWidth={1.75} aria-hidden="true" />
        <span>
          {pick('Batas bayar:', 'Pay before:')} {formattedDeadline} ({remainingLabel})
        </span>
      </span>
    );
  }

  return (
    <div
      role="status"
      className={`flex items-start gap-2.5 rounded-sm border px-4 py-3 text-xs leading-relaxed ${
        expired
          ? 'border-crimson/35 bg-crimson-soft text-crimson'
          : 'border-amber-300/80 bg-amber-50 text-status-warn'
      }`}
    >
      <Clock size={16} strokeWidth={1.75} className="mt-0.5 shrink-0" aria-hidden="true" />
      <p className="text-ink">
        {expired
          ? pick(
              `Batas waktu pembayaran (${formattedDeadline}) telah lewat dan pesanan berisiko dibatalkan otomatis oleh sistem.`,
              `The payment deadline (${formattedDeadline}) has passed and this order is subject to automatic cancellation.`
            )
          : pick(
              <>
                Selesaikan pembayaran sebelum{' '}
                <strong className="tabular-price">{formattedDeadline}</strong> (
                <strong className="tabular-price">{remainingLabel}</strong>) agar pesanan tidak
                dibatalkan otomatis oleh sistem.
              </>,
              <>
                Complete payment before{' '}
                <strong className="tabular-price">{formattedDeadline}</strong> (
                <strong className="tabular-price">{remainingLabel}</strong>) so your order is not
                automatically cancelled.
              </>
            )}
      </p>
    </div>
  );
}
