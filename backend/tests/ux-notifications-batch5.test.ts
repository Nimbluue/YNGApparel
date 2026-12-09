import crypto from 'node:crypto';
import {
  CANCEL_REQUEST_STATUS,
  DESIGN_STATUS,
  FULFILLMENT_TYPE,
  NOTIFICATION_TYPE,
  ORDER_SOURCE,
  PAYMENT_METHOD,
  PAYMENT_SCHEME,
  PAYMENT_STAGE,
  PAYMENT_STATUS,
  PRODUCTION_STATUS,
  REFUND_STATUS,
  SHIPPING_METHOD,
  USER_ROLE,
  type NotificationType,
} from '@yng/shared';
import sharp from 'sharp';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { AdminOrderRepository } from '../src/models/adminOrderModel.js';
import type { NotificationRepository, NotificationRow } from '../src/models/notificationModel.js';
import type {
  OrderDetailRecord,
  OrderItemRow,
  OrderPaymentRow,
  OrderQcPhotoRow,
  OrderRepository,
  OrderRow,
  OrderStatusHistoryRow,
} from '../src/models/orderModel.js';
import type { ReviewRepository } from '../src/models/reviewModel.js';
import type { NotificationPublisher } from '../src/services/notificationService.js';
import type { AuthDbUserRow } from '../src/types/auth.js';

process.env.SKIP_DOTENV = 'true';
process.env.JWT_SECRET = 'test_secret_minimal_32_karakter_12345';
process.env.FRONTEND_ORIGIN = 'http://localhost:5173';

const { createApp } = await import('../src/app.js');
const { STORAGE_BUCKETS } = await import('../src/config/constants.js');
const { env } = await import('../src/config/env.js');
const { signAuthToken } = await import('../src/middleware/auth.js');
const { AppError } = await import('../src/middleware/errorHandler.js');
const { createAdminOrderService } = await import('../src/services/adminOrderService.js');
const { createNotificationService } = await import('../src/services/notificationService.js');
const { createOrderService } = await import('../src/services/orderService.js');
const { createReviewService } = await import('../src/services/reviewService.js');

const ADMIN_UUID = '00000000-0000-4000-8000-000000000501';
const USER_A_UUID = '11111111-1111-4111-8111-111111111501';
const USER_B_UUID = '22222222-2222-4222-8222-222222222502';

const adminUserRow: AuthDbUserRow = {
  id: 1,
  user_uuid: ADMIN_UUID,
  full_name: 'Admin Studio',
  email: 'admin@yng.test',
  whatsapp: '6281200000001',
  role: USER_ROLE.ADMIN,
  is_active: true,
  token_version: 1,
};

const userARow: AuthDbUserRow = {
  id: 101,
  user_uuid: USER_A_UUID,
  full_name: 'Pelanggan A',
  email: 'a@yng.test',
  whatsapp: '6281234567890',
  role: USER_ROLE.USER,
  is_active: true,
  token_version: 1,
};

const userBRow: AuthDbUserRow = {
  id: 202,
  user_uuid: USER_B_UUID,
  full_name: 'Pelanggan B',
  email: 'b@yng.test',
  whatsapp: '6289876543210',
  role: USER_ROLE.USER,
  is_active: true,
  token_version: 1,
};

const adminCookie = `${env.cookieName}=${signAuthToken({
  userUuid: adminUserRow.user_uuid,
  role: adminUserRow.role,
  tokenVersion: adminUserRow.token_version,
})}`;

const userACookie = `${env.cookieName}=${signAuthToken({
  userUuid: userARow.user_uuid,
  role: userARow.role,
  tokenVersion: userARow.token_version,
})}`;

const userBCookie = `${env.cookieName}=${signAuthToken({
  userUuid: userBRow.user_uuid,
  role: userBRow.role,
  tokenVersion: userBRow.token_version,
})}`;

