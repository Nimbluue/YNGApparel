import {
  FULFILLMENT_TYPE,
  PAYMENT_METHOD,
  PAYMENT_SCHEME,
  SHIPPING_METHOD,
  type ConfirmOrderReceivedInput,
  type CreateOrderRequestDto,
  type CustomerCancelOrderRequestDto,
  type CustomerCancelOrderResponseDto,
  type FulfillmentType,
  type OrderDetailDto,
  type OrderPaymentsResponseDto,
  type OrderSummaryDto,
  type PaymentMethod,
  type PaymentScheme,
  type ResubmitOrderItemDesignInput,
  type ShippingMethod,
  type UploadDeliveryProofResultDto,
  type UploadPaymentProofResultDto,
} from '@yng/shared';
import type { RequestHandler } from 'express';
import { z } from 'zod';
import { AppError } from '../middleware/errorHandler.js';
import defaultOrderService, { type OrderService } from '../services/orderService.js';
import { extraSelectionInputSchema } from './pricingController.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

const FULFILLMENT_VALUES: readonly [FulfillmentType, ...FulfillmentType[]] = [
  FULFILLMENT_TYPE.SHIP,
  FULFILLMENT_TYPE.PICKUP,
];

const SHIPPING_METHOD_VALUES: readonly [ShippingMethod, ...ShippingMethod[]] = [
  SHIPPING_METHOD.COURIER,
  SHIPPING_METHOD.PICKUP,
];

const PAYMENT_SCHEME_VALUES: readonly [PaymentScheme, ...PaymentScheme[]] = [
  PAYMENT_SCHEME.FULL,
  PAYMENT_SCHEME.DP,
];

const PAYMENT_METHOD_VALUES: readonly [PaymentMethod, ...PaymentMethod[]] = [
  PAYMENT_METHOD.QRIS,
  PAYMENT_METHOD.BANK_TRANSFER,
];

export const listOrdersQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(1000).optional().default(1),
    limit: z.coerce.number().int().min(1).max(50).optional().default(10),
  })
  .strict();

export const orderUuidParamSchema = z
  .object({
    uuid: z.string().uuid('Format UUID pesanan tidak valid.'),
  })
  .strict();

export const paymentProofParamsSchema = z
  .object({
    uuid: z.string().uuid('Format UUID pesanan tidak valid.'),
    paymentUuid: z.string().uuid('Format UUID pembayaran tidak valid.'),
  })
  .strict();

const shippingAddressSchema = z
  .object({
    recipientName: z
      .string({ required_error: 'Nama penerima wajib diisi.' })
      .trim()
      .min(2, 'Nama penerima minimal 2 karakter.')
      .max(150, 'Nama penerima maksimal 150 karakter.'),
    recipientWhatsapp: z
      .string({ required_error: 'Nomor WhatsApp penerima wajib diisi.' })
      .trim()
      .min(8, 'Nomor WhatsApp penerima terlalu pendek.')
      .max(25, 'Nomor WhatsApp penerima terlalu panjang.'),
    provinceName: z
      .string({ required_error: 'Provinsi wajib diisi.' })
      .trim()
      .min(2, 'Nama provinsi minimal 2 karakter.')
      .max(100, 'Nama provinsi maksimal 100 karakter.'),
    cityName: z
      .string({ required_error: 'Kota/Kabupaten wajib diisi.' })
      .trim()
      .min(2, 'Nama kota/kabupaten minimal 2 karakter.')
      .max(100, 'Nama kota/kabupaten maksimal 100 karakter.'),
    districtName: z
      .string({ required_error: 'Kecamatan wajib diisi.' })
      .trim()
      .min(2, 'Nama kecamatan minimal 2 karakter.')
      .max(100, 'Nama kecamatan maksimal 100 karakter.'),
    postalCode: z
      .string({ required_error: 'Kode pos wajib diisi.' })
      .trim()
      .regex(/^[0-9]{5}$/, 'Kode pos harus terdiri dari 5 digit angka.'),
    fullAddress: z
      .string({ required_error: 'Alamat lengkap wajib diisi.' })
      .trim()
      .min(5, 'Alamat lengkap minimal 5 karakter.')
      .max(500, 'Alamat lengkap maksimal 500 karakter.'),
    provinceId: z.string().trim().max(40).nullable().optional(),
    regencyId: z.string().trim().max(40).nullable().optional(),
    districtId: z.string().trim().max(40).nullable().optional(),
  })
  .strict();

