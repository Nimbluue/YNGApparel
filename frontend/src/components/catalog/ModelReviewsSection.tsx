import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, ShieldCheck, Star } from 'lucide-react';
import { useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { getModelReviews, reviewQueryKeys } from '../../services/reviewService';
import { formatLocalizedWibDate } from '../../utils/localizedLabels';
import { Modal } from '../ui/Modal';

interface ModelReviewsSectionProps {
  modelSlug: string;
}

export function ModelReviewsSection({ modelSlug }: ModelReviewsSectionProps) {
  const { locale, pick } = useLanguage();
  const [page, setPage] = useState(1);
  const [zoomedPhotoUrl, setZoomedPhotoUrl] = useState<string | null>(null);

  const reviewsQuery = useQuery({
    queryKey: reviewQueryKeys.model(modelSlug, page, 5),
    queryFn: () => getModelReviews(modelSlug, page, 5),
    enabled: Boolean(modelSlug),
  });

  const data = reviewsQuery.data;

  return (
    <section
      aria-labelledby="model-verified-reviews-heading"
      className="mt-10 rounded-sm border border-line bg-surface p-5 sm:p-7"
    >
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <p className="eyebrow">{pick('Testimoni Pelanggan', 'Customer Feedback')}</p>
          <h2
            id="model-verified-reviews-heading"
            className="mt-1 font-display text-xl font-semibold text-ink sm:text-2xl"
          >
            {pick('Ulasan Pembeli Terverifikasi', 'Verified Buyer Reviews')}
          </h2>
        </div>

        {data && data.reviewCount > 0 ? (
          <div className="flex items-center gap-3 rounded-sm border border-line bg-parchment px-4 py-2.5">
            <div className="flex items-center gap-1.5">
              <Star size={18} className="fill-amber-400 text-amber-500" aria-hidden="true" />
              <span className="font-mono text-xl font-bold text-ink tabular-nums">
                {data.averageRating.toFixed(1)}
              </span>
            </div>
            <span className="h-5 w-px bg-line-strong" aria-hidden="true" />
            <span className="text-xs font-medium text-ink-muted tabular-nums">
              {data.reviewCount} {pick('ulasan', 'reviews')}
            </span>
          </div>
        ) : null}
      </div>

      {reviewsQuery.isLoading ? (
        <div className="py-8 text-sm text-ink-muted">
          {pick('Memuat ulasan pembeli...', 'Loading customer reviews...')}
        </div>
      ) : !data || data.reviewCount === 0 ? (
        <div className="py-8 text-center">
          <p className="text-sm font-medium text-ink">
            {pick(
              'Belum ada ulasan terverifikasi untuk model ini.',
              'No verified reviews for this model yet.'
            )}
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            {pick(
              'Jadilah yang pertama mengulas setelah pesananmu selesai diterima.',
              'Be the first to review after receiving your completed order.'
            )}
          </p>
        </div>
      ) : (
        <div className="mt-6 grid gap-8 lg:grid-cols-12">
          {/* Ringkasan Distribusi Bintang */}
          <div className="space-y-2 lg:col-span-4">
            {[5, 4, 3, 2, 1].map((starValue) => {
              const bucket = data.ratingCounts.find((item) => item.rating === starValue);
              const count = bucket?.count ?? 0;
              const pct = data.reviewCount > 0 ? Math.round((count / data.reviewCount) * 100) : 0;
              return (
                <div key={starValue} className="flex items-center gap-2.5 text-xs">
                  <span className="flex w-10 shrink-0 items-center gap-1 font-mono font-semibold text-ink tabular-nums">
                    {starValue}
                    <Star size={12} className="fill-amber-400 text-amber-500" aria-hidden="true" />
                  </span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-parchment">
                    <div
                      className="h-full rounded-full bg-amber-400 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="w-8 shrink-0 text-right font-mono text-[11px] text-ink-muted tabular-nums">
                    {count}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Daftar Ulasan */}
          <div className="space-y-4 lg:col-span-8">
            {data.items.map((review) => (
              <article
                key={review.uuid}
                className="space-y-2.5 rounded-sm border border-line bg-parchment/55 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-sm font-semibold text-ink">
                      {review.reviewerDisplayName}
                    </span>
                    {review.verifiedPurchase ? (
                      <span className="inline-flex items-center gap-1 rounded-sm border border-status-ok/30 bg-status-ok/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-status-ok">
                        <ShieldCheck size={11} aria-hidden="true" />
                        {pick('Pembelian Terverifikasi', 'Verified Purchase')}
                      </span>
                    ) : null}
                  </div>
                  <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                    {formatLocalizedWibDate(review.createdAt, locale)}
                  </span>
                </div>

                <div className="flex items-center gap-1">
                  {Array.from({ length: 5 }).map((_, index) => (
                    <Star
                      key={index}
                      size={14}
                      className={
                        index < review.rating ? 'fill-amber-400 text-amber-500' : 'text-line-strong'
                      }
                      aria-hidden="true"
                    />
                  ))}
                </div>

                {review.comment ? (
                  <p className="text-sm leading-relaxed text-ink">{review.comment}</p>
                ) : null}

                {review.photoUrl ? (
                  <button
                    type="button"
                    onClick={() => setZoomedPhotoUrl(review.photoUrl)}
                    className="overflow-hidden rounded-sm border border-line bg-surface transition hover:border-ink"
                  >
                    <img
                      src={review.photoUrl}
                      alt={review.reviewerDisplayName}
                      loading="lazy"
                      className="h-24 w-24 object-cover"
                    />
                  </button>
                ) : null}
              </article>
            ))}

            {data.pagination.totalPages > 1 ? (
              <div className="flex items-center justify-between border-t border-line pt-4">
                <span className="font-mono text-xs text-ink-muted tabular-nums">
                  {pick('Halaman', 'Page')} {data.pagination.page} / {data.pagination.totalPages}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                    disabled={page <= 1}
                    className="btn-secondary px-3 py-1.5 text-xs"
                  >
                    <ChevronLeft size={14} />
                    <span>{pick('Sebelumnya', 'Previous')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPage((prev) => Math.min(data.pagination.totalPages, prev + 1))
                    }
                    disabled={page >= data.pagination.totalPages}
                    className="btn-secondary px-3 py-1.5 text-xs"
                  >
                    <span>{pick('Berikutnya', 'Next')}</span>
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}

      <Modal
        open={Boolean(zoomedPhotoUrl)}
        onClose={() => setZoomedPhotoUrl(null)}
        title={pick('Foto Ulasan Pembeli', 'Buyer Review Photo')}
        size="md"
      >
        {zoomedPhotoUrl ? (
          <img
            src={zoomedPhotoUrl}
            alt={pick('Foto ulasan pembeli', 'Buyer review photo')}
            className="max-h-[75vh] w-full rounded-sm object-contain"
          />
        ) : null}
      </Modal>
    </section>
  );
}
