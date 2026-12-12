// Dữ liệu mẫu cho các trang chủ theo vai trò. Mốc thời gian mẫu: ca tối 28/10/2026, ảnh chụp lúc 19:30 (GMT+7).
export const MOCK_NOW = '2026-10-28T19:30:00+07:00';
const t = (hhmm) => `2026-10-28T${hhmm}:00+07:00`;

export const shift = {
  name: 'Ca tối',
  date: '2026-10-28T00:00:00+07:00',
  start: '17:30',
  end: '22:00',
  branch: 'Chi nhánh Vườn Gạo',
};

/* ---------- Quản lý ---------- */
export const managerHome = {
  updatedAt: t('19:30'),
  stats: {
    revenue: 24800000,
    paidOrders: 42,
    ordersToday: 48,
    ordersCompleted: 42,
    ordersInProgress: 6,
    tablesServing: 6,
    tablesTotal: 12,
    guestsAtTables: 23,
    guestsToday: 112,
  },
  revenueByHour: [
    { label: '11–12h', value: 2.4 },
    { label: '12–13h', value: 4.8 },
    { label: '13–14:30', value: 3.2 },
    { label: '17:30–18h', value: 2.8 },
    { label: '18–19h', value: 5.6 },
    { label: '19–19:30', value: 6.0 },
  ],
  revenueByType: { dineIn: 20800000, takeaway: 4000000 },
  tableStatus: [
    { status: 'SERVING', count: 6 },
    { status: 'EMPTY', count: 3 },
    { status: 'RESERVED', count: 1 },
    { status: 'WAITING_PAYMENT', count: 1 },
    { status: 'CLEANING', count: 1 },
  ],
  tableNote: 'A06 có lịch hẹn lúc 19:45 · 4 khách',
  recentOrders: [
    { id: 'o-048', code: '#048', table: 'B06', createdAt: t('19:28'), total: 850000, status: 'NEW' },
    { id: 'o-047', code: '#047', table: 'B04', createdAt: t('19:25'), total: 792000, status: 'NEW' },
    { id: 'o-044', code: '#044', table: 'B02', createdAt: t('19:20'), total: 396000, status: 'PREPARING' },
    { id: 'o-043', code: '#043', table: 'A05', createdAt: t('19:12'), total: 990000, status: 'PREPARING' },
  ],
  recentOrdersNote: '6 đơn đang xử lý: 2 mới · 3 đang chế biến · 1 sẵn sàng',
  attention: [
    { id: 'n1', time: t('19:29'), icon: 'checkDouble', title: 'Bàn A02 đã sẵn sàng', text: '3 phần chờ nhân viên nhận món.' },
    { id: 'n2', time: t('19:25'), icon: 'clock', title: 'Đơn #041 chờ lâu', text: 'Bàn A03 · 25 phút · Cần ưu tiên.', tone: 'danger' },
    { id: 'n3', time: t('19:18'), icon: 'seat', title: 'B03 đang dọn', text: 'Kiểm tra để mở lại bàn.' },
  ],
};

/* ---------- Đầu bếp ---------- */
export const kitchenHome = {
  updatedAt: t('19:30'),
  waitLimitMinutes: 15,
};

/* ---------- Nhân viên phục vụ ---------- */
export const serverHome = {
  updatedAt: t('19:30'),
  area: 'Khu vực A & B',
  stats: {
    bookingsToday: 7,
    bookingsNote: '4 đã nhận bàn · 2 sắp đến · 1 hủy',
    ordersNew: 2,
    ordersNewNote: '9 phần chờ bắt đầu',
    ordersPreparing: 3,
    ordersPreparingNote: '11 phần trong 3 đơn',
    ordersReady: 3,
    ordersReadyNote: '1 chờ nhận · 2 đã phục vụ',
    unpaid: 6,
    unpaidAmount: 4344000,
  },
  readyNotice: { orderCode: '#039', table: 'A02', portions: 3 },
  bookings: [
    { id: 'DB026', customer: 'Nguyễn Linh An', at: t('20:00'), table: 'A04', guests: 2, status: 'BOOKED' },
    { id: 'DB025', customer: 'Trần Ngọc Mai', at: t('19:45'), table: 'A06', guests: 4, status: 'BOOKED' },
    { id: 'DB024', customer: 'Lê Thanh Bình', at: t('19:20'), table: 'B02', guests: 2, status: 'CHECKED_IN' },
  ],
  bookingsFooter: '3 / 7 đặt bàn · 2 lịch hẹn sắp đến',
  orders: [
    { id: 'o-048', code: '#048', table: 'B06', items: ['2× Gỏi cuốn tôm vườn', '3× Cơm niêu sườn nướng'], at: t('19:28'), status: 'NEW' },
    { id: 'o-047', code: '#047', table: 'B04', items: ['4× Cơm niêu sườn nướng'], at: t('19:25'), status: 'NEW' },
    { id: 'o-044', code: '#044', table: 'B02', items: ['2× Cơm niêu sườn nướng'], at: t('19:20'), status: 'PREPARING' },
    { id: 'o-043', code: '#043', table: 'A05', items: ['5× Cơm niêu sườn nướng'], at: t('19:12'), status: 'PREPARING' },
  ],
  ordersFooter: '8 đơn hôm nay · 2 mới · 3 đang chế biến · 3 sẵn sàng',
  kitchenPulse: [
    { id: 'p1', time: t('19:29'), title: '#039 · Bàn A02 sẵn sàng', text: '3 phần · Chờ phục vụ nhận món' },
    { id: 'p2', time: t('19:25'), title: '#041 · Bàn A03 chờ 25 phút', text: 'Không dùng đậu phộng · Cần ưu tiên', tone: 'danger' },
    { id: 'p3', time: t('19:28'), title: '#048 · Bàn B06 vào bếp', text: '5 phần · Mới' },
  ],
  payment: {
    unpaidCount: 6,
    unpaidAmount: 4344000,
    highlight: { code: '#039', table: 'A02', amount: 594000, note: 'Sẵn sàng · Tiền mặt' },
    paidCount: 2,
    paidAmount: 990000,
  },
};

/* ---------- Khách hàng ---------- */
export const customerHome = {
  activeOrder: {
    id: 'o-261028-046',
    code: 'NEP-M-261028-046',
    orderType: 'TAKEAWAY',
    createdAt: t('19:10'),
    pickupAt: t('19:50'),
    portions: 4,
    total: 722000,
    paymentStatus: 'PAID',
    status: 'PREPARING',
  },
  openingHours: 'Bữa trưa 11:00–14:30 · Bữa tối 17:30–22:00',
  lastOrderTime: '21:30',
};