export const createOrderBodySchema: z.ZodType<CreateOrderRequestDto> = z
  .object({
    cartItemUuids: z
      .array(z.string().uuid('Format UUID item keranjang tidak valid.'), {
        required_error: 'Pilih minimal satu item keranjang untuk checkout.',
      })
      .min(1, 'Pilih minimal satu item keranjang untuk checkout.')
      .max(20, 'Maksimal 20 item per checkout.'),
    fulfillmentType: z
      .enum(FULFILLMENT_VALUES, {
        invalid_type_error: 'Jenis pengiriman tidak valid.',
      })
      .optional(),
    shippingMethod: z
      .enum(SHIPPING_METHOD_VALUES, {
        invalid_type_error: 'Metode pengiriman harus COURIER atau PICKUP.',
      })
      .optional(),
    courierCode: z.string().trim().min(2).max(40).nullable().optional(),
    serviceCode: z.string().trim().min(1).max(60).nullable().optional(),
    shippingService: z.string().trim().min(1).max(60).nullable().optional(),
    addressUuid: z.string().uuid('Format UUID alamat tidak valid.').nullable().optional(),
    address: shippingAddressSchema.nullable().optional(),
    provinceId: z.string().trim().max(40).nullable().optional(),
    regencyId: z.string().trim().max(40).nullable().optional(),
    districtId: z.string().trim().max(40).nullable().optional(),
    pickupName: z.string().trim().min(2).max(150).nullable().optional(),
    pickupWhatsapp: z.string().trim().min(8).max(25).nullable().optional(),
    paymentScheme: z.enum(PAYMENT_SCHEME_VALUES, {
      required_error: 'Skema pembayaran wajib dipilih.',
      invalid_type_error: 'Skema pembayaran tidak valid.',
    }),
    idempotencyKey: z.string().uuid('Format idempotencyKey tidak valid.').nullable().optional(),
    extras: z
      .array(extraSelectionInputSchema, {
        invalid_type_error: 'Daftar item tambahan harus berupa array.',
      })
      .max(20, 'Maksimal 20 item tambahan per checkout.')
      .optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (!data.shippingMethod && !data.fulfillmentType) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['shippingMethod'],
        message: 'Metode pengiriman wajib dipilih.',
      });
      return;
    }

    if (
      data.shippingMethod &&
      data.fulfillmentType &&
      ((data.shippingMethod === SHIPPING_METHOD.PICKUP &&
        data.fulfillmentType !== FULFILLMENT_TYPE.PICKUP) ||
        (data.shippingMethod === SHIPPING_METHOD.COURIER &&
          data.fulfillmentType !== FULFILLMENT_TYPE.SHIP))
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['shippingMethod'],
        message: 'Metode pengiriman dan jenis pemenuhan pesanan tidak konsisten.',
      });
      return;
    }

    const effectiveMethod: ShippingMethod =
      data.shippingMethod ??
      (data.fulfillmentType === FULFILLMENT_TYPE.PICKUP
        ? SHIPPING_METHOD.PICKUP
        : SHIPPING_METHOD.COURIER);

    if (effectiveMethod === SHIPPING_METHOD.COURIER) {
      if (!data.addressUuid && !data.address) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['address'],
          message: 'Alamat pengiriman wajib dipilih atau diisi untuk metode kurir.',
        });
      }
      if (data.addressUuid && data.address) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['addressUuid'],
          message: 'Pilih salah satu: addressUuid tersimpan atau objek address baru.',
        });
      }
      const chosenService = data.serviceCode ?? data.shippingService;
      if (!data.courierCode || !chosenService) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['courierCode'],
          message: 'Pilihan kurir dan layanan pengiriman wajib dipilih.',
        });
      }
    }
  });

