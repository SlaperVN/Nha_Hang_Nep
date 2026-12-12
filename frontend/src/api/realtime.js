// Kênh "thời gian thực" MÔ PHỎNG, chạy hoàn toàn trong trình duyệt (không máy chủ, không WebSocket).
// Khi dữ liệu mẫu đổi (mockStore.set), báo cho:
//   - các thành phần trong cùng trang (sự kiện nội bộ),
//   - các trang/tab khác cùng trình duyệt (BroadcastChannel + sự kiện 'storage' của localStorage).
// Khi có backend: thay phần thân bằng WebSocket/SSE, giữ nguyên publish/subscribe.

// Chế độ backend thật (Bước 2B): thêm nguồn sự kiện socket.io (src/api/real/socket.js); publish/subscribe giữ nguyên.
import { isRealApi } from './apiMode.js';

let realtimeReady = null;
/** Nạp socket.io-client khi cần (chỉ chế độ thật) để bundle mô phỏng không mang theo. */
export function startRealtimeIfNeeded() {
  if (!isRealApi()) return null;
  realtimeReady ??= import('./real/socket.js').then((m) => {
    m.ensureRealtime((key) => listeners.forEach((fn) => fn(key)));
    return m;
  });
  return realtimeReady;
}

const CHANNEL = 'nep-mock';
const PREFIX = 'nep.mock.';
const listeners = new Set();

let channel = null;
try {
  channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL) : null;
  // Trong Node (khi chạy Vitest) không để kênh giữ tiến trình sống.
  channel?.unref?.();
} catch {
  channel = null;
}

/** Báo dữ liệu `key` vừa thay đổi. */
export function publish(key) {
  listeners.forEach((fn) => fn(key));
  try {
    channel?.postMessage({ key });
  } catch {
    /* bỏ qua */
  }
}

/**
 * Lắng nghe thay đổi của các khóa dữ liệu (ví dụ ['orders', 'tables']). Trả về hàm hủy đăng ký.
 * keys = null: nghe mọi thay đổi.
 */
export function subscribe(keys, callback) {
  const match = (key) => !keys || keys.includes(key);
  const local = (key) => match(key) && callback(key);
  const onChannel = (e) => match(e.data?.key) && callback(e.data.key);
  const onStorage = (e) => {
    if (!e.key || !e.key.startsWith(PREFIX)) return;
    const key = e.key.slice(PREFIX.length);
    if (match(key)) callback(key);
  };
  listeners.add(local);
  startRealtimeIfNeeded();
  channel?.addEventListener('message', onChannel);
  if (typeof window !== 'undefined') window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(local);
    channel?.removeEventListener('message', onChannel);
    if (typeof window !== 'undefined') window.removeEventListener('storage', onStorage);
  };
}
