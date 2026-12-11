import { env, type EmailProvider } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';

const EMAIL_REQUEST_TIMEOUT_MS = 8000;

export interface TransactionalEmailPayload {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface SendRegistrationOtpEmailInput {
  to: string;
  fullName: string;
  otp: string;
  expiresInMinutes?: number;
}

export interface SendPasswordResetEmailInput {
  to: string;
  fullName: string;
  resetToken: string;
  expiresInMinutes?: number;
}

export interface SendStaffInviteEmailInput {
  to: string;
  fullName: string;
  invitedByName: string;
  inviteToken: string;
  expiresInHours?: number;
}

export interface EmailSendResult {
  delivered: boolean;
  provider: EmailProvider;
  messageId: string | null;
}

export interface EmailServiceDeps {
  fetchImpl?: typeof fetch;
  config?: {
    nodeEnv?: string;
    isProduction?: boolean;
    provider?: EmailProvider;
    apiKey?: string;
    from?: string;
    appPublicUrl?: string;
  };
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function parseEmailSender(rawFrom: string): { name: string; email: string } {
  const trimmed = String(rawFrom || '').trim();
  const match = /^(.*?)\s*<([^<>@\s]+@[^<>@\s]+)>$/.exec(trimmed);
  if (match) {
    const name = match[1]!.replace(/^["']|["']$/g, '').trim() || 'YNG Apparel';
    const email = match[2]!.trim();
    return { name, email };
  }
  return {
    name: 'YNG Apparel',
    email: trimmed || 'noreply@yngapparel.web.id',
  };
}

function buildMonochromeEmailShell(options: {
  eyebrow: string;
  heading: string;
  bodyHtml: string;
  footerText: string;
}): string {
  return `<!doctype html>
<html lang="id">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(options.heading)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f5f5f5;color:#111111;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background-color:#f5f5f5;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:540px;background-color:#ffffff;border:1px solid #e5e5e5;">
            <tr>
              <td style="background-color:#111111;padding:22px 28px;border-bottom:1px solid #111111;">
                <p style="margin:0;font-size:11px;letter-spacing:0.22em;text-transform:uppercase;color:#a3a3a3;">${escapeHtml(options.eyebrow)}</p>
                <h1 style="margin:6px 0 0;font-size:20px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#ffffff;">YNG APPAREL</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <h2 style="margin:0 0 14px;font-size:18px;font-weight:600;line-height:1.35;color:#111111;">${escapeHtml(options.heading)}</h2>
                ${options.bodyHtml}
              </td>
            </tr>
            <tr>
              <td style="padding:18px 28px;background-color:#fafafa;border-top:1px solid #e5e5e5;">
                <p style="margin:0;font-size:12px;line-height:1.5;color:#666666;">${escapeHtml(options.footerText)}</p>
                <p style="margin:8px 0 0;font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:#888888;">YNG APPAREL · BATAM CUSTOM STUDIO</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export function createEmailService(deps: EmailServiceDeps = {}) {
  const fetchFn = deps.fetchImpl ?? fetch;

  function resolveConfig() {
    const nodeEnv = String(deps.config?.nodeEnv ?? env.nodeEnv ?? 'development').trim();
    const isProduction = deps.config?.isProduction ?? nodeEnv === 'production';
    const apiKey = String(deps.config?.apiKey ?? env.emailApiKey ?? '').trim();
    const rawProvider = deps.config?.provider ?? env.emailProvider;
    const provider: EmailProvider =
      rawProvider === 'resend' || rawProvider === 'brevo' || rawProvider === 'console'
        ? rawProvider
        : apiKey
          ? 'resend'
          : 'console';
    const from =
      String(
        deps.config?.from ?? env.emailFrom ?? 'YNG Apparel <noreply@yngapparel.web.id>'
      ).trim() || 'YNG Apparel <noreply@yngapparel.web.id>';
    const appPublicUrl =
      String(deps.config?.appPublicUrl ?? env.appPublicUrl ?? '')
        .trim()
        .replace(/\/+$/, '') ||
      (isProduction ? 'https://yngapparel.web.id' : 'http://localhost:5173');

    return { nodeEnv, isProduction, apiKey, provider, from, appPublicUrl };
  }

  async function sendTransactionalEmail(
    payload: TransactionalEmailPayload
  ): Promise<EmailSendResult> {
    const cfg = resolveConfig();
    const to = payload.to.trim().toLowerCase();

    if (cfg.provider === 'console' || !cfg.apiKey) {
      if (cfg.isProduction) {
        console.error(
          `[EmailService] Konfigurasi provider email produksi tidak lengkap (provider=${cfg.provider}).`
        );
        throw new AppError(
          'Layanan pengiriman email sedang tidak tersedia. Silakan coba beberapa saat lagi.',
          503
        );
      }

      if (cfg.nodeEnv === 'development') {
        console.info(
          `[EmailService:console] To=${to} | Subject="${payload.subject}"\n${payload.text}`
        );
      } else {
        console.info(`[EmailService:console] To=${to} | Subject="${payload.subject}"`);
      }

      return {
        delivered: true,
        provider: 'console',
        messageId: 'console-dev',
      };
    }

    const signal = AbortSignal.timeout(EMAIL_REQUEST_TIMEOUT_MS);

    if (cfg.provider === 'resend') {
      const response = await fetchFn('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cfg.apiKey}`,
        },
        body: JSON.stringify({
          from: cfg.from,
          to: [to],
          subject: payload.subject,
          html: payload.html,
          text: payload.text,
        }),
        signal,
      });

