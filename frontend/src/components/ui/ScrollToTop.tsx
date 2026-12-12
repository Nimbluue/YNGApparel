import Lenis from 'lenis';
import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * Mengatur posisi gulir kembali ke atas halaman setiap kali pathname berubah,
 * sambil tetap menghormati hash anchor dan menyinkronkan posisi Lenis jika aktif.
 */
export function ScrollToTop() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    const activeLenis =
      typeof document !== 'undefined' ? Lenis.get(document.documentElement) : undefined;

    if (hash && hash.length > 1) {
      const targetId = decodeURIComponent(hash.slice(1));
      const targetEl = document.getElementById(targetId);
      if (targetEl) {
        if (activeLenis) {
          activeLenis.scrollTo(targetEl, { immediate: true, force: true });
        } else {
          targetEl.scrollIntoView({ behavior: 'auto' });
        }
        return;
      }
    }

    // Untuk rute publik, reset scroll ke atas dijalankan di PublicLayout `onExitComplete`
    // agar halaman keluar tidak melompat ke atas sebelum animasi exit selesai.
    if (!pathname.startsWith('/admin')) {
      return;
    }

    if (activeLenis) {
      activeLenis.scrollTo(0, { immediate: true, force: true });
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname, hash]);

  return null;
}
