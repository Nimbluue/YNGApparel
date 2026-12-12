import type { MasterExtraDto, PricelistMatrixCellDto, Rupiah } from '@yng/shared';
import { AppError } from '../middleware/errorHandler.js';
import defaultPricelistModel, { type PricelistModel } from '../models/pricelistModel.js';

/**
 * Service terpisah untuk manajemen Matriks Harga & Extra pada Admin Master Data
 * dan pembacaan pricelist publik, agar kontrak CatalogService/AdminMasterService eksisting
 * tetap 100% backward-compatible.
 */
export function createPricelistCatalogService(model: PricelistModel = defaultPricelistModel) {
  return {
    getPublicPricelist() {
      return model.getPublicPricelist();
    },

    listPublicExtras(): Promise<MasterExtraDto[]> {
      return model.listExtras(false);
    },

    listPricelistFabrics(): Promise<
      { id: number; name: string; slug: string | null; cellCount: number }[]
    > {
      return model.listMatrixFabrics();
    },

    listPricelistMatrix(fabricId: number): Promise<PricelistMatrixCellDto[]> {
      return model.listMatrixForFabric(fabricId);
    },

    async updatePricelistCell(input: {
      fabricId: number;
      sizeCode: string;
      printCode: string;
      retailPrice: Rupiah | null;
      wholesale12Price: Rupiah | null;
      isAvailable: boolean;
    }): Promise<PricelistMatrixCellDto> {
      const updated = await model.updateMatrixCell(input);
      if (!updated) {
        throw new AppError(
          `Sel pricelist untuk ukuran "${input.sizeCode}" & sablon "${input.printCode}" tidak ditemukan.`,
          404
        );
      }
      return updated;
    },

    async updatePrintWholesale(id: number, wholesale12Plus: Rupiah | null): Promise<boolean> {
      const ok = await model.updatePrintWholesale(id, wholesale12Plus);
      if (!ok) {
        throw new AppError('Ukuran sablon tidak ditemukan.', 404);
      }
      return true;
    },

    listMasterExtras(includeInactive: boolean): Promise<MasterExtraDto[]> {
      return model.listExtras(includeInactive);
    },

    async createMasterExtra(input: Omit<MasterExtraDto, 'id'>): Promise<MasterExtraDto> {
      try {
        return await model.createExtra(input);
      } catch (err: unknown) {
        const pgErr = err as { code?: string };
        if (pgErr.code === '23505') {
          throw new AppError(`Slug item Extra "${input.slug}" sudah terdaftar.`, 409);
        }
        throw err;
      }
    },

    async updateMasterExtra(
      id: number,
      input: Omit<MasterExtraDto, 'id' | 'slug'>
    ): Promise<MasterExtraDto> {
      const updated = await model.updateExtra(id, input);
      if (!updated) {
        throw new AppError('Item Extra tidak ditemukan.', 404);
      }
      return updated;
    },
  };
}

export type PricelistCatalogService = ReturnType<typeof createPricelistCatalogService>;

export const pricelistCatalogService = createPricelistCatalogService();

export default pricelistCatalogService;
