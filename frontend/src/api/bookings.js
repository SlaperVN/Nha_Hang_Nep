// API đặt bàn (mô phỏng, chạy trong trình duyệt). Dự kiến backend:
//   GET  /tables/available?at=&guests=&area=     (BOOK-03)
//   POST /bookings  PATCH /bookings/:id  POST /bookings/:id/cancel  POST /bookings/:id/check-in
//   GET  /me/bookings   GET /bookings?date=&status=&q=
// Quy tắc: khung giờ giữ bàn 2 giờ; chỉ đặt trong giờ mở cửa; tối đa sức chứa một bàn (BOOK-04);
// khách tự hủy/đổi trước giờ hẹn tối thiểu 2 giờ (BOOK-02); quá 15 phút không đến -> Quá hạn, nhả bàn (BR-18);
// hai yêu cầu cùng bàn cùng khung giờ: chỉ một thành công (khóa Web Locks + kiểm tra lại, BR-10).
import { ApiError, mockRequest, mockStore } from './client.js';
import { allTablesNow, findTableNow, patchTableNow } from './tables.js';
import { now, minutesOfDayVN } from './clock.js';
import { seedBookings, BOOKING_PURPOSES } from '../mock/bookings.js';
import { isVietnamPhone } from '../utils/validation.js';
import { formatTime, formatDateTime } from '../utils/format.js';
import { isRealApi } from './apiMode.js';
import { publicSettingsNow } from './real/settings.js';
import * as realBookings from './real/bookings.js';

const KEY = 'bookings';
export const SLOT_MINUTES = 120;
export const HOLD_MINUTES = 15;
export const SELF_SERVICE_MINUTES = 120;
export const OPEN_RANGES = [
  { from: '11:00', to: '13:30' },
  { from: '17:30', to: '21:00' },
];
const STAFF = ['SERVER', 'MANAGER'];
const toMin = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
export const toAt = (date, time) => `${date}T${time}:00+07:00`;
const isStaff = (a) => Boolean(a && STAFF.includes(a.role));

/** Các giờ có thể đặt trong ngày (mỗi 15 phút, trong giờ mở cửa). */
export const BOOKING_TIMES = OPEN_RANGES.flatMap((r) => {
  const out = [];
  for (let m = toMin(r.from); m <= toMin(r.to); m += 15) out.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
  return out;
});

