import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createBooking, cancelBooking, updateBooking, checkInBooking, getBookings, getMyBookings, getAvailableTables, availableTablesNow, toAt } from './bookings.js';
import { findTableNow } from './tables.js';
import { setMockNow } from './clock.js';

const ME = { id: 'u-khach01', fullName: 'Nguyễn Linh An', role: 'CUSTOMER' };
const OTHER = { id: 'u-khach02', fullName: 'Trần Bảo Ngọc', role: 'CUSTOMER' };
const SERVER = { id: 'u-phucvu01', fullName: 'Trần Minh Khang', role: 'SERVER' };
const base = { name: 'Nguyễn Linh An', phone: '0900000000', purpose: 'Ăn thường' };
const book = (date, time, guests, actor = ME, extra = {}) => createBooking({ ...base, date, time, guests, ...extra }, actor);

async function errorOf(p) {
  try {
    await p;
  } catch (e) {
    return e;
  }
  throw new Error('Mong đợi có lỗi');
}

beforeEach(() => localStorage.clear());
afterEach(() => setMockNow(null));

describe('BOOK-01 · Đặt bàn trực tuyến', () => {
  it('[BOOK-01] đặt bàn theo set menu: trạng thái Đã đặt, có mã, bàn đủ chỗ; lịch sắp tới thì bàn Đã đặt trước', async () => {
    const b = await book('2026-10-29', '18:00', 6, ME, { purpose: 'Sinh nhật', setMenu: 'SET-SN', note: 'Bánh kem' });
    expect(b).toMatchObject({ code: 'DB028', status: 'BOOKED', guests: 6, purpose: 'Sinh nhật', ownerId: ME.id });
    expect(findTableNow(b.tableId).seats).toBeGreaterThanOrEqual(6);
    const soon = await book('2026-10-28', '20:15', 2);
    expect(findTableNow(soon.tableId)).toMatchObject({ status: 'RESERVED', reservation: { code: soon.code } });
  });

  it('[BOOK-02] hết bàn đủ chỗ trong khung giờ: báo không còn bàn, không tạo đặt bàn', async () => {
    for (let i = 0; i < 4; i += 1) await book('2026-10-29', '19:00', 6);
    const e = await errorOf(book('2026-10-29', '19:00', 6));
    expect([e.status, e.code]).toEqual([409, 'NO_TABLE']);
    expect(e.message).toContain('Không còn bàn 6 khách lúc 29/10/2026 19:00');
    expect((await getMyBookings(ME)).filter((b) => b.at === toAt('2026-10-29', '19:00') && b.guests === 6)).toHaveLength(4);
  });

  it('[BOOK-03] thời gian trong quá khứ hoặc ngoài giờ mở cửa bị từ chối', async () => {
    expect((await errorOf(book('2026-10-27', '18:00', 2))).code).toBe('TIME_PAST');
    expect((await errorOf(book('2026-10-28', '18:00', 2))).code).toBe('TIME_PAST');
    expect((await errorOf(book('2026-10-29', '23:00', 2))).code).toBe('OUTSIDE_HOURS');
    expect((await errorOf(book('2026-10-29', '15:00', 2))).code).toBe('OUTSIDE_HOURS');
  });

  it('[BOOK-04] sức chứa tối đa N = 6: 6 khách được, 7 khách bị từ chối kèm gợi ý ghép bàn', async () => {
    expect((await book('2026-10-30', '12:00', 6)).status).toBe('BOOKED');
    const e = await errorOf(book('2026-10-30', '12:00', 7));
    expect(e.code).toBe('OVER_CAPACITY');
    expect(e.message).toMatch(/tối đa 6 khách.*ghép bàn/);
  });

  it('[BOOK-05] hai khách cùng đặt khi còn đúng một bàn phù hợp: chỉ một thành công, bên kia báo hết bàn', async () => {
    for (let i = 0; i < 3; i += 1) await book('2026-10-29', '19:00', 6);
    const r = await Promise.allSettled([book('2026-10-29', '19:00', 6, ME), book('2026-10-29', '19:00', 6, OTHER, { name: 'Trần Bảo Ngọc', phone: '0911111111' })]);
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    expect(r.find((x) => x.status === 'rejected').reason.code).toBe('NO_TABLE');
  });

  it('[BOOK-06] chưa đăng nhập không đặt bàn online được', async () => {
    const e = await errorOf(book('2026-10-29', '19:00', 2, null));
    expect([e.status, e.code]).toEqual([401, 'LOGIN_REQUIRED']);
  });
});

