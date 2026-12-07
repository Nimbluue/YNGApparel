import type {
  AdminProductReviewDto,
  ApiSuccessResponse,
  CreateOrderReviewInput,
  ModelReviewsResponseDto,
  ModerateAdminReviewInput,
  OrderReviewSummaryDto,
  PaginationMeta,
  UploadReviewPhotoResultDto,
} from '@yng/shared';
import api from './api';
import { graphqlRequest } from './graphqlClient';

export interface AdminReviewsFilter {
  isHidden?: boolean;
  rating?: number;
  search?: string;
  page?: number;
  limit?: number;
}

export const reviewQueryKeys = {
  all: ['reviews'] as const,
  model: (modelSlug: string, page: number, limit: number) =>
    ['reviews', 'model', modelSlug, page, limit] as const,
  admin: (filter: AdminReviewsFilter = {}) => ['reviews', 'admin', filter] as const,
};

const MODEL_REVIEWS_QUERY = `
  query ModelReviews($modelSlug: String!, $page: Int, $limit: Int) {
    modelReviews(modelSlug: $modelSlug, page: $page, limit: $limit) {
      averageRating
      reviewCount
      ratingCounts {
        rating
        count
      }
      items {
        uuid
        reviewerDisplayName
        rating
        comment
        photoUrl
        verifiedPurchase
        createdAt
      }
      pagination {
        page
        limit
        total
        totalPages
      }
    }
  }
`;

const CREATE_ORDER_REVIEW_MUTATION = `
  mutation CreateOrderReview($input: CreateOrderReviewInput!) {
    createOrderReview(input: $input) {
      uuid
      garmentModelId
      modelSlug
      modelName
      rating
      comment
      photoUrl
      isHidden
      createdAt
    }
  }
`;

const ADMIN_REVIEWS_QUERY = `
  query AdminReviews($filter: AdminReviewsFilterInput) {
    adminReviews(filter: $filter) {
      items {
        uuid
        orderCode
        orderTransactionUuid
        garmentModelId
        modelName
        modelSlug
        customerName
        rating
        comment
        photoUrl
        isHidden
        hiddenReason
        moderatedAt
        createdAt
      }
      meta {
        page
        limit
        total
        totalPages
      }
    }
  }
`;

const MODERATE_ADMIN_REVIEW_MUTATION = `
  mutation ModerateAdminReview($reviewUuid: String!, $input: ModerateAdminReviewInput!) {
    moderateAdminReview(reviewUuid: $reviewUuid, input: $input) {
      uuid
      orderCode
      orderTransactionUuid
      garmentModelId
      modelName
      modelSlug
      customerName
      rating
      comment
      photoUrl
      isHidden
      hiddenReason
      moderatedAt
      createdAt
    }
  }
`;

/**
 * Mengambil ulasan pembeli terverifikasi untuk sebuah model pakaian (publik, nama disamarkan server).
 */
export async function getModelReviews(
  modelSlug: string,
  page = 1,
  limit = 10
): Promise<ModelReviewsResponseDto> {
  const data = await graphqlRequest<
    { modelReviews: ModelReviewsResponseDto },
    { modelSlug: string; page: number; limit: number }
  >({
    operationName: 'ModelReviews',
    query: MODEL_REVIEWS_QUERY,
    variables: { modelSlug, page, limit },
  });
  return data.modelReviews;
}

/**
 * Mengunggah foto ulasan produk milik pelanggan (opsional, hanya untuk pesanan COMPLETED).
 */
export async function uploadOrderReviewPhoto(
  orderUuid: string,
  file: File
): Promise<UploadReviewPhotoResultDto> {
  const formData = new FormData();
  formData.append('file', file);

  const response = await api.post<ApiSuccessResponse<UploadReviewPhotoResultDto>>(
    `/orders/${encodeURIComponent(orderUuid)}/reviews/photo`,
    formData,
    {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    }
  );
  return response.data.data;
}

/**
 * Mengirim ulasan produk terverifikasi setelah pesanan selesai.
 */
export async function createOrderReview(
  input: CreateOrderReviewInput
): Promise<OrderReviewSummaryDto> {
  const data = await graphqlRequest<
    { createOrderReview: OrderReviewSummaryDto },
    { input: CreateOrderReviewInput }
  >({
    operationName: 'CreateOrderReview',
    query: CREATE_ORDER_REVIEW_MUTATION,
    variables: { input },
  });
  return data.createOrderReview;
}

/**
 * Mengambil daftar seluruh ulasan untuk halaman moderasi Admin.
 */
export async function getAdminReviews(
  filter?: AdminReviewsFilter
): Promise<{ items: AdminProductReviewDto[]; meta: PaginationMeta }> {
  const data = await graphqlRequest<
    { adminReviews: { items: AdminProductReviewDto[]; meta: PaginationMeta } },
    { filter?: AdminReviewsFilter }
  >({
    operationName: 'AdminReviews',
    query: ADMIN_REVIEWS_QUERY,
    variables: { filter },
  });
  return data.adminReviews;
}

/**
 * Menyembunyikan atau menampilkan kembali ulasan pelanggan oleh Admin.
 */
export async function moderateAdminReview(
  reviewUuid: string,
  input: ModerateAdminReviewInput
): Promise<AdminProductReviewDto> {
  const data = await graphqlRequest<
    { moderateAdminReview: AdminProductReviewDto },
    { reviewUuid: string; input: ModerateAdminReviewInput }
  >({
    operationName: 'ModerateAdminReview',
    query: MODERATE_ADMIN_REVIEW_MUTATION,
    variables: { reviewUuid, input },
  });
  return data.moderateAdminReview;
}
