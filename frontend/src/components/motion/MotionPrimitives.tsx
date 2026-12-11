import { motion } from 'framer-motion';
import type { ReactNode } from 'react';
import { PAGE_TRANSITION, REVEAL_VIEWPORT, STUDIO_EASE } from '../../utils/motion';

export interface PageTransitionProps {
  children: ReactNode;
  className?: string;
}

/**
 * Transisi masuk rute halaman universal (Guest, Customer, dan Admin).
 */
export function PageTransition({ children, className }: PageTransitionProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={PAGE_TRANSITION}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export interface ScrollRevealProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  y?: number;
}

/**
 * Animasi reveal seksi saat memasuki viewport (`once: true, amount: 0.12`).
 */
export function ScrollReveal({ children, className, delay = 0, y = 12 }: ScrollRevealProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={REVEAL_VIEWPORT}
      transition={{ duration: 0.38, delay, ease: STUDIO_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
