// Đặt bàn mẫu (giờ mô phỏng 28/10/2026 19:30 GMT+7). Trạng thái theo đặc tả 3.4.4:
// BOOKED (Đã đặt) -> CHECKED_IN (Đã nhận bàn) | CANCELLED (Đã hủy) | EXPIRED (Quá hạn, BR-18).
const at = (d, hm) => `2026-10-${d}T${hm}:00+07:00`;
const b = (code, ownerId, name, phone, day, hm, guests, tableId, status, extra = {}) => ({
  id: `bk-${code.toLowerCase()}`,
  code,
  ownerId,
  customer: { name, phone },
  purpose: 'Ăn thường',
  setMenu: '',
  at: at(day, hm),
  guests,
  tableId,
  note: '',
  status,
  createdAt: at('27', '10:00'),
  ...extra,
});

export const BOOKING_PURPOSES = ['Ăn thường', 'Sinh nhật', 'Họp công việc', 'Tiệc cưới', 'Gia đình'];
export const SET_MENUS = [
  { id: '', label: 'Không chọn set menu' },
  { id: 'SET-SN', label: 'Set Sinh nhật · 6 người · 1.680.000đ' },
  { id: 'SET-GD', label: 'Set Gia đình · 4 người · 980.000đ' },
  { id: 'SET-HOP', label: 'Set Họp mặt · 8 người · 2.240.000đ' },
];

export const seedBookings = [
  b('DB020', null, 'Đỗ Hoài Nam', '0900000020', '28', '18:00', 2, 'B01', 'CANCELLED', { cancelReason: 'Khách đổi kế hoạch' }),
  b('DB021', null, 'Vũ Minh Châu', '0900000021', '28', '18:45', 3, 'A02', 'CHECKED_IN'),
  b('DB022', null, 'Nguyễn Đức Anh', '0900000022', '28', '19:05', 4, 'A03', 'CHECKED_IN'),
  b('DB023', null, 'Phạm Thu Hương', '0900000023', '28', '19:12', 5, 'A05', 'CHECKED_IN'),
  // Khách không đến: quá 15 phút sau giờ hẹn (19:10 + 15 < 19:30) -> hệ thống chuyển Quá hạn khi đọc (BR-18).
  b('DB024', null, 'Lê Thanh Bình', '0900000024', '28', '19:10', 2, 'B05', 'BOOKED'),
  b('DB025', null, 'Trần Ngọc Mai', '0900000025', '28', '19:45', 4, 'A06', 'BOOKED', { purpose: 'Gia đình' }),
  // Của khách mẫu khach01: một lịch tối nay (còn dưới 2 giờ — khách không tự hủy được), một lịch ngày mai.
  b('DB026', 'u-khach01', 'Nguyễn Linh An', '0900000000', '28', '20:30', 2, 'A01', 'BOOKED'),
  b('DB027', 'u-khach01', 'Nguyễn Linh An', '0900000000', '29', '19:00', 4, 'B02', 'BOOKED', { purpose: 'Sinh nhật', setMenu: 'SET-GD', note: 'Một ghế em bé.' }),
];
