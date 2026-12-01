import type {
  ApiSuccessResponse,
  AppSettingsResponseDto,
  CatalogCategoryDto,
  CatalogCollectionDto,
  CatalogImageFolder,
  CatalogImageUploadDto,
  CreateCatalogCategoryDto,
  CreateCatalogCollectionDto,
  CreateFabricColorDto,
  CreateFabricDto,
  CreateGarmentModelDto,
  CreateModelColorVariantDto,
  CreatePaymentAccountDto,
  CreatePrintSizeDto,
  CreateSizeDto,
  FabricColorDto,
  FabricDto,
  GarmentModelDto,
  HardDeleteMasterResultDto,
  ModelColorVariantDto,
  PaymentAccountDto,
  PrintSizeDto,
  ReorderCatalogEntitiesDto,
  ReorderModelColorVariantsDto,
  ReplaceCategoryCollectionsDto,
  ReplaceModelFabricsDto,
  SizeDto,
  UpdateAppSettingsDto,
  UpdateCatalogCategoryDto,
  UpdateCatalogCollectionDto,
  UpdateFabricColorDto,
  UpdateFabricDto,
  UpdateGarmentModelDto,
  UpdateModelColorVariantDto,
  UpdatePaymentAccountDto,
  UpdatePrintSizeDto,
  UpdateSizeDto,
} from '@yng/shared';
import api from './api';

function buildIncludeInactiveParams(
  includeInactive: boolean
): { includeInactive: 'true' } | undefined {
  return includeInactive ? { includeInactive: 'true' } : undefined;
}

export async function uploadCatalogImage(
  file: File,
  folder: CatalogImageFolder
): Promise<CatalogImageUploadDto> {
  const formData = new FormData();
  formData.append('folder', folder);
  formData.append('image', file);

  const response = await api.post<ApiSuccessResponse<CatalogImageUploadDto>>(
    '/admin/uploads/image',
    formData,
    {
      headers: { 'Content-Type': undefined },
      timeout: 30000,
    }
  );
  return response.data.data;
}

// ── Kategori Pakaian & Size Chart ──────────────────────────────────────────
export async function listCategories(includeInactive = false): Promise<CatalogCategoryDto[]> {
  const response = await api.get<ApiSuccessResponse<CatalogCategoryDto[]>>('/admin/categories', {
    params: buildIncludeInactiveParams(includeInactive),
  });
  return response.data.data;
}

export async function createCategory(
  payload: CreateCatalogCategoryDto
): Promise<CatalogCategoryDto> {
  const response = await api.post<ApiSuccessResponse<CatalogCategoryDto>>(
    '/admin/categories',
    payload
  );
  return response.data.data;
}

export async function updateCategory(
  id: string,
  payload: UpdateCatalogCategoryDto
): Promise<CatalogCategoryDto> {
  const response = await api.patch<ApiSuccessResponse<CatalogCategoryDto>>(
    `/admin/categories/${encodeURIComponent(id)}`,
    payload
  );
  return response.data.data;
}

export async function deactivateCategory(id: string): Promise<CatalogCategoryDto> {
  const response = await api.delete<ApiSuccessResponse<CatalogCategoryDto>>(
    `/admin/categories/${encodeURIComponent(id)}`
  );
  return response.data.data;
}

export async function hardDeleteCategory(id: string): Promise<HardDeleteMasterResultDto> {
  const response = await api.delete<ApiSuccessResponse<HardDeleteMasterResultDto>>(
    `/admin/categories/${encodeURIComponent(id)}/permanent`
  );
  return response.data.data;
}

export async function reorderCategories(
  payload: ReorderCatalogEntitiesDto
): Promise<CatalogCategoryDto[]> {
  const response = await api.patch<ApiSuccessResponse<CatalogCategoryDto[]>>(
    '/admin/categories/reorder',
    payload
  );
  return response.data.data;
}

export async function replaceCategoryCollections(
  id: string,
  payload: ReplaceCategoryCollectionsDto
): Promise<CatalogCategoryDto> {
  const response = await api.put<ApiSuccessResponse<CatalogCategoryDto>>(
    `/admin/categories/${encodeURIComponent(id)}/collections`,
    payload
  );
  return response.data.data;
}