      if (!response.ok) {
        console.error(`[EmailService:resend] Gagal mengirim email (HTTP ${response.status}).`);
        throw new AppError('Gagal mengirim email transaksional. Silakan coba lagi.', 502);
      }

      let messageId: string | null = null;
      try {
        const json = (await response.json()) as { id?: unknown };
        if (typeof json?.id === 'string') {
          messageId = json.id;
        }
      } catch {
        // Abaikan jika respons body bukan JSON
      }

      return {
        delivered: true,
        provider: 'resend',
        messageId,
      };
    }

    // Provider Brevo (v3 SMTP API)
    const sender = parseEmailSender(cfg.from);
    const response = await fetchFn('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-key': cfg.apiKey,
      },
      body: JSON.stringify({
        sender,
        to: [{ email: to }],
        subject: payload.subject,
        htmlContent: payload.html,
        textContent: payload.text,
      }),
      signal,
    });

    if (!response.ok) {
      console.error(`[EmailService:brevo] Gagal mengirim email (HTTP ${response.status}).`);
      throw new AppError('Gagal mengirim email transaksional. Silakan coba lagi.', 502);
    }

    let messageId: string | null = null;
    try {
      const json = (await response.json()) as { messageId?: unknown };
      if (typeof json?.messageId === 'string') {
        messageId = json.messageId;
      }
    } catch {
      // Abaikan jika respons body bukan JSON
    }

    return {
      delivered: true,
      provider: 'brevo',
      messageId,
    };
  }

  return {
    sendTransactionalEmail,

    async sendRegistrationOtpEmail(input: SendRegistrationOtpEmailInput): Promise<EmailSendResult> {
      const expiresInMinutes = input.expiresInMinutes ?? 10;
      const safeName = escapeHtml(input.fullName.trim() || 'Pelanggan');
      const safeOtp = escapeHtml(input.otp.trim());

      const html = buildMonochromeEmailShell({
        eyebrow: 'Verifikasi Akun',
        heading: 'Kode Verifikasi Email Anda',
        bodyHtml: `
          <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#262626;">Halo ${safeName},</p>
          <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#404040;">
            Gunakan kode OTP 6 digit di bawah ini untuk menyelesaikan pendaftaran akun Anda di YNG Apparel:
          </p>
          <div style="margin:0 0 20px;padding:18px 20px;background-color:#fafafa;border:1px solid #111111;text-align:center;">
            <span style="font-family:'JetBrains Mono','IBM Plex Mono',Menlo,Consolas,monospace;font-size:32px;font-weight:700;letter-spacing:0.32em;color:#111111;">${safeOtp}</span>
          </div>
          <p style="margin:0 0 10px;font-size:13px;line-height:1.6;color:#404040;">
            Kode ini berlaku selama <strong>${expiresInMinutes} menit</strong>. Jangan bagikan kode ini kepada siapa pun termasuk pihak yang mengaku dari YNG Apparel.
          </p>
        `,
        footerText:
          'Jika Anda tidak merasa mendaftar di YNG Apparel, abaikan email ini dan akun tidak akan diaktifkan.',
      });

      const text = [
        `YNG APPAREL — Verifikasi Email`,
        ``,
        `Halo ${input.fullName.trim() || 'Pelanggan'},`,
        `Gunakan kode OTP 6 digit berikut untuk menyelesaikan pendaftaran akun Anda:`,
        ``,
        `KODE OTP: ${input.otp.trim()}`,
        ``,
        `Kode berlaku selama ${expiresInMinutes} menit. Jangan bagikan kode ini kepada siapa pun.`,
        `Jika Anda tidak merasa mendaftar, abaikan email ini.`,
      ].join('\n');

      return sendTransactionalEmail({
        to: input.to,
        subject: 'Kode Verifikasi Pendaftaran YNG Apparel',
        html,
        text,
      });
    },

    async sendPasswordResetEmail(input: SendPasswordResetEmailInput): Promise<EmailSendResult> {
      const cfg = resolveConfig();
      const expiresInMinutes = input.expiresInMinutes ?? 15;
      const safeName = escapeHtml(input.fullName.trim() || 'Pelanggan');
      const resetUrl = `${cfg.appPublicUrl}/reset-password?token=${encodeURIComponent(input.resetToken)}`;
      const safeResetUrl = escapeHtml(resetUrl);

      const html = buildMonochromeEmailShell({
        eyebrow: 'Pemulihan Sandi',
        heading: 'Atur Ulang Kata Sandi Anda',
        bodyHtml: `
          <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#262626;">Halo ${safeName},</p>
          <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#404040;">
            Kami menerima permintaan untuk mengatur ulang kata sandi akun YNG Apparel Anda. Klik tombol di bawah ini untuk membuat kata sandi baru:
          </p>
          <div style="margin:0 0 22px;">
            <a href="${safeResetUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#111111;color:#ffffff;text-decoration:none;font-size:13px;font-weight:600;letter-spacing:0.1em;text-transform:uppercase;padding:14px 24px;border:1px solid #111111;">
              Atur Ulang Kata Sandi
            </a>
          </div>
          <p style="margin:0 0 8px;font-size:12px;line-height:1.5;color:#666666;">
            Jika tombol tidak berfungsi, salin dan buka tautan berikut di browser Anda:
          </p>
          <p style="margin:0 0 18px;word-break:break-all;font-family:'JetBrains Mono','IBM Plex Mono',Menlo,Consolas,monospace;font-size:11px;line-height:1.5;color:#111111;">
            ${safeResetUrl}
          </p>
          <p style="margin:0;font-size:13px;line-height:1.6;color:#404040;">
            Tautan ini hanya dapat digunakan <strong>satu kali</strong> dan berlaku selama <strong>${expiresInMinutes} menit</strong>.
          </p>
        `,
        footerText:
          'Jika Anda tidak meminta pemulihan kata sandi, abaikan email ini. Kata sandi akun Anda tidak berubah.',
      });

      const text = [
        `YNG APPAREL — Atur Ulang Kata Sandi`,
        ``,
        `Halo ${input.fullName.trim() || 'Pelanggan'},`,
        `Kami menerima permintaan untuk mengatur ulang kata sandi akun YNG Apparel Anda.`,
        `Buka tautan berikut (berlaku ${expiresInMinutes} menit, hanya sekali pakai):`,
        ``,
        resetUrl,
        ``,
        `Jika Anda tidak meminta pengaturan ulang kata sandi, abaikan email ini.`,
      ].join('\n');

      return sendTransactionalEmail({
        to: input.to,
        subject: 'Atur Ulang Kata Sandi Akun YNG Apparel',
        html,
        text,
      });
    },

    async sendStaffInviteEmail(input: SendStaffInviteEmailInput): Promise<EmailSendResult> {
      const cfg = resolveConfig();
      const expiresInHours = input.expiresInHours ?? 24;
      const safeName = escapeHtml(input.fullName.trim() || 'Rekan Tim');
      const safeInviter = escapeHtml(input.invitedByName.trim() || 'Owner YNG Apparel');
      const inviteUrl = `${cfg.appPublicUrl}/reset-password?token=${encodeURIComponent(input.inviteToken)}&invite=1`;
      const safeInviteUrl = escapeHtml(inviteUrl);

      const html = buildMonochromeEmailShell({
        eyebrow: 'Undangan Tim',
        heading: 'Undangan Tim YNG Apparel',
        bodyHtml: `
          <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#262626;">Halo ${safeName},</p>
          <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#404040;">
            <strong>${safeInviter}</strong> mengundang Anda untuk bergabung sebagai <strong>Staf Admin</strong> di ruang produksi <strong>YNG Apparel</strong>. Klik tombol di bawah ini untuk mengatur kata sandi dan mengaktifkan akun Anda:
          </p>
          <div style="margin:0 0 22px;">
            <a href="${safeInviteUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#111111;color:#ffffff;text-decoration:none;font-size:13px;font-weight:600;letter-spacing:0.1em;text-transform:uppercase;padding:14px 24px;border:1px solid #111111;">
              Aktifkan Akun Tim
            </a>
          </div>
          <p style="margin:0 0 8px;font-size:12px;line-height:1.5;color:#666666;">
            Jika tombol tidak berfungsi, salin dan buka tautan berikut di browser Anda:
          </p>
          <p style="margin:0 0 18px;word-break:break-all;font-family:'JetBrains Mono','IBM Plex Mono',Menlo,Consolas,monospace;font-size:11px;line-height:1.5;color:#111111;">
            ${safeInviteUrl}
          </p>
          <p style="margin:0;font-size:13px;line-height:1.6;color:#404040;">
            Tautan aktivasi ini hanya dapat digunakan <strong>satu kali</strong> dan berlaku selama <strong>${expiresInHours} jam</strong>.
          </p>
        `,
        footerText:
          'Email ini dikirim oleh sistem undangan staf resmi YNG Apparel. Abaikan jika Anda merasa tidak terkait.',
      });

      const text = [
        `YNG APPAREL — Undangan Tim`,
        ``,
        `Halo ${input.fullName.trim() || 'Rekan Tim'},`,
        `${input.invitedByName.trim() || 'Owner YNG Apparel'} mengundang Anda bergabung sebagai Staf Admin YNG Apparel.`,
        `Buka tautan berikut untuk mengatur kata sandi dan mengaktifkan akun (berlaku ${expiresInHours} jam, satu kali pakai):`,
        ``,
        inviteUrl,
        ``,
        `Jika Anda tidak mengenali undangan ini, silakan abaikan email ini.`,
      ].join('\n');

      return sendTransactionalEmail({
        to: input.to,
        subject: 'Undangan Tim YNG Apparel — Aktivasi Akun Staf',
        html,
        text,
      });
    },
  };
}

export type EmailService = ReturnType<typeof createEmailService>;
export type AuthEmailSender = Pick<
  EmailService,
  'sendRegistrationOtpEmail' | 'sendPasswordResetEmail'
>;
export type TeamEmailSender = Pick<EmailService, 'sendStaffInviteEmail'>;

export const NOOP_AUTH_EMAIL_SENDER: AuthEmailSender = {
  async sendRegistrationOtpEmail() {
    return { delivered: true, provider: 'console', messageId: 'noop' };
  },
  async sendPasswordResetEmail() {
    return { delivered: true, provider: 'console', messageId: 'noop' };
  },
};

export const NOOP_TEAM_EMAIL_SENDER: TeamEmailSender = {
  async sendStaffInviteEmail() {
    return { delivered: true, provider: 'console', messageId: 'noop' };
  },
};

export const emailService = createEmailService();

export default emailService;
