import { createContext, useContext } from 'react';
import type { ScrollToOptions } from 'lenis';

export interface SmoothScrollContextValue {
  isActive: boolean;
  stop: () => void;
  start: () => void;
  scrollTo: (target: number | string | HTMLElement, options?: ScrollToOptions) => void;
}

const NOOP_CONTEXT: SmoothScrollContextValue = {
  isActive: false,
  stop: () => undefined,
  start: () => undefined,
  scrollTo: () => undefined,
};

export const SmoothScrollContext = createContext<SmoothScrollContextValue>(NOOP_CONTEXT);

export function useSmoothScroll(): SmoothScrollContextValue {
  return useContext(SmoothScrollContext);
}
