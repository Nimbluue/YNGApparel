import { BRAND_LOGO_ESSENTIAL_URL } from '../../utils/brandAssets';

export interface BrandEssentialLogoProps {
  tone?: 'dark' | 'light';
}

/**
 * Logo wordmark YNG essential (`Y N G`) tanpa kotak latar putih, dirender inverted putih tajam di atas Obsidian gelap.
 */
export function BrandEssentialLogo({ tone = 'dark' }: BrandEssentialLogoProps) {
  return (
    <span className="inline-flex h-9 w-24 shrink-0 items-center justify-center overflow-hidden sm:h-10 sm:w-28">
      <img
        src={BRAND_LOGO_ESSENTIAL_URL}
        alt="Logo YNG Apparel"
        className={`h-full w-full scale-[1.35] object-cover object-center contrast-125 ${
          tone === 'dark' ? 'invert mix-blend-screen' : 'mix-blend-multiply'
        }`}
      />
    </span>
  );
}
