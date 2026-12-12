// Đặt bàn với backend v4 (modules/booking; quyền KHACH, PHUC_VU, QUAN_LY; nhận bàn chỉ PHUC_VU, QUAN_LY):
//   GET  /bookings/availability?thoi_gian_hen=<ISO>&so_nguoi=N  -> { thoi_gian_hen, thoi_gian_ket_thuc, ban_trong: [...] }
//   POST /bookings { ten_khach, so_dien_thoai, so_nguoi, thoi_gian_hen, ma_ban?, ghi_chu? }   (khách: ma_tai_khoan = chính mình)
//   PATCH /bookings/:id · POST /bookings/:id/cancel { ly_do? } · POST /bookings/:id/check-in
//   GET  /bookings/mine · GET /bookings?date=&trang_thai=&q=&ma_ban=
//   GET  /areas (PHUC_VU, QUAN_LY) — danh sách khu vực cho bộ lọc
import { request } from './http.js';
import { toBooking, toBookingTable, bookingNote, BOOKING_STATUS_TO_BACKEND, BOOKING_STATUS_FROM_BACKEND } from './adapters.js';
import { publish } from '../realtime.js';
import { ApiError } from '../client.js';

// Mã lỗi của booking.service.js -> câu tiếng Việt. Lỗi có số liệu (giờ mở cửa, số giờ tối thiểu) giữ thêm câu của server.
const BOOKING_ERROR = {
  OUTSIDE_OPENING_HOURS: 'Giờ hẹn nằm ngoài giờ mở cửa của nhà hàng.',
  BOOKING_IN_PAST: 'Giờ hẹn đã qua. Vui lòng chọn thời gian trong tương lai.',
  NO_TABLE_AVAILABLE: 'Không còn bàn trống phù hợp trong khung giờ này. Vui lòng chọn giờ hoặc ngày khác.',
  CAPACITY_EXCEEDED: 'Bàn đã chọn không đủ chỗ cho số khách này.',
  TOO_LATE_TO_CHANGE: 'Đã quá hạn tự đổi hoặc hủy đặt bàn.',
  BOOKING_OVERDUE: 'Lượt đặt bàn đã quá hạn (khách không đến đúng giờ), không nhận bàn được.',
  BOOKING_CONFLICT: 'Bàn đã chọn vừa có người đặt trong khung giờ này. Vui lòng chọn bàn khác.',
  TABLE_UNAVAILABLE: 'Bàn đang bảo trì, không đặt được.',
  BOOKING_NOT_EDITABLE: 'Chỉ sửa được lượt đặt đang chờ nhận bàn.',
  BOOKING_NOT_CANCELLABLE: 'Chỉ hủy được lượt đặt đang chờ nhận bàn.',
  BOOKING_NOT_PENDING: 'Lượt đặt không ở trạng thái chờ nhận bàn.',
  DEPOSIT_REQUIRED: 'Cần thanh toán tiền cọc đặt bàn trước khi nhận bàn / quét mã bàn.',
  BOOKING_CLOSED: 'Lượt đặt đã hủy hoặc quá hạn (chưa đặt cọc kịp), không thể đặt cọc.',
  NO_DEPOSIT_REQUIRED: 'Lượt đặt này không yêu cầu đặt cọc.',
};
const KEEP_SERVER_TEXT = new Set(['OUTSIDE_OPENING_HOURS', 'TOO_LATE_TO_CHANGE', 'CAPACITY_EXCEEDED']);
// Lỗi kiểm tra (zod) của backend -> ô của form đặt bàn.
const PHONE_RE = /^(0|\+84)\d{9,10}$/;
const FIELD_LABEL = { ten_khach: 'Tên khách', so_dien_thoai: 'Số điện thoại', so_nguoi: 'Số người', thoi_gian_hen: 'Ngày giờ', ghi_chu: 'Ghi chú', ma_ban: 'Bàn' };
const FIELD = { ten_khach: 'name', so_dien_thoai: 'phone', so_nguoi: 'guests', thoi_gian_hen: 'time', ghi_chu: 'note', ma_ban: 'tableId' };

