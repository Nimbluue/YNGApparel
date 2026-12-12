import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis, { type ScrollToOptions } from 'lenis';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { isBodyScrollLocked } from '../../hooks/useBodyScrollLock';
import { SmoothScrollContext } from './smoothScrollContext';

gsap.registerPlugin(ScrollTrigger);

export interface SmoothScrollProviderProps {
  children: ReactNode;
}

function shouldDisableSmoothScroll(pathname: string): boolean {
  if (typeof window === 'undefined') return true;
  if (pathname.startsWith('/admin')) return true;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reducedMotion) return true;

  const coarseOnly =
    window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(pointer: fine)').matches;
  return coarseOnly;
}

/**
 * Provider smooth scroll berbasis `lenis` yang tersinkron penuh dengan `GSAP ScrollTrigger`
 * melalui `gsap.ticker` dan `lenis.on('scroll', ScrollTrigger.update)` khusus rute publik desktop.
 * Otomatis nonaktif pada `/admin/*`, perangkat sentuh mobile, dan `prefers-reduced-motion: reduce`,
 * serta otomatis berhenti/jalan mengikuti `useBodyScrollLock` (`yng:scroll-lock`) dan `[data-lenis-prevent]`.
 */
export function SmoothScrollProvider({ children }: SmoothScrollProviderProps) {
  const { pathname } = useLocation();
  const lenisRef = useRef<Lenis | null>(null);
  const [disabledByEnv, setDisabledByEnv] = useState<boolean>(() =>
    shouldDisableSmoothScroll(pathname)
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const coarseQuery = window.matchMedia('(pointer: coarse)');
    const fineQuery = window.matchMedia('(pointer: fine)');

    const syncState = () => {
      setDisabledByEnv(shouldDisableSmoothScroll(pathname));
    };

    syncState();
    motionQuery.addEventListener('change', syncState);
    coarseQuery.addEventListener('change', syncState);
    fineQuery.addEventListener('change', syncState);

    return () => {
      motionQuery.removeEventListener('change', syncState);
      coarseQuery.removeEventListener('change', syncState);
      fineQuery.removeEventListener('change', syncState);
    };
  }, [pathname]);

  useEffect(() => {
    if (disabledByEnv || typeof window === 'undefined') {
      lenisRef.current = null;
      return;
    }

    const lenis = new Lenis({
      duration: 1.15,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      wheelMultiplier: 0.95,
      syncTouch: false,
      respectReducedMotion: true,
      prevent: (node) => Boolean(node.closest('[data-lenis-prevent]')),
    });

    lenisRef.current = lenis;

    if (isBodyScrollLocked()) {
      lenis.stop();
    }

    const unsubscribeScroll = lenis.on('scroll', ScrollTrigger.update);
    const updateLenis = (time: number) => {
      lenis.raf(time * 1000);
    };

    gsap.ticker.add(updateLenis);
    gsap.ticker.lagSmoothing(0);

    const handleScrollLock = (event: Event) => {
      const customEvent = event as CustomEvent<{ locked?: boolean }>;
      if (customEvent.detail?.locked) {
        lenis.stop();
      } else {
        lenis.start();
      }
    };

    window.addEventListener('yng:scroll-lock', handleScrollLock);

    return () => {
      window.removeEventListener('yng:scroll-lock', handleScrollLock);
      unsubscribeScroll();
      gsap.ticker.remove(updateLenis);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, [disabledByEnv]);

  const stop = useCallback(() => {
    lenisRef.current?.stop();
  }, []);

  const start = useCallback(() => {
    if (!isBodyScrollLocked()) {
      lenisRef.current?.start();
    }
  }, []);

  const scrollTo = useCallback(
    (target: number | string | HTMLElement, options?: ScrollToOptions) => {
      if (lenisRef.current) {
        lenisRef.current.scrollTo(target, options);
        return;
      }
      if (typeof target === 'number') {
        window.scrollTo({ top: target, behavior: options?.immediate ? 'instant' : 'smooth' });
      } else if (typeof target === 'string') {
        const el = document.querySelector(target);
        if (el instanceof HTMLElement) {
          el.scrollIntoView({ behavior: options?.immediate ? 'auto' : 'smooth' });
        }
      } else {
        target.scrollIntoView({ behavior: options?.immediate ? 'auto' : 'smooth' });
      }
    },
    []
  );

  const contextValue = useMemo(
    () => ({
      isActive: !disabledByEnv,
      stop,
      start,
      scrollTo,
    }),
    [disabledByEnv, scrollTo, start, stop]
  );

  return (
    <SmoothScrollContext.Provider value={contextValue}>{children}</SmoothScrollContext.Provider>
  );
}
