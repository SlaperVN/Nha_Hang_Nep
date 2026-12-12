// Thông báo với backend thật (v3): mỗi tài khoản nhận thông báo riêng (fn_tao_thong_bao_vai_tro tạo một dòng cho từng người).
// GET /notifications?chua_doc=true · POST /notifications/:id/read · POST /notifications/read-all.
import { request } from './http.js';
import { toNotification } from './adapters.js';
import { publish } from '../realtime.js';

export async function getNotifications({ unreadOnly = false } = {}) {
  const r = await request('GET', `/notifications${unreadOnly ? '?chua_doc=true' : ''}`);
  return { unread: Number(r?.chua_doc ?? 0), items: (r?.data ?? []).map(toNotification) };
}

export async function markRead(id) {
  await request('POST', `/notifications/${Number(id)}/read`, { body: {} });
  publish('notifications');
  return { ok: true };
}

export async function markAllRead() {
  await request('POST', '/notifications/read-all', { body: {} });
  publish('notifications');
  return { ok: true };
}
