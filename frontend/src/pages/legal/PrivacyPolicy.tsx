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

export default function PrivacyPolicy() {
  const { t, pick } = useLanguage();

  const sections: LegalSection[] = pick(
    [
      {
        id: 'data-yang-dikumpulkan',
        title: '1. Data Pribadi yang Kami Kumpulkan',
        paragraphs: [
          'YNG Apparel mengumpulkan data pribadi secara terbatas dan proporsional untuk memproses pemesanan custom apparel, komunikasi produksi, pengiriman kurir, dan dukungan layanan pelanggan.',
        ],
        bullets: [
          'Identitas & Kontak: nama lengkap, alamat email, serta nomor telepon / WhatsApp aktif untuk notifikasi dan verifikasi pelacakan pesanan.',
          'Alamat Pengiriman: nama penerima, nomor telepon penerima, provinsi, kota/kabupaten, kecamatan, kode pos, dan alamat lengkap saat Anda menggunakan layanan kurir.',
          'Materi Desain & Catatan Produksi: file desain sablon, spesifikasi ukuran, pilihan bahan, serta catatan produksi yang Anda unggah di Custom Lab.',
          'Data Keamanan & Sesi: informasi teknis minimal seperti alamat IP untuk pencegahan bot (Cloudflare Turnstile), cookie sesi terenkripsi HTTP-only, serta langganan notifikasi browser (Web Push) yang bersifat opsional.',
        ],
      },
      {
        id: 'tujuan-penggunaan',
        title: '2. Tujuan Penggunaan & Komunikasi Resmi',
        paragraphs: [
          'Data Anda hanya digunakan untuk kepentingan operasional yang sah dan transparan sesuai prinsip Pelindungan Data Pribadi (UU No. 27 Tahun 2022 / UU PDP Indonesia):',
        ],
        bullets: [
          'Mengirimkan kode verifikasi OTP 6 digit, tautan pengaturan ulang kata sandi, dan pembaruan status pesanan melalui domain email resmi @yngapparel.web.id.',
          'Mengirimkan pemberitahuan real-time melalui notifikasi dalam aplikasi dan W3C Web Push (hanya bila Anda mengizinkan secara eksplisit).',
          'Menghitung estimasi berat dan tarif pengiriman serta memproses penerbitan resi kurir dan dokumentasi Quality Control (QC).',
          'YNG Apparel tidak pernah menjual, menyewakan, atau memperdagangkan data pribadi pelanggan kepada pihak ketiga untuk tujuan periklanan.',
        ],
      },
      {
        id: 'keamanan-autentikasi',
        title: '3. Keamanan Kata Sandi, Google OAuth & Anti-Bot',
        paragraphs: ['Kami menerapkan standar keamanan industri untuk melindungi akses akun Anda:'],
        bullets: [
          'Kata sandi lokal disimpan dalam bentuk hash kriptografis bcrypt (bukan teks polos) dan perubahan kata sandi langsung mencabut sesi di seluruh perangkat lain.',
          'Jika Anda masuk menggunakan "Lanjutkan dengan Google", kami memverifikasi Google ID Token secara langsung di server dan hanya menyimpan pengidentifikasi akun Google (sub), nama, serta email terverifikasi Anda tanpa meminta kata sandi Google Anda.',
          'Formulir publik dilindungi oleh Cloudflare Turnstile untuk mencegah penyalahgunaan otomatis dan brute-force tanpa mengumpulkan data profil komersial.',
          'Seluruh file desain privat dan bukti pembayaran disimpan terisolasi di object storage privat dan hanya dapat diakses menggunakan Signed URL berbatas waktu.',
        ],
      },
      {
        id: 'retensi-dan-deaktivasi',
        title: '4. Penyimpanan Data & Penonaktifan Akun',
        paragraphs: [
          'Anda dapat menonaktifkan akun secara mandiri kapan saja melalui halaman Akun -> Keamanan setelah seluruh pesanan aktif selesai.',
          'Saat akun dinonaktifkan, akses masuk segera ditutup, seluruh sesi aktif dicabut (token_version dinaikkan), token OTP/pemulihan sandi dihanguskan, dan langganan Web Push perangkat dihapus.',
          'Sesuai kewajiban pembukuan, perpajakan, dan audit transaksi yang berlaku, catatan pesanan historis beserta snapshot faktur tetap disimpan secara aman dan tidak dihapus dari arsip transaksi studio.',
        ],
      },
      {
        id: 'hak-pengguna',
        title: '5. Hak Subjek Data & Kontak Privasi',
        paragraphs: [
          'Sesuai prinsip UU PDP Indonesia, Anda berhak mengakses, memperbarui, melengkapi data profil dan buku alamat, mencabut persetujuan notifikasi Web Push di browser, serta mengajukan permintaan klarifikasi data pribadi.',
          'Untuk pertanyaan privasi atau kendala akses akun yang telah dinonaktifkan, hubungi tim studio kami melalui saluran resmi di Footer atau WhatsApp Studio YNG Apparel.',
        ],
      },
    ],
    [
      {
        id: 'data-collected',
        title: '1. Personal Data We Collect',
        paragraphs: [
          'YNG Apparel collects personal data strictly as needed to fulfill custom apparel orders, production communication, courier shipping, and customer support.',
        ],
        bullets: [
          'Identity & Contact: full name, email address, and active phone / WhatsApp number for production updates and order tracker verification.',
          'Shipping Details: recipient name, recipient phone number, province, city, district, postal code, and full street address when selecting courier delivery.',
          'Design Assets & Production Notes: uploaded artwork files, garment sizing, fabric selections, and production instructions submitted in Custom Lab.',
          'Security & Session Signals: minimal technical metadata such as IP address for Cloudflare Turnstile bot protection, HTTP-only session cookies, and optional browser Web Push subscriptions.',
        ],
      },
      {
        id: 'data-usage',
        title: '2. Purpose of Processing & Official Communications',
        paragraphs: [
          'Your data is processed solely for legitimate operational purposes in accordance with Indonesia Personal Data Protection Law (UU PDP) principles:',
        ],
        bullets: [
          'Delivering 6-digit verification OTP codes, password reset links, and order status updates via our official @yngapparel.web.id email domain.',
          'Sending real-time updates through in-app notifications and opt-in W3C Web Push alerts.',
          'Calculating shipping weights, courier rates, waybills, and Quality Control (QC) inspection previews.',
          'YNG Apparel never sells, rents, or trades customer personal information to third parties for advertising.',
        ],
      },
      {
        id: 'auth-security',
        title: '3. Password Security, Google OAuth & Anti-Bot Protection',
        paragraphs: [
          'We enforce layered security controls across authentication and file storage:',
        ],
        bullets: [
          'Local passwords are hashed with bcrypt (never stored in plaintext), and updating your password immediately revokes sessions on other devices.',
          'When signing in with "Continue with Google", our backend verifies the Google ID Token and stores only your Google subject ID, name, and verified email—never your Google password.',
          'Public authentication endpoints are protected by Cloudflare Turnstile to mitigate automated abuse and credential stuffing.',
          'Private design files and payment proofs are stored in private object storage and accessed only through short-lived Signed URLs.',
        ],
      },
      {
        id: 'retention-deactivation',
        title: '4. Data Retention & Account Deactivation',
        paragraphs: [
          'You may self-deactivate your account at any time from Account -> Security once all active orders and pending refunds are finalized.',
          'Upon deactivation, login access is immediately blocked, all active sessions are revoked, pending OTP/password reset tokens are invalidated, and Web Push device subscriptions are removed.',
          'To maintain statutory financial, tax, and production audit integrity, historical order records and invoice snapshots remain preserved in our transaction archive.',
        ],
      },
      {
        id: 'user-rights',
        title: '5. Your Rights & Contact',
        paragraphs: [
          'Under Indonesian UU PDP principles, you have the right to access, correct, and update your profile and address book, withdraw browser push permissions, and request clarification regarding your personal data.',
          'For privacy inquiries or assistance regarding a deactivated account, contact YNG Apparel Studio through our official WhatsApp or contact channels listed in the Footer.',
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
          { label: pick('Kebijakan Privasi', 'Privacy Policy') },
        ]}
      />

      <header className="border-b border-line pb-6">
        <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">
          {pick('DOKUMEN LEGAL · YNG APPAREL', 'LEGAL DOCUMENT · YNG APPAREL')}
        </p>
        <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink sm:text-4xl">
          {pick('Kebijakan Privasi', 'Privacy Policy')}
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
          {pick(
            'Komitmen YNG Apparel dalam melindungi data pribadi pelanggan, berkas desain custom, serta keamanan transaksi produksi.',
            'YNG Apparel’s commitment to protecting customer personal data, custom design assets, and production transaction security.'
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
            aria-label={pick('Daftar isi kebijakan privasi', 'Privacy policy contents')}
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
              to="/syarat-ketentuan"
              className="text-xs font-semibold text-ink underline decoration-line-strong underline-offset-4 transition-colors hover:text-crimson hover:decoration-crimson"
            >
              {pick('Baca Syarat & Ketentuan →', 'Read Terms & Conditions →')}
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