export const uploadProofBodySchema = z
  .object({
    paymentMethod: z.enum(PAYMENT_METHOD_VALUES, {
      required_error: 'Metode pembayaran wajib dipilih.',
      invalid_type_error: 'Metode pembayaran harus QRIS atau BANK_TRANSFER.',
    }),
    paymentAccountId: z.preprocess(
      (val) => {
        if (val === undefined || val === null || val === '') return null;
        return Number(val);
      },
      z
        .number({ invalid_type_error: 'ID rekening harus berupa angka.' })
        .int('ID rekening harus berupa bilangan bulat.')
        .positive('ID rekening harus lebih dari 0.')
        .nullable()
    ),
  })
  .strict();

const idempotencyHeaderSchema = z.string().uuid('Header Idempotency-Key harus berupa UUID valid.');

export function extractCustomerCancelRefundDetails(input: {
  refundBankName?: string | null;
  refundAccountNumber?: string | null;
  refundAccountHolder?: string | null;
}): { bankName: string; accountNumber: string; accountHolder: string } | null {
  const bankName = input.refundBankName?.trim() ?? '';
  const accountNumber = input.refundAccountNumber?.trim() ?? '';
  const accountHolder = input.refundAccountHolder?.trim() ?? '';
  if (!bankName && !accountNumber && !accountHolder) {
    return null;
  }
  return { bankName, accountNumber, accountHolder };
}

const emptyStringToNull = (val: unknown) =>
  typeof val === 'string' && val.trim() === '' ? null : val;

export const cancelOrderRefundFieldsShape = {
  refundInfo: z.preprocess(
    emptyStringToNull,
    z
      .string({ invalid_type_error: 'Informasi rekening refund harus berupa teks.' })
      .trim()
      .max(500, 'Informasi rekening refund maksimal 500 karakter.')
      .nullable()
      .optional()
  ),
  refundBankName: z.preprocess(
    emptyStringToNull,
    z
      .string({ invalid_type_error: 'Nama bank / e-wallet harus berupa teks.' })
      .trim()
      .min(2, 'Nama bank / e-wallet minimal 2 karakter.')
      .max(80, 'Nama bank / e-wallet maksimal 80 karakter.')
      .nullable()
      .optional()
  ),
  refundAccountNumber: z.preprocess(
    (val) => {
      if (typeof val !== 'string') return val;
      const compacted = val.replace(/\s+/g, '');
      return compacted === '' ? null : compacted;
    },
    z
      .string({ invalid_type_error: 'Nomor rekening / e-wallet harus berupa teks.' })
      .regex(
        /^\d[\d-]{4,58}\d$/,
        'Nomor rekening/e-wallet hanya boleh berisi angka dan tanda hubung (6–60 karakter).'
      )
      .nullable()
      .optional()
  ),
  refundAccountHolder: z.preprocess(
    emptyStringToNull,
    z
      .string({ invalid_type_error: 'Nama pemilik rekening harus berupa teks.' })
      .trim()
      .min(2, 'Nama pemilik rekening minimal 2 karakter.')
      .max(120, 'Nama pemilik rekening maksimal 120 karakter.')
      .nullable()
      .optional()
  ),
};

export const customerCancelOrderBodySchema: z.ZodType<
  CustomerCancelOrderRequestDto,
  z.ZodTypeDef,
  unknown
> = z
  .object({
    reason: z
      .string({ required_error: 'Alasan pembatalan wajib diisi.' })
      .trim()
      .min(5, 'Alasan pembatalan minimal 5 karakter.')
      .max(255, 'Alasan pembatalan maksimal 255 karakter.'),
    ...cancelOrderRefundFieldsShape,
  })
  .strict();

export const confirmOrderReceivedBodySchema: z.ZodType<
  ConfirmOrderReceivedInput,
  z.ZodTypeDef,
  unknown
