import type { AccountService } from '../services/accountService.js';
import type { AdminMasterService } from '../services/adminMasterService.js';
import type { AdminOrderService } from '../services/adminOrderService.js';
import type { AdminReportService } from '../services/adminReportService.js';
import type { AdminTeamService } from '../services/adminTeamService.js';
import type { AuditLogService } from '../services/auditLogService.js';
import type { AuthService } from '../services/authService.js';
import type { CartService } from '../services/cartService.js';
import type { CatalogService } from '../services/catalogService.js';
import type { GoogleAuthService } from '../services/googleAuthService.js';
import type { NotificationService } from '../services/notificationService.js';
import type { OrderService } from '../services/orderService.js';
import type { PricingService } from '../services/pricingService.js';
import type { RegionService } from '../services/regionService.js';
import type { ReviewService } from '../services/reviewService.js';
import type { ShippingService } from '../services/shippingService.js';
import type { TrackerService } from '../services/trackerService.js';
import type { TurnstileService } from '../services/turnstileService.js';
import type { WebPushService } from '../services/webPushService.js';
import type { WishlistService } from '../services/wishlistService.js';
import { accountTypeDefs, createAccountResolvers } from './modules/account.graphql.js';
import { adminMasterTypeDefs, createAdminMasterResolvers } from './modules/adminMaster.graphql.js';
import { adminOrderTypeDefs, createAdminOrderResolvers } from './modules/adminOrder.graphql.js';
import { adminReportTypeDefs, createAdminReportResolvers } from './modules/adminReport.graphql.js';
import { adminTeamTypeDefs, createAdminTeamResolvers } from './modules/adminTeam.graphql.js';
import { authTypeDefs, createAuthResolvers } from './modules/auth.graphql.js';
import { cartTypeDefs, createCartResolvers } from './modules/cart.graphql.js';
import { catalogTypeDefs, createCatalogResolvers } from './modules/catalog.graphql.js';
import {
  createNotificationResolvers,
  notificationTypeDefs,
} from './modules/notification.graphql.js';
import { createOrderResolvers, orderTypeDefs } from './modules/order.graphql.js';
import { createPricingResolvers, pricingTypeDefs } from './modules/pricing.graphql.js';
import { createRegionResolvers, regionTypeDefs } from './modules/region.graphql.js';
import { createReviewResolvers, reviewTypeDefs } from './modules/review.graphql.js';
import { createShippingResolvers, shippingTypeDefs } from './modules/shipping.graphql.js';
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
  shippingTypeDefs,
  orderTypeDefs,
  reviewTypeDefs,
  trackerTypeDefs,
  adminMasterTypeDefs,
  adminOrderTypeDefs,
  adminReportTypeDefs,
  adminTeamTypeDefs,
  notificationTypeDefs,
];

export interface GraphQLResolverDeps {
  authService?: AuthService;
  googleAuthService?: GoogleAuthService;
  turnstileService?: TurnstileService;
  catalogService?: CatalogService;
  pricingService?: PricingService;
  accountService?: AccountService;
  regionService?: RegionService;
  wishlistService?: WishlistService;
  cartService?: CartService;
  shippingService?: ShippingService;
  orderService?: OrderService;
  reviewService?: ReviewService;
  trackerService?: TrackerService;
  adminMasterService?: AdminMasterService;
  adminOrderService?: AdminOrderService;
  adminReportService?: AdminReportService;
  adminTeamService?: AdminTeamService;
  auditLogService?: AuditLogService;
  notificationService?: NotificationService;
  webPushService?: WebPushService;
}

export function createGraphQLResolvers(deps: GraphQLResolverDeps = {}) {
  const authResolvers = createAuthResolvers(
    deps.authService,
    deps.googleAuthService,
    deps.turnstileService
  );
  const catalogResolvers = createCatalogResolvers(deps.catalogService);
  const pricingResolvers = createPricingResolvers(deps.pricingService);
  const accountResolvers = createAccountResolvers(deps.accountService);
  const regionResolvers = createRegionResolvers(deps.regionService);
  const wishlistResolvers = createWishlistResolvers(deps.wishlistService);
  const cartResolvers = createCartResolvers(deps.cartService);
  const shippingResolvers = createShippingResolvers(deps.shippingService);
  const orderResolvers = createOrderResolvers(deps.orderService);
  const reviewResolvers = createReviewResolvers(deps.reviewService);
  const trackerResolvers = createTrackerResolvers(deps.trackerService);
  const adminMasterResolvers = createAdminMasterResolvers(
    deps.adminMasterService,
    deps.auditLogService
  );
  const adminOrderResolvers = createAdminOrderResolvers(deps.adminOrderService);
  const adminReportResolvers = createAdminReportResolvers(deps.adminReportService);
  const adminTeamResolvers = createAdminTeamResolvers(deps.adminTeamService, deps.auditLogService);
  const notificationResolvers = createNotificationResolvers(
    deps.notificationService,
    deps.webPushService
  );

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
      ...shippingResolvers.Query,
      ...orderResolvers.Query,
      ...reviewResolvers.Query,
      ...trackerResolvers.Query,
      ...adminMasterResolvers.Query,
      ...adminOrderResolvers.Query,
      ...adminReportResolvers.Query,
      ...adminTeamResolvers.Query,
      ...notificationResolvers.Query,
    },
    Mutation: {
      _empty: () => true,
      ...authResolvers.Mutation,
      ...accountResolvers.Mutation,
      ...wishlistResolvers.Mutation,
      ...cartResolvers.Mutation,
      ...orderResolvers.Mutation,
      ...reviewResolvers.Mutation,
      ...trackerResolvers.Mutation,
      ...adminMasterResolvers.Mutation,
      ...adminOrderResolvers.Mutation,
      ...adminTeamResolvers.Mutation,
      ...notificationResolvers.Mutation,
    },
  };
}
