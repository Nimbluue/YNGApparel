interface AdminFeedbackBannerProps {
  variant: 'error' | 'success';
  message: string;
  details?: string[];
  onDismiss?: () => void;
}

export function AdminFeedbackBanner({
  variant,
  message,
  details = [],
  onDismiss,
}: AdminFeedbackBannerProps) {
  const isError = variant === 'error';

  return (
    <div
      role={isError ? 'alert' : 'status'}
      className={`flex items-start justify-between gap-3 rounded-sm border px-4 py-3 text-sm ${
        isError
          ? 'border-[#DC2626]/25 bg-[#FEE2E2]/70 text-[#B91C1C]'
          : 'border-[#059669]/25 bg-[#D1FAE5]/70 text-[#047857]'
      }`}
    >
      <div className="min-w-0 flex-1">
        <p className="font-medium">{message}</p>
        {details.length > 0 ? (
          <ul className="mt-2 list-disc space-y-1 pl-4 text-xs">
            {details.map((item, idx) => (
              <li key={`${idx}-${item}`}>{item}</li>
            ))}
          </ul>
        ) : null}
      </div>

      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          className="inline-flex min-h-touch items-center rounded-sm px-3 text-xs font-medium text-ink transition-colors hover:bg-surface"
          aria-label="Tutup pesan"
        >
          Tutup
        </button>
      ) : null}
    </div>
  );
}

export function ActiveStatusBadge({ isActive }: { isActive: boolean }) {
  return (
    <span
      className={`inline-flex min-h-7 items-center rounded-sm border px-2.5 py-0.5 text-xs font-medium ${
        isActive
          ? 'border-[#059669]/25 bg-[#D1FAE5] text-[#047857]'
          : 'border-line bg-parchment text-muted'
      }`}
    >
      {isActive ? 'Aktif' : 'Nonaktif'}
    </span>
  );
}
