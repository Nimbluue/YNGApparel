import type { ApiSuccessResponse, RegionOptionDto } from '@yng/shared';
import api from './api';

export const regionQueryKeys = {
  provinces: ['regions', 'provinces'] as const,
  regencies: (provinceId: string) => ['regions', 'regencies', provinceId] as const,
  districts: (regencyId: string) => ['regions', 'districts', regencyId] as const,
};

export async function getProvinces(): Promise<RegionOptionDto[]> {
  const response = await api.get<ApiSuccessResponse<RegionOptionDto[]>>('/regions/provinces');
  return response.data.data;
}

export async function getRegencies(provinceId: string): Promise<RegionOptionDto[]> {
  const response = await api.get<ApiSuccessResponse<RegionOptionDto[]>>(
    `/regions/regencies/${encodeURIComponent(provinceId)}`
  );
  return response.data.data;
}

export async function getDistricts(regencyId: string): Promise<RegionOptionDto[]> {
  const response = await api.get<ApiSuccessResponse<RegionOptionDto[]>>(
    `/regions/districts/${encodeURIComponent(regencyId)}`
  );
  return response.data.data;
}
