import type { RegionOptionDto } from '@yng/shared';
import { z } from 'zod';
import regionService, { type RegionService } from '../../services/regionService.js';

const regionIdSchema = z
  .string({
    required_error: 'Parameter ID wilayah wajib diisi.',
    invalid_type_error: 'Parameter ID wilayah harus berupa teks.',
  })
  .trim()
  .regex(/^\d{1,10}$/, 'Parameter ID wilayah tidak valid.');

export const regionTypeDefs = `#graphql
  type RegionOption {
    id: String!
    name: String!
  }

  extend type Query {
    regionProvinces: [RegionOption!]!
    regionRegencies(provinceId: String!): [RegionOption!]!
    regionDistricts(regencyId: String!): [RegionOption!]!
  }
`;

export function createRegionResolvers(service: RegionService = regionService) {
  return {
    Query: {
      regionProvinces: async (): Promise<RegionOptionDto[]> => {
        return service.listProvinces();
      },

      regionRegencies: async (
        _parent: unknown,
        args: { provinceId: string }
      ): Promise<RegionOptionDto[]> => {
        const provinceId = regionIdSchema.parse(args.provinceId);
        return service.listRegencies(provinceId);
      },

      regionDistricts: async (
        _parent: unknown,
        args: { regencyId: string }
      ): Promise<RegionOptionDto[]> => {
        const regencyId = regionIdSchema.parse(args.regencyId);
        return service.listDistricts(regencyId);
      },
    },
  };
}
