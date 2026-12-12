// Đơn hàng mẫu của khách (đã có trước). Đơn mới tạo khi chạy thử được lưu thêm ở trình duyệt (xem api/orders.js).
const t = (iso) => `${iso}+07:00`;

export const seedOrders = [
  {
    id: 'o-261028-046',
    code: 'NEP-M-261028-046',
    ownerId: 'u-khach01',
    type: 'TAKEAWAY',
    table: null,
    customer: { name: 'Nguyễn Linh An', phone: '0900000000' },
    pickupAt: t('2026-10-28T19:50:00'),
    createdAt: t('2026-10-28T19:10:00'),
    status: 'PREPARING',
    paymentStatus: 'PAID',
    note: '',
    items: [
      { dishId: 'm-goi-cuon', name: 'Gỏi cuốn tôm vườn', price: 128000, qty: 2, note: 'Sốt để riêng', status: 'READY' },
      { dishId: 'm-ca-chem', name: 'Cá chẽm nướng lá chuối', price: 268000, qty: 1, note: 'Ít cay, mắm gừng để riêng', status: 'COOKING' },
      { dishId: 'm-com-nieu', name: 'Cơm niêu sườn nướng', price: 198000, qty: 1, note: '', status: 'COOKING' },
    ],
  },
  {
    id: 'o-261027-012',
    code: 'NEP-M-261027-012',
    ownerId: 'u-khach01',
    type: 'DINE_IN',
    table: 'A04',
    customer: { name: 'Nguyễn Linh An', phone: '0900000000' },
    pickupAt: null,
    createdAt: t('2026-10-27T19:05:00'),
    status: 'PAID',
    paymentStatus: 'PAID',
    note: '',
    items: [
      { dishId: 'm-ca-chem', name: 'Cá chẽm nướng lá chuối', price: 268000, qty: 1, note: '', status: 'SERVED' },
      { dishId: 'm-goi-cuon', name: 'Gỏi cuốn tôm vườn', price: 128000, qty: 1, note: '', status: 'SERVED' },
    ],
  },
  {
    // Có món đã ngừng bán (Canh chua): đơn cũ vẫn xem được đầy đủ (BR-11).
    id: 'o-261015-003',
    code: 'NEP-M-261015-003',
    ownerId: 'u-khach01',
    type: 'TAKEAWAY',
    table: null,
    customer: { name: 'Nguyễn Linh An', phone: '0900000000' },
    pickupAt: t('2026-10-15T12:15:00'),
    createdAt: t('2026-10-15T11:40:00'),
    status: 'PAID',
    paymentStatus: 'PAID',
    note: '',
    items: [
      { dishId: 'm-canh-chua', name: 'Canh chua cá lóc', price: 150000, qty: 1, note: '', status: 'SERVED' },
      { dishId: 'm-com-nieu', name: 'Cơm niêu sườn nướng', price: 198000, qty: 1, note: '', status: 'SERVED' },
    ],
  },
  {
    id: 'o-261021-009',
    code: 'NEP-M-261021-009',
    ownerId: 'u-khach01',
    type: 'TAKEAWAY',
    table: null,
    customer: { name: 'Nguyễn Linh An', phone: '0900000000' },
    pickupAt: t('2026-10-21T12:00:00'),
    createdAt: t('2026-10-21T11:40:00'),
    status: 'CANCELLED',
    paymentStatus: 'UNPAID',
    cancelReason: 'Khách đổi lịch',
    note: '',
    items: [{ dishId: 'm-goi-cuon', name: 'Gỏi cuốn tôm vườn', price: 128000, qty: 2, note: '', status: 'CANCELLED' }],
  },
  {
    // Đơn của khách khác — khach01 không được xem (TC-MGMT-04).
    id: 'o-261028-050',
    code: 'NEP-M-261028-050',
    ownerId: 'u-khach-khac',
    type: 'TAKEAWAY',
    table: null,
    customer: { name: 'Trần Văn Bình', phone: '0911111111' },
    pickupAt: t('2026-10-28T20:15:00'),
    createdAt: t('2026-10-28T19:20:00'),
    status: 'NEW',
    paymentStatus: 'UNPAID',
    note: '',
    items: [{ dishId: 'm-com-nieu', name: 'Cơm niêu sườn nướng', price: 198000, qty: 3, note: '', status: 'NEW' }],
  },
];

// ===== Đơn tại nhà hàng đang mở (bếp, phục vụ, khách cùng đọc từ kho đơn) — thay phiếu bếp tĩnh ở đợt 1 =====
// Mốc giờ mẫu: ca tối 28/10/2026, "bây giờ" là 19:30. Mỗi bàn chỉ một đơn mở (BR-19).
const at = (hhmm) => `2026-10-28T${hhmm}:00+07:00`;
const it = (orderId, n, dishId, name, price, qty, status, extra = {}) => ({ id: `${orderId}-${n}`, dishId, name, price, qty, note: '', status, batch: 1, ...extra });
const dineIn = (id, code, table, enteredAt, items, extra = {}) => ({
  id,
  code,
  ownerId: null,
  type: 'DINE_IN',
  table,
  customer: null,
  pickupAt: null,
  createdAt: enteredAt,
  status: 'NEW',
  paymentStatus: 'UNPAID',
  note: '',
  batches: [{ no: 1, at: enteredAt, source: 'STAFF', note: '' }],
  items,
  ...extra,
});