> = z
  .object({
    deliveryNote: z.preprocess(
      emptyStringToNull,
      z
        .string({ invalid_type_error: 'Catatan penerimaan harus berupa teks.' })
        .trim()
        .max(500, 'Catatan penerimaan maksimal 500 karakter.')
        .nullable()
        .optional()
    ),
  })
  .strict();

export const resubmitOrderItemDesignBodySchema: z.ZodType<
  ResubmitOrderItemDesignInput,
  z.ZodTypeDef,
  unknown
> = z
  .object({
    itemIndex: z
      .number({ required_error: 'Indeks item wajib diisi.' })
      .int('Indeks item harus bilangan bulat.')
      .min(0, 'Indeks item minimal 0.'),
    printIndex: z
      .number({ invalid_type_error: 'Indeks titik sablon harus berupa angka.' })
      .int('Indeks titik sablon harus bilangan bulat.')
      .min(0, 'Indeks titik sablon minimal 0.')
      .default(0),
    filePath: z
      .string({ required_error: 'Path file desain baru wajib diisi.' })
      .trim()
      .min(5, 'Path file desain tidak valid.')
      .max(500, 'Path file desain terlalu panjang.'),
    fileName: z.preprocess(
      emptyStringToNull,
      z
        .string({ invalid_type_error: 'Nama file harus berupa teks.' })
        .trim()
        .max(255, 'Nama file maksimal 255 karakter.')
        .nullable()
        .optional()
    ),
    customerNote: z.preprocess(
      emptyStringToNull,
      z
        .string({ invalid_type_error: 'Catatan revisi pelanggan harus berupa teks.' })
        .trim()
        .max(500, 'Catatan revisi pelanggan maksimal 500 karakter.')
        .nullable()
        .optional()
    ),
  })
  .strict();

/**
 * Membangun controller checkout pesanan dan pembayaran pelanggan.
 */