// Khách đến muộn nhất trước giờ đóng cửa bao lâu (chế độ thật; backend v4 chỉ chặn giờ hẹn >= giờ đóng cửa).
export const LAST_BOOKING_BEFORE_CLOSE_MINUTES = 60;
const hhmmOf = (v) => {
  const m = String(v ?? '').match(/^(\d{1,2}):(\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const fmt = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/**
 * Các giờ chọn được khi đặt bàn. Chế độ thật: theo GIO_MO_CUA / GIO_DONG_CUA của GET /settings/public (backend v4, ĐX-2),
 * từ giờ mở cửa đến trước giờ đóng cửa LAST_BOOKING_BEFORE_CLOSE_MINUTES phút. Thiếu giờ mở cửa (hoặc mô phỏng): giữ BOOKING_TIMES cũ.
 */
export function bookingTimes(step = 15) {
  if (isRealApi()) {
    const s = publicSettingsNow();
    const open = hhmmOf(s.GIO_MO_CUA);
    const close = hhmmOf(s.GIO_DONG_CUA);
    if (open != null && close != null && close - LAST_BOOKING_BEFORE_CLOSE_MINUTES >= open) {
      const out = [];
      for (let m = Math.ceil(open / step) * step; m <= close - LAST_BOOKING_BEFORE_CLOSE_MINUTES; m += step) out.push(fmt(m));
      return out;
    }
  }
  return step === 15 ? BOOKING_TIMES : BOOKING_TIMES.filter((t) => Number(t.slice(3)) % step === 0);
}

/** Đọc danh sách, đồng thời chuyển Quá hạn các đặt bàn đã quá 15 phút mà khách không đến (BR-18) và nhả bàn. */
function readAll() {
  const list = mockStore.get(KEY, seedBookings);
  const t = now().getTime();
  let changed = false;
  const next = list.map((b) => {
    if (b.status === 'BOOKED' && Date.parse(b.at) + HOLD_MINUTES * 60000 < t) {
      changed = true;
      releaseTable(b);
      return { ...b, status: 'EXPIRED', expiredAt: now().toISOString() };
    }
    return b;
  });
  if (changed) mockStore.set(KEY, next);
  return next;
}
const writeAll = (list) => mockStore.set(KEY, list);

function releaseTable(b) {
  const table = findTableNow(b.tableId);
  if (table && table.status === 'RESERVED' && table.reservation?.code === b.code) patchTableNow(b.tableId, { status: 'EMPTY', reservation: null });
}

function holdTableIfSoon(b) {
  const table = findTableNow(b.tableId);
  const minutes = (Date.parse(b.at) - now().getTime()) / 60000;
  if (table && table.status === 'EMPTY' && minutes <= 60) {
    patchTableNow(b.tableId, { status: 'RESERVED', reservation: { code: b.code, name: b.customer.name, at: formatTime(b.at), guests: b.guests } });
  }
}

export const maxSeatsNow = () => Math.max(0, ...allTablesNow().map((t) => t.seats));

function validateAt(at) {
  const t = Date.parse(at);
  if (Number.isNaN(t)) throw new ApiError(400, 'TIME_INVALID', 'Vui lòng chọn ngày và giờ.');
  if (t <= now().getTime()) throw new ApiError(400, 'TIME_PAST', 'Thời gian đặt bàn đã qua. Vui lòng chọn thời gian khác.');
  const m = minutesOfDayVN(t);
  if (!OPEN_RANGES.some((r) => m >= toMin(r.from) && m <= toMin(r.to))) {
    throw new ApiError(400, 'OUTSIDE_HOURS', 'Ngoài giờ nhận đặt bàn (11:00–13:30, 17:30–21:00; nhà hàng mở 11:00–14:30, 17:30–22:00).');
  }
}

function validateGuests(guests) {
  const n = Number(guests);
  if (!Number.isInteger(n) || n < 1) throw new ApiError(400, 'GUESTS_INVALID', 'Số khách phải là số nguyên từ 1.');
  const max = maxSeatsNow();
  if (n > max) {
    throw new ApiError(400, 'OVER_CAPACITY', `Mỗi bàn tối đa ${max} khách. Nhóm ${n} người vui lòng gọi 028 0000 2026 để Nếp ghép bàn hoặc tư vấn gói tiệc.`, { max });
  }
  return n;
}

/** Bàn bận trong khung giờ của mốc `at`: đã có đặt bàn còn hiệu lực trong ±2 giờ; nếu sắp tới (≤2 giờ) thì cả bàn đang có khách/đang dọn. */
function busyTableIds(at, excludeId) {
  const t = Date.parse(at);
  const busy = new Set(
    readAll()
      .filter((b) => b.id !== excludeId && ['BOOKED', 'CHECKED_IN'].includes(b.status) && Math.abs(Date.parse(b.at) - t) < SLOT_MINUTES * 60000)
      .map((b) => b.tableId),
  );
  if (t - now().getTime() < SLOT_MINUTES * 60000) {
    for (const tb of allTablesNow()) {
      if (['SERVING', 'WAITING_PAYMENT', 'CLEANING'].includes(tb.status)) busy.add(tb.id);
      if (tb.status === 'RESERVED' && !readAll().some((b) => b.id === excludeId && b.code === tb.reservation?.code)) busy.add(tb.id);
    }
  }
  return busy;
}

/** Bàn trống đủ chỗ theo ngày giờ, số khách, khu vực (BOOK-03, TC-BOOK-11); bàn nhỏ nhất vừa đủ xếp trước. */
export function availableTablesNow({ at, guests, area = '', excludeId } = {}) {
  const busy = busyTableIds(at, excludeId);
  return allTablesNow()
    .filter((t) => t.seats >= Number(guests) && (!area || t.area === area) && !busy.has(t.id))
    .sort((a, b) => a.seats - b.seats || a.id.localeCompare(b.id));
}

export function getAvailableTables({ at, guests, area } = {}) {
  if (isRealApi()) return realBookings.getAvailableTables({ at, guests, area });
  return mockRequest(() => {
    validateAt(at);
    const n = validateGuests(guests);
    return availableTablesNow({ at, guests: n, area });
  });
}

/** Gợi ý giờ khác cùng ngày còn bàn (±30, ±60, ±90 phút) khi khung giờ đã kín (TC-BOOK-02). */
function suggestions(at, guests, area, excludeId) {
  const out = [];
  for (const d of [30, -30, 60, -60, 90, -90]) {
    const cand = new Date(Date.parse(at) + d * 60000).toISOString();
    try {
      validateAt(cand);
    } catch {
      continue;
    }
    if (availableTablesNow({ at: cand, guests, area, excludeId }).length) out.push(formatTime(cand));
    if (out.length === 3) break;
  }
  return out.sort();
}

function noTableError(at, guests, area, excludeId) {
  const s = suggestions(at, guests, area, excludeId);
  return new ApiError(
    409,
    'NO_TABLE',
    `Không còn bàn ${guests} khách lúc ${formatDateTime(at)}${area ? ` ở ${area}` : ''}.${s.length ? ` Gợi ý giờ khác: ${s.join(', ')}.` : ' Vui lòng chọn ngày khác hoặc khu vực khác.'}`,
    { suggestions: s },
  );
}

const nextCode = (list) => `DB${String(Math.max(0, ...list.map((b) => Number(b.code.slice(2)) || 0)) + 1).padStart(3, '0')}`;

function withLock(name, fn) {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  if (!locks) return Promise.resolve().then(fn);
  // Chờ khóa (không bỏ qua): yêu cầu thứ hai chạy sau và kiểm tra lại bàn trống — nhận "hết bàn" nếu đã bị lấy (TC-BOOK-05).
  return locks.request(name, async () => fn());
}

/**
 * Đặt bàn (BOOK-01). Khách đã đăng nhập (BR-17: khách vãng lai không đặt online). Nhân viên/Quản lý đặt hộ khách.
 * input: { date, time, guests, purpose, setMenu, area, tableId?, name, phone, note }.
 */
export async function createBooking(input, actor) {
  if (isRealApi()) {
    if (!actor) throw new ApiError(401, 'LOGIN_REQUIRED', 'Vui lòng đăng nhập để đặt bàn.');
    if (!(actor.role === 'CUSTOMER' || isStaff(actor))) throw new ApiError(403, 'FORBIDDEN', 'Bạn không có quyền đặt bàn.');
    if (String(input.note ?? '').length > 200) throw new ApiError(400, 'NOTE_TOO_LONG', 'Ghi chú tối đa 200 ký tự.');
    return realBookings.createBooking(input, toAt(input.date, input.time));
  }
  await mockRequest(() => null);
  if (!actor) throw new ApiError(401, 'LOGIN_REQUIRED', 'Vui lòng đăng nhập để đặt bàn.');
  if (!(actor.role === 'CUSTOMER' || isStaff(actor))) throw new ApiError(403, 'FORBIDDEN', 'Bạn không có quyền đặt bàn.');
  const at = toAt(input.date, input.time);
  validateAt(at);
  const guests = validateGuests(input.guests);
  const name = String(input.name ?? '').trim();
  const phone = String(input.phone ?? '').replace(/\s/g, '');
  if (!name) throw new ApiError(400, 'NAME_REQUIRED', 'Vui lòng nhập họ tên người đặt.');
  if (!isVietnamPhone(phone)) throw new ApiError(400, 'PHONE_INVALID', 'Số điện thoại gồm 10 chữ số, bắt đầu bằng 0.');
  if (String(input.note ?? '').length > 200) throw new ApiError(400, 'NOTE_TOO_LONG', 'Ghi chú tối đa 200 ký tự.');
  return withLock(`nep-booking-${input.date}`, () => {
    const free = availableTablesNow({ at, guests, area: input.area });
    let table = free[0];
    if (input.tableId) {
      table = free.find((t) => t.id === input.tableId);
      if (!table) throw new ApiError(409, 'TABLE_TAKEN', `Bàn ${input.tableId} vừa được đặt trong khung giờ này. Vui lòng chọn bàn khác.`);
    }
    if (!table) throw noTableError(at, guests, input.area);
    const list = readAll();
    const booking = {
      id: `bk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      code: nextCode(list),
      ownerId: actor.role === 'CUSTOMER' ? actor.id : null,
      customer: { name, phone },
      purpose: BOOKING_PURPOSES.includes(input.purpose) ? input.purpose : 'Ăn thường',
      setMenu: input.setMenu ?? '',
      at,
      guests,
      tableId: table.id,
      note: String(input.note ?? '').trim(),
      status: 'BOOKED',
      createdAt: now().toISOString(),
      createdBy: { id: actor.id, name: actor.fullName ?? actor.id, role: actor.role },
    };
    writeAll([booking, ...list]);
    holdTableIfSoon(booking);
    return booking;
  });
}

function mustBooking(id, actor) {
  const b = readAll().find((x) => x.id === id);
  if (!b || (!isStaff(actor) && (actor?.role !== 'CUSTOMER' || b.ownerId !== actor.id))) throw new ApiError(404, 'BOOKING_NOT_FOUND', 'Không tìm thấy đặt bàn.');
  return b;
}

function assertSelfServiceTime(b, actor, verb) {
  if (isStaff(actor)) return;
  if (Date.parse(b.at) - now().getTime() < SELF_SERVICE_MINUTES * 60000) {
    throw new ApiError(409, 'TOO_LATE', `Chỉ tự ${verb} trước giờ hẹn ít nhất 2 giờ. Vui lòng gọi 028 0000 2026 để nhân viên hỗ trợ.`);
  }
}

/** Hủy đặt bàn (BOOK-02): khách tự hủy trước ≥2 giờ; sau đó chỉ Nhân viên/Quản lý (TC-BOOK-07, 08). Bàn được nhả. */
export function cancelBooking(id, { reason = '' } = {}, actor) {
  if (isRealApi()) return realBookings.cancelBooking(id, reason);
  return mockRequest(() => {
    const b = mustBooking(id, actor);
    if (b.status !== 'BOOKED') throw new ApiError(409, 'BOOKING_CLOSED', `Đặt bàn ${b.code} không còn ở trạng thái Đã đặt.`);
    assertSelfServiceTime(b, actor, 'hủy');
    const done = { ...b, status: 'CANCELLED', cancelReason: reason.trim() || (isStaff(actor) ? 'Nhân viên hủy' : 'Khách tự hủy'), cancelledAt: now().toISOString(), cancelledBy: actor.fullName ?? actor.id };
    writeAll(readAll().map((x) => (x.id === id ? done : x)));
    releaseTable(b);
    return done;
  });
}

/** Đổi lịch (BOOK-02): kiểm tra lại bàn trống; giờ mới hết bàn thì giữ nguyên lịch cũ (TC-BOOK-09, 10). */
export async function updateBooking(id, input, actor) {
  if (isRealApi()) return realBookings.updateBooking(id, input, toAt(input.date, input.time));
  await mockRequest(() => null);
  const b = mustBooking(id, actor);
  if (b.status !== 'BOOKED') throw new ApiError(409, 'BOOKING_CLOSED', `Đặt bàn ${b.code} không còn ở trạng thái Đã đặt.`);
  assertSelfServiceTime(b, actor, 'đổi lịch');
  const at = toAt(input.date, input.time);
  validateAt(at);
  const guests = validateGuests(input.guests ?? b.guests);
  return withLock(`nep-booking-${input.date}`, () => {
    const free = availableTablesNow({ at, guests, area: input.area, excludeId: id });
    const table = free.find((t) => t.id === b.tableId) ?? free[0];
    if (!table) throw noTableError(at, guests, input.area, id);
    releaseTable(b);
    const updated = { ...b, at, guests, tableId: table.id, note: input.note ?? b.note, updatedAt: now().toISOString(), history: [...(b.history ?? []), { at: b.at, guests: b.guests, tableId: b.tableId }] };
    writeAll(readAll().map((x) => (x.id === id ? updated : x)));
    holdTableIfSoon(updated);
    return updated;
  });
}

/** Khách đến: Nhân viên/Quản lý nhận bàn — đặt bàn Đã nhận bàn, bàn Đang phục vụ (mục 3.4.3, 3.4.4). */
export function checkInBooking(id, actor) {
  if (isRealApi()) {
    if (!isStaff(actor)) return Promise.reject(new ApiError(403, 'FORBIDDEN', 'Chỉ Nhân viên phục vụ hoặc Quản lý được nhận bàn.'));
    return realBookings.checkIn(id);
  }
  return mockRequest(() => {
    if (!isStaff(actor)) throw new ApiError(403, 'FORBIDDEN', 'Chỉ Nhân viên phục vụ hoặc Quản lý được nhận bàn.');
    const b = mustBooking(id, actor);
    if (b.status !== 'BOOKED') throw new ApiError(409, 'BOOKING_CLOSED', `Đặt bàn ${b.code} không còn ở trạng thái Đã đặt.`);
    const table = findTableNow(b.tableId);
    const mine = table?.status === 'RESERVED' && table.reservation?.code === b.code;
    if (!table || !(table.status === 'EMPTY' || mine)) {
      throw new ApiError(409, 'TABLE_BUSY', `Bàn ${b.tableId} đang ${table ? 'có khách hoặc chưa dọn' : 'không tồn tại'}. Vui lòng chuyển khách sang bàn trống khác.`);
    }
    patchTableNow(b.tableId, { status: 'SERVING', guests: b.guests, reservation: null });
    const done = { ...b, status: 'CHECKED_IN', checkedInAt: now().toISOString(), checkedInBy: actor.fullName ?? actor.id };
    writeAll(readAll().map((x) => (x.id === id ? done : x)));
    return done;
  });
}

/** Đến sớm hơn giờ hẹn quá số phút này thì chưa cho tự nhận bàn bằng QR. */
export const CHECKIN_QR_EARLY_MINUTES = 30;

/**
 * Khách đã đặt bàn tự nhận bàn bằng mã QR trên bàn (không cần nhân viên).
 * Thật: POST /bookings/check-in-qr { ma_xac_thuc_qr }. Mô phỏng: cùng luật lỗi
 * (QR_INVALID, NO_BOOKING_FOR_TABLE, TOO_EARLY_TO_CHECK_IN, 401 chưa đăng nhập). Nhận lại lần nữa: alreadyCheckedIn = true.
 */
export function checkInByQr(code, actor) {
  if (isRealApi()) {
    if (!actor) return Promise.reject(new ApiError(401, 'LOGIN_REQUIRED', 'Vui lòng đăng nhập để nhận bàn đã đặt.'));
    return realBookings.checkInByQr(code);
  }
  return mockRequest(() => {
    if (actor?.role !== 'CUSTOMER') throw new ApiError(401, 'LOGIN_REQUIRED', 'Vui lòng đăng nhập để nhận bàn đã đặt.');
    const qr = String(code ?? '').trim().toUpperCase();
    if (!qr) throw new ApiError(400, 'QR_REQUIRED', 'Vui lòng nhập mã QR trên bàn.');
    const table = allTablesNow().find((t) => t.qr.toUpperCase() === qr);
    if (!table) throw new ApiError(404, 'QR_INVALID', 'Mã QR không hợp lệ hoặc đã hết hiệu lực. Vui lòng quét lại mã dán trên bàn.');
    const mine = readAll().filter((b) => b.ownerId === actor.id && b.tableId === table.id);
    const done = mine.find((b) => b.status === 'CHECKED_IN');
    const b = mine.filter((x) => x.status === 'BOOKED').sort((x, y) => Date.parse(x.at) - Date.parse(y.at))[0];
    if (!b) {
      if (done) return { ...done, alreadyCheckedIn: true };
      throw new ApiError(404, 'NO_BOOKING_FOR_TABLE', 'Bàn này chưa có lượt đặt của bạn. Vui lòng kiểm tra lại bàn hoặc hỏi nhân viên.');
    }
    if (Date.parse(b.at) - now().getTime() > CHECKIN_QR_EARLY_MINUTES * 60000) {
      throw new ApiError(400, 'TOO_EARLY_TO_CHECK_IN', 'Bạn đến sớm quá 30 phút so với giờ hẹn. Vui lòng quay lại gần giờ hẹn hoặc hỏi nhân viên.');
    }
    const t = findTableNow(b.tableId);
    if (t && !(t.status === 'EMPTY' || (t.status === 'RESERVED' && t.reservation?.code === b.code))) {
      throw new ApiError(409, 'TABLE_BUSY', `Bàn ${b.tableId} đang có khách hoặc chưa dọn. Vui lòng hỏi nhân viên để được xếp bàn khác.`);
    }
    patchTableNow(b.tableId, { status: 'SERVING', guests: b.guests, reservation: null });
    const checked = { ...b, status: 'CHECKED_IN', checkedInAt: now().toISOString(), checkedInBy: 'QR của khách' };
    writeAll(readAll().map((x) => (x.id === b.id ? checked : x)));
    return { ...checked, alreadyCheckedIn: false };
  });
}

export function getMyBookings(actor) {
  if (isRealApi()) {
    if (actor?.role !== 'CUSTOMER') return Promise.reject(new ApiError(403, 'FORBIDDEN', 'Chỉ khách hàng xem đặt bàn của mình.'));
    return realBookings.listMine();
  }
  return mockRequest(() => {
    if (actor?.role !== 'CUSTOMER') throw new ApiError(403, 'FORBIDDEN', 'Chỉ khách hàng xem đặt bàn của mình.');
    return readAll()
      .filter((b) => b.ownerId === actor.id)
      .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  });
}

/** Danh sách đặt bàn cho Nhân viên/Quản lý; date: yyyy-MM-dd theo GMT+7. */
export function getBookings({ date = '', status = 'all', q = '' } = {}, actor) {
  if (isRealApi()) {
    if (!isStaff(actor)) return Promise.reject(new ApiError(403, 'FORBIDDEN', 'Chỉ Nhân viên phục vụ hoặc Quản lý xem danh sách đặt bàn.'));
    return realBookings.list({ date, status, q });
  }
  return mockRequest(() => {
    if (!isStaff(actor)) throw new ApiError(403, 'FORBIDDEN', 'Chỉ Nhân viên phục vụ hoặc Quản lý xem danh sách đặt bàn.');
    const k = q.trim().toLowerCase();
    return readAll()
      .filter((b) => !date || new Date(Date.parse(b.at) + 7 * 3600000).toISOString().slice(0, 10) === date)
      .filter((b) => status === 'all' || b.status === status)
      .filter((b) => !k || b.code.toLowerCase().includes(k) || b.customer.name.toLowerCase().includes(k) || b.customer.phone.includes(k))
      .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  });
}

/** Nhãn bàn của một lượt đặt: tên bàn của DB nếu có, không thì "Bàn <mã>" (mô phỏng). */
export const bookingTableLabel = (b) => b?.tableName || `Bàn ${b?.tableId ?? ''}`;

/** Ngày yyyy-MM-dd (GMT+7) của thời điểm. */
export const dateKey = (d = now()) => new Date(new Date(d).getTime() + 7 * 3600000).toISOString().slice(0, 10);
/** Ngày mai (giờ Việt Nam) theo đồng hồ của ứng dụng: thật = giờ máy, mô phỏng = mốc 28/10/2026 (F13). */
export const tomorrowKey = () => dateKey(new Date(now().getTime() + 24 * 3600000));

/**
 * Sơ đồ bàn theo khung giờ (ý kiến tester 6). Mỗi bàn: state FREE | BOOKED | TOO_SMALL | MAINTENANCE và lịch đặt trong ngày (giờ VN).
 * Khung giữ bàn = SLOT_MINUTES (120 phút) từ giờ hẹn. Khách chỉ thấy giờ; nhân viên thấy thêm tên, SĐT, số khách, trạng thái.
 * Thật: GET /bookings/table-slots. Đặt bàn KHÔNG bắt buộc gọi món.
 */
export function getTableSlots({ at, guests } = {}, actor) {
  if (isRealApi()) return realBookings.getTableSlots({ at, guests });
  return mockRequest(() => {
    validateAt(at);
    const n = guests ? validateGuests(guests) : null;
    const t = Date.parse(at);
    const day = dateKey(at);
    const busy = busyTableIds(at);
    const staff = isStaff(actor);
    const live = readAll().filter((b) => ['BOOKED', 'CHECKED_IN'].includes(b.status));
    const tables = allTablesNow()
      .slice()
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((tb) => {
        const schedule = live
          .filter((b) => b.tableId === tb.id && dateKey(b.at) === day)
          .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
          .map((b) => ({
            at: b.at,
            endAt: new Date(Date.parse(b.at) + SLOT_MINUTES * 60000).toISOString(),
            overlaps: Math.abs(Date.parse(b.at) - t) < SLOT_MINUTES * 60000,
            ...(staff ? { bookingId: b.id, customer: b.customer?.name ?? null, phone: b.customer?.phone ?? null, guests: b.guests, status: b.status } : {}),
          }));
        const state = tb.status === 'MAINTENANCE' ? 'MAINTENANCE' : busy.has(tb.id) ? 'BOOKED' : n && tb.seats < n ? 'TOO_SMALL' : 'FREE';
        return { id: tb.id, name: tb.name, seats: tb.seats, area: tb.area, floor: tb.floor, note: tb.note ?? '', state, schedule };
      });
    return { at, endAt: new Date(t + SLOT_MINUTES * 60000).toISOString(), day, tables };
  });
}

/** Đặt cọc (chỉ chế độ backend thật): lấy QR cọc / nhân viên xác nhận đã nhận cọc. */
export function getBookingDepositQr(id) {
  if (isRealApi()) return realBookings.getDepositQr(id);
  return Promise.reject(new ApiError(501, 'NOT_ON_BACKEND', 'Đặt cọc chỉ có khi chạy với backend thật.'));
}
export function confirmBookingDeposit(id, actor) {
  if (!isStaff(actor)) return Promise.reject(new ApiError(403, 'FORBIDDEN', 'Chỉ Nhân viên phục vụ hoặc Quản lý được xác nhận cọc.'));
  if (isRealApi()) return realBookings.confirmDeposit(id);
  return Promise.reject(new ApiError(501, 'NOT_ON_BACKEND', 'Đặt cọc chỉ có khi chạy với backend thật.'));
}
