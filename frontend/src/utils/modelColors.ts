import {
  MODEL_COLOR_MODE,
  type ModelColorVariantDto,
  type PublicGarmentModelDto,
} from '@yng/shared';

export function slugifyColorKey(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[\s/_]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function findMatchingColorVariant(
  variants: readonly ModelColorVariantDto[],
  rawQuery: string | null | undefined
): ModelColorVariantDto | null {
  if (!rawQuery) return null;
  const trimmed = rawQuery.trim().toLowerCase();
  if (!trimmed) return null;
  const slugQuery = slugifyColorKey(rawQuery);

  return (
    variants.find(
      (variant) =>
        variant.name.trim().toLowerCase() === trimmed ||
        (slugQuery.length > 0 && slugifyColorKey(variant.name) === slugQuery)
    ) ?? null
  );
}

export function resolveModelColorImageUrl(
  model: Pick<PublicGarmentModelDto, 'colorMode' | 'imageUrl' | 'colorVariants'> | null | undefined,
  colorName: string | null | undefined
): string | null {
  if (!model) return null;
  if (model.colorMode === MODEL_COLOR_MODE.VARIANTS && colorName) {
    const matched = findMatchingColorVariant(model.colorVariants, colorName);
    if (matched?.imageUrl) {
      return matched.imageUrl;
    }
  }
  return model.imageUrl ?? null;
}
