import { useQuery } from '@tanstack/react-query';
import { Outlet, useLocation } from 'react-router-dom';
import { FloatingStudioConcierge } from '../components/layout/FloatingStudioConcierge';
import { Footer } from '../components/layout/Footer';
import { SiteHeader } from '../components/layout/SiteHeader';
import { PageTransition } from '../components/motion/MotionPrimitives';
import { SmoothScrollProvider } from '../components/motion/SmoothScrollProvider';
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
    <SmoothScrollProvider>
      <div className="flex min-h-screen flex-col overflow-x-clip bg-parchment text-ink">
        <SiteHeader />

        <main
          className={
            isHomePage
              ? 'w-full flex-1 overflow-x-clip'
              : 'mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6 sm:py-10 lg:px-8 xl:px-12'
          }
        >
          <PageTransition key={location.pathname} disableTransform={isHomePage}>
            <Outlet />
          </PageTransition>
        </main>

        <Footer dpPercent={dpPercent} waHref={waHref} />

        <FloatingStudioConcierge waHref={waHref} isCustomLab={isCustomLab} />
      </div>
    </SmoothScrollProvider>
  );
}