function createBatch5TestHarness() {
  const now = '2026-12-09T03:00:00.000Z';
  const dpOrderUuid = 'aaaaaaaa-5555-4555-8555-000000000501';
  const paidFullOrderUuid = 'aaaaaaaa-5555-4555-8555-000000000502';
  const shippingOrderUuid = 'aaaaaaaa-5555-4555-8555-000000000503';
  const manualGuestOrderUuid = 'aaaaaaaa-5555-4555-8555-000000000504';
  const dpPaymentUuid = 'bbbbbbbb-5555-4555-8555-000000000501';
  const fullPaymentUuid = 'bbbbbbbb-5555-4555-8555-000000000502';

  let orders: OrderRow[] = [];
  let orderItems: OrderItemRow[] = [];
  let payments: OrderPaymentRow[] = [];
  let qcPhotos: OrderQcPhotoRow[] = [];
  let statusHistory: OrderStatusHistoryRow[] = [];
  let notificationRows: NotificationRow[] = [];
  let nextSeq = 1000;
  let forceNotificationFailMode: 'none' | 'sync' | 'async' = 'none';

  const capturedUserNotifications: Array<{
    userId: number;
    type: NotificationType;
    title: string;
  }> = [];
  const capturedAdminNotifications: Array<{ type: NotificationType; title: string }> = [];

  function makeOrder(overrides: Partial<OrderRow>): OrderRow {
    return {
      id: 1,
      transaction_uuid: dpOrderUuid,
      order_code: 'YNG-B50001',
      user_id: userARow.id,
      source: ORDER_SOURCE.WEBSITE,
      idempotency_key: null,
      customer_name: userARow.full_name,
      customer_whatsapp: userARow.whatsapp ?? '6281234567890',
      fulfillment_type: FULFILLMENT_TYPE.SHIP,
      shipping_method: SHIPPING_METHOD.COURIER,
      province_name: 'Kepulauan Riau',
      city_name: 'Kota Batam',
      district_name: 'Batam Kota',
      postal_code: '29444',
      full_address: 'Jl. Engku Putri No. 88',
      total_qty: 12,
      total_weight_gram: 3150,
      dp_min_qty_snapshot: 12,
      is_dp_eligible: true,
      payment_scheme: PAYMENT_SCHEME.DP,
      dp_percent_snapshot: 70,
      subtotal_amount: 1_000_000,
      discount_amount: 0,
      discount_note: null,
      shipping_cost: 48_000,
      grand_total: 1_048_000,
      dp_required_amount: 700_000,
      remaining_balance: 348_000,
      refunded_amount: 0,
      production_status: PRODUCTION_STATUS.PRESSING_QC,
      design_status: DESIGN_STATUS.APPROVED,
      design_review_notes: null,
      admin_notes: null,
      estimated_finish_date: null,
      shipping_courier: 'JNE',
      shipping_service: 'REG',
      shipping_etd: '1-2 hari',
      tracking_receipt_number: null,
      shipped_at: null,
      received_at: null,
      received_by_role: null,
      delivery_proof_storage_path: null,
      delivery_note: null,
      payment_due_at: now,
      cancelled_reason: null,
      cancelled_at: null,
      completed_at: null,
      cancel_request_status: CANCEL_REQUEST_STATUS.NONE,
      cancel_request_reason: null,
      cancel_request_refund_info: null,
      cancel_requested_at: null,
      cancel_request_resolved_at: null,
      cancel_request_admin_note: null,
      refund_required: false,
      refund_amount: 0,
      refund_status: REFUND_STATUS.NOT_REQUIRED,
      refund_bank_name: null,
      refund_account_number: null,
      refund_account_holder: null,
      refund_proof_storage_path: null,
      refund_reference: null,
      refunded_by: null,
      refunded_at: null,
      created_at: now,
      updated_at: now,
      ...overrides,
    };
  }

  function reset() {
    nextSeq = 1000;
    forceNotificationFailMode = 'none';
    capturedUserNotifications.length = 0;
    capturedAdminNotifications.length = 0;

    orders = [
      // 1. Order DP belum lunas di tahap PRESSING_QC (masih boleh revisi ongkir)
      makeOrder({
        id: 1,
        transaction_uuid: dpOrderUuid,
        order_code: 'YNG-B50001',
        user_id: userARow.id,
        production_status: PRODUCTION_STATUS.PRESSING_QC,
        design_status: DESIGN_STATUS.PENDING,
        payment_scheme: PAYMENT_SCHEME.DP,
        subtotal_amount: 1_000_000,
        shipping_cost: 48_000,
        grand_total: 1_048_000,
        dp_required_amount: 700_000,
        remaining_balance: 348_000,
      }),
      // 2. Order Lunas penuh (remaining_balance = 0 & pembayaran VERIFIED) -> tolak revisi ongkir
      makeOrder({
        id: 2,
        transaction_uuid: paidFullOrderUuid,
        order_code: 'YNG-B50002',
        user_id: userARow.id,
        production_status: PRODUCTION_STATUS.PRESSING_QC,
        payment_scheme: PAYMENT_SCHEME.FULL,
        dp_percent_snapshot: null,
        subtotal_amount: 500_000,
        shipping_cost: 24_000,
        grand_total: 524_000,
        dp_required_amount: 524_000,
        remaining_balance: 0,
      }),
      // 3. Order sudah masuk SHIPPING -> tolak revisi ongkir, boleh konfirmasi diterima user
      makeOrder({
        id: 3,
        transaction_uuid: shippingOrderUuid,
        order_code: 'YNG-B50003',
        user_id: userARow.id,
        production_status: PRODUCTION_STATUS.SHIPPING,
        payment_scheme: PAYMENT_SCHEME.FULL,
        dp_percent_snapshot: null,
        subtotal_amount: 500_000,
        shipping_cost: 24_000,
        grand_total: 524_000,
        dp_required_amount: 524_000,
        remaining_balance: 0,
        tracking_receipt_number: 'JNE-888999000',
        shipped_at: now,
      }),
      // 4. Order manual tanpa akun (user_id: null) untuk uji skip notif user
      makeOrder({
        id: 4,
        transaction_uuid: manualGuestOrderUuid,
        order_code: 'YNG-B50004',
        user_id: null,
        source: ORDER_SOURCE.WHATSAPP,
        production_status: PRODUCTION_STATUS.NEW_ORDER,
        payment_scheme: PAYMENT_SCHEME.FULL,
        dp_percent_snapshot: null,
        subtotal_amount: 300_000,
        shipping_cost: 0,
        grand_total: 300_000,
        dp_required_amount: 300_000,
        remaining_balance: 300_000,
      }),
    ];

    orderItems = [
      {
        id: 11,
        order_id: 1,
        model_id: 1,
        fabric_id: 1,
        model_name: 'Boxy Tee 24s',
        fabric_name: 'Cotton Combed 24s',
        fabric_color_id: 1,
        is_custom_color: false,
        color_name: 'Hitam',
        color_hex: '#111111',
        needs_design_help: false,
        production_notes: null,
        locked_base_price: 80_000,
        locked_fabric_price: 5_000,
        item_qty: 12,
        line_subtotal: 1_000_000,
      },
    ];

    payments = [
      {
        id: 501,
        payment_uuid: dpPaymentUuid,
        order_id: 1,
        payment_stage: PAYMENT_STAGE.DP,
        payment_method: PAYMENT_METHOD.QRIS,
        payment_account_id: 1,
        amount: 700_000,
        proof_image_path: `${dpOrderUuid}/${dpPaymentUuid}/dp.png`,
        status: PAYMENT_STATUS.PENDING,
        rejection_reason: null,
        proof_uploaded_at: now,
        verified_at: null,
        created_at: now,
      },
      {
        id: 502,
        payment_uuid: fullPaymentUuid,
        order_id: 2,
        payment_stage: PAYMENT_STAGE.FULL,
        payment_method: PAYMENT_METHOD.BANK_TRANSFER,
        payment_account_id: 1,
        amount: 524_000,
        proof_image_path: `${paidFullOrderUuid}/${fullPaymentUuid}/full.png`,
        status: PAYMENT_STATUS.VERIFIED,
        rejection_reason: null,
        proof_uploaded_at: now,
        verified_at: now,
        created_at: now,
      },
    ];

    qcPhotos = [];
    statusHistory = [];
    notificationRows = [
      {
        id: 1,
        uuid: 'cccccccc-1111-4111-8111-000000000001',
        user_id: userARow.id,
        type: NOTIFICATION_TYPE.ORDER_CREATED,
        title: 'Notifikasi User A #1',
        message: 'Pesanan Anda tercatat.',
        link_path: `/pesanan/${dpOrderUuid}`,
        order_uuid: dpOrderUuid,
        is_read: false,
        read_at: null,
        created_at: '2026-12-09T03:01:00.000Z',
      },
      {
        id: 2,
        uuid: 'cccccccc-1111-4111-8111-000000000002',
        user_id: userARow.id,
        type: NOTIFICATION_TYPE.DESIGN_APPROVED,
        title: 'Notifikasi User A #2',
        message: 'Desain disetujui.',
        link_path: `/pesanan/${dpOrderUuid}`,
        order_uuid: dpOrderUuid,
        is_read: true,
        read_at: '2026-12-09T03:02:00.000Z',
        created_at: '2026-12-09T03:00:00.000Z',
      },
      {
        id: 3,
        uuid: 'cccccccc-2222-4222-8222-000000000003',
        user_id: userBRow.id,
        type: NOTIFICATION_TYPE.PAYMENT_VERIFIED,
        title: 'Notifikasi User B',
        message: 'Milik User B',
        link_path: '/pesanan',
        order_uuid: null,
        is_read: false,
        read_at: null,
        created_at: '2026-12-09T03:03:00.000Z',
      },
    ];
  }

  function assembleDetail(o: OrderRow): OrderDetailRecord {
    return {
      order: o,
      items: orderItems.filter((i) => i.order_id === o.id),
      itemSizes: [],
      itemPrints: [],
      payments: payments.filter((p) => p.order_id === o.id),
      qcPhotos: qcPhotos.filter((q) => q.order_id === o.id),
      statusHistory: statusHistory.filter((h) => h.order_id === o.id),
    };
  }

  const notificationRepo: NotificationRepository = {
    async insertOne(input) {
      const row: NotificationRow = {
        id: nextSeq++,
        uuid: crypto.randomUUID(),
        user_id: input.userId,
        type: input.type,
        title: input.title,
        message: input.message,
        link_path: input.linkPath,
        order_uuid: input.orderUuid,
        is_read: false,
        read_at: null,
        created_at: new Date().toISOString(),
      };
      notificationRows.unshift(row);
      return row;
    },
    async insertManyForUsers(input) {
      const created: NotificationRow[] = [];
      for (const uid of input.userIds) {
        const row: NotificationRow = {
          id: nextSeq++,
          uuid: crypto.randomUUID(),
          user_id: uid,
          type: input.type,
          title: input.title,
          message: input.message,
          link_path: input.linkPath,
          order_uuid: input.orderUuid,
          is_read: false,
          read_at: null,
          created_at: new Date().toISOString(),
        };
        notificationRows.unshift(row);
        created.push(row);
      }
      return created;
    },
    async findActiveAdminUserIds() {
      return [adminUserRow.id];
    },
    async listByUser(userId, options) {
      const userAll = notificationRows.filter((n) => n.user_id === userId);
      const unreadCount = userAll.filter((n) => !n.is_read).length;
      const filtered = options.unreadOnly ? userAll.filter((n) => !n.is_read) : userAll;
      return {
        rows: filtered.slice(0, options.limit),
        unreadCount,
      };
    },
    async markReadByUuid(userId, notificationUuid) {
      const target = notificationRows.find(
        (n) => n.uuid === notificationUuid && n.user_id === userId
      );
      if (!target) return null;
      target.is_read = true;
      target.read_at = target.read_at ?? new Date().toISOString();
      return { ...target };
    },
    async markAllReadByUser(userId) {
      let count = 0;
      const readAt = new Date().toISOString();
      for (const n of notificationRows) {
        if (n.user_id === userId && !n.is_read) {
          n.is_read = true;
          n.read_at = readAt;
          count += 1;
        }
      }
      return count;
    },
  };

  const baseNotificationSvc = createNotificationService({ notificationRepo });

  const hookPublisher: NotificationPublisher = {
    async notifyUser(input) {
      if (forceNotificationFailMode === 'sync') {
        throw new Error('Sync failure simulated in notifyUser');
      }
      if (forceNotificationFailMode === 'async') {
        return Promise.reject(new Error('Async failure simulated in notifyUser'));
      }
      capturedUserNotifications.push({
        userId: input.userId,
        type: input.type,
        title: input.title,
      });
      return baseNotificationSvc.notifyUser(input);
    },
    async notifyAdmins(input) {
      if (forceNotificationFailMode === 'sync') {
        throw new Error('Sync failure simulated in notifyAdmins');
      }
      if (forceNotificationFailMode === 'async') {
        return Promise.reject(new Error('Async failure simulated in notifyAdmins'));
      }
      capturedAdminNotifications.push({
        type: input.type,
        title: input.title,
      });
      return baseNotificationSvc.notifyAdmins(input);
    },
  };

  const adminOrderRepo: AdminOrderRepository = {
    async listOrders() {
      return { rows: [], total: 0 };
    },
    async listKanbanOrders() {
      return { activeRows: [], completedCount: 0, cancelledCount: 0 };
    },
    async findOrderDetailByUuid(transactionUuid) {
      const o = orders.find((row) => row.transaction_uuid === transactionUuid);
      return o ? assembleDetail(o) : null;
    },
    async getSignedUrlExpirySeconds() {
      return 3600;
    },
    async transitionStatusAtomic({ transactionUuid, toStatus, notes }) {
      const o = orders.find((row) => row.transaction_uuid === transactionUuid);
      if (!o) return null;
      o.production_status = toStatus;
      if (toStatus === PRODUCTION_STATUS.SHIPPING) {
        o.shipped_at = new Date().toISOString();
      }
      statusHistory.push({
        id: nextSeq++,
        order_id: o.id,
        from_status: o.production_status,
        to_status: toStatus,
        notes,
        created_at: new Date().toISOString(),
      });
      return assembleDetail(o);
    },
    async reviewDesignAtomic({ transactionUuid, designStatus, designReviewNotes }) {
      const o = orders.find((row) => row.transaction_uuid === transactionUuid);
      if (!o) return null;
      o.design_status = designStatus;
      o.design_review_notes = designReviewNotes;
      return assembleDetail(o);
    },
    async cancelOrderAtomic({ transactionUuid, reason, refundedAmount }) {
      const o = orders.find((row) => row.transaction_uuid === transactionUuid);
      if (!o) return null;
      o.production_status = PRODUCTION_STATUS.CANCELLED;
      o.cancelled_reason = reason;
      o.refunded_amount = refundedAmount ?? 0;
      o.cancelled_at = new Date().toISOString();
      return assembleDetail(o);
    },
    async rejectCancelRequestAtomic({ transactionUuid, adminNote }) {
      const o = orders.find((row) => row.transaction_uuid === transactionUuid);
      if (!o) return null;
      o.cancel_request_status = CANCEL_REQUEST_STATUS.REJECTED;
      o.cancel_request_admin_note = adminNote;
      return assembleDetail(o);
    },
    async setRefundProofAtomic() {
      return null;
    },
    async completeRefundAtomic({ transactionUuid, refundReference, adminNote }) {
      const o = orders.find((row) => row.transaction_uuid === transactionUuid);
      if (!o) return null;
      o.production_status = PRODUCTION_STATUS.CANCELLED;
      o.refund_status = REFUND_STATUS.REFUNDED;
      o.refund_reference = refundReference;
      o.cancel_request_admin_note = adminNote;
      o.refunded_at = new Date().toISOString();
      return assembleDetail(o);
    },
    async updateDiscountAtomic() {
      return null;
    },
    async updateAddressAtomic() {
      return null;
    },
    async updateNotesAtomic() {
      return null;
    },
    async listPayments() {
      return { rows: [], total: 0 };
    },
    async verifyOrRejectPaymentAtomic({ paymentUuid, approve, rejectionReason }) {
      const payment = payments.find((p) => p.payment_uuid === paymentUuid);
      if (!payment) return null;
      const order = orders.find((o) => o.id === payment.order_id)!;
      if (approve) {
        payment.status = PAYMENT_STATUS.VERIFIED;
        payment.rejection_reason = null;
        payment.verified_at = new Date().toISOString();
        const verifiedSum = payments
          .filter((p) => p.order_id === order.id && p.status === PAYMENT_STATUS.VERIFIED)
          .reduce((sum, p) => sum + p.amount, 0);
        order.remaining_balance = Math.max(0, order.grand_total - verifiedSum);
      } else {
        payment.status = PAYMENT_STATUS.REJECTED;
        payment.rejection_reason = rejectionReason;
        payment.verified_at = null;
      }
      return { order: { ...order }, payment: { ...payment } };
    },
    async addQcPhotosAtomic({ transactionUuid, photoPaths }) {
      const o = orders.find((row) => row.transaction_uuid === transactionUuid);
      if (!o) return null;
      const inserted = photoPaths.map((p) => {
        const row: OrderQcPhotoRow = {
          id: nextSeq++,
          order_id: o.id,
          photo_path: p,
          created_at: new Date().toISOString(),
        };
        qcPhotos.push(row);
        return row;
      });
      return { order: { ...o }, insertedPhotos: inserted };
    },
    async deleteQcPhotoAtomic() {
      return null;
    },
    async updateShippingCostAtomic({ transactionUuid, shippingCost }) {
      const o = orders.find((row) => row.transaction_uuid === transactionUuid);
      if (!o) return null;
      const verifiedSum = payments
        .filter((p) => p.order_id === o.id && p.status === PAYMENT_STATUS.VERIFIED)
        .reduce((sum, p) => sum + p.amount, 0);
      o.shipping_cost = shippingCost;
      o.grand_total = o.subtotal_amount - o.discount_amount + shippingCost;
      o.remaining_balance = Math.max(0, o.grand_total - verifiedSum);
      return assembleDetail(o);
    },
    async updateShipmentAtomic() {
      return null;
    },
    async createManualOrderAtomic() {
      throw new AppError('Not used', 500);
    },
  };

  const orderRepo: OrderRepository = {
    async createWebsiteOrderAtomic() {
      throw new AppError('Not used', 500);
    },
    async listOrdersByUser() {
      return { rows: [], total: 0 };
    },
    async findOrderDetailByUuid(transactionUuid, userId) {
      const o = orders.find(
        (row) => row.transaction_uuid === transactionUuid && (!userId || row.user_id === userId)
      );
      return o ? assembleDetail(o) : null;
    },
    async findOrderPaymentsByTransactionUuid() {
      return null;
    },
    async uploadPaymentProofAtomic() {
      return null;
    },
    async customerCancelOrderAtomic({ transactionUuid, userId, reason }) {
      const o = orders.find(
        (row) => row.transaction_uuid === transactionUuid && (!userId || row.user_id === userId)
      );
      if (!o) return null;
      o.cancel_request_status = CANCEL_REQUEST_STATUS.PENDING;
      o.cancel_request_reason = reason;
      o.cancel_requested_at = new Date().toISOString();
      return { action: 'REQUEST_SUBMITTED', transactionUuid: o.transaction_uuid };
    },
    async confirmOrderReceivedAtomic({ transactionUuid, userId }) {
      const o = orders.find(
        (row) => row.transaction_uuid === transactionUuid && row.user_id === userId
      );
      if (!o) return null;
      if (o.production_status !== PRODUCTION_STATUS.SHIPPING) {
        throw new AppError('Belum SHIPPING', 409);
      }
      o.production_status = PRODUCTION_STATUS.COMPLETED;
      o.received_at = new Date().toISOString();
      return { transactionUuid: o.transaction_uuid };
    },
  };

  const reviewRepo: ReviewRepository = {
    async findOrderOwnershipForReview() {
      return null;
    },
    async createReviewAtomic({ userId, garmentModelId, rating, comment }) {
      return {
        id: nextSeq++,
        uuid: crypto.randomUUID(),
        order_id: 3,
        garment_model_id: garmentModelId,
        user_id: userId,
        rating,
        comment,
        photo_storage_path: null,
        photo_url: null,
        is_hidden: false,
        hidden_reason: null,
        moderated_by: null,
        moderated_at: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        model_slug: 'boxy-tee',
        model_name: 'Boxy Tee 24s',
      };
    },
    async listPublicReviewsByModelSlug() {
      return null;
    },
    async listAdminReviews() {
      return { rows: [], total: 0 };
    },
    async moderateReviewAtomic() {
      return null;
    },
  };

  const adminOrderSvc = createAdminOrderService({
    adminOrderRepo,
    notifications: hookPublisher,
    storage: {
      upload: async () => ({ id: 'x', path: 'x', fullPath: 'x' }),
      download: async () => Buffer.from(''),
      remove: async () => [],
      getSignedUrl: async (bucket, path) =>
        path ? `https://signed.example.test/${bucket}/${path}` : null,
    },
  });

  const orderSvc = createOrderService({
    orderRepo,
    catalogRepo: {
      loadPricingReferenceData: async () => {
        throw new Error('Not used');
      },
      listActivePaymentAccounts: async () => [],
    },
    notifications: hookPublisher,
    storage: {
      upload: async () => ({ id: 'x', path: 'x', fullPath: 'x' }),
      download: async () => Buffer.from(''),
      move: async () => ({ message: 'ok' }),
      remove: async () => [],
      getSignedUrl: async (bucket, path) =>
        path ? `https://signed.example.test/${bucket}/${path}` : null,
    },
  });

  const reviewSvc = createReviewService({
    reviewRepo,
    notifications: hookPublisher,
  });

  reset();

  return {
    dpOrderUuid,
    paidFullOrderUuid,
    shippingOrderUuid,
    manualGuestOrderUuid,
    dpPaymentUuid,
    fullPaymentUuid,
    orders: () => orders,
    payments: () => payments,
    notificationRows: () => notificationRows,
    capturedUserNotifications,
    capturedAdminNotifications,
    setFailMode: (mode: 'none' | 'sync' | 'async') => {
      forceNotificationFailMode = mode;
    },
    adminOrderSvc,
    orderSvc,
    reviewSvc,
    notificationSvc: baseNotificationSvc,
    reset,
  };
}

