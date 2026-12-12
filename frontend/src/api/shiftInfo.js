// Thông tin "ca" hiển thị trên thanh bên và đầu trang (F6).
// Mô phỏng: ca tối 28/10/2026 của dữ liệu mẫu (giữ nguyên). Backend thật: hôm nay + giờ mở cửa từ GET /settings/public,
// không hiện chữ hay ngày mô phỏng.
import { isRealApi } from './apiMode.js';
import { shift as mockShift, MOCK_NOW } from '../mock/dashboards.js';
import { openingHoursNow, LAST_ORDER_BEFORE_CLOSE_MINUTES } from './real/settings.js';

const minus = (hhmm, m) => {
  const [h, mm] = String(hhmm).split(':').map(Number);
  const t = h * 60 + mm - m;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(((t % 60) + 60) % 60).padStart(2, '0')}`;
};

/** { name, date, start, end, branch, lastOrder, real } */
export function currentShift(nowIso = new Date().toISOString()) {
  if (!isRealApi()) return { ...mockShift, lastOrder: '21:30', real: false };
  const { open, close } = openingHoursNow();
  return { name: 'Hôm nay', date: nowIso, start: open, end: close, branch: 'Giờ mở cửa theo cấu hình hệ thống', lastOrder: minus(close, LAST_ORDER_BEFORE_CLOSE_MINUTES), real: true };
}

/** Mốc "bây giờ" để hiển thị: mô phỏng dùng giờ mẫu, backend thật dùng giờ thật. */
export const displayNow = () => (isRealApi() ? new Date().toISOString() : MOCK_NOW);
