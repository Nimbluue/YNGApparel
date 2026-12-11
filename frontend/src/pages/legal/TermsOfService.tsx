import { Link } from 'react-router-dom';
import { ScrollReveal } from '../../components/motion/MotionPrimitives';
import { EditorialBackBar } from '../../components/ui/EditorialBackBar';
import { useLanguage } from '../../context/LanguageContext';

interface LegalSection {
  id: string;
  title: string;
  paragraphs: string[];
  bullets?: string[];
}

export default function TermsOfService() {
  const { t, pick } = useLanguage();

  const sections: LegalSection[] = pick(
    [
      {
        id: 'ruang-lingkup',
        title: '1. Ruang Lingkup Layanan & Akun Pelanggan',
        paragraphs: [
          'Dengan mendaftar, masuk melalui Google OAuth, atau membuat pesanan di platform YNG Apparel, Anda menyetujui Syarat & Ketentuan ini secara penuh.',
        ],
        bullets: [
          'Pelanggan wajib memberikan informasi yang akurat dan dapat dihubungi. Untuk pengguna yang masuk via Google OAuth, nomor telepon aktif wajib dilengkapi di Profil atau saat Checkout sebelum pesanan diproses.',
          'Anda bertanggung jawab menjaga kerahasiaan akses akun, perangkat, serta kode OTP yang dikirim ke email Anda.',
          'YNG Apparel berhak membatasi atau menolak permintaan yang terindikasi penyalahgunaan sistem, spam, atau pelanggaran hukum yang berlaku di Republik Indonesia.',
        ],
      },
      {
        id: 'hak-cipta-desain',
        title: '2. Materi Desain Custom & Tanggung Jawab Konten',
        paragraphs: [
          'Seluruh desain, logo, ilustrasi, dan karya seni yang diunggah melalui Custom Lab tetap menjadi hak milik atau tanggung jawab hukum penuh pelanggan.',
        ],
        bullets: [
          'Pelanggan menjamin memiliki izin atau hak penggunaan atas desain yang diunggah dan membebaskan YNG Apparel dari klaim pelanggaran hak cipta/merek pihak ketiga.',
          'Tim studio meninjau kelayakan teknis cetak (resolusi, ukuran, posisi sablon) sebelum produksi. Jika diperlukan revisi desain, status pesanan akan ditandai dan dapat diperbarui langsung oleh pelanggan.',
          'Materi yang mengandung ujaran kebencian, pornografi, atau konten ilegal dapat ditolak dan pesanannya dibatalkan oleh studio.',
        ],
      },
      {
        id: 'harga-dp-ongkir',
        title: '3. Kalkulasi Harga, Skema DP & Ongkos Kirim',
        paragraphs: [
          'Seluruh harga produk, biaya tambahan ukuran/sablon, persentase Down Payment (DP), dan ongkos kirim dihitung dan dikunci secara otoritatif oleh server pada saat checkout.',
        ],
        bullets: [
          'Pembayaran awal (Lunas atau DP sesuai syarat kuantitas minimum) wajib diselesaikan dan diunggah buktinya sebelum batas waktu pembayaran berakhir agar pesanan tidak dibatalkan otomatis.',
          'Untuk pesanan berskema DP, pelunasan sisa tagihan dilakukan setelah proses produksi & Quality Control (QC) selesai sebelum pesanan dikirim atau diambil di studio.',
          'Nomor resi pelacakan eksternal hanya diterbitkan melalui daftar kurir resmi studio.',
        ],
      },
      {
        id: 'pembatalan-refund',
        title: '4. Pembatalan Pesanan, Pengembalian Dana & Penerimaan',
        paragraphs: [
          'Karena produk dibuat secara custom sesuai spesifikasi pesanan Anda, pembatalan mengikuti tahapan produksi aktual:',
        ],
        bullets: [
          'Pesanan yang belum memiliki pembayaran terverifikasi dapat dibatalkan secara langsung oleh pelanggan sebelum masuk antrean cetak.',
          'Pesanan yang sudah dibayar namun belum masuk produksi memerlukan pengajuan pembatalan serta informasi rekening tujuan pengembalian dana (refund) untuk ditinjau admin.',
          'Pesanan yang telah masuk proses cetak/produksi tidak dapat dibatalkan secara sepihak.',
          'Setelah paket diterima, pelanggan dapat mengonfirmasi penerimaan barang dan memberikan ulasan terverifikasi. Pesanan pengiriman yang melewati batas waktu konfirmasi otomatis diselesaikan oleh sistem.',
        ],
      },
      {
        id: 'deaktivasi-dan-hukum',
        title: '5. Penonaktifan Akun & Hukum yang Berlaku',
        paragraphs: [
          'Pelanggan dapat menonaktifkan akun secara mandiri melalui menu Akun -> Keamanan apabila tidak ada pesanan aktif maupun refund yang sedang berjalan.',
          'Penonaktifan akun menghentikan akses masuk tanpa menghapus arsip pembukuan pesanan yang sudah tercatat. Anda tetap dapat memantau pesanan selesai via Live Tracker menggunakan kode order.',
          'Syarat & Ketentuan ini tunduk dan ditafsirkan berdasarkan hukum Negara Kesatuan Republik Indonesia.',
        ],
      },
    ],
    [
      {
        id: 'scope-and-accounts',
        title: '1. Scope of Service & Customer Accounts',
        paragraphs: [
          'By registering, signing in with Google OAuth, or placing an order on YNG Apparel, you agree to these Terms & Conditions.',
        ],
        bullets: [
          'Customers must provide accurate contact information. Customers signing in via Google OAuth must provide an active phone number in Profile or at Checkout before an order can be submitted.',
          'You are responsible for safeguarding your account credentials, devices, and email OTP codes.',
          'YNG Apparel reserves the right to restrict accounts engaged in automated abuse, fraud, or unlawful conduct under Indonesian law.',
        ],
      },
      {
        id: 'design-rights',
        title: '2. Custom Artwork & Content Responsibility',
        paragraphs: [
          'All artwork, logos, and illustrations uploaded through Custom Lab remain the legal responsibility of the submitting customer.',
        ],
        bullets: [
          'You warrant that you hold the rights or license to print the uploaded artwork and indemnify YNG Apparel against third-party intellectual property claims.',
          'Our studio reviews printability (resolution, dimensions, placement) prior to printing. When revision is requested, customers may resubmit artwork directly on the order page.',
          'Artwork containing hate speech, explicit material, or unlawful content may be rejected and the order cancelled.',
        ],
      },
      {
        id: 'pricing-dp-shipping',
        title: '3. Authoritative Pricing, Down Payment & Shipping',
        paragraphs: [
          'All garment pricing, size/print surcharges, Down Payment (DP) eligibility, and shipping rates are calculated and locked by our server at checkout.',
        ],
        bullets: [
          'Initial payment (Full or DP based on minimum quantity threshold) and proof upload must be completed before the payment deadline to avoid automatic cancellation.',
          'For DP orders, remaining balance settlement is required after production and Quality Control (QC) before dispatch or studio pickup.',
          'External tracking URLs are generated strictly from our verified courier directory.',
        ],
      },
      {
        id: 'cancellation-refund',
        title: '4. Order Cancellation, Refunds & Delivery Confirmation',
        paragraphs: [
          'Because custom garments are made to order, cancellation eligibility depends on production stage:',
        ],
        bullets: [
          'Orders without verified payments may be cancelled instantly before entering print queue.',
          'Paid orders not yet in production require a cancellation request with refund destination bank details for admin review.',
          'Orders already in print or pressing stages cannot be self-cancelled.',
          'Upon delivery, customers may confirm receipt and submit verified reviews. Shipped orders past the confirmation window are automatically marked completed.',
        ],
      },
      {
        id: 'deactivation-law',
        title: '5. Account Deactivation & Governing Law',
        paragraphs: [
          'Customers may deactivate their account via Account -> Security once no active orders or pending refunds remain.',
          'Deactivation revokes sign-in access while preserving historical order ledger records for accounting integrity. Completed orders remain accessible via Live Tracker using the order code.',
          'These Terms & Conditions are governed by the laws of the Republic of Indonesia.',
        ],
      },
    ]
  );

  return (
    <div className="space-y-8 pb-12">
      <EditorialBackBar
        fallbackTo="/"
        breadcrumbs={[
          { label: t('breadcrumb.home'), to: '/' },
          { label: pick('Syarat & Ketentuan', 'Terms & Conditions') },
        ]}
      />

      <header className="border-b border-line pb-6">
        <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">
          {pick('DOKUMEN LEGAL · YNG APPAREL', 'LEGAL DOCUMENT · YNG APPAREL')}
        </p>
        <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink sm:text-4xl">
          {pick('Syarat & Ketentuan', 'Terms & Conditions')}
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
          {pick(
            'Ketentuan penggunaan platform Custom Lab, alur pembayaran bertahap, produksi, pembatalan, dan pengelolaan akun di YNG Apparel.',
            'Terms governing the Custom Lab platform, staged payments, production, cancellations, and account management at YNG Apparel.'
          )}
        </p>
        <p className="mt-3 font-sans text-xs font-medium text-ink-muted tabular-nums">
          {pick('Terakhir diperbarui: 12 Desember 2026', 'Last updated: December 12, 2026')}
        </p>
      </header>

      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[248px_1fr] lg:gap-10">
        <aside className="lg:sticky lg:top-24 lg:border-r lg:border-line lg:pr-6">
          <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">
            {pick('Daftar Isi', 'Contents')}
          </p>
          <nav
            aria-label={pick('Daftar isi syarat dan ketentuan', 'Terms and conditions contents')}
            className="mt-3 space-y-1 border-b border-line pb-5 lg:border-b-0 lg:pb-0"
          >
            {sections.map((section) => (
              <a
                key={section.id}
                href={`#${section.id}`}
                className="block py-1.5 text-xs font-medium text-muted transition-colors hover:text-ink"
              >
                {section.title}
              </a>
            ))}
          </nav>

          <div className="mt-5 hidden border-t border-line pt-4 lg:block">
            <Link
              to="/kebijakan-privasi"
              className="text-xs font-semibold text-ink underline decoration-line-strong underline-offset-4 transition-colors hover:text-crimson hover:decoration-crimson"
            >
              {pick('Baca Kebijakan Privasi →', 'Read Privacy Policy →')}
            </Link>
          </div>
        </aside>

        <div className="min-w-0 space-y-8">
          {sections.map((section) => (
            <ScrollReveal key={section.id}>
              <section
                id={section.id}
                className="scroll-mt-24 border-b border-line pb-8 last:border-b-0"
              >
                <h2 className="font-display text-lg font-semibold text-ink sm:text-xl">
                  {section.title}
                </h2>
                <div className="mt-3 space-y-3 text-sm leading-relaxed text-neutral-700">
                  {section.paragraphs.map((paragraph, idx) => (
                    <p key={idx}>{paragraph}</p>
                  ))}
                  {section.bullets ? (
                    <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-neutral-700">
                      {section.bullets.map((bullet, bIdx) => (
                        <li key={bIdx}>{bullet}</li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              </section>
            </ScrollReveal>
          ))}
        </div>
      </div>
    </div>
  );
}
