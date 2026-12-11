import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { getPublicAuthConfig } from '../../services/authService';

interface TurnstileRenderOptions {
  sitekey: string;
  theme?: 'light' | 'dark' | 'auto';
  size?: 'normal' | 'compact' | 'flexible';
  language?: string;
  callback?: (token: string) => void;
  'expired-callback'?: () => void;
  'error-callback'?: () => void;
}

interface TurnstileApi {
  render: (container: HTMLElement, options: TurnstileRenderOptions) => string;
  reset: (widgetId?: string) => void;
  remove: (widgetId?: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const TURNSTILE_SCRIPT_SRC =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let turnstileScriptPromise: Promise<void> | null = null;

function loadTurnstileScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Window tidak tersedia.'));
  }
  if (window.turnstile) {
    return Promise.resolve();
  }
  if (turnstileScriptPromise) {
    return turnstileScriptPromise;
  }

  turnstileScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${TURNSTILE_SCRIPT_SRC}"]`
    );
    if (existing) {
      if (window.turnstile) {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => {
          turnstileScriptPromise = null;
          reject(new Error('Gagal memuat widget Cloudflare Turnstile.'));
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = TURNSTILE_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      turnstileScriptPromise = null;
      reject(new Error('Gagal memuat widget Cloudflare Turnstile.'));
    };
    document.head.appendChild(script);
  });

  return turnstileScriptPromise;
}

export interface TurnstileWidgetProps {
  onTokenChange: (token: string | null) => void;
  resetSignal?: number;
  onStatusChange?: (enabled: boolean) => void;
}

/**
 * Widget Cloudflare Turnstile eksplisit (`light`, `flexible`) yang hanya dirender
 * saat `publicAuthConfig.turnstileEnabled` aktif dari backend.
 */
export function TurnstileWidget({
  onTokenChange,
  resetSignal = 0,
  onStatusChange,
}: TurnstileWidgetProps) {
  const { locale, pick } = useLanguage();
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onTokenChangeRef = useRef(onTokenChange);
  const [scriptReady, setScriptReady] = useState(false);
  const [scriptFailed, setScriptFailed] = useState(false);

  onTokenChangeRef.current = onTokenChange;

  const authConfigQuery = useQuery({
    queryKey: ['publicAuthConfig'],
    queryFn: getPublicAuthConfig,
    staleTime: 5 * 60_000,
    retry: false,
  });

  const turnstileEnabled = Boolean(
    authConfigQuery.data?.turnstileEnabled && authConfigQuery.data?.turnstileSiteKey
  );
  const siteKey = authConfigQuery.data?.turnstileSiteKey ?? null;

  useEffect(() => {
    onStatusChange?.(turnstileEnabled);
  }, [onStatusChange, turnstileEnabled]);

  useEffect(() => {
    if (!turnstileEnabled || !siteKey) {
      return;
    }

    let cancelled = false;
    loadTurnstileScript()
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
  }, [siteKey, turnstileEnabled]);

  useEffect(() => {
    const container = containerRef.current;
    const api = window.turnstile;
    if (!turnstileEnabled || !siteKey || !scriptReady || !container || !api) {
      return;
    }

    container.innerHTML = '';
    const widgetId = api.render(container, {
      sitekey: siteKey,
      theme: 'light',
      size: 'flexible',
      language: locale === 'en' ? 'en' : 'id',
      callback: (token) => {
        onTokenChangeRef.current(token || null);
      },
      'expired-callback': () => {
        onTokenChangeRef.current(null);
      },
      'error-callback': () => {
        onTokenChangeRef.current(null);
      },
    });
    widgetIdRef.current = widgetId;

    return () => {
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // Abaikan bila DOM container sudah dilepas
        }
      }
      widgetIdRef.current = null;
    };
  }, [locale, scriptReady, siteKey, turnstileEnabled]);

  useEffect(() => {
    if (resetSignal <= 0) return;
    onTokenChangeRef.current(null);
    if (widgetIdRef.current && window.turnstile) {
      try {
        window.turnstile.reset(widgetIdRef.current);
      } catch {
        // Abaikan bila widget belum siap
      }
    }
  }, [resetSignal]);

  if (!turnstileEnabled || !siteKey) {
    return null;
  }

  return (
    <div className="space-y-1.5">
      <div className="rounded-[2px] border border-line bg-parchment/50 p-2">
        <div ref={containerRef} className="min-h-[65px] w-full">
          {!scriptReady && !scriptFailed ? (
            <p className="py-4 text-center font-sans text-xs text-muted">
              {pick('Memuat verifikasi keamanan...', 'Loading security check...')}
            </p>
          ) : null}
          {scriptFailed ? (
            <p className="py-3 text-center font-sans text-xs text-crimson">
              {pick(
                'Verifikasi anti-bot gagal dimuat. Muat ulang halaman.',
                'Security check failed to load. Please refresh the page.'
              )}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