export function bookingError(e) {
  if (!(e instanceof ApiError)) return e;
  const vi = BOOKING_ERROR[e.code];
  if (vi) {
    const s = String(e.message ?? '').trim();
    const server = s && s !== vi && KEEP_SERVER_TEXT.has(e.code) ? ` ${/[.!?]$/.test(s) ? s : `${s}.`}` : '';
    return new ApiError(e.status, e.code, `${vi}${server}`, { ...e.details, serverMessage: e.message });
  }
  if (e.details?.fields) {
    const raw = e.details.fields;
    e.details.fields = Object.fromEntries(Object.entries(raw).map(([k, v]) => [FIELD[k] ?? k, v]));
    // Báo rõ ô nào sai thay vì chỉ "Dữ liệu đầu vào không hợp lệ".
    if (e.code === 'VALIDATION_ERROR') {
      const lines = Object.entries(raw).map(([k, v]) => `${FIELD_LABEL[k] ?? k}: ${v}`);
      if (lines.length) return new ApiError(e.status, e.code, `Dữ liệu chưa hợp lệ. ${lines.join('; ')}.`, e.details);
    }
  }
  return e;
}
const call = (...args) => request(...args).catch((e) => Promise.reject(bookingError(e)));
const changed = () => {
  publish('bookings');
  publish('tables');
};
const num = (v, what) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new ApiError(400, 'ID_INVALID', `${what} không hợp lệ.`);
  return n;
};

/** Bàn trống theo giờ và số khách; area (tên khu vực của DB) lọc thêm ở web. */
export async function getAvailableTables({ at, guests, area = '' } = {}) {
  if (!at || Number.isNaN(Date.parse(at))) throw new ApiError(400, 'TIME_INVALID', 'Vui lòng chọn ngày và giờ.');
  const n = Number(guests);
  if (!Number.isInteger(n) || n < 1) throw new ApiError(400, 'GUESTS_INVALID', 'Số khách phải là số nguyên từ 1.');
  const qs = new URLSearchParams({ thoi_gian_hen: at, so_nguoi: String(n) });
  const r = await call('GET', `/bookings/availability?${qs}`);
  const list = (r?.ban_trong ?? []).map(toBookingTable);
  return area ? list.filter((t) => t.area === area) : list;
}

/** input: { date, time, guests, purpose, setMenu, area, tableId?, name, phone, note }; at = `${date}T${time}:00+07:00`. */
export async function createBooking(input, at) {
  const name = String(input.name ?? '').trim();
  const phone = String(input.phone ?? '').replace(/\s/g, '');
  if (!name) throw new ApiError(400, 'NAME_REQUIRED', 'Vui lòng nhập họ tên người đặt.');
  if (!phone) throw new ApiError(400, 'PHONE_INVALID', 'Vui lòng nhập số điện thoại.');
  if (!PHONE_RE.test(phone)) throw new ApiError(400, 'PHONE_INVALID', 'Số điện thoại chưa đúng: bắt đầu bằng 0 (hoặc +84), gồm 10–11 số, ví dụ 0901234567.', { fields: { phone: 'Số điện thoại chưa đúng định dạng.' } });
  const guests = Number(input.guests);
  let tableId = input.tableId ? num(input.tableId, 'Bàn') : undefined;
  // Có chọn khu vực mà không chọn bàn: lấy bàn trống nhỏ nhất của khu đó (backend tự chọn khi không gửi ma_ban).
  if (!tableId && input.area) {
    const free = await getAvailableTables({ at, guests, area: input.area });
    if (!free.length) throw new ApiError(409, 'NO_TABLE_AVAILABLE', `Không còn bàn trống phù hợp ở ${input.area} trong khung giờ này. Vui lòng chọn khu vực, giờ hoặc ngày khác.`);
    tableId = Number(free[0].id);
  }
  const note = bookingNote({ purpose: input.purpose, setMenu: input.setMenu, area: input.area, note: input.note });
  const body = { ten_khach: name, so_dien_thoai: phone, so_nguoi: guests, thoi_gian_hen: at, ...(tableId ? { ma_ban: tableId } : {}), ...(note ? { ghi_chu: note } : {}) };
  const r = await call('POST', '/bookings', { body });
  changed();
  return toBooking(r);
}

