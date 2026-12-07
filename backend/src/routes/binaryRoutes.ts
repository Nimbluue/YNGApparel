import { USER_ROLE } from '@yng/shared';
import { Router, type RequestHandler } from 'express';
import {
  createAdminMasterController,
  uploadImageBodySchema,
  uploadImageQuerySchema,
} from '../controllers/adminMasterController.js';
import {
  adminOrderUuidParamSchema,
  createAdminOrderController,
} from '../controllers/adminOrderController.js';
import {
  createAdminReportController,
  reportExportQuerySchema,
} from '../controllers/adminReportController.js';
import {
  createOrderController,
  orderUuidParamSchema,
  paymentProofParamsSchema,
  uploadProofBodySchema,
} from '../controllers/orderController.js';
import { createReviewController } from '../controllers/reviewController.js';
import {
  createTrackerController,
  trackPaymentProofParamsSchema,
  trackUploadProofBodySchema,
} from '../controllers/trackerController.js';
import { createUploadController } from '../controllers/uploadController.js';
import { createRequireAuth, requireAuth, requireRole } from '../middleware/auth.js';
import { trackerLimiter, uploadLimiter } from '../middleware/rateLimiter.js';
import {
  catalogImageUploadMiddleware,
  designFileUploadMiddleware,
  paymentProofUploadMiddleware,
  qcPhotosUploadMiddleware,
} from '../middleware/uploadMiddleware.js';
import { validate } from '../middleware/validate.js';
import type { AdminMasterService } from '../services/adminMasterService.js';
import type { AdminOrderService } from '../services/adminOrderService.js';
import type { AdminReportService } from '../services/adminReportService.js';
import type { DesignUploadService } from '../services/designUploadService.js';
import type { OrderService } from '../services/orderService.js';
import type { ReviewService } from '../services/reviewService.js';
import type { TrackerService } from '../services/trackerService.js';
import type { FindUserByUuidFn } from '../types/auth.js';

export interface BinaryRouterOptions {
  designUploadService?: DesignUploadService;
  orderService?: OrderService;
  reviewService?: ReviewService;
  trackerService?: TrackerService;
  masterService?: AdminMasterService;
  adminOrderService?: AdminOrderService;
  adminReportService?: AdminReportService;
  findUserByUuid?: FindUserByUuidFn;
  requireAuthMiddleware?: RequestHandler;
  uploadLimiterMiddleware?: RequestHandler;
  trackerLimiterMiddleware?: RequestHandler;
}

const setNoStoreHeader: RequestHandler = (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
};

/**
 * Router khusus 10 endpoint file biner REST (8 upload multipart + 2 download PDF/CSV)
 * sesuai standar Apollo Server setelah cutover penuh seluruh operasi data JSON ke `/graphql`.
 */
