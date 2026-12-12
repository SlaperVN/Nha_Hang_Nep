import { now } from '../api/clock.js';

const ACTIVE = ['NEW', 'PREPARING', 'READY'];
export const OVERDUE_AFTER_MINUTES = 30;

/**
 * Đơn mang đi "Quá hạn": quá giờ lấy món (mặc định 30 phút, Quản lý chỉnh được) mà khách chưa đến lấy / chưa xử lý xong.
 * Backend thật trả sẵn cờ `overdue` (qua_han); mô phỏng thì tính từ giờ lấy.
 */
export function isOrderOverdue(o, current = now()) {
  if (!o) return false;
  if (typeof o.overdue === 'boolean') return o.overdue;
  if (o.type !== 'TAKEAWAY' || !o.pickupAt || !ACTIVE.includes(o.status)) return false;
  return new Date(o.pickupAt).getTime() + OVERDUE_AFTER_MINUTES * 60000 < current.getTime();
}
