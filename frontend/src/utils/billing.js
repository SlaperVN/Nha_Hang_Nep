// Tính hóa đơn theo BR-13 — hàm thuần, dùng chung cho màn hình, API mô phỏng và test.
//   Tạm tính   = tổng (đơn giá × số lượng) của các món chưa hủy
//   Giảm giá   = theo voucher, tính trên Tạm tính, không vượt Tạm tính (BR-14)
//   Phí DV     = tỷ lệ phí × (Tạm tính − Giảm giá)
//   VAT        = tỷ lệ VAT × (Tạm tính − Giảm giá + Phí DV)
//   Tổng cộng  = Tạm tính − Giảm giá + Phí DV + VAT
// Làm tròn: MỘT chỗ duy nhất là roundVnd (làm tròn đến đồng, nửa đồng làm tròn lên), áp cho từng dòng tiền
// trước khi cộng, nên các dòng in trên hóa đơn luôn cộng đúng bằng Tổng cộng.

import { formatMoney } from './format.js';

export const roundVnd = (value) => Math.round(Number(value) + Number.EPSILON);

export const activeItems = (items = []) => items.filter((i) => i.status !== 'CANCELLED');

export const subtotalOf = (items = []) => activeItems(items).reduce((s, i) => s + i.price * i.qty, 0);

/** Lý do voucher không dùng được (null nếu hợp lệ). at: thời điểm kiểm tra. */
export function voucherProblem(voucher, subtotal, at) {
  if (!voucher) return { code: 'VOUCHER_NOT_FOUND', message: 'Mã giảm giá không hợp lệ.' };
  const t = new Date(at).getTime();
  if (voucher.disabled) return { code: 'VOUCHER_DISABLED', message: `Mã ${voucher.code} đã bị vô hiệu.` };
  if (t > new Date(voucher.endAt).getTime()) return { code: 'VOUCHER_EXPIRED', message: `Mã ${voucher.code} đã hết hạn.` };
  if (t < new Date(voucher.startAt).getTime()) return { code: 'VOUCHER_NOT_STARTED', message: `Mã ${voucher.code} chưa có hiệu lực.` };
  if (voucher.used >= voucher.usageLimit) return { code: 'VOUCHER_USED_UP', message: `Mã ${voucher.code} đã hết lượt sử dụng.` };
  if (subtotal < voucher.minOrder) {
    return { code: 'VOUCHER_MIN_ORDER', message: `Mã ${voucher.code} áp dụng cho đơn từ ${formatMoney(voucher.minOrder)}; đơn hiện có ${formatMoney(subtotal)}.` };
  }
  return null;
}

/** Số tiền giảm của voucher trên Tạm tính (đã giới hạn mức tối đa và không âm, không vượt Tạm tính). */
export function discountOf(voucher, subtotal) {
  if (!voucher) return 0;
  const raw = voucher.type === 'PERCENT' ? (subtotal * voucher.value) / 100 : voucher.value;
  const capped = voucher.maxDiscount != null ? Math.min(raw, voucher.maxDiscount) : raw;
  return Math.max(0, Math.min(roundVnd(capped), subtotal));
}

/** Hóa đơn tạm tính. rates: { serviceRate, vatRate } (tỷ lệ, ví dụ 0.05). */
export function computeBill(items, { voucher = null, serviceRate, vatRate }) {
  const subtotal = roundVnd(subtotalOf(items));
  const discount = discountOf(voucher, subtotal);
  const afterDiscount = subtotal - discount;
  const serviceFee = roundVnd(afterDiscount * serviceRate);
  const vat = roundVnd((afterDiscount + serviceFee) * vatRate);
  return {
    subtotal,
    discount,
    serviceRate,
    serviceFee,
    vatRate,
    vat,
    total: afterDiscount + serviceFee + vat,
    portions: activeItems(items).reduce((s, i) => s + i.qty, 0),
  };
}

/** Tiền thừa trả khách; null nếu tiền đưa không hợp lệ hoặc thiếu. */
export function changeOf(total, given) {
  const g = Number(given);
  if (!Number.isFinite(g) || g < total) return null;
  return roundVnd(g - total);
}

/** Đọc số tiền người dùng gõ: bỏ dấu chấm/phẩy/khoảng trắng và chữ đ ("500.000đ" -> 500000). */
export function parseVnd(text) {
  const digits = String(text ?? '').replace(/[\s.,đ₫]/gi, '');
  if (!/^\d+$/.test(digits)) return NaN;
  return Number(digits);
}

