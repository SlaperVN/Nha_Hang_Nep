import { useEffect, useRef, useState } from 'react';
import Icon from '../components/Icon.jsx';
import useLive from '../hooks/useLive.js';
import { getBellNotifications, markNotificationRead, markAllNotificationsRead } from '../api/kitchen.js';
import { formatDateTime } from '../utils/format.js';
import { useAuth } from '../auth/authContext.js';
import { useToast } from '../components/toastContext.js';
import { REALTIME_EVENT, EVENT_NOTICE } from '../api/real/realtimeEvents.js';

const LIVE_MAX = 20;

const POLL_MS = 30000;

/**
 * Chuông thông báo — chế độ backend thật (v3): GET /notifications (số chưa đọc + danh sách), đánh dấu đã đọc.
 * Tải lại khi socket báo sự kiện (khóa 'notifications': phiếu mới, món xong, đã phục vụ, thanh toán, bàn trống)
 * và kiểm tra lại mỗi 30 giây (có thông báo không đi kèm sự kiện socket, ví dụ khách gọi nhân viên).
 * Sự kiện socket (phiếu mới cho Bếp; món xong, đã phục vụ, thanh toán, bàn chờ dọn cho Phục vụ/Quản lý): hiện toast và
 * thêm mục "tức thời" chưa đọc — vì backend chỉ ghi thong_bao cho một số sự kiện (Gửi bếp, Món xong, Hủy món...).
 */
export default function NotificationBell() {
  const res = useLive(() => getBellNotifications(), ['notifications'], []);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const box = useRef(null);
  const reload = res.reload;
  const { user } = useAuth();
  const toast = useToast();
  const [live, setLive] = useState([]);

  useEffect(() => {
    const onEvent = (e) => {
      const notice = EVENT_NOTICE[e.detail?.event];
      if (!notice || !notice.roles.includes(user?.role)) return;
      const item = { id: `live-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, title: notice.title, text: notice.text(e.detail.data ?? {}), at: new Date().toISOString(), read: false, live: true };
      setLive((l) => [item, ...l].slice(0, LIVE_MAX));
      toast.show(`${item.title}: ${item.text}`);
    };
    window.addEventListener(REALTIME_EVENT, onEvent);
    return () => window.removeEventListener(REALTIME_EVENT, onEvent);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.role]);

  useEffect(() => {
    const t = setInterval(() => reload(), POLL_MS);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (box.current && !box.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);

  const liveUnread = live.filter((n) => !n.read).length;
  const unread = (res.data?.unread ?? 0) + liveUnread;
  const items = [...live, ...(res.data?.items ?? [])];
  const readLive = (id) => setLive((l) => l.map((n) => (id == null || n.id === id ? { ...n, read: true } : n)));
  const act = (fn) => fn().catch((e) => setError(e.message));

  return (
    <div className="noti" ref={box}>
      <button
        type="button"
        className="topbar__bell"
        aria-label={unread ? `Thông báo (${unread} chưa đọc)` : 'Thông báo'}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        data-testid="notification-bell"
      >
        <Icon name="bell" size={20} />
        {unread ? (
          <span className="noti__badge" data-testid="notification-unread">
            {unread > 99 ? '99+' : unread}
          </span>
        ) : null}
      </button>
      {open ? (
        <div className="noti__panel" role="dialog" aria-label="Thông báo" data-testid="notification-panel">
          <div className="noti__head">
            <strong>Thông báo</strong>
            <button type="button" className="link-underline" disabled={!unread} onClick={() => {
                readLive(null);
                if (res.data?.unread) act(markAllNotificationsRead);
              }} data-testid="btn-read-all">
              Đánh dấu tất cả đã đọc
            </button>
          </div>
          {error ? <p className="field__error">{error}</p> : null}
          {res.status === 'error' ? <p className="field__error">{res.error.message}</p> : null}
          {items.length === 0 && res.status !== 'error' ? <p className="subtle noti__empty">Chưa có thông báo.</p> : null}
          <ul className="noti__list">
            {items.map((n) => (
              <li key={n.id} className={`noti__item ${n.read ? '' : 'is-unread'}`} data-testid="notification-item" data-read={n.read ? 'true' : 'false'} data-live={n.live ? 'true' : 'false'}>
                <button type="button" onClick={() => (n.read ? null : n.live ? readLive(n.id) : act(() => markNotificationRead(n.id)))} disabled={n.read}>
                  <strong>{n.title}{n.live ? <span className="noti__live"> · tức thời</span> : null}</strong>
                  {n.text && n.text !== n.title ? <span>{n.text}</span> : null}
                  <span className="subtle">{formatDateTime(n.at)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
