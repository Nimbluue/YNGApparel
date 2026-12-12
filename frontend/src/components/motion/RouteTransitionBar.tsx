import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { STUDIO_EASE } from '../../utils/motion';

/**
 * Garis progres tipis 2px aksen merah YNG di tepi paling atas viewport
 * yang meluncur halus setiap rute publik berpindah.
 */
export function RouteTransitionBar() {
  const { pathname } = useLocation();
  const prefersReducedMotion = useReducedMotion();
  const isInitialMountRef = useRef(true);
  const [transitionToken, setTransitionToken] = useState(0);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      return;
    }

    if (prefersReducedMotion) {
      return;
    }

    setTransitionToken((prev) => prev + 1);
    setVisible(true);

    const timer = window.setTimeout(() => {
      setVisible(false);
    }, 460);

    return () => window.clearTimeout(timer);
  }, [pathname, prefersReducedMotion]);

  if (prefersReducedMotion) {
    return null;
  }

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-[1050] h-[2px]">
      <AnimatePresence>
        {visible ? (
          <motion.div
            key={transitionToken}
            initial={{ scaleX: 0, opacity: 1 }}
            animate={{ scaleX: [0, 0.85, 1], opacity: [1, 1, 0] }}
            exit={{ opacity: 0 }}
            transition={{
              duration: 0.44,
              times: [0, 0.68, 1],
              ease: STUDIO_EASE,
            }}
            className="h-full w-full origin-left bg-crimson will-change-transform"
          />
        ) : null}
      </AnimatePresence>
    </div>
  );
}
