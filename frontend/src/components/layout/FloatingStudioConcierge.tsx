import { MessageCircle } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';

export interface FloatingStudioConciergeProps {
  waHref: string | null;
  isCustomLab?: boolean;
}

const MOBILE_HIDDEN_PREFIXES = [
  '/login',
  '/register',
  '/lupa-sandi',
  '/forgot-password',
  '/reset-password',
  '/atur-ulang-sandi',
  '/akun',
  '/account',
  '/custom-lab',
  '/checkout',
] as const;

/**
 * Tombol WhatsApp / Chat Studio mengambang dengan permukaan Warm Ivory berkontras tinggi.
 * - Disembunyikan total di `/admin/*`.
 * - Di mobile (`< lg`): disembunyikan pada rute `/login`, `/register`, `/lupa-sandi`, `/akun`, `/custom-lab`, `/checkout`,
 *   dan ditempatkan di `bottom-[76px]` (di atas MobileBottomNav) pada halaman publik lainnya.
 */
export function FloatingStudioConcierge({
  waHref,
  isCustomLab = false,
}: FloatingStudioConciergeProps) {
  const { t } = useLanguage();
  const location = useLocation();
  const pathname = location.pathname;

  if (!waHref || pathname.startsWith('/admin')) {
    return null;
  }

  const hiddenOnMobile =
    isCustomLab ||
    MOBILE_HIDDEN_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    );

  return (
    <div
      className={`fixed right-4 z-30 lg:bottom-6 lg:right-6 ${
        hiddenOnMobile ? 'hidden lg:block' : 'bottom-[calc(76px+env(safe-area-inset-bottom))]'
      }`}
    >
      <a
        href={waHref}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={t('footer.whatsappTooltip')}
        className="group relative inline-flex h-12 min-h-[48px] min-w-[48px] items-center justify-center rounded-full border border-black/15 bg-[#FAF9F6]/95 px-3.5 text-[#111111] shadow-[0_10px_30px_rgba(0,0,0,0.22)] ring-1 ring-white/40 backdrop-blur-md transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-black/25 hover:bg-white hover:shadow-[0_14px_34px_rgba(0,0,0,0.28)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-crimson"
      >
        <span className="relative inline-flex shrink-0 items-center justify-center">
          <MessageCircle size={20} strokeWidth={1.5} aria-hidden="true" />
          <span
            aria-hidden="true"
            className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-[1.5px] border-[#FAF9F6] bg-[#15803d]"
          />
        </span>

        <span className="hidden max-w-0 overflow-hidden whitespace-nowrap font-display text-xs font-semibold tracking-[0.04em] text-[#111111] opacity-0 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:ml-2.5 group-hover:max-w-[96px] group-hover:opacity-100 group-focus-visible:ml-2.5 group-focus-visible:max-w-[96px] group-focus-visible:opacity-100 lg:inline-block">
          Chat Studio
        </span>
      </a>
    </div>
  );
}
