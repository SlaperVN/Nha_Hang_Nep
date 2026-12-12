// Nhật ký thao tác nhạy cảm (BR-09, TC-ADM-20): ai, lúc nào, làm gì (hủy món/đơn, áp giảm giá, sửa giá, thanh toán, cấu hình…).
import { ApiError, mockRequest, mockStore } from './client.js';
import { now } from './clock.js';
import { isRealApi } from './apiMode.js';
import * as realManager from './real/manager.js';

export const AUDIT_KEY = 'audit-log';
const ROLE = { MANAGER: 'Quản lý', SERVER: 'Phục vụ', KITCHEN: 'Bếp', CUSTOMER: 'Khách hàng' };

export function logAction(actor, type, text) {
  const entry = { id: `log-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`, at: now().toISOString(), by: actor?.fullName ?? actor?.id ?? 'Hệ thống', role: ROLE[actor?.role] ?? '—', type, text };
  mockStore.set(AUDIT_KEY, [entry, ...mockStore.get(AUDIT_KEY, [])].slice(0, 500));
  return entry;
}

/** Chỉ Quản lý xem nhật ký. type: CANCEL | DISCOUNT | PRICE | PAYMENT | MENU | VOUCHER | CONFIG | STAFF | ... */
export function getAuditLog({ type = 'all', q = '' } = {}, actor) {
  if (isRealApi()) return realManager.getAuditLog().then((l) => l.filter((e) => !q.trim() || `${e.by} ${e.text}`.toLowerCase().includes(q.trim().toLowerCase()))); /* 2B */
  return mockRequest(() => {
    if (actor?.role !== 'MANAGER') throw new ApiError(403, 'FORBIDDEN', 'Chỉ Quản lý xem nhật ký thao tác.');
    const k = q.trim().toLowerCase();
    return mockStore.get(AUDIT_KEY, []).filter((e) => (type === 'all' || e.type === type) && (!k || `${e.by} ${e.text}`.toLowerCase().includes(k)));
  });
}