// ── Koleksi / Series ───────────────────────────────────────────────────────
export async function listCollections(includeInactive = false): Promise<CatalogCollectionDto[]> {
  const response = await api.get<ApiSuccessResponse<CatalogCollectionDto[]>>('/admin/collections', {
    params: buildIncludeInactiveParams(includeInactive),
  });
  return response.data.data;
}

export async function createCollection(
  payload: CreateCatalogCollectionDto
): Promise<CatalogCollectionDto> {
  const response = await api.post<ApiSuccessResponse<CatalogCollectionDto>>(
    '/admin/collections',
    payload
  );
  return response.data.data;
}

export async function updateCollection(
  id: string,
  payload: UpdateCatalogCollectionDto
): Promise<CatalogCollectionDto> {
  const response = await api.patch<ApiSuccessResponse<CatalogCollectionDto>>(
    `/admin/collections/${encodeURIComponent(id)}`,
    payload
  );
  return response.data.data;
}

export async function deactivateCollection(id: string): Promise<CatalogCollectionDto> {
  const response = await api.delete<ApiSuccessResponse<CatalogCollectionDto>>(
    `/admin/collections/${encodeURIComponent(id)}`
  );
  return response.data.data;
}

export async function hardDeleteCollection(id: string): Promise<HardDeleteMasterResultDto> {
  const response = await api.delete<ApiSuccessResponse<HardDeleteMasterResultDto>>(
    `/admin/collections/${encodeURIComponent(id)}/permanent`
  );
  return response.data.data;
}

export async function reorderCollections(
  payload: ReorderCatalogEntitiesDto
): Promise<CatalogCollectionDto[]> {
  const response = await api.patch<ApiSuccessResponse<CatalogCollectionDto[]>>(
    '/admin/collections/reorder',
    payload
  );
  return response.data.data;
}

// ── Model Pakaian & Relasi Bahan ───────────────────────────────────────────
export async function listModels(includeInactive = false): Promise<GarmentModelDto[]> {
  const response = await api.get<ApiSuccessResponse<GarmentModelDto[]>>('/admin/models', {
    params: buildIncludeInactiveParams(includeInactive),
  });
  return response.data.data;
}

export async function createModel(payload: CreateGarmentModelDto): Promise<GarmentModelDto> {
  const response = await api.post<ApiSuccessResponse<GarmentModelDto>>('/admin/models', payload);
  return response.data.data;
}

export async function updateModel(
  id: number,
  payload: UpdateGarmentModelDto
): Promise<GarmentModelDto> {
  const response = await api.put<ApiSuccessResponse<GarmentModelDto>>(
    `/admin/models/${id}`,
    payload
  );
  return response.data.data;
}

export async function deactivateModel(id: number): Promise<GarmentModelDto> {
  const response = await api.delete<ApiSuccessResponse<GarmentModelDto>>(`/admin/models/${id}`);
  return response.data.data;
}

export async function hardDeleteModel(id: number): Promise<HardDeleteMasterResultDto> {
  const response = await api.delete<ApiSuccessResponse<HardDeleteMasterResultDto>>(
    `/admin/models/${id}/permanent`
  );
  return response.data.data;
}

export async function replaceModelFabrics(
  id: number,
  payload: ReplaceModelFabricsDto
): Promise<GarmentModelDto> {
  const response = await api.put<ApiSuccessResponse<GarmentModelDto>>(
    `/admin/models/${id}/fabrics`,
    payload
  );
  return response.data.data;
}

// ── Varian Warna per Model ─────────────────────────────────────────────────
export async function listModelColorVariants(
  modelId: number,
  includeInactive = false
): Promise<ModelColorVariantDto[]> {
  const response = await api.get<ApiSuccessResponse<ModelColorVariantDto[]>>(
    `/admin/models/${modelId}/color-variants`,
    { params: buildIncludeInactiveParams(includeInactive) }
  );
  return response.data.data;
}

export async function createModelColorVariant(
  modelId: number,
  payload: CreateModelColorVariantDto
): Promise<ModelColorVariantDto> {
  const response = await api.post<ApiSuccessResponse<ModelColorVariantDto>>(
    `/admin/models/${modelId}/color-variants`,
    payload
  );
  return response.data.data;
}

