import { PRODUCTION_STATUS, type ProductionStatus } from '@yng/shared';
import type { QueryResult, QueryResultRow } from 'pg';
import { query, withTransaction } from '../config/database.js';
import { AppError } from '../middleware/errorHandler.js';

export interface ProductReviewRow {
  id: number;
  uuid: string;
  order_id: number;
  garment_model_id: number;
  user_id: number;
  rating: number;
  comment: string;
  photo_storage_path: string | null;
  photo_url: string | null;
  is_hidden: boolean;
  hidden_reason: string | null;
  moderated_by: number | null;
  moderated_at: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface OrderModelReviewRow extends ProductReviewRow {
  model_slug: string;
  model_name: string;
}

export interface PublicProductReviewRow {
  uuid: string;
  customer_name: string;
  rating: number;
  comment: string;
  photo_storage_path: string | null;
  photo_url: string | null;
  created_at: Date | string;
}

export interface AdminProductReviewRow {
  uuid: string;
  order_code: string;
  order_transaction_uuid: string;
  garment_model_id: number;
  model_name: string;
  model_slug: string;
  customer_name: string;
  rating: number;
  comment: string;
  photo_storage_path: string | null;
  photo_url: string | null;
  is_hidden: boolean;
  hidden_reason: string | null;
  moderated_at: Date | string | null;
  created_at: Date | string;
}

export interface AdminReviewsFilter {
  isHidden?: boolean;
  rating?: number;
  search?: string;
  page: number;
  limit: number;
}

export interface ReviewRepository {
  findOrderOwnershipForReview(
    transactionUuid: string,
    userId: number
  ): Promise<{ id: number; transaction_uuid: string; production_status: ProductionStatus } | null>;
  createReviewAtomic(input: {
    orderUuid: string;
    userId: number;
    garmentModelId: number;
    rating: number;
    comment: string;
    photoStoragePath: string | null;
    photoUrl: string | null;
  }): Promise<OrderModelReviewRow>;
  listPublicReviewsByModelSlug(
    modelSlug: string,
    pagination: { page: number; limit: number }
  ): Promise<{
    averageRating: number;
    reviewCount: number;
    ratingCounts: Array<{ rating: number; count: number }>;
    rows: PublicProductReviewRow[];
    total: number;
  } | null>;
  listAdminReviews(
    filter: AdminReviewsFilter
  ): Promise<{ rows: AdminProductReviewRow[]; total: number }>;
  moderateReviewAtomic(input: {
    reviewUuid: string;
    isHidden: boolean;
    hiddenReason: string | null;
    adminUserId: number;
  }): Promise<AdminProductReviewRow | null>;
}

export interface ReviewModelDeps {
  query?: <T extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: unknown[]
  ) => Promise<QueryResult<T>>;
  withTransaction?: typeof withTransaction;
}

