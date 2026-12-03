import type { AuthService } from '../services/authService.js';
import type { CatalogService } from '../services/catalogService.js';
import type { PricingService } from '../services/pricingService.js';
import { authTypeDefs, createAuthResolvers } from './modules/auth.graphql.js';
import { catalogTypeDefs, createCatalogResolvers } from './modules/catalog.graphql.js';
import { createPricingResolvers, pricingTypeDefs } from './modules/pricing.graphql.js';
import { JSONObjectScalar, RupiahScalar, SafeIntScalar } from './scalars.js';

const rootTypeDefs = `#graphql
  scalar JSONObject
  scalar Rupiah
  scalar SafeInt

  type Query {
    _empty: Boolean
  }

  type Mutation {
    _empty: Boolean
  }
`;

export const typeDefs = [rootTypeDefs, authTypeDefs, catalogTypeDefs, pricingTypeDefs];

export interface GraphQLResolverDeps {
  authService?: AuthService;
  catalogService?: CatalogService;
  pricingService?: PricingService;
}

export function createGraphQLResolvers(deps: GraphQLResolverDeps = {}) {
  const authResolvers = createAuthResolvers(deps.authService);
  const catalogResolvers = createCatalogResolvers(deps.catalogService);
  const pricingResolvers = createPricingResolvers(deps.pricingService);

  return {
    JSONObject: JSONObjectScalar,
    Rupiah: RupiahScalar,
    SafeInt: SafeIntScalar,
    Query: {
      _empty: () => true,
      ...authResolvers.Query,
      ...catalogResolvers.Query,
      ...pricingResolvers.Query,
    },
    Mutation: {
      _empty: () => true,
      ...authResolvers.Mutation,
    },
  };
}
