// Thời gian thực ở chế độ backend thật: socket.io (xác thực bằng accessToken trong handshake.auth.token).
// Sự kiện backend -> khóa dữ liệu FE (useLive/subscribe tải lại khi khóa đổi):
import { io } from 'socket.io-client';
import { apiBaseUrl } from './http.js';
import { getAccessToken, onTokens } from './session.js';
import { REALTIME_EVENT } from './realtimeEvents.js';

export { REALTIME_EVENT };

export const SOCKET_EVENT_KEYS = {
  'kitchen:newTicket': ['orders', 'notifications'],
  'item:ready': ['orders', 'notifications'],
  'item:served': ['orders', 'notifications'],
  'payment:completed': ['orders', 'invoices', 'payment-drafts', 'tables', 'notifications'],
  'table:freed': ['tables', 'notifications'],
  // Đề xuất ĐX-C (backend v3 CHƯA phát): đơn mới (MOI_TAO, kể cả khách tự đặt) cho Phục vụ và Quản lý.
  'order:created': ['orders', 'notifications'],
  // Backend v6.4: đơn/món đổi (khách hủy đơn, hủy/sửa/thêm món): làm mới màn đơn của Phục vụ, Quản lý, Bếp, Thu ngân.
  'order:updated': ['orders', 'tables', 'notifications'],
  // Đề xuất ĐX-E (backend v3 CHƯA phát): trạng thái bàn đổi (nhận khách, đặt bàn, dọn xong, bảo trì).
  'table:changed': ['tables'],
};


let socket = null;
let emitKey = () => {};
let offTokens = null;
// Cho test thay bằng socket giả.
let factory = io;
export function setSocketFactoryForTest(fn) {
  factory = fn ?? io;
}

function connect(token) {
  socket?.disconnect();
  socket = null;
  if (!token) return;
  // Gốc rỗng = cùng nguồn (proxy /socket.io của Vite chuyển tới backend).
  socket = factory(apiBaseUrl() || undefined, { auth: { token }, transports: ['websocket', 'polling'], reconnection: true });
  for (const [event, keys] of Object.entries(SOCKET_EVENT_KEYS)) {
    socket.on(event, (data) => {
      keys.forEach((k) => emitKey(k));
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(REALTIME_EVENT, { detail: { event, data } }));
    });
  }
}

/** Bật kết nối (một lần), đổi token thì kết nối lại. onKey(key) được gọi khi có sự kiện. */
export function ensureRealtime(onKey) {
  emitKey = onKey;
  if (!offTokens) {
    offTokens = onTokens((t) => connect(t?.accessToken ?? null));
    connect(getAccessToken());
  } else if (!socket && getAccessToken()) {
    connect(getAccessToken());
  }
}

export function stopRealtime() {
  socket?.disconnect();
  socket = null;
  offTokens?.();
  offTokens = null;
}