export function createOrderController(service: OrderService = defaultOrderService): {
  listMyOrders: RequestHandler;
  getMyOrderDetail: RequestHandler;
  createOrder: RequestHandler;
  getOrderPayments: RequestHandler;
  uploadPaymentProof: RequestHandler;
  cancelMyOrder: RequestHandler;
  uploadDeliveryProof: RequestHandler;
} {
  return {
    listMyOrders: asyncHandler(async (req, res) => {
      if (!req.user) {
        throw new AppError('Silakan login terlebih dahulu.', 401);
      }

      const { page, limit } = req.query as unknown as { page: number; limit: number };
      const result = await service.listMyOrders({
        userId: req.user.id,
        page,
        limit,
      });

      res.setHeader('Cache-Control', 'no-store');
      return sendSuccess<OrderSummaryDto[]>(res, {
        message: 'Daftar pesanan Anda berhasil dimuat.',
        data: result.items,
        meta: result.meta,
      });
    }),

    getMyOrderDetail: asyncHandler(async (req, res) => {
      if (!req.user) {
        throw new AppError('Silakan login terlebih dahulu.', 401);
      }

      const { uuid } = req.params as { uuid: string };
      const detail = await service.getMyOrderDetail(req.user.id, uuid);
      res.setHeader('Cache-Control', 'no-store');
      return sendSuccess<OrderDetailDto>(res, {
        message: 'Detail pesanan berhasil dimuat.',
        data: detail,
      });
    }),

    createOrder: asyncHandler(async (req, res) => {
      if (!req.user) {
        throw new AppError('Silakan login terlebih dahulu.', 401);
      }

      const rawIdempotencyKey = req.get('Idempotency-Key')?.trim() ?? '';
      let headerIdempotencyKey: string | null = null;
      if (rawIdempotencyKey.length > 0) {
        const parsed = idempotencyHeaderSchema.safeParse(rawIdempotencyKey);
        if (!parsed.success) {
          throw new AppError('Header Idempotency-Key harus berupa UUID yang valid.', 400);
        }
        headerIdempotencyKey = parsed.data;
      }

      const payload = req.body as CreateOrderRequestDto;
      const bodyIdempotencyKey = payload.idempotencyKey ?? null;
      if (
        headerIdempotencyKey &&
        bodyIdempotencyKey &&
        headerIdempotencyKey !== bodyIdempotencyKey
      ) {
        throw new AppError('Header Idempotency-Key dan field idempotencyKey tidak cocok.', 400);
      }

      const idempotencyKey = headerIdempotencyKey ?? bodyIdempotencyKey ?? null;

      const result = await service.checkoutFromCart({
        userId: req.user.id,
        idempotencyKey,
        payload,
      });

      res.setHeader('Cache-Control', 'no-store');
      return sendSuccess<OrderDetailDto>(res, {
        status: result.deduplicated ? 200 : 201,
        message: result.deduplicated
          ? 'Pesanan dengan Idempotency-Key ini sudah dibuat sebelumnya.'
          : 'Pesanan berhasil dibuat.',
        data: result.order,
      });
    }),

    getOrderPayments: asyncHandler(async (req, res) => {
      const { uuid } = req.params as { uuid: string };
      const data = await service.getOrderPayments(uuid);
      res.setHeader('Cache-Control', 'no-store');
      return sendSuccess<OrderPaymentsResponseDto>(res, {
        message: 'Informasi tagihan pembayaran berhasil dimuat.',
        data,
      });
    }),

    uploadPaymentProof: asyncHandler(async (req, res) => {
      if (!req.file) {
        throw new AppError('File bukti pembayaran wajib diunggah pada field "file".', 400);
      }

      const { uuid, paymentUuid } = req.params as { uuid: string; paymentUuid: string };
      const parsedBody = req.body as {
        paymentMethod: PaymentMethod;
        paymentAccountId: number | null;
      };

      const data = await service.uploadPaymentProof({
        transactionUuid: uuid,
        paymentUuid,
        paymentMethod: parsedBody.paymentMethod,
        paymentAccountId: parsedBody.paymentAccountId,
        buffer: req.file.buffer,
      });

      res.setHeader('Cache-Control', 'no-store');
      return sendSuccess<UploadPaymentProofResultDto>(res, {
        message: 'Bukti pembayaran berhasil diunggah dan menunggu verifikasi admin.',
        data,
      });
    }),

    cancelMyOrder: asyncHandler(async (req, res) => {
      if (!req.user) {
        throw new AppError('Silakan login terlebih dahulu.', 401);
      }

      const { uuid } = req.params as { uuid: string };
      const body = req.body as CustomerCancelOrderRequestDto;
      const result = await service.cancelMyOrder({
        userId: req.user.id,
        transactionUuid: uuid,
        reason: body.reason,
        refundInfo: body.refundInfo ?? null,
        refundDetails: extractCustomerCancelRefundDetails(body),
      });

      res.setHeader('Cache-Control', 'no-store');
      return sendSuccess<CustomerCancelOrderResponseDto>(res, {
        message:
          result.action === 'INSTANT_CANCELLED'
            ? 'Pesanan berhasil dibatalkan.'
            : 'Pengajuan pembatalan berhasil dikirim dan menunggu peninjauan admin.',
        data: result,
      });
    }),

    uploadDeliveryProof: asyncHandler(async (req, res) => {
      if (!req.user) {
        throw new AppError('Silakan login terlebih dahulu.', 401);
      }
      if (!req.file) {
        throw new AppError('File foto bukti penerimaan wajib diunggah pada field "file".', 400);
      }

      const { uuid } = req.params as { uuid: string };
      const data = await service.uploadDeliveryProof({
        userId: req.user.id,
        transactionUuid: uuid,
        buffer: req.file.buffer,
      });

      res.setHeader('Cache-Control', 'no-store');
      return sendSuccess<UploadDeliveryProofResultDto>(res, {
        message: 'Foto bukti penerimaan pesanan berhasil diunggah.',
        data,
      });
    }),
  };
}