export async function cancelBooking(id, reason = '') {
  const r = await call('POST', `/bookings/${num(id, 'Mã đặt bàn')}/cancel`, { body: reason.trim() ? { ly_do: reason.trim() } : {} });
  changed();
  return toBooking(r ?? { ma_dat_ban: id, trang_thai_dat_ban: 'DA_HUY' });
}

/** Đổi lịch: giờ hẹn và số khách (backend kiểm tra lại bàn trống, giữ bàn cũ nếu còn trống). */
export async function updateBooking(id, input, at) {
  const body = { thoi_gian_hen: at };
  if (input.guests != null && input.guests !== '') body.so_nguoi = Number(input.guests);
  const r = await call('PATCH', `/bookings/${num(id, 'Mã đặt bàn')}`, { body });
  changed();
  return toBooking(r);
}

export async function checkIn(id) {
  const r = await call('POST', `/bookings/${num(id, 'Mã đặt bàn')}/check-in`, { body: {} });
  changed();
  publish('orders');
  return toBooking(r);
}

export async function listMine() {
  const rows = await call('GET', '/bookings/mine');
  return (rows ?? []).map(toBooking).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

/** status: mã nội bộ BOOKED | CHECKED_IN | EXPIRED | CANCELLED | 'all'. */
export async function list({ date = '', status = 'all', q = '' } = {}) {
  const qs = new URLSearchParams();
  if (date) qs.set('date', date);
  if (BOOKING_STATUS_TO_BACKEND[status]) qs.set('trang_thai', BOOKING_STATUS_TO_BACKEND[status]);
  if (String(q).trim()) qs.set('q', String(q).trim());
  const rows = await call('GET', `/bookings${qs.toString() ? `?${qs}` : ''}`);
  return (rows ?? []).map(toBooking).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

/** Khu vực cho bộ lọc (chỉ nhân viên gọi được GET /areas). */
export async function listAreas() {
  const rows = await request('GET', '/areas');
  return (rows ?? [])
    .filter((r) => String(r.trang_thai ?? 'HOAT_DONG').toUpperCase() === 'HOAT_DONG')
    .map((r) => ({ id: r.ten_khu_vuc, floor: r.tang != null ? `Tầng ${r.tang}` : r.ten_khu_vuc, areaId: r.ma_khu_vuc }));
}

/**
 * Khách đã đặt bàn tự nhận bàn bằng QR trên bàn (backend v5): POST /bookings/check-in-qr { ma_xac_thuc_qr }.
 * 200: lượt đặt bàn + da_nhan_truoc_do. Lỗi: 404 QR_INVALID | 404 NO_BOOKING_FOR_TABLE | 400 TOO_EARLY_TO_CHECK_IN | 401.
 */
export const CHECKIN_QR_MESSAGE = {
  QR_INVALID: 'Mã QR không hợp lệ hoặc đã hết hiệu lực. Vui lòng quét lại mã dán trên bàn.',
  NO_BOOKING_FOR_TABLE: 'Bàn này chưa có lượt đặt của bạn. Vui lòng kiểm tra lại bàn hoặc hỏi nhân viên.',
  TOO_EARLY_TO_CHECK_IN: 'Bạn đến sớm quá 30 phút so với giờ hẹn. Vui lòng quay lại gần giờ hẹn hoặc hỏi nhân viên.',
};
export async function checkInByQr(code) {
  const qr = String(code ?? '').trim();
  if (!qr) throw new ApiError(400, 'QR_REQUIRED', 'Vui lòng nhập mã QR trên bàn.');
  let r;
  try {
    r = await request('POST', '/bookings/check-in-qr', { body: { ma_xac_thuc_qr: qr } });
  } catch (e) {
    if (CHECKIN_QR_MESSAGE[e.code]) throw new ApiError(e.status, e.code, CHECKIN_QR_MESSAGE[e.code], e.details);
    throw e;
  }
  changed();
  publish('orders');
  return { ...toBooking(r), alreadyCheckedIn: Boolean(r?.da_nhan_truoc_do) };
}

/* ===== Sơ đồ bàn theo khung giờ (backend v6, ý kiến tester 6) =====
 * GET /bookings/table-slots?thoi_gian_hen=<ISO có múi giờ>&so_nguoi=N  (KHÁCH, NV, THU_NGAN)
 * URLSearchParams mã hóa "+07:00" thành "%2B07:00" (không để dấu + bị đọc thành khoảng trắng). */
const SLOT_STATE = { TRONG: 'FREE', DA_DAT: 'BOOKED', KHONG_DU_CHO: 'TOO_SMALL', BAO_TRI: 'MAINTENANCE' };
export const slotQuery = ({ at, guests }) => {
  const qs = new URLSearchParams({ thoi_gian_hen: at });
  if (guests) qs.set('so_nguoi', String(Number(guests)));
  return qs.toString();
};
export async function getTableSlots({ at, guests } = {}) {
  if (!at || Number.isNaN(Date.parse(at))) throw new ApiError(400, 'TIME_INVALID', 'Vui lòng chọn ngày và giờ.');
  const r = await call('GET', `/bookings/table-slots?${slotQuery({ at, guests })}`);
  return {
    at: r?.thoi_gian_hen ?? at,
    endAt: r?.thoi_gian_ket_thuc ?? null,
    day: r?.ngay ?? '',
    tables: (r?.ban ?? []).map((b) => ({
      id: String(b.ma_ban ?? ''),
      name: b.ten_ban ?? '',
      seats: Number(b.suc_chua ?? 0),
      area: b.ten_khu_vuc ?? '',
      floor: b.tang != null ? `Tầng ${b.tang}` : '',
      note: b.vi_tri ?? '',
      state: SLOT_STATE[b.tinh_trang] ?? 'BOOKED',
      schedule: (b.lich_dat ?? []).map((s) => ({
        at: s.thoi_gian_hen,
        endAt: s.thoi_gian_ket_thuc,
        overlaps: Boolean(s.trung_khung_gio),
        // Chỉ nhân viên nhận các trường này (khách chỉ thấy giờ).
        bookingId: s.ma_dat_ban != null ? String(s.ma_dat_ban) : null,
        customer: s.ten_khach ?? null,
        phone: s.so_dien_thoai ?? null,
        guests: s.so_nguoi != null ? Number(s.so_nguoi) : null,
        status: s.trang_thai_dat_ban ? BOOKING_STATUS_FROM_BACKEND[s.trang_thai_dat_ban] ?? s.trang_thai_dat_ban : null,
      })),
    })),
  };
}

/** Mã QR chuyển khoản tiền cọc của một lượt đặt bàn (backend v6.5: GET /bookings/:id/deposit-qr). */
export async function getDepositQr(id) {
  const r = await call('GET', `/bookings/${num(id, 'Mã đặt bàn')}/deposit-qr`);
  return { bookingId: String(r.ma_dat_ban), amount: Number(r.so_tien), status: r.trang_thai_coc, reference: r.noi_dung_chuyen_khoan ?? '', qrPayload: r.ma_qr ?? null, payee: r.ten_nguoi_nhan ?? null };
}

/** Nhân viên xác nhận đã nhận cọc (POST /bookings/:id/deposit/confirm). */
export async function confirmDeposit(id) {
  const r = await call('POST', `/bookings/${num(id, 'Mã đặt bàn')}/deposit/confirm`, { body: {} });
  changed();
  return toBooking(r);
}