export const seedOpenOrders = [
  dineIn('o-k039', '#039', 'A02', at('18:45'), [it('o-k039', 1, 'm-com-nieu', 'Cơm niêu sườn nướng', 198000, 3, 'READY', { readyAt: at('19:29') })], {
    status: 'READY',
    batches: [{ no: 1, at: at('18:45'), source: 'STAFF', note: '', cook: { id: 'u-daubep01', name: 'Lê Hoàng Nam' }, startedAt: at('18:50') }],
  }),
  dineIn(
    'o-k041',
    '#041',
    'A03',
    at('19:05'),
    [
      it('o-k041', 1, 'm-goi-cuon', 'Gỏi cuốn tôm vườn', 128000, 2, 'READY', { readyAt: at('19:20') }),
      it('o-k041', 2, 'm-ca-chem', 'Cá chẽm nướng lá chuối', 268000, 1, 'COOKING'),
      it('o-k041', 3, 'm-com-nieu', 'Cơm niêu sườn nướng', 198000, 1, 'COOKING'),
    ],
    {
      status: 'PREPARING',
      batches: [{ no: 1, at: at('19:05'), source: 'STAFF', note: 'Dị ứng: không dùng đậu phộng.', cook: { id: 'u-daubep01', name: 'Lê Hoàng Nam' }, startedAt: at('19:08') }],
    },
  ),
  dineIn('o-k043', '#043', 'A04', at('19:18'), [it('o-k043', 1, 'm-com-nieu', 'Cơm niêu sườn nướng', 198000, 5, 'COOKING')], {
    status: 'PREPARING',
    batches: [{ no: 1, at: at('19:18'), source: 'STAFF', note: '', cook: { id: 'u-daubep02', name: 'Đỗ Hoài Phong' }, startedAt: at('19:20') }],
  }),
  dineIn(
    'o-k044',
    '#044',
    'B01',
    at('19:20'),
    [
      it('o-k044', 1, 'm-com-nieu', 'Cơm niêu sườn nướng', 198000, 2, 'COOKING'),
      it('o-k044', 2, 'm-che-sen', 'Chè sen nhãn lồng', 68000, 1, 'CANCELLED', {
        cancelReason: 'Khách đổi ý',
        cancelledBy: { id: 'u-quanly01', name: 'Phạm Thu Hà', role: 'MANAGER' },
        cancelledAt: at('19:26'),
      }),
    ],
    {
      status: 'PREPARING',
      batches: [{ no: 1, at: at('19:20'), source: 'STAFF', note: '', cook: { id: 'u-daubep01', name: 'Lê Hoàng Nam' }, startedAt: at('19:22') }],
    },
  ),
  {
    ...dineIn('o-k047', '#047', 'B04', at('19:25'), [it('o-k047', 1, 'm-com-nieu', 'Cơm niêu sườn nướng', 198000, 4, 'NEW')]),
    batches: [{ no: 1, at: at('19:25'), source: 'STAFF', note: 'Sườn chín kỹ, sốt để riêng.' }],
  },
  dineIn('o-k048', '#048', 'B06', at('19:28'), [
    it('o-k048', 1, 'm-goi-cuon', 'Gỏi cuốn tôm vườn', 128000, 2, 'NEW'),
    it('o-k048', 2, 'm-com-nieu', 'Cơm niêu sườn nướng', 198000, 3, 'NEW'),
  ]),
  {
    id: 'o-km12',
    code: '#M12',
    ownerId: null,
    type: 'TAKEAWAY',
    table: null,
    customer: { name: 'Lan', phone: '0912345678' },
    pickupAt: at('19:50'),
    createdAt: at('19:22'),
    status: 'NEW',
    paymentStatus: 'UNPAID',
    note: '',
    batches: [{ no: 1, at: at('19:22'), source: 'ONLINE', note: '' }],
    items: [it('o-km12', 1, 'm-ca-chem', 'Cá chẽm nướng lá chuối', 268000, 1, 'NEW')],
  },
  // Đơn đã thanh toán (không hiện ở bếp) — dùng để kiểm tra không thêm món vào đơn đã thanh toán.
  dineIn('o-k037', '#037', 'B05', at('18:10'), [it('o-k037', 1, 'm-com-nieu', 'Cơm niêu sườn nướng', 198000, 2, 'SERVED')], {
    status: 'PAID',
    paymentStatus: 'PAID',
  }),
];
