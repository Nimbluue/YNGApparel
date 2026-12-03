import {
  USER_ROLE,
  type AdminDashboardSummaryDto,
  type AdminOrdersReportDto,
  type AdminSalesReportDto,
  type AdminTopCustomersReportDto,
  type AdminTopModelsReportDto,
  type ReportGroupBy,
} from '@yng/shared';
import { reportBaseQuerySchema } from '../../controllers/adminReportController.js';
import adminReportService, {
  type AdminReportService,
  type DateRangeInput,
} from '../../services/adminReportService.js';
import { requireGraphQLRole, type GraphQLContext } from '../context.js';

export const adminReportTypeDefs = `#graphql
  enum ReportGroupBy {
    day
    month
  }

  type ReportDateRange {
    startDate: String
    endDate: String
    allTime: Boolean!
  }

  type AdminReportKpi {
    verifiedRevenue: Rupiah!
    grossVerifiedPayments: Rupiah!
    refundedAmount: Rupiah!
    totalOrders: Int!
    activeOrders: Int!
    completedOrders: Int!
    cancelledOrders: Int!
    totalQty: SafeInt!
    outstandingBalance: Rupiah!
  }

  type AdminOperationalSnapshot {
    newOrdersCount: Int!
    pendingPaymentProofCount: Int!
    readyToProcessCount: Int!
    printQueueCount: Int!
    awaitingSettlementCount: Int!
    overdueOrdersCount: Int!
    incompleteAddressCount: Int!
  }

  type AdminDashboardSummary {
    range: ReportDateRange!
    kpi: AdminReportKpi!
    operational: AdminOperationalSnapshot!
  }

  type AdminSalesBucket {
    period: String!
    orderCount: Int!
    totalQty: SafeInt!
    grossVerified: Rupiah!
    refundedAmount: Rupiah!
    netRevenue: Rupiah!
  }

  type AdminStatusBreakdown {
    status: ProductionStatus!
    label: String!
    orderCount: Int!
    totalQty: SafeInt!
    grandTotal: Rupiah!
  }

  type AdminSourceBreakdown {
    source: OrderSource!
    orderCount: Int!
    totalQty: SafeInt!
    grandTotal: Rupiah!
  }

  type AdminSalesReport {
    range: ReportDateRange!
    groupBy: ReportGroupBy!
    kpi: AdminReportKpi!
    series: [AdminSalesBucket!]!
    byStatus: [AdminStatusBreakdown!]!
    bySource: [AdminSourceBreakdown!]!
  }

  type AdminOrderReportRow {
    transactionUuid: String!
    orderCode: String!
    createdAt: String!
    source: OrderSource!
    customerName: String!
    customerWhatsapp: String!
    fulfillmentType: FulfillmentType!
    productionStatus: ProductionStatus!
    totalQty: SafeInt!
    grandTotal: Rupiah!
    verifiedPaid: Rupiah!
    refundedAmount: Rupiah!
    remainingBalance: Rupiah!
  }

  type AdminOrdersReport {
    range: ReportDateRange!
    kpi: AdminReportKpi!
    rows: [AdminOrderReportRow!]!
  }

  type AdminTopModelItem {
    modelId: SafeInt!
    modelName: String!
    orderCount: Int!
    totalQty: SafeInt!
    totalRevenue: Rupiah!
    revenueSharePercent: Float!
  }

  type AdminTopModelsReport {
    range: ReportDateRange!
    totalQty: SafeInt!
    totalRevenue: Rupiah!
    items: [AdminTopModelItem!]!
  }

  type AdminTopCustomerItem {
    customerWhatsapp: String!
    customerName: String!
    hasAccount: Boolean!
    orderCount: Int!
    totalQty: SafeInt!
    totalSpent: Rupiah!
    verifiedPaid: Rupiah!
    outstandingBalance: Rupiah!
    lastOrderAt: String!
  }

  type AdminTopCustomersReport {
    range: ReportDateRange!
    items: [AdminTopCustomerItem!]!
  }

  input AdminReportFilterInput {
    startDate: String
    endDate: String
    from: String
    to: String
    allTime: Boolean
    groupBy: ReportGroupBy
    limit: Int
  }

  extend type Query {
    adminDashboard(filter: AdminReportFilterInput): AdminDashboardSummary!
    adminSalesReport(filter: AdminReportFilterInput): AdminSalesReport!
    adminOrdersReport(filter: AdminReportFilterInput): AdminOrdersReport!
    adminTopModelsReport(filter: AdminReportFilterInput): AdminTopModelsReport!
    adminTopCustomersReport(filter: AdminReportFilterInput): AdminTopCustomersReport!
  }
`;

function sanitizeReportFilter(raw: unknown) {
  const clean: Record<string, unknown> = {};
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const [key, value] of Object.entries(raw)) {
      if (value === undefined || value === null) continue;
      if (key === 'allTime' && typeof value === 'boolean') {
        clean[key] = value ? 'true' : 'false';
        continue;
      }
      clean[key] = value;
    }
  }

  const parsed = reportBaseQuerySchema.parse(clean);
  const range: DateRangeInput = {
    startDate: parsed.startDate ?? parsed.from,
    endDate: parsed.endDate ?? parsed.to,
    allTime: parsed.allTime,
  };
  return { parsed, range };
}

function requireAdminAndNoStore(ctx: GraphQLContext): void {
  requireGraphQLRole(ctx, USER_ROLE.ADMIN);
  ctx.res.setHeader('Cache-Control', 'no-store');
}

export function createAdminReportResolvers(service: AdminReportService = adminReportService) {
  return {
    Query: {
      adminDashboard: async (
        _parent: unknown,
        args: { filter?: unknown },
        ctx: GraphQLContext
      ): Promise<AdminDashboardSummaryDto> => {
        requireAdminAndNoStore(ctx);
        const { range } = sanitizeReportFilter(args.filter);
        return service.getDashboardSummary(range);
      },

      adminSalesReport: async (
        _parent: unknown,
        args: { filter?: unknown },
        ctx: GraphQLContext
      ): Promise<AdminSalesReportDto> => {
        requireAdminAndNoStore(ctx);
        const { parsed, range } = sanitizeReportFilter(args.filter);
        const groupBy: ReportGroupBy = parsed.groupBy === 'month' ? 'month' : 'day';
        return service.getSalesReport({ ...range, groupBy });
      },

      adminOrdersReport: async (
        _parent: unknown,
        args: { filter?: unknown },
        ctx: GraphQLContext
      ): Promise<AdminOrdersReportDto> => {
        requireAdminAndNoStore(ctx);
        const { range } = sanitizeReportFilter(args.filter);
        return service.getOrdersReport(range);
      },

      adminTopModelsReport: async (
        _parent: unknown,
        args: { filter?: unknown },
        ctx: GraphQLContext
      ): Promise<AdminTopModelsReportDto> => {
        requireAdminAndNoStore(ctx);
        const { parsed, range } = sanitizeReportFilter(args.filter);
        return service.getTopModelsReport({ ...range, limit: parsed.limit });
      },

      adminTopCustomersReport: async (
        _parent: unknown,
        args: { filter?: unknown },
        ctx: GraphQLContext
      ): Promise<AdminTopCustomersReportDto> => {
        requireAdminAndNoStore(ctx);
        const { parsed, range } = sanitizeReportFilter(args.filter);
        return service.getTopCustomersReport({ ...range, limit: parsed.limit });
      },
    },
  };
}
