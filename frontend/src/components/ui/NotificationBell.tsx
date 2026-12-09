import { sanitizeInternalRedirectPath, type NotificationItemDto } from '@yng/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, BellOff, BellRing, CheckCheck } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import {
  getMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  notificationQueryKeys,
} from '../../services/notificationService';
import {
  NOTIFICATION_POLL_INTERVAL_MS,
  formatRelativeNotificationTime,
  getBrowserNotificationPermission,
  isBrowserNotificationSupported,
  readBrowserNotificationOptIn,
  readNotificationBaselineMs,
  saveBrowserNotificationOptIn,
  saveNotificationBaselineMs,
  type BrowserNotificationPermissionState,
} from '../../utils/notificationHelpers';
import { IconTooltip } from './IconTooltip';

interface NotificationBellProps {
  tone?: 'dark' | 'light';
  variant?: 'public' | 'admin';
}

export function NotificationBell({ tone = 'dark', variant = 'public' }: NotificationBellProps) {
  const { user, loading: authLoading } = useAuth();
  const { locale: contextLocale } = useLanguage();
  const locale = variant === 'admin' ? 'id' : contextLocale;
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [open, setOpen] = useState(false);
  const [permission, setPermission] = useState<BrowserNotificationPermissionState>(() =>
    getBrowserNotificationPermission()
  );
  const [browserOptIn, setBrowserOptIn] = useState<boolean>(() =>
    user ? readBrowserNotificationOptIn(user.userUuid) : false
  );
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  const text = (idText: string, enText: string) => (locale === 'en' ? enText : idText);

  useEffect(() => {
    setPermission(getBrowserNotificationPermission());
    setBrowserOptIn(user ? readBrowserNotificationOptIn(user.userUuid) : false);
  }, [user]);

  useEscapeKey(open, () => setOpen(false));

  useEffect(() => {
    if (!open) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [open]);

  const notificationsQuery = useQuery({
    queryKey: notificationQueryKeys.list(20, false),
    queryFn: () => getMyNotifications(20, false),
    enabled: Boolean(user) && !authLoading,
    refetchOnWindowFocus: true,
    refetchIntervalInBackground: false,
    refetchInterval: NOTIFICATION_POLL_INTERVAL_MS,
  });

  const items = notificationsQuery.data?.items ?? [];
  const unreadCount = notificationsQuery.data?.unreadCount ?? 0;

  // Trigger Browser OS Notification hanya untuk notifikasi baru setelah baseline pertama kali
  useEffect(() => {
    if (!user || !notificationsQuery.data) return;

    const latestItemMs = notificationsQuery.data.items.reduce((max, item) => {
      const ts = new Date(item.createdAt).getTime();
      return Number.isFinite(ts) && ts > max ? ts : max;
    }, 0);

    const existingBaseline = readNotificationBaselineMs(user.userUuid);
    if (existingBaseline === null) {
      saveNotificationBaselineMs(user.userUuid, Math.max(Date.now(), latestItemMs));
      return;
    }

    if (latestItemMs <= existingBaseline) {
      return;
    }

    const freshUnread = notificationsQuery.data.items
      .filter((item) => {
        if (item.isRead) return false;
        const ts = new Date(item.createdAt).getTime();
        return Number.isFinite(ts) && ts > existingBaseline;
      })
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

    saveNotificationBaselineMs(user.userUuid, latestItemMs);

    if (
      !browserOptIn ||
      permission !== 'granted' ||
      !isBrowserNotificationSupported() ||
      freshUnread.length === 0
    ) {
      return;
    }

    for (const item of freshUnread.slice(-3)) {
      try {
        const nativeNotif = new window.Notification(item.title, {
          body: item.message,
          tag: item.uuid,
        });
        nativeNotif.onclick = () => {
          window.focus();
          nativeNotif.close();
          const targetPath = sanitizeInternalRedirectPath(item.linkPath) ?? '/';
          navigate(targetPath);
        };
      } catch {
        // Abaikan bila runtime browser memblokir konstruktor Notification langsung
      }
    }
  }, [browserOptIn, navigate, notificationsQuery.data, permission, user]);

  const markReadMutation = useMutation({
    mutationFn: (uuid: string) => markNotificationRead(uuid),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: notificationQueryKeys.all });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: notificationQueryKeys.all });
    },
  });

  async function handleToggleBrowserNotification() {
    if (!user || !isBrowserNotificationSupported()) return;

    if (permission === 'granted') {
      const next = !browserOptIn;
      setBrowserOptIn(next);
      saveBrowserNotificationOptIn(user.userUuid, next);
      return;
    }

    if (permission === 'denied') {
      return;
    }

    try {
      const result = await window.Notification.requestPermission();
      setPermission(result);
      const granted = result === 'granted';
      setBrowserOptIn(granted);
      saveBrowserNotificationOptIn(user.userUuid, granted);
    } catch {
      setPermission('unsupported');
    }
  }

  function handleSelectItem(item: NotificationItemDto) {
    setOpen(false);
    if (!item.isRead) {
      markReadMutation.mutate(item.uuid);
    }
    const targetPath = sanitizeInternalRedirectPath(item.linkPath) ?? '/';
    navigate(targetPath);
  }

  if (!user) {
    return null;
  }

  const badgeText = unreadCount > 9 ? '9+' : unreadCount > 0 ? String(unreadCount) : null;
  const bellLabel = text('Notifikasi', 'Notifications');

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      <IconTooltip
        label={bellLabel}
        tone={tone === 'dark' ? 'headerDark' : 'light'}
        buttonRef={buttonRef}
        ariaExpanded={open}
        ariaControls={panelId}
        ariaHaspopup="dialog"
        hideTooltip={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <Bell size={20} strokeWidth={1.5} aria-hidden="true" />
        {badgeText ? (
          <span
            aria-hidden="true"
            className="absolute right-0.5 top-0.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-sm bg-crimson px-1 font-mono text-[10px] font-semibold leading-none text-white ring-2 ring-obsidian tabular-nums"
          >
            {badgeText}
          </span>
        ) : null}
      </IconTooltip>

      {open ? (
        <div
          id={panelId}
          role="dialog"
          aria-label={bellLabel}
          className="fixed inset-x-3 top-[68px] z-50 flex max-h-[75vh] flex-col overflow-hidden rounded-sm border border-line-strong bg-surface text-ink shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96"
        >
          {/* Header Dropdown */}
          <div className="flex items-center justify-between gap-2 border-b border-line bg-parchment px-4 py-3">
            <div className="flex min-w-0 items-center gap-2">
              <p className="font-display text-sm font-semibold text-ink">{bellLabel}</p>
              {unreadCount > 0 ? (
                <span className="rounded-sm bg-crimson px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white tabular-nums">
                  {unreadCount}
                </span>
              ) : null}
            </div>

            {unreadCount > 0 ? (
              <button
                type="button"
                disabled={markAllReadMutation.isPending}
                onClick={() => markAllReadMutation.mutate()}
                className="inline-flex items-center gap-1 rounded-sm px-2 py-1 text-[11px] font-semibold text-ink transition-colors hover:bg-surface hover:text-crimson disabled:opacity-50"
              >
                <CheckCheck size={13} strokeWidth={1.75} aria-hidden="true" />
                <span>{text('Tandai semua dibaca', 'Mark all read')}</span>
              </button>
            ) : null}
          </div>

          {/* Kontrol Notifikasi Browser OS */}
          {permission !== 'unsupported' ? (
            <div className="flex items-center justify-between gap-2 border-b border-line bg-surface px-4 py-2 text-[11px]">
              <div className="flex min-w-0 items-center gap-1.5 text-muted">
                {permission === 'granted' && browserOptIn ? (
                  <BellRing size={13} className="shrink-0 text-[#059669]" aria-hidden="true" />
                ) : (
                  <BellOff size={13} className="shrink-0 text-muted" aria-hidden="true" />
                )}
                <span className="truncate">
                  {permission === 'denied'
                    ? text(
                        'Izin notifikasi browser diblokir di pengaturan.',
                        'Browser notifications blocked in settings.'
                      )
                    : permission === 'granted' && browserOptIn
                      ? text('Notifikasi browser aktif', 'Browser notifications on')
                      : text('Aktifkan Notifikasi Browser', 'Enable Browser Notifications')}
                </span>
              </div>

              {permission !== 'denied' ? (
                <button
                  type="button"
                  onClick={() => void handleToggleBrowserNotification()}
                  className={`shrink-0 rounded-sm border px-2.5 py-1 text-[10px] font-semibold transition-colors ${
                    permission === 'granted' && browserOptIn
                      ? 'border-[#059669]/30 bg-[#ECFDF5] text-[#047857] hover:bg-[#D1FAE5]'
                      : 'border-line-strong bg-parchment text-ink hover:border-ink'
                  }`}
                >
                  {permission === 'granted' && browserOptIn
                    ? text('Aktif', 'On')
                    : text('Aktifkan', 'Enable')}
                </button>
              ) : null}
            </div>
          ) : null}

          {/* Daftar Notifikasi */}
          <div className="flex-1 overflow-y-auto divide-y divide-line">
            {notificationsQuery.isLoading ? (
              <p className="px-4 py-8 text-center text-xs text-muted">
                {text('Memuat notifikasi...', 'Loading notifications...')}
              </p>
            ) : items.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-muted">
                {text('Belum ada notifikasi saat ini.', 'No notifications yet.')}
              </p>
            ) : (
              items.map((item) => (
                <button
                  key={item.uuid}
                  type="button"
                  onClick={() => handleSelectItem(item)}
                  className={`flex w-full items-start gap-2.5 px-4 py-3 text-left transition-colors hover:bg-parchment/80 ${
                    item.isRead ? 'bg-surface' : 'bg-parchment/45'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                      item.isRead ? 'bg-transparent' : 'bg-crimson'
                    }`}
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p
                        className={`truncate font-display text-xs ${
                          item.isRead ? 'font-medium text-ink-muted' : 'font-semibold text-ink'
                        }`}
                      >
                        {item.title}
                      </p>
                      <span className="shrink-0 font-mono text-[10px] text-muted tabular-nums">
                        {formatRelativeNotificationTime(item.createdAt, locale)}
                      </span>
                    </div>
                    <p
                      className={`line-clamp-2 text-xs leading-relaxed ${
                        item.isRead ? 'text-muted' : 'text-ink'
                      }`}
                    >
                      {item.message}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
