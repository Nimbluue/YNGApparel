import { useEffect } from 'react';

let activeLockCount = 0;
let savedBodyOverflow = '';

export function isBodyScrollLocked(): boolean {
  return activeLockCount > 0;
}

function dispatchScrollLockEvent(locked: boolean): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<{ locked: boolean }>('yng:scroll-lock', {
      detail: { locked },
    })
  );
}

/**
 * Mengunci scroll vertikal pada `document.body` dengan reference counting
 * agar beberapa modal/drawer bertumpuk aman dan otomatis memberi sinyal ke Lenis SmoothScrollProvider.
 */
export function useBodyScrollLock(locked: boolean): void {
  useEffect(() => {
    if (!locked || typeof document === 'undefined') return;

    if (activeLockCount === 0) {
      savedBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      document.documentElement.dataset.scrollLocked = 'true';
      dispatchScrollLockEvent(true);
    }
    activeLockCount += 1;

    return () => {
      activeLockCount = Math.max(0, activeLockCount - 1);
      if (activeLockCount === 0) {
        document.body.style.overflow = savedBodyOverflow;
        delete document.documentElement.dataset.scrollLocked;
        dispatchScrollLockEvent(false);
      }
    };
  }, [locked]);
}
