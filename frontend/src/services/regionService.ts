import type { RegionOptionDto } from '@yng/shared';
import { graphqlRequest } from './graphqlClient';

export const regionQueryKeys = {
  provinces: ['regions', 'provinces'] as const,
  regencies: (provinceId: string) => ['regions', 'regencies', provinceId] as const,
  districts: (regencyId: string) => ['regions', 'districts', regencyId] as const,
};

const REGION_PROVINCES_QUERY = `
  query RegionProvinces {
    regionProvinces {
      id
      name
    }
  }
`;

const REGION_REGENCIES_QUERY = `
  query RegionRegencies($provinceId: String!) {
    regionRegencies(provinceId: $provinceId) {
      id
      name
    }
  }
`;

const REGION_DISTRICTS_QUERY = `
  query RegionDistricts($regencyId: String!) {
    regionDistricts(regencyId: $regencyId) {
      id
      name
    }
  }
`;

export async function getProvinces(): Promise<RegionOptionDto[]> {
  const data = await graphqlRequest<{ regionProvinces: RegionOptionDto[] }>({
    operationName: 'RegionProvinces',
    query: REGION_PROVINCES_QUERY,
  });
  return data.regionProvinces;
}

export async function getRegencies(provinceId: string): Promise<RegionOptionDto[]> {
  const data = await graphqlRequest<{ regionRegencies: RegionOptionDto[] }, { provinceId: string }>(
    {
      operationName: 'RegionRegencies',
      query: REGION_REGENCIES_QUERY,
      variables: { provinceId },
    }
  );
  return data.regionRegencies;
}

export async function getDistricts(regencyId: string): Promise<RegionOptionDto[]> {
  const data = await graphqlRequest<{ regionDistricts: RegionOptionDto[] }, { regencyId: string }>({
    operationName: 'RegionDistricts',
    query: REGION_DISTRICTS_QUERY,
    variables: { regencyId },
  });
  return data.regionDistricts;
}
