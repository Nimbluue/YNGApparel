import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type AdminProductReviewDto } from '@yng/shared';
import { Eye, EyeOff, Search, Star } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { ErrorState } from '../../components/ui/ErrorState';
import { Input, Textarea } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Select } from '../../components/ui/Select';
import { Skeleton } from '../../components/ui/Skeleton';
import { useToast } from '../../components/ui/toastContext';
import { formatWibDateTime } from '../../services/orderService';
import {
  getAdminReviews,
  moderateAdminReview,
  reviewQueryKeys,
} from '../../services/reviewService';
import { extractApiError } from '../../utils/apiError';

type VisibilityTab = 'all' | 'visible' | 'hidden';

export default function AdminReviews() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [visibilityTab, setVisibilityTab] = useState<VisibilityTab>('all');
  const [ratingFilter, setRatingFilter] = useState<string>('');
  const [searchInput, setSearchInput] = useState('');
  const [page, setPage] = useState(1);

  const [hideModalReview, setHideModalReview] = useState<AdminProductReviewDto | null>(null);
  const [hideReason, setHideReason] = useState('');
  const [previewPhotoUrl, setPreviewPhotoUrl] = useState<string | null>(null);

  const queryFilter = useMemo(
    () => ({
      isHidden: visibilityTab === 'all' ? undefined : visibilityTab === 'hidden',
      rating: ratingFilter ? Number(ratingFilter) : undefined,
      search: searchInput.trim() ? searchInput.trim() : undefined,
      page,
      limit: 20,
    }),
    [page, ratingFilter, searchInput, visibilityTab]
  );

  const reviewsQuery = useQuery({
    queryKey: reviewQueryKeys.admin(queryFilter),
    queryFn: () => getAdminReviews(queryFilter),
  });

  const moderateMutation = useMutation({
    mutationFn: ({
      reviewUuid,
      isHidden,
      reason,
    }: {
      reviewUuid: string;
      isHidden: boolean;
      reason: string | null;
    }) => moderateAdminReview(reviewUuid, { isHidden, reason }),
    onSuccess: async (updated) => {
      toast(
        updated.isHidden
          ? 'Ulasan disembunyikan dari halaman produk.'
          : 'Ulasan ditampilkan kembali ke halaman produk.',
        'ok'
      );
      setHideModalReview(null);
      setHideReason('');
      await queryClient.invalidateQueries({ queryKey: reviewQueryKeys.all });
    },
    onError: (err) => {
      const parsed = extractApiError(err, 'Gagal memperbarui status moderasi ulasan.');
      toast(parsed.message, 'err', { details: parsed.details });
    },
  });

  const reviews = reviewsQuery.data?.items ?? [];
  const meta = reviewsQuery.data?.meta;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <p className="eyebrow">Moderasi Pelanggan</p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Ulasan Produk Terverifikasi
          </h1>
          <p className="mt-1 text-sm text-muted">
            Pantau ulasan pelanggan yang sudah menyelesaikan pesanan dan sembunyikan ulasan yang
            melanggar pedoman tanpa menghapus data historis.
          </p>
        </div>
      </header>

      {/* Filter Toolbar */}
      <section className="flex flex-col gap-3 rounded-sm border border-line bg-surface p-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'all', label: 'Semua' },
              { id: 'visible', label: 'Tampil Publik' },
              { id: 'hidden', label: 'Disembunyikan' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setVisibilityTab(tab.id);
                setPage(1);
              }}
              className={`rounded-sm border px-3.5 py-2 font-display text-xs font-semibold transition ${
                visibilityTab === tab.id
                  ? 'border-ink bg-ink text-white'
                  : 'border-line bg-parchment text-ink hover:border-ink'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:w-[440px]">
          <div className="relative">
            <Input
              label="Cari Kode Order / Model / Nama"
              placeholder="Mis. YNG- atau Kaos"
              value={searchInput}
              onChange={(event) => {
                setSearchInput(event.target.value);
                setPage(1);
              }}
            />
            <Search
              size={14}
              className="pointer-events-none absolute right-3 top-[38px] text-muted"
              aria-hidden="true"
            />
          </div>
          <Select
            label="Filter Bintang"
            value={ratingFilter}
            onChange={(event) => {
              setRatingFilter(event.target.value);
              setPage(1);
            }}
          >
            <option value="">Semua Rating</option>
            <option value="5">5 Bintang</option>
            <option value="4">4 Bintang</option>
            <option value="3">3 Bintang</option>
            <option value="2">2 Bintang</option>
            <option value="1">1 Bintang</option>
          </Select>
        </div>
      </section>

      {reviewsQuery.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : reviewsQuery.isError ? (
        <ErrorState
          title="Gagal memuat daftar ulasan"
          message="Terjadi kendala saat mengambil data ulasan dari server."
          retry={() => void reviewsQuery.refetch()}
        />
      ) : reviews.length === 0 ? (
        <div className="rounded-sm border border-line bg-surface p-8 text-center">
          <p className="font-display text-base font-semibold text-ink">Belum ada ulasan</p>
          <p className="mt-1 text-xs text-muted">
            Tidak ada ulasan pelanggan yang cocok dengan filter saat ini.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {reviews.map((review) => (
            <article
              key={review.uuid}
              className={`rounded-sm border p-4 transition sm:p-5 ${
                review.isHidden ? 'border-[#DC2626]/30 bg-[#FEE2E2]/20' : 'border-line bg-surface'
              }`}
            >
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0 flex-1 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Link
                      to={`/admin/orders/${review.orderTransactionUuid}`}
                      className="font-mono font-bold text-ink underline underline-offset-4 hover:text-crimson"
                    >
                      {review.orderCode}
                    </Link>
                    <span className="text-muted">·</span>
                    <span className="font-semibold text-ink">{review.modelName}</span>
                    <span className="text-muted">·</span>
                    <span className="text-muted">{review.customerName}</span>
                    <span
                      className={`rounded-sm border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                        review.isHidden
                          ? 'border-[#DC2626]/30 bg-[#FEE2E2] text-[#B91C1C]'
                          : 'border-[#059669]/25 bg-[#D1FAE5] text-[#047857]'
                      }`}
                    >
                      {review.isHidden ? 'Disembunyikan' : 'Tampil'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-0.5">
                      {Array.from({ length: 5 }).map((_, index) => (
                        <Star
                          key={index}
                          size={15}
                          className={
                            index < review.rating
                              ? 'fill-amber-400 text-amber-500'
                              : 'text-line-strong'
                          }
                        />
                      ))}
                    </div>
                    <span className="font-mono text-xs text-muted tabular-nums">
                      {formatWibDateTime(review.createdAt)}
                    </span>
                  </div>

                  {review.comment ? (
                    <p className="text-sm leading-relaxed text-ink">{review.comment}</p>
                  ) : (
                    <p className="text-xs italic text-muted">Tidak ada komentar tertulis.</p>
                  )}

                  {review.isHidden && review.hiddenReason ? (
                    <p className="rounded-sm border border-[#DC2626]/25 bg-surface px-3 py-2 text-xs text-[#B91C1C]">
                      <span className="font-semibold">Alasan disembunyikan:</span>{' '}
                      {review.hiddenReason}
                    </p>
                  ) : null}
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-3">
                  {review.photoUrl ? (
                    <button
                      type="button"
                      onClick={() => setPreviewPhotoUrl(review.photoUrl)}
                      className="overflow-hidden rounded-sm border border-line bg-parchment hover:border-ink"
                    >
                      <img
                        src={review.photoUrl}
                        alt={review.modelName}
                        className="h-16 w-16 object-cover"
                      />
                    </button>
                  ) : null}

                  {review.isHidden ? (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      loading={
                        moderateMutation.isPending &&
                        moderateMutation.variables?.reviewUuid === review.uuid
                      }
                      onClick={() =>
                        moderateMutation.mutate({
                          reviewUuid: review.uuid,
                          isHidden: false,
                          reason: null,
                        })
                      }
                    >
                      <Eye size={14} />
                      <span>Tampilkan Kembali</span>
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      onClick={() => {
                        setHideModalReview(review);
                        setHideReason('');
                      }}
                    >
                      <EyeOff size={14} />
                      <span>Sembunyikan</span>
                    </Button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {meta && meta.totalPages > 1 ? (
        <div className="flex items-center justify-between border-t border-line pt-4 text-xs">
          <span className="font-mono text-muted tabular-nums">
            Halaman {meta.page} dari {meta.totalPages} ({meta.total} ulasan)
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((prev) => Math.max(1, prev - 1))}
            >
              Sebelumnya
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={page >= meta.totalPages}
              onClick={() => setPage((prev) => Math.min(meta.totalPages, prev + 1))}
            >
              Berikutnya
            </Button>
          </div>
        </div>
      ) : null}

      {/* Modal Alasan Menyembunyikan Ulasan */}
      <Modal
        open={Boolean(hideModalReview)}
        onClose={() => {
          if (!moderateMutation.isPending) {
            setHideModalReview(null);
          }
        }}
        title="Sembunyikan Ulasan Pelanggan"
        size="sm"
      >
        {hideModalReview ? (
          <div className="space-y-4">
            <p className="text-xs leading-relaxed text-muted">
              Ulasan dari{' '}
              <span className="font-semibold text-ink">{hideModalReview.customerName}</span> untuk{' '}
              <span className="font-semibold text-ink">{hideModalReview.modelName}</span> tidak akan
              tampil di halaman produk publik maupun perhitungan rating rata-rata.
            </p>
            <Textarea
              label="Alasan Moderasi (Wajib min. 3 karakter)"
              placeholder="Mis. Mengandung kata kasar, spam, atau foto tidak relevan."
              rows={3}
              value={hideReason}
              onChange={(event) => setHideReason(event.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={moderateMutation.isPending}
                onClick={() => setHideModalReview(null)}
              >
                Batal
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                disabled={hideReason.trim().length < 3 || moderateMutation.isPending}
                loading={moderateMutation.isPending}
                onClick={() =>
                  moderateMutation.mutate({
                    reviewUuid: hideModalReview.uuid,
                    isHidden: true,
                    reason: hideReason.trim(),
                  })
                }
              >
                Sembunyikan Ulasan
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(previewPhotoUrl)}
        onClose={() => setPreviewPhotoUrl(null)}
        title="Foto Ulasan Pelanggan"
        size="md"
      >
        {previewPhotoUrl ? (
          <img
            src={previewPhotoUrl}
            alt="Foto ulasan pelanggan"
            className="max-h-[75vh] w-full rounded-sm object-contain"
          />
        ) : null}
      </Modal>
    </div>
  );
}