export function createBinaryRouter(options: BinaryRouterOptions = {}): Router {
  const router = Router();
  const requireAuthMiddleware =
    options.requireAuthMiddleware ??
    (options.findUserByUuid ? createRequireAuth(options.findUserByUuid) : requireAuth);
  const uploadLimiterMiddleware = options.uploadLimiterMiddleware ?? uploadLimiter;
  const trackerLimiterMiddleware = options.trackerLimiterMiddleware ?? trackerLimiter;

  const uploadController = createUploadController(options.designUploadService);
  const orderController = createOrderController(options.orderService);
  const reviewController = createReviewController(options.reviewService);
  const trackerController = createTrackerController(options.trackerService);
  const masterController = createAdminMasterController(options.masterService);
  const adminOrderController = createAdminOrderController(options.adminOrderService);
  const adminReportController = createAdminReportController(options.adminReportService);

  // 1. Upload file desain pelanggan (wajib login, magic bytes + SVG sanitizer, privat bucket designs)
  router.post(
    '/uploads/design',
    setNoStoreHeader,
    requireAuthMiddleware,
    uploadLimiterMiddleware,
    designFileUploadMiddleware,
    uploadController.uploadDesign
  );

  // 2. Upload bukti pembayaran order akun pelanggan (magic bytes + sharp)
  router.post(
    '/orders/:uuid/payments/:paymentUuid/proof',
    setNoStoreHeader,
    uploadLimiterMiddleware,
    paymentProofUploadMiddleware,
    validate({ params: paymentProofParamsSchema, body: uploadProofBodySchema }),
    orderController.uploadPaymentProof
  );

  // 3. Upload bukti pembayaran via Live Tracker publik (trackerLimiter + uploadLimiter + magic bytes + sharp)
  router.post(
    '/track/:uuid/payments/:paymentUuid/proof',
    setNoStoreHeader,
    trackerLimiterMiddleware,
    uploadLimiterMiddleware,
    paymentProofUploadMiddleware,
    validate({ params: trackPaymentProofParamsSchema, body: trackUploadProofBodySchema }),
    trackerController.uploadPaymentProof
  );

  // 4. Upload gambar katalog / QRIS / varian warna admin (ADMIN only + magic bytes + sharp)
  router.post(
    '/admin/uploads/image',
    setNoStoreHeader,
    requireAuthMiddleware,
    requireRole(USER_ROLE.ADMIN),
    uploadLimiterMiddleware,
    catalogImageUploadMiddleware,
    validate({ body: uploadImageBodySchema, query: uploadImageQuerySchema }),
    masterController.uploadImage
  );

  // 5. Multi-upload foto QC pesanan admin (ADMIN only + magic bytes + sharp)
  router.post(
    '/admin/orders/:uuid/qc-photos',
    setNoStoreHeader,
    requireAuthMiddleware,
    requireRole(USER_ROLE.ADMIN),
    uploadLimiterMiddleware,
    qcPhotosUploadMiddleware,
    validate({ params: adminOrderUuidParamSchema }),
    adminOrderController.uploadQcPhotos
  );

  // 6. Unduh SPK PDF produksi tanpa harga (ADMIN only, application/pdf, Cache-Control: no-store)
  router.get(
    '/admin/orders/:uuid/spk',
    setNoStoreHeader,
    requireAuthMiddleware,
    requireRole(USER_ROLE.ADMIN),
    validate({ params: adminOrderUuidParamSchema }),
    adminOrderController.downloadSpkPdf
  );

  // 7. Ekspor CSV laporan admin (+ alias /csv; ADMIN only, text/csv, Cache-Control: no-store)
  router.get(
    '/admin/reports/export',
    setNoStoreHeader,
    requireAuthMiddleware,
    requireRole(USER_ROLE.ADMIN),
    validate({ query: reportExportQuerySchema }),
    adminReportController.exportCsv
  );
  router.get(
    '/admin/reports/csv',
    setNoStoreHeader,
    requireAuthMiddleware,
    requireRole(USER_ROLE.ADMIN),
    validate({ query: reportExportQuerySchema }),
    adminReportController.exportCsv
  );

  // 8. Upload bukti transfer refund pesanan oleh Admin (ADMIN only + magic bytes + sharp, bucket privat payment-proofs)
  router.post(
    '/admin/orders/:uuid/refund-proof',
    setNoStoreHeader,
    requireAuthMiddleware,
    requireRole(USER_ROLE.ADMIN),
    uploadLimiterMiddleware,
    paymentProofUploadMiddleware,
    validate({ params: adminOrderUuidParamSchema }),
    adminOrderController.uploadRefundProof
  );

  // 9. Upload foto bukti penerimaan barang pelanggan (opsional, requireAuth + isolasi owner, bucket privat qc-photos prefix delivery-proofs/)
  router.post(
    '/orders/:uuid/delivery-proof',
    setNoStoreHeader,
    requireAuthMiddleware,
    uploadLimiterMiddleware,
    paymentProofUploadMiddleware,
    validate({ params: orderUuidParamSchema }),
    orderController.uploadDeliveryProof
  );

  // 10. Upload foto ulasan produk terverifikasi (opsional, requireAuth + isolasi owner + COMPLETED, bucket publik catalog prefix reviews/)
  router.post(
    '/orders/:uuid/reviews/photo',
    setNoStoreHeader,
    requireAuthMiddleware,
    uploadLimiterMiddleware,
    paymentProofUploadMiddleware,
    validate({ params: orderUuidParamSchema }),
    reviewController.uploadReviewPhoto
  );

  return router;
}

export default createBinaryRouter();
