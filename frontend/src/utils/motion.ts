/**
 * Konstanta dan preset kurva motion arsitektural untuk Architectural Flush-Rail Studio.
 */
export const STUDIO_EASE = [0.22, 1, 0.36, 1] as const;

export const STUDIO_DURATION = 0.32;

export const TAB_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 34,
};

export const PAGE_TRANSITION = {
  duration: STUDIO_DURATION,
  ease: STUDIO_EASE,
} as const;

export const REVEAL_TRANSITION = {
  duration: 0.38,
  ease: STUDIO_EASE,
} as const;

export const PANEL_TRANSITION = {
  duration: 0.2,
  ease: STUDIO_EASE,
} as const;

export const DRAWER_TRANSITION = {
  duration: 0.28,
  ease: STUDIO_EASE,
} as const;

export const ACCORDION_TRANSITION = {
  duration: 0.22,
  ease: STUDIO_EASE,
} as const;

export const IMAGE_CROSSFADE_TRANSITION = {
  duration: 0.34,
  ease: STUDIO_EASE,
} as const;

export const REVEAL_VIEWPORT = {
  once: true,
  amount: 0.12,
} as const;
