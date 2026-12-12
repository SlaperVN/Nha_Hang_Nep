// Đồng hồ mô phỏng: mọi kiểm tra giờ (giờ lấy món, giờ tạo đơn) dùng mốc mẫu cố định
// để giao diện và test không phụ thuộc giờ thật của máy. Khi có backend, giờ do máy chủ quyết định.
import { MOCK_NOW } from '../mock/dashboards.js';
import { isRealApi } from './apiMode.js';
import { openingHoursNow, LAST_ORDER_BEFORE_CLOSE_MINUTES, takeawayPrepMinutes } from './real/settings.js';

let override = null;

export function now() {
  if (override != null) return new Date(override);
  // Backend thật: giờ do máy chủ quyết định -> dùng giờ thật của máy (mốc mô phỏng 28/10 19:30 chỉ cho dữ liệu mẫu).
  return isRealApi() ? new Date() : new Date(MOCK_NOW);
}

/** Chỉ dùng trong test. */
export function setMockNow(value) {
  override = value;
}

// Khung giờ bếp nhận đơn (theo trang chủ: Bữa trưa 11:00–14:30, Bữa tối 17:30–22:00; bếp nhận đơn đến 21:30).
export const PICKUP_WINDOWS = [
  { from: '11:00', to: '14:00' },
  { from: '17:30', to: '21:30' },
];
export const MIN_PREP_MINUTES = 15;
/** Thời gian chuẩn bị tối thiểu: backend thật lấy theo cấu hình của Quản lý (MON_MANG_DI_CHUAN_BI_PHUT); mô phỏng cố định 15. */
export const prepMinutes = () => (isRealApi() ? takeawayPrepMinutes() : MIN_PREP_MINUTES);

const fromMin = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/**
 * Khung giờ nhận đơn mang đi. Mô phỏng: 2 khung trưa/tối như trang chủ. Backend thật: cả ngày trong giờ mở cửa
 * (real/settings.js), nhận đến trước giờ đóng cửa LAST_ORDER_BEFORE_CLOSE_MINUTES phút.
 */
export function pickupWindows() {
  if (!isRealApi()) return PICKUP_WINDOWS;
  const { open, close } = openingHoursNow();
  return [{ from: open, to: fromMin(Math.max(toMin(open), toMin(close) - LAST_ORDER_BEFORE_CLOSE_MINUTES)) }];
}
const SLOT_MINUTES = 15;

const VN_OFFSET = 7 * 60;

/** Phút trong ngày theo GMT+7. */
export function minutesOfDayVN(date) {
  const d = new Date(date);
  const m = (d.getUTCHours() * 60 + d.getUTCMinutes() + VN_OFFSET) % (24 * 60);
  return m;
}

const toMin = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

/**
 * Nhà hàng đang đóng cửa? Chỉ áp dụng khi dùng backend thật (backend chặn đặt món/thanh toán ngoài giờ: 409 RESTAURANT_CLOSED).
 * Mô phỏng luôn mở (mốc "bây giờ" cố định 19:30). Trả { closed, open, close }.
 */
export function closedNow(current = now()) {
  const { open, close } = openingHoursNow();
  if (!isRealApi()) return { closed: false, open, close };
  const m = minutesOfDayVN(current);
  return { closed: m < toMin(open) || m >= toMin(close), open, close };
}

/**
 * "HH:mm" của HÔM NAY theo giờ Việt Nam (UTC+7) -> ISO (UTC) để gửi/so sánh. Sai định dạng -> null.
 * Ví dụ 10:30 ngày 15/11 (VN) -> 2026-11-15T03:30:00.000Z.
 */
export function todayAtVN(hhmm, current = now()) {
  const m = String(hhmm ?? '').match(/^(\d{1,2}):(\d{2})$/);
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  const startOfDayUTC = Math.floor((current.getTime() + VN_OFFSET * 60000) / 86400000) * 86400000 - VN_OFFSET * 60000;
  return new Date(startOfDayUTC + (Number(m[1]) * 60 + Number(m[2])) * 60000).toISOString();
}

/** Lý do giờ lấy không hợp lệ (null = hợp lệ) — để báo đúng cho người dùng nhập giờ tự do. */
export function pickupProblem(pickupAt, current = now()) {
  const p = new Date(pickupAt);
  if (!pickupAt || Number.isNaN(p.getTime())) return 'Nhập giờ dạng HH:mm, ví dụ 11:30.';
  if (p.getTime() <= current.getTime()) return 'Giờ này đã qua. Vui lòng chọn giờ sau hiện tại.';
  if (p.getTime() < current.getTime() + prepMinutes() * 60000) return `Bếp cần ít nhất ${prepMinutes()} phút chuẩn bị: chọn giờ từ ${fmtVN(current.getTime() + prepMinutes() * 60000)} trở đi.`;
  const m = minutesOfDayVN(p);
  const ws = pickupWindows();
  if (!ws.some((w) => m >= toMin(w.from) && m <= toMin(w.to))) return `Ngoài giờ nhận đơn: ${ws.map((w) => `${w.from}–${w.to}`).join(', ')}.`;
  return isValidPickup(pickupAt, current) ? null : 'Giờ lấy phải trong hôm nay.';
}

const fmtVN = (t) => {
  const m = minutesOfDayVN(t);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

/** Giờ lấy hợp lệ: cùng ngày, sau thời điểm hiện tại ít nhất 15 phút, nằm trong khung giờ bếp nhận đơn. */
export function isValidPickup(pickupAt, current = now()) {
  const p = new Date(pickupAt);
  if (Number.isNaN(p.getTime())) return false;
  const sameDayVN = Math.floor((p.getTime() + VN_OFFSET * 60000) / 86400000) === Math.floor((current.getTime() + VN_OFFSET * 60000) / 86400000);
  if (!sameDayVN) return false;
  if (p.getTime() < current.getTime() + prepMinutes() * 60000) return false;
  const m = minutesOfDayVN(p);
  return pickupWindows().some((w) => m >= toMin(w.from) && m <= toMin(w.to));
}

/** Các mốc giờ lấy món còn chọn được trong hôm nay (mỗi 15 phút). */
export function pickupSlots(current = now()) {
  const slots = [];
  const startOfDayUTC = Math.floor((current.getTime() + VN_OFFSET * 60000) / 86400000) * 86400000 - VN_OFFSET * 60000;
  for (let m = 0; m < 24 * 60; m += SLOT_MINUTES) {
    const t = new Date(startOfDayUTC + m * 60000);
    if (isValidPickup(t, current)) slots.push(t.toISOString());
  }
  return slots;
}
