import { formatMoney } from '../../utils/format.js';

export const METHOD_LABEL = { CASH: 'Tiền mặt', QR: 'QR (mô phỏng)', CARD: 'Thẻ', TRANSFER: 'Chuyển khoản', EWALLET: 'Ví điện tử' };

export const VOUCHER_STATE = {
  VALID: { label: 'Còn hiệu lực', tone: 'success' },
  EXPIRED: { label: 'Hết hạn', tone: 'danger' },
  NOT_STARTED: { label: 'Chưa có hiệu lực', tone: 'warning' },
  USED_UP: { label: 'Hết lượt', tone: 'danger' },
  DISABLED: { label: 'Đã vô hiệu', tone: 'outline' },
};

/** "Giảm 10%", "Giảm 50%, tối đa 30.000đ", "Giảm 20.000đ". */
export function voucherOffer(v) {
  if (v.type === 'PERCENT') return `Giảm ${v.value}%${v.maxDiscount ? `, tối đa ${formatMoney(v.maxDiscount)}` : ''}`;
  return `Giảm ${formatMoney(v.value)}`;
}

/** Tỷ lệ 0.05 -> "5%". */
// Tỷ lệ không có (null, NaN) -> chuỗi rỗng: chỉ hiện số tiền, không in "NaN%" (F1).
export const pct = (rate) => (rate == null || rate === '' || !Number.isFinite(Number(rate)) ? '' : `${Math.round(Number(rate) * 1000) / 10}%`.replace('.', ','));

/** "Đã dùng" của voucher (F5): so_luot_toi_da null nghĩa là không giới hạn lượt. */
export const voucherUsage = (v) => `${Number(v?.used ?? 0)} / ${v?.usageLimit == null || v.usageLimit === '' ? 'Không giới hạn' : v.usageLimit}`;
