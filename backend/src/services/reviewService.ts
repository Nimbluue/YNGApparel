import {
  NOTIFICATION_TYPE,
  PRODUCTION_STATUS,
  type AdminProductReviewDto,
  type CreateOrderReviewInput,
  type ModelReviewsResponseDto,
  type OrderReviewSummaryDto,
  type PaginationMeta,
  type UploadReviewPhotoResultDto,
} from '@yng/shared';
import { STORAGE_BUCKETS } from '../config/constants.js';
import { AppError } from '../middleware/errorHandler.js';
import defaultReviewModel, {
  type AdminReviewsFilter,
  type ReviewRepository,
} from '../models/reviewModel.js';
import { maskReviewerName } from '../utils/masking.js';
import { processReviewPhotoImage } from './imageService.js';
import defaultNotificationService, {
  NOOP_NOTIFICATION_SERVICE,
  runNotificationSafely,
  type NotificationPublisher,
} from './notificationService.js';
import * as storageService from './storageService.js';

export interface ReviewServiceDeps {
  reviewRepo?: ReviewRepository;
  storage?: {
    upload: typeof storageService.upload;
    remove: typeof storageService.remove;
  };
  getPublicCatalogUrl?: (filePath: string | null) => string | null;
  processReviewPhoto?: typeof processReviewPhotoImage;
  notifications?: NotificationPublisher;
}

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function toNullableIsoString(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  return toIsoString(value);
}

/**
 * Membersihkan komentar ulasan dari tag HTML serta spasi berlebih (maks 1.000 karakter).
 */
export function sanitizeReviewComment(raw: string | null | undefined): string {
  if (typeof raw !== 'string') return '';
  const stripped = raw.replace(/<[^>]*>/g, '').trim();
  return stripped.slice(0, 1000);
}

