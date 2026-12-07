import type {
  CreateOrderReviewInput,
  ModerateAdminReviewInput,
  UploadReviewPhotoResultDto,
} from '@yng/shared';
import type { RequestHandler } from 'express';
import { z } from 'zod';
import { AppError } from '../middleware/errorHandler.js';
import defaultReviewService, { type ReviewService } from '../services/reviewService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

const emptyStringToNull = (val: unknown) =>
  typeof val === 'string' && val.trim() === '' ? null : val;

export const createOrderReviewBodySchema: z.ZodType<CreateOrderReviewInput, z.ZodTypeDef, unknown> =
  z
    .object({
      orderUuid: z
        .string({ required_error: 'UUID pesanan wajib diisi.' })
        .uuid('Format UUID pesanan tidak valid.'),
      garmentModelId: z.coerce
        .number({ required_error: 'ID model pakaian wajib diisi.' })
        .int('ID model pakaian tidak valid.')
        .positive('ID model pakaian tidak valid.'),
      rating: z.coerce
        .number({ required_error: 'Rating wajib diisi.' })
        .int('Rating harus bilangan bulat 1–5.')
        .min(1, 'Rating minimal 1 bintang.')
        .max(5, 'Rating maksimal 5 bintang.'),
      comment: z.preprocess(
        emptyStringToNull,
        z
          .string({ invalid_type_error: 'Komentar ulasan harus berupa teks.' })
          .trim()
          .max(1000, 'Komentar ulasan maksimal 1.000 karakter.')
          .nullable()
          .optional()
      ),
      photoStoragePath: z.preprocess(
        emptyStringToNull,
        z
          .string({ invalid_type_error: 'Path foto ulasan harus berupa teks.' })
          .trim()
          .max(400, 'Path foto ulasan terlalu panjang.')
          .nullable()
          .optional()
      ),
    })
    .strict();

export const modelReviewsQuerySchema = z
  .object({
    modelSlug: z
      .string({ required_error: 'Slug model wajib diisi.' })
      .trim()
      .min(1, 'Slug model wajib diisi.')
      .max(120, 'Slug model terlalu panjang.'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(10),
  })
  .strict();

export const adminReviewsFilterSchema = z
  .object({
    isHidden: z.boolean().nullable().optional(),
    rating: z.coerce.number().int().min(1).max(5).nullable().optional(),
    search: z.preprocess(
      (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
      z.string().trim().max(100).optional()
    ),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();

export const reviewUuidParamSchema = z
  .object({
    reviewUuid: z.string().uuid('Format UUID ulasan tidak valid.'),
  })
  .strict();

export const moderateAdminReviewBodySchema: z.ZodType<
  ModerateAdminReviewInput,
  z.ZodTypeDef,
  unknown
> = z
  .object({
    isHidden: z.boolean({ required_error: 'Status sembunyikan ulasan wajib diisi.' }),
    reason: z.preprocess(
      emptyStringToNull,
      z
        .string({ invalid_type_error: 'Alasan moderasi harus berupa teks.' })
        .trim()
        .max(255, 'Alasan moderasi maksimal 255 karakter.')
        .nullable()
        .optional()
    ),
  })
  .strict();

export function createReviewController(service: ReviewService = defaultReviewService): {
  uploadReviewPhoto: RequestHandler;
} {
  return {
    uploadReviewPhoto: asyncHandler(async (req, res) => {
      if (!req.user) {
        throw new AppError('Silakan login terlebih dahulu.', 401);
      }
      if (!req.file) {
        throw new AppError('File foto ulasan wajib diunggah pada field "file".', 400);
      }

      const { uuid } = req.params as { uuid: string };
      const data = await service.uploadReviewPhoto({
        userId: req.user.id,
        transactionUuid: uuid,
        buffer: req.file.buffer,
      });

      res.setHeader('Cache-Control', 'no-store');
      return sendSuccess<UploadReviewPhotoResultDto>(res, {
        message: 'Foto ulasan produk berhasil diunggah.',
        data,
      });
    }),
  };
}
