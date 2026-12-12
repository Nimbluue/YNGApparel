import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useCallback, useRef, useState } from 'react';
import { useLocation, useOutlet } from 'react-router-dom';
import { FloatingStudioConcierge } from '../components/layout/FloatingStudioConcierge';
import { Footer } from '../components/layout/Footer';
import { MobileBottomNav } from '../components/layout/MobileBottomNav';
import { SiteHeader } from '../components/layout/SiteHeader';
import { RouteTransitionBar } from '../components/motion/RouteTransitionBar';
import { SmoothScrollProvider } from '../components/motion/SmoothScrollProvider';
import { useSmoothScroll } from '../components/motion/smoothScrollContext';
import { useLanguage } from '../context/LanguageContext';
import { catalogQueryKeys, getCatalogConfig } from '../services/catalogService';
import { STUDIO_EASE } from '../utils/motion';
import { buildWaLink } from '../utils/whatsapp';

/**
 * Membekukan elemen Outlet pada rute yang sedang exit agar AnimatePresence mode="wait"
 * merender konten lama selama durasi animasi keluar sebelum rute baru masuk.
 */
function FrozenOutlet() {
  const currentOutlet = useOutlet();
  const [frozenOutlet] = useState(currentOutlet);
  return frozenOutlet;
}

function PublicShell() {
  const { t } = useLanguage();
  const location = useLocation();
  const prefersReducedMotion = useReducedMotion();
  const { scrollTo } = useSmoothScroll();
  const transitionWrapperRef = useRef<HTMLDivElement>(null);

  const isHomePage = location.pathname === '/';
  const isCustomLab = location.pathname.startsWith('/custom-lab');
  const isCheckout = location.pathname.startsWith('/checkout');
  const hideMobileBottomNav = isCustomLab || isCheckout;

  const configQuery = useQuery({
    queryKey: catalogQueryKeys.config,
    queryFn: getCatalogConfig,
    retry: false,
  });

  const dpPercent = configQuery.data?.dpPercent ?? 70;
  const adminWhatsapp = configQuery.data?.adminWhatsapp ?? '';
  const waHref = adminWhatsapp ? buildWaLink(adminWhatsapp, t('footer.whatsappPrefill')) : null;

  const handleExitComplete = useCallback(() => {
    scrollTo(0, { immediate: true, force: true });
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    window.requestAnimationFrame(() => {
      ScrollTrigger.refresh();
    });
  }, [scrollTo]);

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-parchment text-ink">
      <RouteTransitionBar />
      <SiteHeader />

      <main
        className={
          isHomePage
            ? 'w-full flex-1 overflow-x-clip'
            : 'mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6 sm:py-10 lg:px-8 xl:px-12'
        }
      >
        <AnimatePresence mode="wait" initial={false} onExitComplete={handleExitComplete}>
          <motion.div
            key={location.pathname}
            ref={transitionWrapperRef}
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 22 }}
            animate={
              prefersReducedMotion
                ? { opacity: 1, transition: { duration: 0.01 } }
                : { opacity: 1, y: 0, transition: { duration: 0.34, ease: STUDIO_EASE } }
            }
            exit={
              prefersReducedMotion
                ? { opacity: 0, transition: { duration: 0.01 } }
                : { opacity: 0, y: -12, transition: { duration: 0.16, ease: STUDIO_EASE } }
            }
            onAnimationComplete={() => {
              if (transitionWrapperRef.current) {
                transitionWrapperRef.current.style.transform = '';
              }
            }}
          >
            <FrozenOutlet />
          </motion.div>
        </AnimatePresence>
      </main>

      <Footer dpPercent={dpPercent} waHref={waHref} hasMobileBottomNav={!hideMobileBottomNav} />

      <MobileBottomNav hidden={hideMobileBottomNav} />

      <FloatingStudioConcierge waHref={waHref} isCustomLab={isCustomLab} />
    </div>
  );
}

export default function PublicLayout() {
  return (
    <SmoothScrollProvider>
      <PublicShell />
    </SmoothScrollProvider>
  );
}
