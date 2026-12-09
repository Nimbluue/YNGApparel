import type { Locale } from '../../context/LanguageContext';

interface LiveSyncIndicatorProps {
  active: boolean;
  isFetching?: boolean;
  locale?: Locale;
  tone?: 'light' | 'dark';
}

export function LiveSyncIndicator({
  active,
  isFetching = false,
  locale = 'id',
  tone = 'light',
}: LiveSyncIndicatorProps) {
  if (!active) {
    return null;
  }

  const label = locale === 'en' ? 'Auto-sync' : 'Sinkronisasi otomatis';
  const containerClass =
    tone === 'dark'
      ? 'border-white/15 bg-white/10 text-neutral-200'
      : 'border-line bg-parchment/80 text-muted';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 font-sans text-[11px] font-medium ${containerClass}`}
      title={
        locale === 'en'
          ? 'Updates automatically every 10 seconds while tab is active'
          : 'Diperbarui otomatis setiap 10 detik saat tab aktif'
      }
    >
      <span
        aria-hidden="true"
        className={`inline-block h-1.5 w-1.5 rounded-full bg-emerald-500 ${
          isFetching ? 'animate-ping' : ''
        }`}
      />
      <span>{label}</span>
    </span>
  );
}
