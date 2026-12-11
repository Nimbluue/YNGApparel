import type { AuthUserDto, UserAddressDto } from '@yng/shared';
import {
  addressUuidParamSchema,
  createAddressBodySchema,
  deactivateMyAccountBodySchema,
  updateAddressBodySchema,
  updateProfileBodySchema,
} from '../../controllers/accountController.js';
import { clearAuthCookie } from '../../middleware/auth.js';
import accountService, { type AccountService } from '../../services/accountService.js';
import { requireGraphQLAuth, type GraphQLContext } from '../context.js';

export const accountTypeDefs = `#graphql
  type UserAddress {
    addressUuid: String!
    label: String!
    recipientName: String!
    recipientWhatsapp: String!
    provinceName: String!
    cityName: String!
    districtName: String!
    postalCode: String!
    fullAddress: String!
    isDefault: Boolean!
    createdAt: String!
    updatedAt: String!
  }

  input UpdateProfileInput {
    fullName: String
    whatsapp: String
  }

  input DeactivateAccountInput {
    currentPassword: String
    confirmationText: String
  }

  input CreateUserAddressInput {
    label: String!
    recipientName: String!
    recipientWhatsapp: String!
    provinceName: String!
    cityName: String!
    districtName: String!
    postalCode: String!
    fullAddress: String!
    isDefault: Boolean
  }

  input UpdateUserAddressInput {
    label: String
    recipientName: String
    recipientWhatsapp: String
    provinceName: String
    cityName: String
    districtName: String
    postalCode: String
    fullAddress: String
    isDefault: Boolean
  }

  extend type Query {
    myAddresses: [UserAddress!]!
  }

  extend type Mutation {
    updateProfile(input: UpdateProfileInput!): AuthUser!
    deactivateAccount(input: DeactivateAccountInput!): Boolean!
    deactivateMyAccount(input: DeactivateAccountInput!): Boolean!
    createAddress(input: CreateUserAddressInput!): UserAddress!
    updateAddress(addressUuid: String!, input: UpdateUserAddressInput!): UserAddress!
    deleteAddress(addressUuid: String!): Boolean!
  }
`;

function toPlainObject(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (value !== undefined) {
      result[key] = value;
    }
  }
  return result;
}

export function createAccountResolvers(service: AccountService = accountService) {
  return {
    Query: {
      myAddresses: async (
        _parent: unknown,
        _args: unknown,
        ctx: GraphQLContext
      ): Promise<UserAddressDto[]> => {
        const user = requireGraphQLAuth(ctx);
        ctx.res.setHeader('Cache-Control', 'no-store');
        return service.listAddresses(user.id);
      },
    },

    Mutation: {
      updateProfile: async (
        _parent: unknown,
        args: { input: unknown },
        ctx: GraphQLContext
      ): Promise<AuthUserDto> => {
        const user = requireGraphQLAuth(ctx);
        ctx.res.setHeader('Cache-Control', 'no-store');
        const raw = toPlainObject(args.input);
        if (raw.fullName === null) {
          delete raw.fullName;
        }
        const parsed = updateProfileBodySchema.parse(raw);
        return service.updateProfile(user, parsed);
      },

      deactivateAccount: async (
        _parent: unknown,
        args: { input: unknown },
        ctx: GraphQLContext
      ): Promise<boolean> => {
        const user = requireGraphQLAuth(ctx);
        ctx.res.setHeader('Cache-Control', 'no-store');
        const parsed = deactivateMyAccountBodySchema.parse(toPlainObject(args.input));
        await service.deactivateMyAccount(user, parsed);
        clearAuthCookie(ctx.res);
        return true;
      },

      deactivateMyAccount: async (
        _parent: unknown,
        args: { input: unknown },
        ctx: GraphQLContext
      ): Promise<boolean> => {
        const user = requireGraphQLAuth(ctx);
        ctx.res.setHeader('Cache-Control', 'no-store');
        const parsed = deactivateMyAccountBodySchema.parse(toPlainObject(args.input));
        await service.deactivateMyAccount(user, parsed);
        clearAuthCookie(ctx.res);
        return true;
      },

      createAddress: async (
        _parent: unknown,
        args: { input: unknown },
        ctx: GraphQLContext
      ): Promise<UserAddressDto> => {
        const user = requireGraphQLAuth(ctx);
        ctx.res.setHeader('Cache-Control', 'no-store');
        const raw = toPlainObject(args.input);
        if (raw.isDefault === null) {
          delete raw.isDefault;
        }
        const parsed = createAddressBodySchema.parse(raw);
        return service.createAddress(user.id, parsed);
      },

      updateAddress: async (
        _parent: unknown,
        args: { addressUuid: string; input: unknown },
        ctx: GraphQLContext
      ): Promise<UserAddressDto> => {
        const user = requireGraphQLAuth(ctx);
        ctx.res.setHeader('Cache-Control', 'no-store');
        const { addressUuid } = addressUuidParamSchema.parse({ addressUuid: args.addressUuid });
        const raw = toPlainObject(args.input);
        for (const [key, value] of Object.entries(raw)) {
          if (value === null) {
            delete raw[key];
          }
        }
        const parsed = updateAddressBodySchema.parse(raw);
        return service.updateAddress(user.id, addressUuid, parsed);
      },

      deleteAddress: async (
        _parent: unknown,
        args: { addressUuid: string },
        ctx: GraphQLContext
      ): Promise<boolean> => {
        const user = requireGraphQLAuth(ctx);
        ctx.res.setHeader('Cache-Control', 'no-store');
        const { addressUuid } = addressUuidParamSchema.parse({ addressUuid: args.addressUuid });
        await service.deleteAddress(user.id, addressUuid);
        return true;
      },
    },
  };
}
