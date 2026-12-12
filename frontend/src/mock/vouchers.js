// Voucher mẫu (giờ mô phỏng: 28/10/2026 19:30 GMT+7). Loại: PERCENT (giảm %, có thể giới hạn mức tối đa) | FIXED (giảm số tiền).
// Điều kiện (BR-14): còn hạn (startAt ≤ hiện tại ≤ endAt), còn lượt (used < usageLimit), đạt giá trị đơn tối thiểu (minOrder).
// Tỷ lệ phí dịch vụ và VAT mặc định do nhóm chọn (đặc tả mục 3: "đề xuất", Quản lý cấu hình ở ADMIN-11).
export const BILLING_CONFIG = { serviceRate: 0.05, vatRate: 0.08 };

const d = (s) => `${s}+07:00`;

export const seedVouchers = [
  { code: 'NEP10', name: 'Giảm 10% hóa đơn', type: 'PERCENT', value: 10, maxDiscount: null, minOrder: 0, startAt: d('2026-10-01T00:00:00'), endAt: d('2026-12-31T23:59:00'), usageLimit: 200, used: 37 },
  { code: 'GIAM20K', name: 'Giảm 20.000đ', type: 'FIXED', value: 20000, maxDiscount: null, minOrder: 0, startAt: d('2026-10-01T00:00:00'), endAt: d('2026-11-30T23:59:00'), usageLimit: 100, used: 12 },
  { code: 'GIAM500K', name: 'Giảm 500.000đ tiệc lớn', type: 'FIXED', value: 500000, maxDiscount: null, minOrder: 0, startAt: d('2026-10-01T00:00:00'), endAt: d('2026-12-31T23:59:00'), usageLimit: 20, used: 3 },
  { code: 'SINHNHAT50', name: 'Sinh nhật giảm 50%, tối đa 30.000đ', type: 'PERCENT', value: 50, maxDiscount: 30000, minOrder: 0, startAt: d('2026-10-01T00:00:00'), endAt: d('2026-12-31T23:59:00'), usageLimit: 100, used: 41 },
  { code: 'TOITHIEU300', name: 'Giảm 15% cho đơn từ 300.000đ', type: 'PERCENT', value: 15, maxDiscount: null, minOrder: 300000, startAt: d('2026-10-01T00:00:00'), endAt: d('2026-12-31T23:59:00'), usageLimit: 100, used: 5 },
  { code: 'CONMOTLUOT', name: 'Giảm 10% (còn 1 lượt)', type: 'PERCENT', value: 10, maxDiscount: null, minOrder: 0, startAt: d('2026-10-01T00:00:00'), endAt: d('2026-12-31T23:59:00'), usageLimit: 100, used: 99 },
  { code: 'HETLUOT', name: 'Giảm 15% (đã hết lượt)', type: 'PERCENT', value: 15, maxDiscount: null, minOrder: 0, startAt: d('2026-10-01T00:00:00'), endAt: d('2026-12-31T23:59:00'), usageLimit: 100, used: 100 },
  { code: 'THANG9', name: 'Ưu đãi tháng 9', type: 'PERCENT', value: 20, maxDiscount: 50000, minOrder: 0, startAt: d('2026-09-01T00:00:00'), endAt: d('2026-09-30T23:59:00'), usageLimit: 100, used: 64 },
  { code: 'TET2027', name: 'Ưu đãi Tết 2027', type: 'FIXED', value: 50000, maxDiscount: null, minOrder: 200000, startAt: d('2027-01-20T00:00:00'), endAt: d('2027-02-15T23:59:00'), usageLimit: 300, used: 0 },
];
