import type { AccountService } from '../services/accountService.js';
import type { AuthService } from '../services/authService.js';
import type { CartService } from '../services/cartService.js';
import type { CatalogService } from '../services/catalogService.js';
import type { OrderService } from '../services/orderService.js';
import type { PricingService } from '../services/pricingService.js';
import type { RegionService } from '../services/regionService.js';
import type { TrackerService } from '../services/trackerService.js';
import type { WishlistService } from '../services/wishlistService.js';
import { accountTypeDefs, createAccountResolvers } from './modules/account.graphql.js';
import { authTypeDefs, createAuthResolvers } from './modules/auth.graphql.js';
import { cartTypeDefs, createCartResolvers } from './modules/cart.graphql.js';
import { catalogTypeDefs, createCatalogResolvers } from './modules/catalog.graphql.js';
import { createOrderResolvers, orderTypeDefs } from './modules/order.graphql.js';
import { createPricingResolvers, pricingTypeDefs } from './modules/pricing.graphql.js';
import { createRegionResolvers, regionTypeDefs } from './modules/region.graphql.js';
import { createTrackerResolvers, trackerTypeDefs } from './modules/tracker.graphql.js';
import { createWishlistResolvers, wishlistTypeDefs } from './modules/wishlist.graphql.js';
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

export const typeDefs = [
  rootTypeDefs,
  authTypeDefs,
  catalogTypeDefs,
  pricingTypeDefs,
  accountTypeDefs,
  regionTypeDefs,
  wishlistTypeDefs,
  cartTypeDefs,
  orderTypeDefs,
  trackerTypeDefs,
];

export interface GraphQLResolverDeps {
  authService?: AuthService;
  catalogService?: CatalogService;
  pricingService?: PricingService;
  accountService?: AccountService;
  regionService?: RegionService;
  wishlistService?: WishlistService;
  cartService?: CartService;
  orderService?: OrderService;
  trackerService?: TrackerService;
}

export function createGraphQLResolvers(deps: GraphQLResolverDeps = {}) {
  const authResolvers = createAuthResolvers(deps.authService);
  const catalogResolvers = createCatalogResolvers(deps.catalogService);
  const pricingResolvers = createPricingResolvers(deps.pricingService);
  const accountResolvers = createAccountResolvers(deps.accountService);
  const regionResolvers = createRegionResolvers(deps.regionService);
  const wishlistResolvers = createWishlistResolvers(deps.wishlistService);
  const cartResolvers = createCartResolvers(deps.cartService);
  const orderResolvers = createOrderResolvers(deps.orderService);
  const trackerResolvers = createTrackerResolvers(deps.trackerService);

  return {
    JSONObject: JSONObjectScalar,
    Rupiah: RupiahScalar,
    SafeInt: SafeIntScalar,
    Query: {
      _empty: () => true,
      ...authResolvers.Query,
      ...catalogResolvers.Query,
      ...pricingResolvers.Query,
      ...accountResolvers.Query,
      ...regionResolvers.Query,
      ...wishlistResolvers.Query,
      ...cartResolvers.Query,
      ...orderResolvers.Query,
      ...trackerResolvers.Query,
    },
    Mutation: {
      _empty: () => true,
      ...authResolvers.Mutation,
      ...accountResolvers.Mutation,
      ...wishlistResolvers.Mutation,
      ...cartResolvers.Mutation,
      ...orderResolvers.Mutation,
      ...trackerResolvers.Mutation,
    },
  };
}