describe('Nhân viên đặt bàn hộ khách', () => {
  it('[BOOK-01] [BOOK-05] nhân viên đặt hộ: không gắn tài khoản khách; chọn bàn đã có người đặt cùng khung giờ bị từ chối', async () => {
    const b = await book('2026-10-29', '20:00', 4, SERVER, { name: 'Khách gọi điện', phone: '0933333333', tableId: 'A04' });
    expect(b).toMatchObject({ ownerId: null, tableId: 'A04', customer: { name: 'Khách gọi điện' }, createdBy: { role: 'SERVER' } });
    const e = await errorOf(book('2026-10-29', '20:30', 2, SERVER, { name: 'Khách B', phone: '0944444444', tableId: 'A04' }));
    expect([e.status, e.code]).toEqual([409, 'TABLE_TAKEN']);
    expect((await errorOf(book('2026-10-29', '20:00', 7, SERVER, { name: 'Đoàn', phone: '0955555555' }))).code).toBe('OVER_CAPACITY');
  });
});

describe('BOOK-02 · Hủy, đổi lịch', () => {
  it('[BOOK-07] hủy trước hạn (còn hơn 2 giờ): Đã hủy, bàn được nhả', async () => {
    const at = toAt('2026-10-29', '19:00');
    expect(availableTablesNow({ at, guests: 4 }).map((t) => t.id)).not.toContain('B02');
    const b = await cancelBooking('bk-db027', {}, ME);
    expect(b.status).toBe('CANCELLED');
    expect(availableTablesNow({ at, guests: 4 }).map((t) => t.id)).toContain('B02');
  });

  it('[BOOK-08] dưới 2 giờ: khách tự hủy bị từ chối, nhân viên hủy được', async () => {
    const e = await errorOf(cancelBooking('bk-db026', {}, ME));
    expect(e.code).toBe('TOO_LATE');
    expect(e.message).toContain('trước giờ hẹn ít nhất 2 giờ');
    expect((await cancelBooking('bk-db026', { reason: 'Khách gọi hủy' }, SERVER)).status).toBe('CANCELLED');
  });

  it('[BOOK-09] đổi lịch sang giờ còn bàn: cập nhật, bàn giờ cũ được nhả', async () => {
    const b = await updateBooking('bk-db027', { date: '2026-10-29', time: '12:00', guests: 4 }, ME);
    expect(b.at).toBe(toAt('2026-10-29', '12:00'));
    expect(availableTablesNow({ at: toAt('2026-10-29', '19:00'), guests: 4 }).map((t) => t.id)).toContain('B02');
  });

  it('[BOOK-10] đổi sang giờ đã kín: giữ nguyên lịch cũ, báo không còn bàn', async () => {
    // Làm kín khung 12:00 cho nhóm 4 khách: đặt đến khi hết bàn (11 bàn từ 4 chỗ).
    let full = false;
    while (!full) full = await book('2026-10-29', '12:00', 4).then(() => false, (e) => e.code === 'NO_TABLE');
    const e = await errorOf(updateBooking('bk-db027', { date: '2026-10-29', time: '12:00', guests: 4 }, ME));
    expect(e.code).toBe('NO_TABLE');
    expect((await getMyBookings(ME)).find((b) => b.id === 'bk-db027').at).toBe(toAt('2026-10-29', '19:00'));
  });

  it('khách khác không xem, không hủy được đặt bàn của người khác (404)', async () => {
    expect((await getMyBookings(OTHER)).length).toBe(0);
    expect((await errorOf(cancelBooking('bk-db027', {}, OTHER))).status).toBe(404);
  });
});

describe('BOOK-03 · Bàn trống, quá hạn, nhận bàn', () => {
  it('[BOOK-11] bàn trống theo ngày giờ: loại bàn đã đặt trùng khung giờ, đủ chỗ', async () => {
    const list = await getAvailableTables({ at: toAt('2026-10-29', '19:00'), guests: 4 });
    const ids = list.map((t) => t.id);
    expect(ids).not.toContain('B02');
    expect(ids).not.toContain('B01');
    expect(list.every((t) => t.seats >= 4)).toBe(true);
    expect(ids).toContain('A01');
  });

  it('[BOOK-12] quá 15 phút sau giờ hẹn không đến: Quá hạn, bàn được nhả (BR-18)', async () => {
    const today = await getBookings({ date: '2026-10-28' }, SERVER);
    expect(today.find((b) => b.code === 'DB024').status).toBe('EXPIRED');
    expect(today.find((b) => b.code === 'DB025').status).toBe('BOOKED');
    expect(findTableNow('A06').status).toBe('RESERVED');
    setMockNow('2026-10-28T20:01:00+07:00');
    const later = await getBookings({ date: '2026-10-28' }, SERVER);
    expect(later.find((b) => b.code === 'DB025').status).toBe('EXPIRED');
    expect(findTableNow('A06')).toMatchObject({ status: 'EMPTY', reservation: null });
  });

  it('khách đến: nhân viên nhận bàn — Đã nhận bàn, bàn Đang phục vụ; khách không tự nhận bàn', async () => {
    expect((await errorOf(checkInBooking('bk-db025', ME))).status).toBe(403);
    const b = await checkInBooking('bk-db025', SERVER);
    expect(b.status).toBe('CHECKED_IN');
    expect(findTableNow('A06')).toMatchObject({ status: 'SERVING', guests: 4 });
  });
});
