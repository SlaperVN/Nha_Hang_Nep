// Bàn mẫu. Mã QR in trên bàn: QR-BAN-01 … QR-BAN-12 (A01–A06, B01–B06).
// Trạng thái: EMPTY (Trống) | RESERVED (Đã đặt trước) | SERVING (Đang phục vụ) | WAITING_PAYMENT (Chờ thanh toán) | CLEANING (Đang dọn)
// Khách chỉ gọi món qua QR khi bàn ĐANG PHỤC VỤ (nhân viên đã mở bàn) — TC-MENU-07.
// Khu vực và tầng (ADMIN-09): Khu A ở Tầng 1, Khu B ở Tầng 2.
export const AREAS = [
  { id: 'Khu A', floor: 'Tầng 1' },
  { id: 'Khu B', floor: 'Tầng 2' },
];

export const floorOf = (area) => AREAS.find((a) => a.id === area)?.floor ?? 'Tầng 1';

const t = (id, area, seats, qrNo, status, extra = {}) => ({
  id,
  name: `Bàn ${id}`,
  area,
  floor: floorOf(area),
  seats,
  qr: `QR-BAN-${String(qrNo).padStart(2, '0')}`,
  status,
  guests: 0,
  note: '',
  reservation: null,
  ...extra,
});

export const seedTables = [
  t('A01', 'Khu A', 4, 1, 'EMPTY'),
  t('A02', 'Khu A', 4, 2, 'WAITING_PAYMENT', { guests: 3, note: 'Bàn gần cửa sổ.' }),
  t('A03', 'Khu A', 6, 3, 'SERVING', { guests: 4 }),
  t('A04', 'Khu A', 4, 4, 'SERVING', { guests: 4 }),
  t('A05', 'Khu A', 6, 5, 'SERVING', { guests: 5 }),
  t('A06', 'Khu A', 4, 6, 'RESERVED', { reservation: { code: 'DB025', name: 'Trần Ngọc Mai', at: '19:45', guests: 4 } }),
  t('B01', 'Khu B', 2, 7, 'SERVING', { guests: 2 }),
  t('B02', 'Khu B', 4, 8, 'SERVING', { guests: 2 }),
  t('B03', 'Khu B', 4, 9, 'CLEANING'),
  t('B04', 'Khu B', 4, 10, 'SERVING', { guests: 4 }),
  t('B05', 'Khu B', 6, 11, 'EMPTY'),
  t('B06', 'Khu B', 6, 12, 'SERVING', { guests: 5 }),
];