describe('Batch 5 — Guard Ongkir Lunas, GraphQL Notifikasi, & Lifecycle Hooks', () => {
  const h = createBatch5TestHarness();
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    app = createApp({
      enableGeneralLimiter: false,
      adminOrderService: h.adminOrderSvc,
      orderService: h.orderSvc,
      reviewService: h.reviewSvc,
      notificationService: h.notificationSvc,
      findUserByUuid: async (uuid) => {
        if (uuid === ADMIN_UUID) return adminUserRow;
        if (uuid === USER_A_UUID) return userARow;
        if (uuid === USER_B_UUID) return userBRow;
        return null;
      },
    });
    await app.ensureGraphQLStarted();
  });

  afterAll(async () => {
    await app.stopGraphQL();
  });

  beforeEach(() => {
    h.reset();
  });

  describe('1. Guard Finansial Ongkir Lunas', () => {
    it('menolak revisi ongkir (409) jika order sudah LUNAS atau status sudah SHIPPING/COMPLETED/CANCELLED, dan mengizinkan order belum lunas', async () => {
      const mutation = `
        mutation($uuid: String!, $input: AdminUpdateShippingCostInput!) {
          updateAdminOrderShippingFee(uuid: $uuid, input: $input) {
            transactionUuid
            shippingCost
            grandTotal
            remainingBalance
          }
        }
      `;

      // A. Order sudah LUNAS penuh (remainingBalance === 0 & paidAmount > 0) -> 409
      const paidRes = await request(app)
        .post('/graphql')
        .set('Cookie', [adminCookie])
        .send({
          query: mutation,
          variables: { uuid: h.paidFullOrderUuid, input: { shippingCost: 35_000 } },
        });
      expect(paidRes.status).toBe(200);
      expect(paidRes.body.errors[0].extensions.httpStatus).toBe(409);
      expect(paidRes.body.errors[0].message).toContain(
        'Ongkos kirim sudah terkunci karena pembayaran telah lunas atau pesanan sudah dalam tahap pengiriman/selesai.'
      );

      // B. Order sudah masuk tahap SHIPPING -> 409
      const shippingRes = await request(app)
        .post('/graphql')
        .set('Cookie', [adminCookie])
        .send({
          query: mutation,
          variables: { uuid: h.shippingOrderUuid, input: { shippingCost: 35_000 } },
        });
      expect(shippingRes.status).toBe(200);
      expect(shippingRes.body.errors[0].extensions.httpStatus).toBe(409);
      expect(shippingRes.body.errors[0].message).toContain('Ongkos kirim sudah terkunci');

      // C. Order DP belum lunas (remainingBalance > 0) di PRESSING_QC -> berhasil 200
      const dpRes = await request(app)
        .post('/graphql')
        .set('Cookie', [adminCookie])
        .send({
          query: mutation,
          variables: {
            uuid: h.dpOrderUuid,
            input: { shippingCost: 60_000, notes: 'Penyesuaian berat aktual' },
          },
        });
      expect(dpRes.status).toBe(200);
      expect(dpRes.body.errors).toBeUndefined();
      expect(dpRes.body.data.updateAdminOrderShippingFee.shippingCost).toBe(60_000);
      expect(dpRes.body.data.updateAdminOrderShippingFee.grandTotal).toBe(1_060_000);
      expect(dpRes.body.data.updateAdminOrderShippingFee.remainingBalance).toBe(1_060_000);

      // D. Order manual belum lunas di NEW_ORDER -> berhasil 200
      const manualRes = await request(app)
        .post('/graphql')
        .set('Cookie', [adminCookie])
        .send({
          query: mutation,
          variables: {
            uuid: h.manualGuestOrderUuid,
            input: { shippingCost: 22_000, notes: 'Ongkir awal manual' },
          },
        });
      expect(manualRes.status).toBe(200);
      expect(manualRes.body.errors).toBeUndefined();
      expect(manualRes.body.data.updateAdminOrderShippingFee.shippingCost).toBe(22_000);
    });
  });

  describe('2. Keamanan GraphQL Notifikasi', () => {
    it('menolak Guest (401), menyetel Cache-Control: no-store, menjaga isolasi user (404 lintas user), dan mendukung markAllNotificationsRead', async () => {
      const listQuery = `
        query($limit: Int, $unreadOnly: Boolean) {
          myNotifications(limit: $limit, unreadOnly: $unreadOnly) {
            unreadCount
            items { uuid title isRead linkPath }
          }
        }
      `;

      // 1. Guest ditolak 401 untuk query & mutations
      const guestList = await request(app).post('/graphql').send({ query: listQuery });
      expect(guestList.status).toBe(200);
      expect(guestList.body.errors[0].extensions.httpStatus).toBe(401);

      const guestMarkOne = await request(app).post('/graphql').send({
        query: `mutation { markNotificationRead(uuid: "cccccccc-1111-4111-8111-000000000001") { uuid } }`,
      });
      expect(guestMarkOne.body.errors[0].extensions.httpStatus).toBe(401);

      const guestMarkAll = await request(app)
        .post('/graphql')
        .send({ query: `mutation { markAllNotificationsRead }` });
      expect(guestMarkAll.body.errors[0].extensions.httpStatus).toBe(401);

      // 2. User A hanya melihat miliknya + Cache-Control: no-store
      const userAList = await request(app)
        .post('/graphql')
        .set('Cookie', [userACookie])
        .send({ query: listQuery, variables: { limit: 10, unreadOnly: false } });
      expect(userAList.status).toBe(200);
      expect(userAList.headers['cache-control']).toBe('no-store');
      expect(userAList.body.data.myNotifications.unreadCount).toBe(1);
      expect(userAList.body.data.myNotifications.items).toHaveLength(2);

      // 3. User A tidak boleh menandai notifikasi milik User B -> 404
      const crossUserMark = await request(app)
        .post('/graphql')
        .set('Cookie', [userACookie])
        .send({
          query: `mutation($uuid: String!) { markNotificationRead(uuid: $uuid) { uuid } }`,
          variables: { uuid: 'cccccccc-2222-4222-8222-000000000003' },
        });
      expect(crossUserMark.status).toBe(200);
      expect(crossUserMark.headers['cache-control']).toBe('no-store');
      expect(crossUserMark.body.errors[0].extensions.httpStatus).toBe(404);

      // 4. User A menandai miliknya -> isRead: true
      const ownMark = await request(app)
        .post('/graphql')
        .set('Cookie', [userACookie])
        .send({
          query: `mutation($uuid: String!) { markNotificationRead(uuid: $uuid) { uuid isRead readAt } }`,
          variables: { uuid: 'cccccccc-1111-4111-8111-000000000001' },
        });
      expect(ownMark.status).toBe(200);
      expect(ownMark.headers['cache-control']).toBe('no-store');
      expect(ownMark.body.data.markNotificationRead.isRead).toBe(true);
      expect(ownMark.body.data.markNotificationRead.readAt).toBeTruthy();

      // 5. markAllNotificationsRead pada User B mengembalikan 1 dan tidak mengganggu User A
      const markAllB = await request(app)
        .post('/graphql')
        .set('Cookie', [userBCookie])
        .send({ query: `mutation { markAllNotificationsRead }` });
      expect(markAllB.status).toBe(200);
      expect(markAllB.headers['cache-control']).toBe('no-store');
      expect(markAllB.body.data.markAllNotificationsRead).toBe(1);
    });
  });

  describe('3. Non-Blocking Lifecycle Hook', () => {
    it('tetap menyelesaikan mutasi utama (200) meski notifikasi melempar error sinkron maupun asinkron', async () => {
      h.setFailMode('async');
      const verifyRes = await request(app)
        .post('/graphql')
        .set('Cookie', [adminCookie])
        .send({
          query: `
            mutation($paymentUuid: String!, $input: AdminVerifyPaymentInput!) {
              verifyAdminPayment(paymentUuid: $paymentUuid, input: $input) {
                paymentUuid
                status
              }
            }
          `,
          variables: { paymentUuid: h.dpPaymentUuid, input: { approve: true } },
        });
      expect(verifyRes.status).toBe(200);
      expect(verifyRes.body.errors).toBeUndefined();
      expect(verifyRes.body.data.verifyAdminPayment.status).toBe(PAYMENT_STATUS.VERIFIED);

      h.setFailMode('sync');
      const designRes = await request(app)
        .post('/graphql')
        .set('Cookie', [adminCookie])
        .send({
          query: `
            mutation($uuid: String!, $input: AdminReviewDesignInput!) {
              reviewAdminOrderDesign(uuid: $uuid, input: $input) {
                transactionUuid
                designStatus
              }
            }
          `,
          variables: {
            uuid: h.dpOrderUuid,
            input: { designStatus: DESIGN_STATUS.APPROVED, designReviewNotes: 'Siap cetak' },
          },
        });
      expect(designRes.status).toBe(200);
      expect(designRes.body.errors).toBeUndefined();
      expect(designRes.body.data.reviewAdminOrderDesign.designStatus).toBe(DESIGN_STATUS.APPROVED);

      const receivedRes = await request(app)
        .post('/graphql')
        .set('Cookie', [userACookie])
        .send({
          query: `
            mutation($uuid: String!) {
              confirmOrderReceived(uuid: $uuid) {
                transactionUuid
                productionStatus
              }
            }
          `,
          variables: { uuid: h.shippingOrderUuid },
        });
      expect(receivedRes.status).toBe(200);
      expect(receivedRes.body.errors).toBeUndefined();
      expect(receivedRes.body.data.confirmOrderReceived.productionStatus).toBe(
        PRODUCTION_STATUS.COMPLETED
      );
    });
  });

  describe('4. Pemicu Notifikasi ke Customer & Admin', () => {
    it('memicu notifyUser untuk pemilik order saat verifikasi bayar, upload foto QC, transisi status, & refund', async () => {
      // Verifikasi pembayaran -> notifyUser ke User A
      await h.adminOrderSvc.verifyOrRejectPayment({
        paymentUuid: h.dpPaymentUuid,
        approve: true,
        rejectionReason: null,
        adminUserId: adminUserRow.id,
      });

      // Upload foto QC -> notifyUser (QC_UPLOADED) tanpa memblokir pengiriman
      const pngBuffer = await sharp({
        create: { width: 64, height: 64, channels: 3, background: '#111111' },
      })
        .png()
        .toBuffer();
      await h.adminOrderSvc.uploadQcPhotos({
        transactionUuid: h.dpOrderUuid,
        files: [pngBuffer],
        adminUserId: adminUserRow.id,
      });

      // Transisi status ke SHIPPING -> notifyUser (STATUS_UPDATED)
      await h.adminOrderSvc.transitionStatus({
        transactionUuid: h.dpOrderUuid,
        toStatus: PRODUCTION_STATUS.SHIPPING,
        notes: 'Dikirim hari ini',
        adminUserId: adminUserRow.id,
      });

      // Complete refund -> notifyUser (REFUND_COMPLETED)
      await h.adminOrderSvc.completeRefund({
        transactionUuid: h.dpOrderUuid,
        refundReference: 'TRF-555',
        adminNote: null,
        adminUserId: adminUserRow.id,
      });

      // Order manual tanpa user_id (null) -> tidak boleh memicu notifyUser
      await h.adminOrderSvc.reviewDesign({
        transactionUuid: h.manualGuestOrderUuid,
        designStatus: DESIGN_STATUS.APPROVED,
        designReviewNotes: null,
        adminUserId: adminUserRow.id,
      });

      expect(h.capturedUserNotifications.map((n) => n.type)).toEqual([
        NOTIFICATION_TYPE.PAYMENT_VERIFIED,
        NOTIFICATION_TYPE.QC_UPLOADED,
        NOTIFICATION_TYPE.STATUS_UPDATED,
        NOTIFICATION_TYPE.REFUND_COMPLETED,
      ]);
      expect(h.capturedUserNotifications.every((n) => n.userId === userARow.id)).toBe(true);
      expect(
        h
          .notificationRows()
          .some((row) => row.user_id === userARow.id && row.type === NOTIFICATION_TYPE.QC_UPLOADED)
      ).toBe(true);
      // Pastikan tidak ada bucket error dari Storage mock
      expect(STORAGE_BUCKETS.QC_PHOTOS).toBe('qc-photos');
    });

    it('memicu notifyAdmins saat pelanggan mengajukan pembatalan, konfirmasi diterima, dan mengirim ulasan baru', async () => {
      await h.orderSvc.cancelMyOrder({
        userId: userARow.id,
        transactionUuid: h.dpOrderUuid,
        reason: 'Ingin ubah jumlah pesanan',
        refundInfo: null,
      });

      await h.orderSvc.confirmOrderReceived({
        userId: userARow.id,
        transactionUuid: h.shippingOrderUuid,
        deliveryNote: 'Paket diterima baik',
      });

      await h.reviewSvc.createReview({
        userId: userARow.id,
        payload: {
          orderUuid: h.shippingOrderUuid,
          garmentModelId: 1,
          rating: 5,
          comment: 'Sablon tajam dan rapi!',
          photoStoragePath: null,
        },
      });

      expect(h.capturedAdminNotifications.map((n) => n.type)).toEqual([
        NOTIFICATION_TYPE.CANCEL_REQUESTED,
        NOTIFICATION_TYPE.ORDER_RECEIVED,
        NOTIFICATION_TYPE.REVIEW_CREATED,
      ]);
      expect(
        h
          .notificationRows()
          .some(
            (row) =>
              row.user_id === adminUserRow.id && row.type === NOTIFICATION_TYPE.ORDER_RECEIVED
          )
      ).toBe(true);
    });
  });
});
