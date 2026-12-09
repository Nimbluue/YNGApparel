import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * Mengatur posisi gulir kembali ke atas halaman setiap kali pathname berubah,
 * sambil tetap menghormati hash anchor jika tersedia pada URL.
 */
export function ScrollToTop() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash && hash.length > 1) {
      const targetId = decodeURIComponent(hash.slice(1));
      const targetEl = document.getElementById(targetId);
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'auto' });
        return;
      }
    }

    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname, hash]);

  return null;
}
