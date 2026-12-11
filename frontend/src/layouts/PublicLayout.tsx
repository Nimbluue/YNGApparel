import { useQuery } from '@tanstack/react-query';
import { MessageCircle } from 'lucide-react';
import { Outlet, useLocation } from 'react-router-dom';
import { Footer } from '../components/layout/Footer';
import { SiteHeader } from '../components/layout/SiteHeader';
import { PageTransition } from '../components/motion/MotionPrimitives';
import { IconTooltip } from '../components/ui/IconTooltip';
import { useLanguage } from '../context/LanguageContext';
import { catalogQueryKeys, getCatalogConfig } from '../services/catalogService';
import { buildWaLink } from '../utils/whatsapp';

export default function PublicLayout() {
  const { t } = useLanguage();
  const location = useLocation();

  const isHomePage = location.pathname === '/';
  const isCustomLab = location.pathname === '/custom-lab';

  const configQuery = useQuery({
    queryKey: catalogQueryKeys.config,
    queryFn: getCatalogConfig,
    retry: false,
  });

  const dpPercent = configQuery.data?.dpPercent ?? 70;
  const adminWhatsapp = configQuery.data?.adminWhatsapp ?? '';
  const waHref = adminWhatsapp ? buildWaLink(adminWhatsapp, t('footer.whatsappPrefill')) : null;

  return (
    <div className="flex min-h-screen flex-col bg-parchment text-ink">
      <SiteHeader />

      <main
        className={
          isHomePage
            ? 'w-full flex-1'
            : 'mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6 sm:py-10 lg:px-8 xl:px-12'
        }
      >
        <PageTransition key={location.pathname}>
          <Outlet />
        </PageTransition>
      </main>

      <Footer dpPercent={dpPercent} waHref={waHref} />

      {waHref ? (
        <div
          className={`fixed right-4 z-40 sm:right-6 ${
            isCustomLab ? 'bottom-24 lg:bottom-6' : 'bottom-5 sm:bottom-6'
          }`}
        >
          <IconTooltip
            href={waHref}
            label={t('footer.whatsappTooltip')}
            tooltipPosition="left"
            tone="dark"
            className="h-12 w-12"
          >
            <MessageCircle size={20} strokeWidth={1.5} aria-hidden="true" />
          </IconTooltip>
        </div>
      ) : null}
    </div>
  );
}
