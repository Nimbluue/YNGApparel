import { useQuery } from '@tanstack/react-query';
import { ArrowRight, ArrowUpRight, MapPin, MessageCircle } from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { catalogQueryKeys, getCatalogCategories } from '../../services/catalogService';
import { BrandEssentialLogo } from './BrandEssentialLogo';

export interface FooterProps {
  dpPercent?: number;
  waHref?: string | null;
}

const FALLBACK_CATEGORIES = [
  { slug: 't-shirt', name: 'T-Shirt' },
  { slug: 'hoodie', name: 'Hoodie' },
  { slug: 'sweatshirt', name: 'Sweatshirt' },
];

/**
 * Footer editorial 4-kolom Deep Obsidian (#111111) dengan proporsi simetris flagship,
 * tipografi Inter + Geist yang bersih, tautan kategori langsung, dan ikon tipis.
 */
export function Footer({ dpPercent = 70, waHref = null }: FooterProps) {
  const { t } = useLanguage();
  const currentYear = new Date().getFullYear();

  const categoriesQuery = useQuery({
    queryKey: catalogQueryKeys.categories,
    queryFn: getCatalogCategories,
    retry: false,
  });

  const categoryLinks = useMemo(() => {
    const raw = categoriesQuery.data ?? [];
    if (raw.length === 0) return FALLBACK_CATEGORIES;
    return [...raw]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .slice(0, 5)
      .map((cat) => ({ slug: cat.slug, name: cat.name }));
  }, [categoriesQuery.data]);

  const paymentAndShippingBadges = [
    t('footer.paymentQris'),
    t('footer.paymentBank'),
    t('footer.dpBadge', { percent: dpPercent }),
    'JNE',
    'J&T',
    'SiCepat',
    t('footer.pickupStudio'),
  ];

  return (
    <footer className="border-t border-white/10 bg-obsidian text-white">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-14">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-12">
          {/* Kolom 1: Brand, Deskripsi Singkat Studio, & Kontak Cepat */}
          <div className="space-y-4 lg:col-span-4">
            <Link
              to="/"
              className="inline-flex items-center rounded-sm focus:outline-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white"
            >
              <BrandEssentialLogo tone="dark" />
            </Link>

            <p className="max-w-xs text-sm leading-relaxed text-neutral-300">
              {t('footer.brandDesc')}
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              {waHref ? (
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[36px] items-center gap-2 font-sans text-xs font-medium text-neutral-300 transition-colors duration-[180ms] hover:text-white"
                >
                  <MessageCircle size={15} strokeWidth={1.5} aria-hidden="true" />
                  <span>{t('footer.whatsappStudio')}</span>
                </a>
              ) : null}

              <a
                href="https://instagram.com/yng.apparel.official"
                target="_blank"
                rel="noopener noreferrer"
                className="group inline-flex min-h-[36px] items-center gap-1.5 font-sans text-xs font-medium text-neutral-300 transition-colors duration-[180ms] hover:text-white"
              >
                <span>@yng.apparel.official</span>
                <ArrowUpRight
                  size={14}
                  strokeWidth={1.5}
                  aria-hidden="true"
                  className="transition-transform duration-[180ms] group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                />
              </a>
            </div>
          </div>

          {/* Kolom 2: Navigasi Utama Vertikal */}
          <div className="space-y-3.5 lg:col-span-2">
            <h2 className="font-sans text-xs font-semibold uppercase tracking-[0.1em] text-neutral-400">
              {t('footer.navTitle')}
            </h2>
            <nav aria-label={t('footer.navTitle')}>
              <ul className="space-y-2 text-sm text-neutral-300">
                <li>
                  <Link to="/" className="transition-colors duration-[180ms] hover:text-white">
                    {t('nav.home')}
                  </Link>
                </li>
                <li>
                  <Link
                    to="/custom-lab"
                    className="transition-colors duration-[180ms] hover:text-white"
                  >
                    {t('nav.customLab')}
                  </Link>
                </li>
                <li>
                  <Link
                    to="/katalog"
                    className="transition-colors duration-[180ms] hover:text-white"
                  >
                    {t('breadcrumb.catalog')}
                  </Link>
                </li>
                <li>
                  <Link
                    to="/wishlist"
                    className="transition-colors duration-[180ms] hover:text-white"
                  >
                    {t('tooltip.wishlist')}
                  </Link>
                </li>
                <li>
                  <Link to="/lacak" className="transition-colors duration-[180ms] hover:text-white">
                    {t('nav.trackInvoice')}
                  </Link>
                </li>
                <li>
                  <Link to="/akun" className="transition-colors duration-[180ms] hover:text-white">
                    {t('tooltip.account')}
                  </Link>
                </li>
              </ul>
            </nav>
          </div>

          {/* Kolom 3: Kategori Langsung ke Filter Katalog */}
          <div className="space-y-3.5 lg:col-span-3">
            <h2 className="font-sans text-xs font-semibold uppercase tracking-[0.1em] text-neutral-400">
              {t('footer.categoriesTitle')}
            </h2>
            <ul className="space-y-2 text-sm text-neutral-300">
              {categoryLinks.map((category) => (
                <li key={category.slug}>
                  <Link
                    to={`/katalog?kategori=${encodeURIComponent(category.slug)}`}
                    className="transition-colors duration-[180ms] hover:text-white"
                  >
                    {category.name}
                  </Link>
                </li>
              ))}
              <li className="pt-1">
                <Link
                  to="/katalog"
                  className="group inline-flex items-center gap-1.5 font-sans text-xs font-semibold uppercase tracking-[0.08em] text-white transition-colors duration-[180ms] hover:text-neutral-200"
                >
                  <span>{t('footer.allModels')}</span>
                  <ArrowRight
                    size={13}
                    strokeWidth={1.75}
                    aria-hidden="true"
                    className="transition-transform duration-[180ms] group-hover:translate-x-[3px]"
                  />
                </Link>
              </li>
            </ul>
          </div>

          {/* Kolom 4: Pembayaran & Pengiriman */}
          <div className="space-y-3.5 lg:col-span-3">
            <h2 className="font-sans text-xs font-semibold uppercase tracking-[0.1em] text-neutral-400">
              {t('footer.paymentShippingTitle')}
            </h2>
            <div className="flex flex-wrap gap-2">
              {paymentAndShippingBadges.map((badge) => (
                <span
                  key={badge}
                  className="inline-flex items-center rounded-sm border border-white/15 bg-white/[0.04] px-2.5 py-1 font-sans text-xs font-medium text-neutral-200"
                >
                  {badge}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Bar */}
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 py-5 pl-4 pr-16 text-xs text-neutral-400 sm:flex-row sm:items-center sm:justify-between sm:pl-6 sm:pr-20 lg:pl-8 lg:pr-20">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <p>
              © {currentYear} YNG Apparel. {t('footer.rights')}
            </p>
            <nav aria-label="Legal" className="flex items-center gap-3 text-neutral-300">
              <Link
                to="/kebijakan-privasi"
                className="underline decoration-white/25 underline-offset-4 transition-colors duration-[180ms] hover:text-white hover:decoration-white"
              >
                {t('footer.privacyPolicy')}
              </Link>
              <span aria-hidden="true" className="text-white/25">
                ·
              </span>
              <Link
                to="/syarat-ketentuan"
                className="underline decoration-white/25 underline-offset-4 transition-colors duration-[180ms] hover:text-white hover:decoration-white"
              >
                {t('footer.termsOfService')}
              </Link>
            </nav>
          </div>
          <p className="inline-flex items-center gap-1.5">
            <MapPin size={13} strokeWidth={1.5} aria-hidden="true" className="text-neutral-400" />
            <span>{t('footer.location')}</span>
          </p>
        </div>
      </div>
    </footer>
  );
}