export async function updateModelColorVariant(
  modelId: number,
  variantId: string,
  payload: UpdateModelColorVariantDto
): Promise<ModelColorVariantDto> {
  const response = await api.patch<ApiSuccessResponse<ModelColorVariantDto>>(
    `/admin/models/${modelId}/color-variants/${encodeURIComponent(variantId)}`,
    payload
  );
  return response.data.data;
}

export async function deleteModelColorVariant(
  modelId: number,
  variantId: string
): Promise<ModelColorVariantDto> {
  const response = await api.delete<ApiSuccessResponse<ModelColorVariantDto>>(
    `/admin/models/${modelId}/color-variants/${encodeURIComponent(variantId)}`
  );
  return response.data.data;
}

export async function reorderModelColorVariants(
  modelId: number,
  payload: ReorderModelColorVariantsDto
): Promise<ModelColorVariantDto[]> {
  const response = await api.patch<ApiSuccessResponse<ModelColorVariantDto[]>>(
    `/admin/models/${modelId}/color-variants/reorder`,
    payload
  );
  return response.data.data;
}

// ── Bahan & Preset Warna ───────────────────────────────────────────────────
export async function listFabrics(includeInactive = false): Promise<FabricDto[]> {
  const response = await api.get<ApiSuccessResponse<FabricDto[]>>('/admin/fabrics', {
    params: buildIncludeInactiveParams(includeInactive),
  });
  return response.data.data;
}

export async function createFabric(payload: CreateFabricDto): Promise<FabricDto> {
  const response = await api.post<ApiSuccessResponse<FabricDto>>('/admin/fabrics', payload);
  return response.data.data;
}

export async function updateFabric(id: number, payload: UpdateFabricDto): Promise<FabricDto> {
  const response = await api.put<ApiSuccessResponse<FabricDto>>(`/admin/fabrics/${id}`, payload);
  return response.data.data;
}

export async function deactivateFabric(id: number): Promise<FabricDto> {
  const response = await api.delete<ApiSuccessResponse<FabricDto>>(`/admin/fabrics/${id}`);
  return response.data.data;
}

export async function hardDeleteFabric(id: number): Promise<HardDeleteMasterResultDto> {
  const response = await api.delete<ApiSuccessResponse<HardDeleteMasterResultDto>>(
    `/admin/fabrics/${id}/permanent`
  );
  return response.data.data;
}

export async function listFabricColors(
  fabricId: number,
  includeInactive = false
): Promise<FabricColorDto[]> {
  const response = await api.get<ApiSuccessResponse<FabricColorDto[]>>(
    `/admin/fabrics/${fabricId}/colors`,
    { params: buildIncludeInactiveParams(includeInactive) }
  );
  return response.data.data;
}

export async function createFabricColor(
  fabricId: number,
  payload: CreateFabricColorDto
): Promise<FabricColorDto> {
  const response = await api.post<ApiSuccessResponse<FabricColorDto>>(
    `/admin/fabrics/${fabricId}/colors`,
    payload
  );
  return response.data.data;
}

export async function updateFabricColor(
  fabricId: number,
  colorId: number,
  payload: UpdateFabricColorDto
): Promise<FabricColorDto> {
  const response = await api.put<ApiSuccessResponse<FabricColorDto>>(
    `/admin/fabrics/${fabricId}/colors/${colorId}`,
    payload
  );
  return response.data.data;
}

export async function deactivateFabricColor(
  fabricId: number,
  colorId: number
): Promise<FabricColorDto> {
  const response = await api.delete<ApiSuccessResponse<FabricColorDto>>(
    `/admin/fabrics/${fabricId}/colors/${colorId}`
  );
  return response.data.data;
}

export async function hardDeleteFabricColor(
  fabricId: number,
  colorId: number
): Promise<HardDeleteMasterResultDto> {
  const response = await api.delete<ApiSuccessResponse<HardDeleteMasterResultDto>>(
    `/admin/fabrics/${fabricId}/colors/${colorId}/permanent`
  );
  return response.data.data;
}

// ── Ukuran ─────────────────────────────────────────────────────────────────
export async function listSizes(includeInactive = false): Promise<SizeDto[]> {
  const response = await api.get<ApiSuccessResponse<SizeDto[]>>('/admin/sizes', {
    params: buildIncludeInactiveParams(includeInactive),
  });
  return response.data.data;
}