export function createReviewService(deps: ReviewServiceDeps = {}) {
  const reviewRepo = deps.reviewRepo ?? defaultReviewModel;
  const storage = deps.storage ?? {
    upload: storageService.upload,
    remove: storageService.remove,
  };
  const getPublicCatalogUrl =
    deps.getPublicCatalogUrl ??
    ((filePath: string | null) => storageService.getPublicUrl(STORAGE_BUCKETS.CATALOG, filePath));
  const processPhoto = deps.processReviewPhoto ?? processReviewPhotoImage;
  const notifications =
    deps.notifications ??
    (deps.reviewRepo ? NOOP_NOTIFICATION_SERVICE : defaultNotificationService);

  function resolveReviewPhotoUrl(
    photoStoragePath: string | null,
    storedUrl: string | null
  ): string | null {
    if (storedUrl) return storedUrl;
    if (photoStoragePath) return getPublicCatalogUrl(photoStoragePath);
    return null;
  }

  return {
    async uploadReviewPhoto(input: {
      userId: number;
      transactionUuid: string;
      buffer: Buffer;
    }): Promise<UploadReviewPhotoResultDto> {
      const order = await reviewRepo.findOrderOwnershipForReview(
        input.transactionUuid,
        input.userId
      );
      if (!order) {
        throw new AppError('Pesanan tidak ditemukan.', 404);
      }

      if (order.production_status !== PRODUCTION_STATUS.COMPLETED) {
        throw new AppError(
          'Foto ulasan hanya dapat diunggah setelah pesanan berstatus Selesai.',
          409
        );
      }

      const processed = await processPhoto(input.buffer, input.transactionUuid);
      await storage.upload(STORAGE_BUCKETS.CATALOG, processed.path, processed.buffer, {
        contentType: processed.mimeType,
        upsert: false,
      });

      return {
        storagePath: processed.path,
        photoUrl: getPublicCatalogUrl(processed.path) ?? '',
      };
    },

    async createReview(input: {
      userId: number;
      payload: CreateOrderReviewInput;
    }): Promise<OrderReviewSummaryDto> {
      const { userId, payload } = input;
      if (!Number.isInteger(payload.rating) || payload.rating < 1 || payload.rating > 5) {
        throw new AppError('Rating ulasan harus bilangan bulat antara 1 sampai 5.', 400);
      }

      const cleanComment = sanitizeReviewComment(payload.comment);
      const rawPhotoPath = payload.photoStoragePath?.trim() || null;
      let cleanPhotoPath: string | null = null;
      let resolvedPhotoUrl: string | null = null;

      if (rawPhotoPath) {
        const expectedPrefix = `reviews/${payload.orderUuid}/`;
        if (!rawPhotoPath.startsWith(expectedPrefix) || rawPhotoPath.includes('..')) {
          throw new AppError('Path foto ulasan tidak valid untuk pesanan ini.', 400);
        }
        cleanPhotoPath = rawPhotoPath;
        resolvedPhotoUrl = getPublicCatalogUrl(rawPhotoPath);
      }

      const row = await reviewRepo.createReviewAtomic({
        orderUuid: payload.orderUuid,
        userId,
        garmentModelId: payload.garmentModelId,
        rating: payload.rating,
        comment: cleanComment,
        photoStoragePath: cleanPhotoPath,
        photoUrl: resolvedPhotoUrl,
      });

      runNotificationSafely(
        () =>
          notifications.notifyAdmins({
            type: NOTIFICATION_TYPE.REVIEW_CREATED,
            title: 'Ulasan Produk Baru',
            message: `Ulasan baru bintang ${row.rating}/5 untuk ${row.model_name}.`,
            linkPath: '/admin/reviews',
            orderUuid: payload.orderUuid,
          }),
        'ReviewService'
      );

      return {
        uuid: row.uuid,
        garmentModelId: Number(row.garment_model_id),
        modelSlug: row.model_slug,
        modelName: row.model_name,
        rating: Number(row.rating),
        comment: row.comment,
        photoUrl: resolveReviewPhotoUrl(row.photo_storage_path, row.photo_url),
        isHidden: Boolean(row.is_hidden),
        createdAt: toIsoString(row.created_at),
      };
    },

    async listPublicModelReviews(
      modelSlug: string,
      pagination: { page: number; limit: number }
    ): Promise<ModelReviewsResponseDto> {
      const result = await reviewRepo.listPublicReviewsByModelSlug(modelSlug, pagination);
      if (!result) {
        throw new AppError('Model pakaian tidak ditemukan.', 404);
      }

      return {
        averageRating: result.averageRating,
        reviewCount: result.reviewCount,
        ratingCounts: result.ratingCounts,
        items: result.rows.map((row) => ({
          uuid: row.uuid,
          reviewerDisplayName: maskReviewerName(row.customer_name),
          rating: Number(row.rating),
          comment: row.comment,
          photoUrl: resolveReviewPhotoUrl(row.photo_storage_path, row.photo_url),
          verifiedPurchase: true,
          createdAt: toIsoString(row.created_at),
        })),
        pagination: {
          page: pagination.page,
          limit: pagination.limit,
          total: result.total,
          totalPages: Math.max(1, Math.ceil(result.total / pagination.limit)),
        },
      };
    },

    async listAdminReviews(
      filter: AdminReviewsFilter
    ): Promise<{ items: AdminProductReviewDto[]; meta: PaginationMeta }> {
      const { rows, total } = await reviewRepo.listAdminReviews(filter);
      return {
        items: rows.map((row) => ({
          uuid: row.uuid,
          orderCode: row.order_code,
          orderTransactionUuid: row.order_transaction_uuid,
          garmentModelId: Number(row.garment_model_id),
          modelName: row.model_name,
          modelSlug: row.model_slug,
          customerName: row.customer_name,
          rating: Number(row.rating),
          comment: row.comment,
          photoUrl: resolveReviewPhotoUrl(row.photo_storage_path, row.photo_url),
          isHidden: Boolean(row.is_hidden),
          hiddenReason: row.hidden_reason ?? null,
          moderatedAt: toNullableIsoString(row.moderated_at),
          createdAt: toIsoString(row.created_at),
        })),
        meta: {
          page: filter.page,
          limit: filter.limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / filter.limit)),
        },
      };
    },

    async moderateAdminReview(input: {
      adminUserId: number;
      reviewUuid: string;
      isHidden: boolean;
      reason: string | null;
    }): Promise<AdminProductReviewDto> {
      const updated = await reviewRepo.moderateReviewAtomic({
        reviewUuid: input.reviewUuid,
        isHidden: input.isHidden,
        hiddenReason: input.reason,
        adminUserId: input.adminUserId,
      });
      if (!updated) {
        throw new AppError('Ulasan produk tidak ditemukan.', 404);
      }

      return {
        uuid: updated.uuid,
        orderCode: updated.order_code,
        orderTransactionUuid: updated.order_transaction_uuid,
        garmentModelId: Number(updated.garment_model_id),
        modelName: updated.model_name,
        modelSlug: updated.model_slug,
        customerName: updated.customer_name,
        rating: Number(updated.rating),
        comment: updated.comment,
        photoUrl: resolveReviewPhotoUrl(updated.photo_storage_path, updated.photo_url),
        isHidden: Boolean(updated.is_hidden),
        hiddenReason: updated.hidden_reason ?? null,
        moderatedAt: toNullableIsoString(updated.moderated_at),
        createdAt: toIsoString(updated.created_at),
      };
    },
  };
}

export type ReviewService = ReturnType<typeof createReviewService>;

export const reviewService = createReviewService();

export default reviewService;
