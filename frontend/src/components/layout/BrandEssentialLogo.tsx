import { BRAND_LOGO_ESSENTIAL_URL } from '../../utils/brandAssets';

/**
 * Logo wordmark YNG essential (`Y N G`) dengan proporsi seragam untuk header publik dan admin.
 */
export function BrandEssentialLogo() {
  return (
    <span className="inline-flex h-9 w-24 shrink-0 items-center justify-center overflow-hidden rounded-sm bg-white sm:h-10 sm:w-28">
      <img
        src={BRAND_LOGO_ESSENTIAL_URL}
        alt="Logo YNG Apparel"
        className="h-full w-full scale-[1.35] object-cover object-center"
      />
    </span>
  );
}
