import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { getPublicAuthConfig } from '../../services/authService';

interface GoogleCredentialResponse {
  credential?: string;
}

interface GoogleButtonConfig {
  theme?: 'outline' | 'filled_blue' | 'filled_black';
  size?: 'large' | 'medium' | 'small';
  text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
  shape?: 'rectangular' | 'pill' | 'circle' | 'square';
  width?: number | string;
  locale?: string;
}

interface GoogleAccountsIdApi {
  initialize: (config: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
  }) => void;
  renderButton: (parent: HTMLElement, options: GoogleButtonConfig) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleAccountsIdApi;
      };
    };
  }
}

const GSI_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';
let gsiScriptPromise: Promise<void> | null = null;

function loadGoogleIdentityScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Window tidak tersedia.'));
  }
  if (window.google?.accounts?.id) {
    return Promise.resolve();
  }
  if (gsiScriptPromise) {
    return gsiScriptPromise;
  }

  gsiScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${GSI_SCRIPT_SRC}"]`);
    if (existing) {
      if (window.google?.accounts?.id) {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => {
          gsiScriptPromise = null;
          reject(new Error('Gagal memuat layanan Google Identity.'));
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = GSI_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gsiScriptPromise = null;
      reject(new Error('Gagal memuat layanan Google Identity.'));
    };
    document.head.appendChild(script);
  });

  return gsiScriptPromise;
}

export interface GoogleSignInButtonProps {
  mode: 'login' | 'register';
  disabled?: boolean;
  onCredential: (idToken: string) => Promise<void> | void;
  onError?: (message: string) => void;
}

/**
 * Tombol resmi Google Identity Services ("Lanjutkan dengan Google") yang dimuat dinamis
 * hanya saat `publicAuthConfig.googleEnabled` aktif dari backend.
 */
export function GoogleSignInButton({
  mode,
  disabled = false,
  onCredential,
  onError,
}: GoogleSignInButtonProps) {
  const { locale, pick } = useLanguage();
  const containerRef = useRef<HTMLDivElement>(null);
  const onCredentialRef = useRef(onCredential);
  const onErrorRef = useRef(onError);
  const [scriptReady, setScriptReady] = useState(false);
  const [scriptFailed, setScriptFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  onCredentialRef.current = onCredential;
  onErrorRef.current = onError;

  const authConfigQuery = useQuery({
    queryKey: ['publicAuthConfig'],
    queryFn: getPublicAuthConfig,
    staleTime: 5 * 60_000,
    retry: false,
  });

  const googleEnabled = Boolean(
    authConfigQuery.data?.googleEnabled && authConfigQuery.data?.googleClientId
  );
  const googleClientId = authConfigQuery.data?.googleClientId ?? null;

  useEffect(() => {
    if (!googleEnabled || !googleClientId) {
      return;
    }

    let cancelled = false;
    loadGoogleIdentityScript()
      .then(() => {
        if (!cancelled) {
          setScriptReady(true);
          setScriptFailed(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setScriptFailed(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [googleClientId, googleEnabled]);

  useEffect(() => {
    const container = containerRef.current;
    const gsiId = window.google?.accounts?.id;
    if (!googleEnabled || !googleClientId || !scriptReady || !container || !gsiId) {
      return;
    }

    const renderButton = () => {
      if (!container) return;
      const availableWidth = Math.max(240, Math.min(400, Math.floor(container.clientWidth || 360)));
      container.innerHTML = '';
      gsiId.initialize({
        client_id: googleClientId,
        callback: (response) => {
          const token = response?.credential?.trim();
          if (!token) {
            onErrorRef.current?.(
              pick(
                'Gagal menerima token autentikasi Google.',
                'Failed to receive Google authentication token.'
              )
            );
            return;
          }
          setBusy(true);
          Promise.resolve(onCredentialRef.current(token))
            .catch((err: unknown) => {
              const message =
                err instanceof Error && err.message
                  ? err.message
                  : pick('Gagal masuk dengan Google.', 'Failed to sign in with Google.');
              onErrorRef.current?.(message);
            })
            .finally(() => {
              setBusy(false);
            });
        },
        auto_select: false,
        cancel_on_tap_outside: true,
      });

      gsiId.renderButton(container, {
        theme: 'outline',
        size: 'large',
        text: 'continue_with',
        shape: 'rectangular',
        width: availableWidth,
        locale: locale === 'en' ? 'en' : 'id',
      });
    };

    renderButton();

    if (typeof ResizeObserver !== 'undefined') {
      let lastWidth = container.clientWidth;
      const observer = new ResizeObserver((entries) => {
        const nextWidth = Math.floor(entries[0]?.contentRect.width ?? 0);
        if (nextWidth > 0 && Math.abs(nextWidth - lastWidth) >= 24) {
          lastWidth = nextWidth;
          renderButton();
        }
      });
      observer.observe(container);
      return () => observer.disconnect();
    }

    return undefined;
  }, [googleClientId, googleEnabled, locale, pick, scriptReady]);

  if (!googleEnabled || !googleClientId || scriptFailed) {
    return null;
  }

  return (
    <div className="mt-6 space-y-3">
      <div className="relative flex items-center py-1">
        <div className="flex-grow border-t border-line" />
        <span className="mx-3 shrink-0 font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
          {pick('atau', 'or')}
        </span>
        <div className="flex-grow border-t border-line" />
      </div>

      <div
        className={`relative rounded-[2px] border border-line bg-white p-1.5 transition-opacity ${
          disabled || busy ? 'pointer-events-none opacity-55' : ''
        }`}
      >
        <div
          ref={containerRef}
          aria-label={pick('Lanjutkan dengan Google', 'Continue with Google')}
          className="flex min-h-[44px] w-full items-center justify-center overflow-hidden"
        >
          {!scriptReady ? (
            <span className="font-sans text-xs font-medium text-muted">
              {pick('Memuat layanan Google...', 'Loading Google Sign-In...')}
            </span>
          ) : null}
        </div>
      </div>

      {mode === 'register' ? (
        <p className="text-[11px] leading-relaxed text-muted">
          {pick(
            'Dengan memilih Lanjutkan dengan Google, Anda menyetujui ',
            'By choosing Continue with Google, you agree to our '
          )}
          <Link
            to="/syarat-ketentuan"
            className="font-medium text-ink underline decoration-line-strong underline-offset-4 hover:text-crimson hover:decoration-crimson"
          >
            {pick('Syarat & Ketentuan', 'Terms & Conditions')}
          </Link>
          {pick(' dan ', ' and ')}
          <Link
            to="/kebijakan-privasi"
            className="font-medium text-ink underline decoration-line-strong underline-offset-4 hover:text-crimson hover:decoration-crimson"
          >
            {pick('Kebijakan Privasi', 'Privacy Policy')}
          </Link>
          .
        </p>
      ) : null}
    </div>
  );
}