export async function createSize(payload: CreateSizeDto): Promise<SizeDto> {
  const response = await api.post<ApiSuccessResponse<SizeDto>>('/admin/sizes', payload);
  return response.data.data;
}

export async function updateSize(id: number, payload: UpdateSizeDto): Promise<SizeDto> {
  const response = await api.put<ApiSuccessResponse<SizeDto>>(`/admin/sizes/${id}`, payload);
  return response.data.data;
}

export async function deactivateSize(id: number): Promise<SizeDto> {
  const response = await api.delete<ApiSuccessResponse<SizeDto>>(`/admin/sizes/${id}`);
  return response.data.data;
}

export async function hardDeleteSize(id: number): Promise<HardDeleteMasterResultDto> {
  const response = await api.delete<ApiSuccessResponse<HardDeleteMasterResultDto>>(
    `/admin/sizes/${id}/permanent`
  );
  return response.data.data;
}

// ── Ukuran Sablon ──────────────────────────────────────────────────────────
export async function listPrintSizes(includeInactive = false): Promise<PrintSizeDto[]> {
  const response = await api.get<ApiSuccessResponse<PrintSizeDto[]>>('/admin/print-sizes', {
    params: buildIncludeInactiveParams(includeInactive),
  });
  return response.data.data;
}

export async function createPrintSize(payload: CreatePrintSizeDto): Promise<PrintSizeDto> {
  const response = await api.post<ApiSuccessResponse<PrintSizeDto>>('/admin/print-sizes', payload);
  return response.data.data;
}

export async function updatePrintSize(
  id: number,
  payload: UpdatePrintSizeDto
): Promise<PrintSizeDto> {
  const response = await api.put<ApiSuccessResponse<PrintSizeDto>>(
    `/admin/print-sizes/${id}`,
    payload
  );
  return response.data.data;
}

export async function deactivatePrintSize(id: number): Promise<PrintSizeDto> {
  const response = await api.delete<ApiSuccessResponse<PrintSizeDto>>(`/admin/print-sizes/${id}`);
  return response.data.data;
}

export async function hardDeletePrintSize(id: number): Promise<HardDeleteMasterResultDto> {
  const response = await api.delete<ApiSuccessResponse<HardDeleteMasterResultDto>>(
    `/admin/print-sizes/${id}/permanent`
  );
  return response.data.data;
}

// ── Rekening Pembayaran & QRIS ─────────────────────────────────────────────
export async function listPaymentAccounts(includeInactive = false): Promise<PaymentAccountDto[]> {
  const response = await api.get<ApiSuccessResponse<PaymentAccountDto[]>>(
    '/admin/payment-accounts',
    { params: buildIncludeInactiveParams(includeInactive) }
  );
  return response.data.data;
}

export async function createPaymentAccount(
  payload: CreatePaymentAccountDto
): Promise<PaymentAccountDto> {
  const response = await api.post<ApiSuccessResponse<PaymentAccountDto>>(
    '/admin/payment-accounts',
    payload
  );
  return response.data.data;
}

export async function updatePaymentAccount(
  id: number,
  payload: UpdatePaymentAccountDto
): Promise<PaymentAccountDto> {
  const response = await api.put<ApiSuccessResponse<PaymentAccountDto>>(
    `/admin/payment-accounts/${id}`,
    payload
  );
  return response.data.data;
}

export async function deactivatePaymentAccount(id: number): Promise<PaymentAccountDto> {
  const response = await api.delete<ApiSuccessResponse<PaymentAccountDto>>(
    `/admin/payment-accounts/${id}`
  );
  return response.data.data;
}

// ── Pengaturan Aplikasi ────────────────────────────────────────────────────
export async function getSettings(): Promise<AppSettingsResponseDto> {
  const response = await api.get<ApiSuccessResponse<AppSettingsResponseDto>>('/admin/settings');
  return response.data.data;
}

export async function updateSettings(
  payload: UpdateAppSettingsDto
): Promise<AppSettingsResponseDto> {
  const response = await api.put<ApiSuccessResponse<AppSettingsResponseDto>>(
    '/admin/settings',
    payload
  );
  return response.data.data;
}