export function createReviewModel(deps: ReviewModelDeps = {}): ReviewRepository {
  const dbQuery = deps.query ?? query;
  const runInTransaction = deps.withTransaction ?? withTransaction;

  return {
    async findOrderOwnershipForReview(transactionUuid, userId) {
      const res = await dbQuery<{
        id: number;
        transaction_uuid: string;
        production_status: ProductionStatus;
      }>(
        `SELECT id, transaction_uuid, production_status
         FROM orders
         WHERE transaction_uuid = $1
           AND user_id = $2
         LIMIT 1`,
        [transactionUuid, userId]
      );
      return res.rows[0] ?? null;
    },

    async createReviewAtomic({
      orderUuid,
      userId,
      garmentModelId,
      rating,
      comment,
      photoStoragePath,
      photoUrl,
    }) {
      return runInTransaction(async (client) => {
        const orderRes = await client.query<{
          id: number;
          user_id: number | null;
          production_status: ProductionStatus;
        }>(
          `SELECT id, user_id, production_status
           FROM orders
           WHERE transaction_uuid = $1
             AND user_id = $2
           FOR UPDATE`,
          [orderUuid, userId]
        );
        const order = orderRes.rows[0];
        if (!order) {
          throw new AppError('Pesanan tidak ditemukan.', 404);
        }

        if (order.production_status !== PRODUCTION_STATUS.COMPLETED) {
          throw new AppError(
            'Ulasan hanya dapat diberikan setelah pesanan berstatus Selesai (COMPLETED).',
            409
          );
        }

        const itemRes = await client.query<{
          model_id: number;
          model_slug: string;
          model_name: string;
        }>(
          `SELECT oi.model_id, gm.slug AS model_slug, gm.name AS model_name
           FROM order_items oi
           INNER JOIN garment_models gm ON gm.id = oi.model_id
           WHERE oi.order_id = $1
             AND oi.model_id = $2
           LIMIT 1`,
          [order.id, garmentModelId]
        );
        const matchedItem = itemRes.rows[0];
        if (!matchedItem) {
          throw new AppError(
            'Model pakaian yang dipilih tidak termasuk dalam item pesanan ini.',
            400
          );
        }

        const existingRes = await client.query<{ id: number }>(
          `SELECT id
           FROM product_reviews
           WHERE order_id = $1
             AND garment_model_id = $2
           LIMIT 1`,
          [order.id, garmentModelId]
        );
        if (existingRes.rows[0]) {
          throw new AppError(
            'Anda sudah memberikan ulasan untuk produk ini pada pesanan tersebut.',
            409
          );
        }

        const insertedRes = await client.query<ProductReviewRow>(
          `INSERT INTO product_reviews (
             order_id, garment_model_id, user_id, rating, comment,
             photo_storage_path, photo_url
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           RETURNING *`,
          [order.id, garmentModelId, userId, rating, comment, photoStoragePath, photoUrl]
        );

        return {
          ...insertedRes.rows[0]!,
          model_slug: matchedItem.model_slug,
          model_name: matchedItem.model_name,
        };
      });
    },

    async listPublicReviewsByModelSlug(modelSlug, { page, limit }) {
      const modelRes = await dbQuery<{ id: number }>(
        `SELECT id
         FROM garment_models
         WHERE slug = $1
           AND is_active = TRUE
         LIMIT 1`,
        [modelSlug]
      );
      const model = modelRes.rows[0];
      if (!model) {
        return null;
      }

      const offset = (page - 1) * limit;
      const [aggRes, bucketsRes, rowsRes] = await Promise.all([
        dbQuery<{ total: number; avg_rating: string | number }>(
          `SELECT COUNT(*)::int AS total,
                  COALESCE(AVG(rating), 0)::numeric(4,2) AS avg_rating
           FROM product_reviews
           WHERE garment_model_id = $1
             AND is_hidden = FALSE`,
          [model.id]
        ),
        dbQuery<{ rating: number; cnt: number }>(
          `SELECT rating, COUNT(*)::int AS cnt
           FROM product_reviews
           WHERE garment_model_id = $1
             AND is_hidden = FALSE
           GROUP BY rating`,
          [model.id]
        ),
        dbQuery<PublicProductReviewRow>(
          `SELECT pr.uuid,
                  COALESCE(u.full_name, o.customer_name) AS customer_name,
                  pr.rating,
                  pr.comment,
                  pr.photo_storage_path,
                  pr.photo_url,
                  pr.created_at
           FROM product_reviews pr
           INNER JOIN orders o ON o.id = pr.order_id
           LEFT JOIN users u ON u.id = pr.user_id
           WHERE pr.garment_model_id = $1
             AND pr.is_hidden = FALSE
           ORDER BY pr.created_at DESC, pr.id DESC
           LIMIT $2 OFFSET $3`,
          [model.id, limit, offset]
        ),
      ]);

      const countByStar = new Map<number, number>();
      for (const b of bucketsRes.rows) {
        countByStar.set(Number(b.rating), Number(b.cnt));
      }
      const ratingCounts = [5, 4, 3, 2, 1].map((rating) => ({
        rating,
        count: countByStar.get(rating) ?? 0,
      }));

      const total = Number(aggRes.rows[0]?.total ?? 0);
      const averageRating = Number(Number(aggRes.rows[0]?.avg_rating ?? 0).toFixed(2));

      return {
        averageRating,
        reviewCount: total,
        ratingCounts,
        rows: rowsRes.rows,
        total,
      };
    },

    async listAdminReviews(filter) {
      const conditions: string[] = [];
      const params: unknown[] = [];

      if (typeof filter.isHidden === 'boolean') {
        params.push(filter.isHidden);
        conditions.push(`pr.is_hidden = $${params.length}`);
      }
      if (typeof filter.rating === 'number' && Number.isInteger(filter.rating)) {
        params.push(filter.rating);
        conditions.push(`pr.rating = $${params.length}`);
      }
      if (filter.search && filter.search.trim().length > 0) {
        params.push(`%${filter.search.trim()}%`);
        const idx = params.length;
        conditions.push(
          `(o.order_code ILIKE $${idx} OR gm.name ILIKE $${idx} OR o.customer_name ILIKE $${idx} OR pr.comment ILIKE $${idx})`
        );
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const countRes = await dbQuery<{ total: number }>(
        `SELECT COUNT(*)::int AS total
         FROM product_reviews pr
         INNER JOIN orders o ON o.id = pr.order_id
         INNER JOIN garment_models gm ON gm.id = pr.garment_model_id
         ${whereClause}`,
        params
      );
      const total = Number(countRes.rows[0]?.total ?? 0);

      const offset = (filter.page - 1) * filter.limit;
      const listParams = [...params, filter.limit, offset];
      const rowsRes = await dbQuery<AdminProductReviewRow>(
        `SELECT pr.uuid,
                o.order_code,
                o.transaction_uuid AS order_transaction_uuid,
                pr.garment_model_id,
                gm.name AS model_name,
                gm.slug AS model_slug,
                COALESCE(u.full_name, o.customer_name) AS customer_name,
                pr.rating,
                pr.comment,
                pr.photo_storage_path,
                pr.photo_url,
                pr.is_hidden,
                pr.hidden_reason,
                pr.moderated_at,
                pr.created_at
         FROM product_reviews pr
         INNER JOIN orders o ON o.id = pr.order_id
         INNER JOIN garment_models gm ON gm.id = pr.garment_model_id
         LEFT JOIN users u ON u.id = pr.user_id
         ${whereClause}
         ORDER BY pr.created_at DESC, pr.id DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        listParams
      );

      return {
        rows: rowsRes.rows,
        total,
      };
    },

    async moderateReviewAtomic({ reviewUuid, isHidden, hiddenReason, adminUserId }) {
      const updated = await runInTransaction(async (client) => {
        const existingRes = await client.query<{ id: number }>(
          `SELECT id
           FROM product_reviews
           WHERE uuid = $1
           FOR UPDATE`,
          [reviewUuid]
        );
        if (!existingRes.rows[0]) {
          return null;
        }

        const cleanReason = isHidden ? hiddenReason?.trim() || null : null;
        await client.query(
          `UPDATE product_reviews
           SET is_hidden = $1,
               hidden_reason = $2,
               moderated_by = $3,
               moderated_at = NOW()
           WHERE uuid = $4`,
          [isHidden, cleanReason, adminUserId, reviewUuid]
        );

        const detailRes = await client.query<AdminProductReviewRow>(
          `SELECT pr.uuid,
                  o.order_code,
                  o.transaction_uuid AS order_transaction_uuid,
                  pr.garment_model_id,
                  gm.name AS model_name,
                  gm.slug AS model_slug,
                  COALESCE(u.full_name, o.customer_name) AS customer_name,
                  pr.rating,
                  pr.comment,
                  pr.photo_storage_path,
                  pr.photo_url,
                  pr.is_hidden,
                  pr.hidden_reason,
                  pr.moderated_at,
                  pr.created_at
           FROM product_reviews pr
           INNER JOIN orders o ON o.id = pr.order_id
           INNER JOIN garment_models gm ON gm.id = pr.garment_model_id
           LEFT JOIN users u ON u.id = pr.user_id
           WHERE pr.uuid = $1
           LIMIT 1`,
          [reviewUuid]
        );
        return detailRes.rows[0] ?? null;
      });

      return updated;
    },
  };
}

export const reviewModel: ReviewRepository = createReviewModel();

export default reviewModel;
