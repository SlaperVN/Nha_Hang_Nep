// Đợt nối API backend v4 còn thiếu ở web: đặt bàn, CRUD bàn + QR, hóa đơn, nhân viên, voucher, phí/VAT, hồ sơ,
// combo / danh mục / ảnh món, trang chủ 3 vai trò, set menu công khai.
// fetch GIẢ, dữ liệu theo ĐÚNG tên cột của backend (booking.service.js, table.admin.service.js, invoice.service.js, ...) — không gọi backend thật.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setApiMode } from '../apiMode.js';
import { resetRealSessionForTest, setTokens } from './session.js';
import { toBooking, parseBookingNote, bookingNote, toInvoice, toVoucher, BOOKING_STATUS_FROM_BACKEND } from './adapters.js';
import { BOOKING_STATUS } from '../../utils/status.js';
import * as bookings from '../bookings.js';
import * as tableOps from '../tableOps.js';
import * as payments from '../payments.js';
import * as staff from '../staff.js';
import * as admin from '../admin.js';
import * as auth from '../auth.js';
import * as dashboard from '../dashboard.js';
import * as menu from '../menu.js';
import { resetPublicSettingsForTest } from './settings.js';
import { revenueByHour } from './home.js';

const ok = (data, status = 200) => ({ status, ok: status < 400, json: async () => ({ success: true, data }) });
const fail = (status, code, message, details) => ({ status, ok: false, json: async () => ({ success: false, error: { code, message, ...(details ? { details } : {}) } }) });
const MANAGER = { id: '1', role: 'MANAGER', fullName: 'Quản lý' };
const SERVER = { id: '2', role: 'SERVER', fullName: 'Phục vụ' };
const CUSTOMER = { id: '21', role: 'CUSTOMER', fullName: 'Khách' };

let fetchMock;
let calls;
let routes;
const route = (method, path, handler) => routes.push({ method, path, handler });
beforeEach(() => {
  resetRealSessionForTest();
  resetPublicSettingsForTest();
  setApiMode('real');
  setTokens({ accessToken: 'acc', refreshToken: 'r' });
  calls = [];
  routes = [];
  fetchMock = vi.fn(async (url, init = {}) => {
    const u = new URL(String(url), 'http://x');
    const path = u.pathname.replace('/api/v1', '');
    const isForm = typeof FormData !== 'undefined' && init.body instanceof FormData;
    const body = init.body == null ? undefined : isForm ? init.body : JSON.parse(init.body);
    calls.push({ method: init.method, path, query: Object.fromEntries(u.searchParams), body, headers: init.headers ?? {} });
    const r = routes.find((x) => x.method === init.method && (x.path instanceof RegExp ? x.path.test(path) : x.path === path));
    return r ? r.handler({ body, path, query: Object.fromEntries(u.searchParams) }) : fail(404, 'ROUTE_NOT_FOUND', `Không có route ${init.method} ${path}`);
  });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  resetPublicSettingsForTest();
});

// dat_ban + ban_an + khu_vuc (SELECT_BOOKING)
const ROW = {
  ma_dat_ban: 7, ma_tai_khoan: 21, ten_khach: 'Nguyễn Khách', so_dien_thoai: '0900000001', ma_ban: 5, so_nguoi: 4,
  thoi_gian_hen: '2026-11-22T12:00:00Z', thoi_gian_ket_thuc: '2026-11-22T14:00:00Z', ghi_chu: 'Mục đích: Sinh nhật | Khu vực: Tầng 1 | Có trẻ nhỏ',
  trang_thai_dat_ban: 'DA_DAT', ly_do_huy: null, nguoi_tao: 21, ngay_tao: '2026-11-21T03:00:00Z', ngay_cap_nhat: '2026-11-21T03:00:00Z',
  ten_ban: 'Bàn 05', suc_chua: 4, ten_khu_vuc: 'Tầng 1',
};

describe('Đặt bàn (/bookings)', () => {
  it('adapter: trạng thái DA_DAT/DA_NHAN_BAN/QUA_HAN/DA_HUY -> mã nội bộ; ghi_chu tách mục đích / khu vực / ghi chú', () => {
    expect(BOOKING_STATUS_FROM_BACKEND).toEqual({ DA_DAT: 'BOOKED', DA_NHAN_BAN: 'CHECKED_IN', QUA_HAN: 'EXPIRED', DA_HUY: 'CANCELLED' });
    for (const code of Object.values(BOOKING_STATUS_FROM_BACKEND)) expect(BOOKING_STATUS[code]).toBeTruthy();
    expect(toBooking(ROW)).toMatchObject({
      id: '7', code: 'DB007', ownerId: '21', customer: { name: 'Nguyễn Khách', phone: '0900000001' }, guests: 4, tableId: '5', tableName: 'Bàn 05',
      area: 'Tầng 1', status: 'BOOKED', purpose: 'Sinh nhật', preferredArea: 'Tầng 1', note: 'Có trẻ nhỏ', at: '2026-11-22T12:00:00.000Z',
    });
    expect(toBooking({ ...ROW, trang_thai_dat_ban: 'QUA_HAN', ghi_chu: null })).toMatchObject({ status: 'EXPIRED', purpose: 'Ăn thường', note: '' });
    const note = bookingNote({ purpose: 'Họp | công việc', setMenu: 'Mâm A', area: '', note: 'Gần cửa sổ' });
    expect(note).toBe('Mục đích: Họp / công việc | Set menu: Mâm A | Gần cửa sổ');
    expect(parseBookingNote(note)).toEqual({ purpose: 'Họp / công việc', setMenu: 'Mâm A', area: '', note: 'Gần cửa sổ' });
  });

  it('bàn trống: GET /bookings/availability?thoi_gian_hen&so_nguoi; lọc khu vực ở web', async () => {
    route('GET', '/bookings/availability', () => ok({ thoi_gian_hen: 'x', thoi_gian_ket_thuc: 'y', ban_trong: [
      { ma_ban: 5, ten_ban: 'Bàn 05', suc_chua: 4, vi_tri: 'Cạnh cửa sổ', ten_khu_vuc: 'Tầng 1' },
      { ma_ban: 9, ten_ban: 'Bàn 09', suc_chua: 6, vi_tri: null, ten_khu_vuc: 'Ngoài trời' },
    ] }));
    const all = await bookings.getAvailableTables({ at: '2026-11-22T19:00:00+07:00', guests: '4' });
    expect(calls[0].query).toEqual({ thoi_gian_hen: '2026-11-22T19:00:00+07:00', so_nguoi: '4' });
    expect(all.map((t) => [t.id, t.name, t.area, t.seats, t.note])).toEqual([['5', 'Bàn 05', 'Tầng 1', 4, 'Cạnh cửa sổ'], ['9', 'Bàn 09', 'Ngoài trời', 6, '']]);
    expect((await bookings.getAvailableTables({ at: '2026-11-22T19:00:00+07:00', guests: 4, area: 'Ngoài trời' })).map((t) => t.id)).toEqual(['9']);
  });

  it('tạo: POST /bookings đúng thân; khu vực mà không chọn bàn -> lấy bàn trống đầu tiên của khu', async () => {
    route('GET', '/bookings/availability', () => ok({ ban_trong: [{ ma_ban: 5, ten_ban: 'Bàn 05', suc_chua: 4, ten_khu_vuc: 'Tầng 1' }, { ma_ban: 9, ten_ban: 'Bàn 09', suc_chua: 6, ten_khu_vuc: 'Ngoài trời' }] }));
    route('POST', '/bookings', ({ body }) => ok({ ...ROW, ma_ban: body.ma_ban ?? 5, so_nguoi: body.so_nguoi, ghi_chu: body.ghi_chu }, 201));
    const b = await bookings.createBooking({ date: '2026-11-22', time: '19:00', guests: '4', purpose: 'Sinh nhật', setMenu: '', area: 'Ngoài trời', name: ' Nguyễn Khách ', phone: '0900 000 001', note: 'Có trẻ nhỏ' }, CUSTOMER);
    expect(calls.at(-1)).toMatchObject({ method: 'POST', path: '/bookings', body: { ten_khach: 'Nguyễn Khách', so_dien_thoai: '0900000001', so_nguoi: 4, thoi_gian_hen: '2026-11-22T19:00:00+07:00', ma_ban: 9, ghi_chu: 'Mục đích: Sinh nhật | Khu vực: Ngoài trời | Có trẻ nhỏ' } });
    expect(b).toMatchObject({ tableId: '9', status: 'BOOKED', purpose: 'Sinh nhật', note: 'Có trẻ nhỏ' });
    await bookings.createBooking({ date: '2026-11-22', time: '19:00', guests: 2, name: 'An', phone: '0900000002', tableId: '5' }, SERVER);
    expect(calls.at(-1).body).toEqual({ ten_khach: 'An', so_dien_thoai: '0900000002', so_nguoi: 2, thoi_gian_hen: '2026-11-22T19:00:00+07:00', ma_ban: 5 });
    await expect(bookings.createBooking({ date: '2026-11-22', time: '19:00', guests: 2, name: 'An', phone: '0900000002' }, null)).rejects.toMatchObject({ code: 'LOGIN_REQUIRED' });
  });

  it('dịch mã lỗi sang câu tiếng Việt (giữ thêm câu của server khi có số liệu)', async () => {
    const cases = {
      OUTSIDE_OPENING_HOURS: ['Nhà hàng mở cửa từ 10:00 đến 22:00', /ngoài giờ mở cửa.*10:00 đến 22:00/],
      BOOKING_IN_PAST: ['Giờ hẹn phải ở tương lai', /đã qua/],
      NO_TABLE_AVAILABLE: ['Không còn bàn trống phù hợp trong khung giờ này', /Không còn bàn trống phù hợp/],
      CAPACITY_EXCEEDED: ['Bàn chỉ chứa tối đa 4 người', /không đủ chỗ.*tối đa 4 người/],
      TOO_LATE_TO_CHANGE: ['Chỉ được sửa/hủy trước giờ hẹn ít nhất 2 giờ. Vui lòng liên hệ nhà hàng.', /quá hạn tự đổi.*ít nhất 2 giờ/],
      BOOKING_OVERDUE: ['Lượt đặt đã quá hạn', /quá hạn.*không nhận bàn được/],
    };
    for (const [code, [server, re]] of Object.entries(cases)) {
      routes = [];
      route('POST', '/bookings', () => fail(code === 'NO_TABLE_AVAILABLE' ? 409 : 400, code, server));
      route('POST', /\/bookings\/\d+\/check-in/, () => fail(400, code, server));
      const p = code === 'BOOKING_OVERDUE' ? bookings.checkInBooking('7', SERVER) : bookings.createBooking({ date: '2026-11-22', time: '19:00', guests: 2, name: 'An', phone: '0900000002', tableId: '5' }, SERVER);
      const e = await p.then(() => null, (x) => x);
      expect(e.code).toBe(code);
      expect(e.message).toMatch(re);
    }
    routes = [];
    route('POST', '/bookings', () => fail(400, 'VALIDATION_ERROR', 'Dữ liệu không hợp lệ', [{ path: 'so_dien_thoai', message: 'Số điện thoại không hợp lệ' }]));
    const e = await bookings.createBooking({ date: '2026-11-22', time: '19:00', guests: 2, name: 'An', phone: '0900000002', tableId: '5' }, SERVER).catch((x) => x);
    expect(e.details.fields).toMatchObject({ phone: 'Số điện thoại không hợp lệ' });
  });

  it('hủy, đổi lịch, nhận bàn, của tôi, danh sách theo ngày/trạng thái; quyền theo vai trò', async () => {
    route('POST', '/bookings/7/cancel', ({ body }) => ok({ ...ROW, trang_thai_dat_ban: 'DA_HUY', ly_do_huy: body.ly_do ?? null }));
    route('PATCH', '/bookings/7', ({ body }) => ok({ ...ROW, thoi_gian_hen: body.thoi_gian_hen, so_nguoi: body.so_nguoi }));
    route('POST', '/bookings/7/check-in', () => ok({ ...ROW, trang_thai_dat_ban: 'DA_NHAN_BAN' }));
    route('GET', '/bookings/mine', () => ok([ROW, { ...ROW, ma_dat_ban: 8, thoi_gian_hen: '2026-11-25T12:00:00Z' }]));
    route('GET', '/bookings', () => ok([{ ...ROW, ma_dat_ban: 9, thoi_gian_hen: '2026-11-22T13:00:00Z' }, ROW]));
    expect(await bookings.cancelBooking('7', { reason: ' Đổi kế hoạch ' }, CUSTOMER)).toMatchObject({ status: 'CANCELLED', cancelReason: 'Đổi kế hoạch' });
    expect(calls.at(-1).body).toEqual({ ly_do: 'Đổi kế hoạch' });
    await bookings.updateBooking('7', { date: '2026-11-23', time: '18:30', guests: '3' }, CUSTOMER);
    expect(calls.at(-1)).toMatchObject({ method: 'PATCH', path: '/bookings/7', body: { thoi_gian_hen: '2026-11-23T18:30:00+07:00', so_nguoi: 3 } });
    expect(await bookings.checkInBooking('7', SERVER)).toMatchObject({ status: 'CHECKED_IN' });
    await expect(bookings.checkInBooking('7', CUSTOMER)).rejects.toMatchObject({ status: 403 });
    expect((await bookings.getMyBookings(CUSTOMER)).map((b) => b.id)).toEqual(['8', '7']);
    await expect(bookings.getMyBookings(SERVER)).rejects.toMatchObject({ status: 403 });
    expect((await bookings.getBookings({ date: '2026-11-22', status: 'BOOKED', q: ' an ' }, SERVER)).map((b) => b.id)).toEqual(['7', '9']);
    expect(calls.at(-1).query).toEqual({ date: '2026-11-22', trang_thai: 'DA_DAT', q: 'an' });
    await bookings.getBookings({ status: 'all' }, MANAGER);
    expect(calls.at(-1).query).toEqual({});
    await expect(bookings.getBookings({}, CUSTOMER)).rejects.toMatchObject({ status: 403 });
  });

  it('khu vực: GET /areas (nhân viên); lỗi 403 của server hiện nguyên thông điệp', async () => {
    const { listAreas } = await import('./bookings.js');
    route('GET', '/areas', () => ok([{ ma_khu_vuc: 1, ten_khu_vuc: 'Tầng 1', tang: 1, trang_thai: 'HOAT_DONG' }, { ma_khu_vuc: 3, ten_khu_vuc: 'Ngoài trời', tang: null, trang_thai: 'HOAT_DONG' }, { ma_khu_vuc: 4, ten_khu_vuc: 'Cũ', tang: 3, trang_thai: 'NGUNG_HOAT_DONG' }]));
    expect(await listAreas()).toEqual([{ id: 'Tầng 1', floor: 'Tầng 1', areaId: 1 }, { id: 'Ngoài trời', floor: 'Ngoài trời', areaId: 3 }]);
    routes = [];
    route('GET', '/bookings/mine', () => fail(403, 'ROLE_NOT_ALLOWED', 'Bạn không có quyền thực hiện thao tác này'));
    await expect(bookings.getMyBookings(CUSTOMER)).rejects.toMatchObject({ status: 403, message: 'Bạn không có quyền thực hiện thao tác này' });
  });
});

// v_so_do_ban / listTables (table.admin.service.js)
const MAP = [{ ma_ban: 5, ten_ban: 'Bàn 05', suc_chua: 4, trang_thai_ban: 'CON_TRONG', vi_tri: null, ma_khu_vuc: 1, ten_khu_vuc: 'Tầng 1', tang: 1, ma_don_dang_mo: null }];
const ADMIN_ROW = (extra = {}) => ({ ma_ban: 12, ten_ban: 'Bàn A07', suc_chua: 6, trang_thai_ban: 'CON_TRONG', vi_tri: 'Cạnh quầy', ma_khu_vuc: 1, ten_khu_vuc: 'Tầng 1', tang: 1, ma_xac_thuc_qr: 'qr-moi', ...extra });

describe('Quản lý bàn (POST/PATCH/DELETE /tables, POST /tables/:id/qr)', () => {
  it('sơ đồ có mã QR (GET /tables) và số bàn ngắn', async () => {
    route('GET', '/tables/map', () => ok(MAP));
    route('GET', '/orders', () => ok([]));
    route('GET', '/tables', () => ok([{ ma_ban: 5, ten_ban: 'Bàn 05', ma_xac_thuc_qr: 'abc123' }]));
    const [t] = await tableOps.getTableBoard();
    expect(t).toMatchObject({ id: '5', code: '05', qr: 'abc123', area: 'Tầng 1', floor: 'Tầng 1' });
  });

  it('thêm / sửa: thân { ten_ban, suc_chua, vi_tri?, ma_khu_vuc }; lỗi zod về đúng ô; chỉ Quản lý', async () => {
    route('POST', '/tables', () => ok(ADMIN_ROW(), 201));
    route('PATCH', '/tables/12', ({ body }) => ok(ADMIN_ROW({ suc_chua: body.suc_chua })));
    const created = await tableOps.createTable({ id: 'a07', area: 'Tầng 1', areaId: 1, seats: '6', note: 'Cạnh quầy' }, MANAGER);
    expect(calls.at(-1).body).toEqual({ ten_ban: 'Bàn A07', suc_chua: 6, vi_tri: 'Cạnh quầy', ma_khu_vuc: 1 });
    expect(created).toMatchObject({ id: '12', code: 'A07', qr: 'qr-moi', seats: 6 });
    await tableOps.updateTable('12', { id: 'A07', area: 'Tầng 1', areaId: 1, seats: '8', note: '' }, MANAGER);
    expect(calls.at(-1)).toMatchObject({ method: 'PATCH', path: '/tables/12', body: { ten_ban: 'Bàn A07', suc_chua: 8, ma_khu_vuc: 1 } });
    await expect(tableOps.createTable({ id: 'A08', seats: 4 }, SERVER)).rejects.toMatchObject({ status: 403 });
    routes = [];
    route('POST', '/tables', () => fail(400, 'VALIDATION_ERROR', 'Dữ liệu không hợp lệ', [{ path: 'suc_chua', message: 'Sức chứa phải lớn hơn 0' }]));
    const e = await tableOps.createTable({ id: 'A09', areaId: 1, seats: 0 }, MANAGER).catch((x) => x);
    expect(e.details.fields).toMatchObject({ seats: 'Sức chứa phải lớn hơn 0' });
  });

  it('kiểm tra trùng số bàn và khu vực theo dữ liệu thật', () => {
    const areas = [{ id: 'Tầng 1', areaId: 1 }];
    const tables = [{ id: '5', code: '05' }];
    expect(tableOps.validateTableInput({ id: '05', area: 'Tầng 1', seats: '4' }, { tables, areas })).toMatchObject({ id: expect.stringContaining('đã tồn tại') });
    expect(tableOps.validateTableInput({ id: '06', area: 'Khu A', seats: '4' }, { tables, areas })).toMatchObject({ area: 'Vui lòng chọn khu vực.' });
    expect(tableOps.validateTableInput({ id: '06', area: 'Tầng 1', seats: '4' }, { tables, areas })).toEqual({});
  });

  it('xóa: chặn theo sơ đồ (đơn mở / đang giữ); backend 409 TABLE_HAS_HISTORY hiện nguyên thông điệp; đổi QR', async () => {
    route('GET', '/tables/map', () => ok([...MAP, { ...MAP[0], ma_ban: 6, ten_ban: 'Bàn 06', trang_thai_ban: 'DANG_PHUC_VU', ma_don_dang_mo: 40, tien_don_hien_tai: '120000' }]));
    route('GET', '/orders', () => ok([]));
    route('GET', '/tables', () => ok([]));
    route('DELETE', '/tables/5', () => fail(409, 'TABLE_HAS_HISTORY', 'Bàn đã có lịch sử đơn/đặt bàn, không thể xóa. Hãy chuyển sang trạng thái Bảo trì.'));
    route('POST', '/tables/5/qr', () => ok(ADMIN_ROW({ ma_ban: 5, ten_ban: 'Bàn 05', ma_xac_thuc_qr: 'qr-thay-moi' }), 201));
    expect((await tableOps.checkDeleteTable('6')).block).toMatchObject({ code: 'TABLE_HAS_ORDER' });
    expect((await tableOps.checkDeleteTable('5')).block).toBeNull();
    await expect(tableOps.deleteTable('5', MANAGER)).rejects.toMatchObject({ status: 409, code: 'TABLE_HAS_HISTORY', message: expect.stringContaining('Bảo trì') });
    expect(await tableOps.regenerateTableQr('5', MANAGER)).toMatchObject({ id: '5', qr: 'qr-thay-moi' });
    await expect(tableOps.regenerateTableQr('5', SERVER)).rejects.toMatchObject({ status: 403 });
  });
});

// invoice.service.js BASE + chi tiết
const INV = {
  ma_hoa_don: 7, so_hoa_don: 'HD20261121-0001', ma_don_hang: 12, ma_don: 'DH-12', loai_don: 'TAI_BAN', tong_tien_hoa_don: '179626.00', ngay_phat_hanh: '2026-11-21T12:30:00Z',
  trang_thai_hoa_don: 'DA_PHAT_HANH', da_in: false, so_lan_in: 0, ten_khach_hang: null, ten_ban: 'Bàn 05', phuong_thuc_thanh_toan: 'THE', ma_thanh_toan: 9,
  tien_tam_tinh: '176000.00', tien_giam_gia: '17600.00', tien_phi_dich_vu: '7920.00', tien_vat: '13306.00',
};

describe('Hóa đơn (GET /invoices, GET /invoices/:id)', () => {
  it('adapter + xem lại theo số hóa đơn (tra q rồi đọc chi tiết)', async () => {
    route('GET', '/invoices', ({ query }) => ok({ data: query.q === 'HD20261121-0001' ? [INV] : [], pagination: { total: 1 } }));
    route('GET', '/invoices/7', () => ok({ ...INV, items: [{ ten_mon_an: 'Bún chả', so_luong: 2, don_gia: '88000.00', thanh_tien: '176000.00', ghi_chu: null }], thanh_toan: { phuong_thuc_thanh_toan: 'THE', so_tien: '179626.00', tien_khach_dua: null, tien_thua: null, thoi_gian_thanh_toan: '2026-11-21T12:29:00Z', ma_giao_dich: 'GD9' }, khuyen_mai: { ma_code_giam_gia: 'NEP10', so_tien_giam_thuc_te: '17600.00' }, nha_hang: { ten_nha_hang: 'Nếp', ten_chi_nhanh: 'Vườn Gạo', dia_chi: '28 Vườn Gạo', hotline: '028', ma_so_thue: '0101' } }));
    const inv = await payments.getInvoice('HD20261121-0001', SERVER);
    expect(inv).toMatchObject({ no: 'HD20261121-0001', orderCode: 'DH-12', place: 'Bàn 05', method: 'CARD', subtotal: 176000, discount: 17600, serviceFee: 7920, vat: 13306, total: 179626, voucher: { code: 'NEP10', amount: 17600 }, transactionCode: 'GD9', items: [{ name: 'Bún chả', qty: 2, price: 88000 }] });
    // Đợt F1: hóa đơn đọc thêm GET /settings/public để có tỷ lệ phí/VAT.
    expect(calls.map((c) => `${c.method} ${c.path}`).filter((k) => k !== 'GET /settings/public')).toEqual(['GET /invoices', 'GET /invoices/7']);
    expect(calls.some((c) => c.path === '/settings/public')).toBe(true);
    await expect(payments.getInvoice('HD-KHONG-CO', SERVER)).rejects.toMatchObject({ status: 404 });
    expect(toInvoice({ ...INV, loai_don: 'MANG_DI', ten_khach_hang: 'Chị Lan', ten_ban: null })).toMatchObject({ orderType: 'TAKEAWAY', place: 'Mang đi · Chị Lan' });
  });

  it('bảng thanh toán có hóa đơn trong ngày (from = to = hôm nay, giờ VN)', async () => {
    route('GET', '/orders', () => ok([]));
    route('GET', '/invoices', () => ok({ data: [INV] }));
    const board = await payments.getPaymentBoard(SERVER);
    expect(board.invoices).toHaveLength(1);
    const q = calls.find((c) => c.path === '/invoices').query;
    expect(q.from).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(q.to).toBe(q.from);
  });
});

describe('Nhân viên, voucher, phí/VAT, hồ sơ', () => {
  const EMP = { ma_tai_khoan: 2, ten_dang_nhap: 'phucvu01', ho_ten: 'Phục vụ Một', email: 'pv@nep.vn', so_dien_thoai: '0900000002', ten_vai_tro: 'PHUC_VU', trang_thai_tai_khoan: 'HOAT_DONG' };
  it('sửa nhân viên PATCH /auth/employees/:id; khóa / mở khóa; chỉ Quản lý', async () => {
    route('PATCH', '/auth/employees/2', ({ body }) => ok({ ...EMP, ho_ten: body.ho_ten, ten_vai_tro: body.ma_vai_tro }));
    route('POST', '/auth/employees/2/lock', () => ok({ ...EMP, trang_thai_tai_khoan: 'BI_KHOA' }));
    route('POST', '/auth/employees/2/unlock', () => ok(EMP));
    const s = await staff.updateStaff('2', { fullName: ' Phục vụ Hai ', email: '', phone: '0900 000 002', role: 'KITCHEN' }, MANAGER);
    expect(calls.at(-1).body).toEqual({ ho_ten: 'Phục vụ Hai', so_dien_thoai: '0900000002', ma_vai_tro: 'DAU_BEP' });
    expect(s).toMatchObject({ fullName: 'Phục vụ Hai', role: 'KITCHEN' });
    expect(await staff.setStaffLocked('2', true, MANAGER)).toMatchObject({ status: 'LOCKED' });
    expect(await staff.setStaffLocked('2', false, MANAGER)).toMatchObject({ status: 'ACTIVE' });
    expect(calls.slice(-2).map((c) => c.path)).toEqual(['/auth/employees/2/lock', '/auth/employees/2/unlock']);
    await expect(staff.updateStaff('2', {}, SERVER)).rejects.toMatchObject({ status: 403 });
  });

  it('sửa voucher PATCH /promotions/:id (tra theo mã); loại SO_TIEN -> FIXED', async () => {
    const P = { ma_giam_gia: 3, ma_code_giam_gia: 'GIAM20', loai_giam_gia: 'SO_TIEN', gia_tri_giam: '20000', gia_tri_don_toi_thieu: '0', trang_thai_giam_gia: 'HOAT_DONG' };
    expect(toVoucher(P).type).toBe('FIXED');
    route('GET', '/promotions', () => ok([P]));
    route('PATCH', '/promotions/3', ({ body }) => ok({ ...P, gia_tri_giam: String(body.gia_tri), so_luot_toi_da: body.so_luot_toi_da }));
    const v = await admin.updateVoucher('GIAM20', { name: 'Giảm 30k', type: 'FIXED', value: '30000', minOrder: '100000', maxDiscount: '', usageLimit: '50', startAt: '2026-11-21', endAt: '2026-12-31' }, MANAGER);
    expect(calls.at(-1).body).toEqual({ loai: 'SO_TIEN', gia_tri: 30000, don_toi_thieu: 100000, giam_toi_da: null, bat_dau: '2026-11-20T17:00:00.000Z', ket_thuc: '2026-12-30T17:00:00.000Z', so_luot_toi_da: 50, mo_ta: 'Giảm 30k' });
    expect(v).toMatchObject({ code: 'GIAM20', value: 30000, usageLimit: 50 });
    await expect(admin.updateVoucher('KHONGCO', {}, MANAGER)).rejects.toMatchObject({ code: 'VOUCHER_NOT_FOUND' });
  });

  it('phí dịch vụ / VAT: GET /settings, PATCH /settings/PHI_DICH_VU_PHAN_TRAM và VAT_PHAN_TRAM', async () => {
    const settings = { PHI_DICH_VU_PHAN_TRAM: '5', VAT_PHAN_TRAM: '8' };
    route('GET', '/settings', () => ok(Object.entries(settings).map(([k, v]) => ({ khoa_cau_hinh: k, gia_tri: v }))));
    route('PATCH', /^\/settings\/[A-Z_]+$/, ({ path, body }) => {
      settings[path.split('/').pop()] = body.gia_tri;
      return ok({ khoa_cau_hinh: path.split('/').pop(), gia_tri: body.gia_tri });
    });
    expect(await admin.getBillingConfig()).toMatchObject({ serviceRate: 0.05, vatRate: 0.08 });
    expect(await admin.updateBillingConfig({ servicePercent: '6', vatPercent: '10' }, MANAGER)).toMatchObject({ serviceRate: 0.06, vatRate: 0.1 });
    expect(calls.filter((c) => c.method === 'PATCH').map((c) => [c.path, c.body.gia_tri])).toEqual([['/settings/PHI_DICH_VU_PHAN_TRAM', '6'], ['/settings/VAT_PHAN_TRAM', '10']]);
    await expect(admin.updateBillingConfig({ servicePercent: '50', vatPercent: '8' }, MANAGER)).rejects.toMatchObject({ details: { fields: { service: expect.any(String) } } });
  });

  it('hồ sơ: PATCH /auth/me rồi đọc lại GET /auth/me', async () => {
    route('PATCH', '/auth/me', () => ok({ ok: true }));
    route('GET', '/auth/me', () => ok({ ma_tai_khoan: 21, ten_dang_nhap: 'khach01', ho_ten: 'Khách Mới', email: 'k@nep.vn', so_dien_thoai: '0900000009', role: 'KHACH' }));
    const { user } = await auth.updateProfile('21', { fullName: ' Khách Mới ', phone: '0900 000 009', email: 'k@nep.vn' });
    expect(calls[0]).toMatchObject({ method: 'PATCH', path: '/auth/me', body: { ho_ten: 'Khách Mới', email: 'k@nep.vn', so_dien_thoai: '0900000009' } });
    expect(user).toMatchObject({ fullName: 'Khách Mới', role: 'CUSTOMER' });
  });
});

describe('Combo, danh mục, ảnh món', () => {
  it('sửa combo PATCH /menu/combos/:id kèm thanh_phan; bật/tắt vẫn chỉ gửi trang_thai_phuc_vu', async () => {
    route('PATCH', '/menu/combos/40', ({ body }) => ok({ ma_mon_an: 40, ...body }));
    await admin.updateCombo('40', { name: ' Mâm đôi ', price: '199000', description: 'Cho 2 người', items: [{ dishId: '4', qty: '2' }, { dishId: '', qty: 1 }, { dishId: '7', qty: 1 }] }, MANAGER);
    expect(calls.at(-1).body).toEqual({ ten_combo: 'Mâm đôi', gia: 199000, mo_ta: 'Cho 2 người', thanh_phan: [{ ma_mon_an: 4, so_luong: 2 }, { ma_mon_an: 7, so_luong: 1 }] });
    await admin.updateCombo('40', { disabled: true }, MANAGER);
    expect(calls.at(-1).body).toEqual({ trang_thai_phuc_vu: 'AN' });
    await expect(admin.updateCombo('40', { items: [{ dishId: '', qty: 1 }] }, MANAGER)).rejects.toMatchObject({ details: { fields: { items: expect.any(String) } } });
  });

  it('danh mục PATCH /menu/categories/:id; ảnh PATCH /menu/items/:id/image (FormData, trường image)', async () => {
    route('PATCH', '/menu/categories/3', ({ body }) => ok({ ma_danh_muc: 3, ...body }));
    route('PATCH', '/menu/items/4/image', () => ok({ message: 'Upload thành công', data: { ma_mon_an: 4, duong_dan_hinh_anh: '/uploads/a.jpg' } }));
    await admin.updateCategory('dm-3', { name: ' Món chính ' }, MANAGER);
    expect(calls.at(-1).body).toEqual({ ten_danh_muc: 'Món chính' });
    await admin.updateCategory('dm-3', { hidden: true }, MANAGER);
    expect(calls.at(-1).body).toEqual({ trang_thai_danh_muc: 'AN' });
    const file = new File(['x'], 'a.jpg', { type: 'image/jpeg' });
    await admin.uploadDishImage('4', file, MANAGER);
    const last = calls.at(-1);
    expect(last.path).toBe('/menu/items/4/image');
    expect(last.body).toBeInstanceOf(FormData);
    expect(last.body.get('image').name).toBe('a.jpg');
    expect(last.headers['Content-Type']).toBeUndefined();
    await expect(admin.uploadDishImage('4', new File(['x'], 'a.txt', { type: 'text/plain' }), MANAGER)).rejects.toMatchObject({ code: 'IMAGE_INVALID' });
    setApiMode('mock');
    await expect(admin.updateCategory('dm-3', { name: 'X' }, MANAGER)).rejects.toMatchObject({ code: 'MOCK_FIXED_CATEGORIES' });
  });

  it('set menu công khai: GET /menu/combos (không gửi token)', async () => {
    route('GET', '/menu/combos', () => ok([{ ma_mon_an: 40, ten_mon_an: 'Mâm đôi', mo_ta: 'Cho 2 người', don_gia: '199000.00', duong_dan_hinh_anh: null, trang_thai_phuc_vu: 'CON_BAN', thanh_phan: [] }]));
    expect(await menu.getSetMenus()).toEqual([expect.objectContaining({ id: '40', name: 'Mâm đôi', price: 199000, servings: null })]);
    expect(calls[0].headers.Authorization).toBeUndefined();
  });
});

describe('Trang chủ ở chế độ thật', () => {
  const ORDERS = [
    { ma_don_hang: 40, ma_don: 'DH-40', loai_don: 'TAI_BAN', trang_thai_don: 'SAN_SANG', ma_ban: 5, ten_ban: 'Bàn 05', tong_tien: '120000', so_khach: 3, ngay_tao: new Date().toISOString(), so_dong_mon: 2, so_mon_xong: 2 },
    { ma_don_hang: 41, ma_don: 'DH-41', loai_don: 'MANG_DI', trang_thai_don: 'MOI_TAO', ma_ban: null, tong_tien: '80000', ngay_tao: new Date().toISOString(), so_dong_mon: 1 },
    { ma_don_hang: 39, ma_don: 'DH-39', loai_don: 'TAI_BAN', trang_thai_don: 'DA_THANH_TOAN', ma_ban: 6, ten_ban: 'Bàn 06', tong_tien: '179626', so_khach: 2, ngay_tao: new Date().toISOString() },
  ];
  it('Quản lý: dashboard + sơ đồ + đơn + hóa đơn trong ngày', async () => {
    route('GET', '/reports/dashboard', () => ok({ doanh_thu_hom_nay: '179626', so_hoa_don_hom_nay: 1, so_don_dang_mo: 2, so_ban_dang_phuc_vu: 1, so_ban_trong: 9, so_phieu_bep_dang_xu_ly: 1, so_phieu_bep_qua_gio: 1 }));
    route('GET', '/tables/map', () => ok([{ ...MAP[0], trang_thai_ban: 'DANG_PHUC_VU', so_khach_hien_tai: 3, ma_don_dang_mo: 40 }, { ...MAP[0], ma_ban: 6 }]));
    route('GET', '/tables', () => ok([]));
    route('GET', '/orders', () => ok(ORDERS));
    route('GET', '/invoices', () => ok({ data: [INV, { ...INV, ma_hoa_don: 8, loai_don: 'MANG_DI', tong_tien_hoa_don: '80000' }] }));
    const h = await dashboard.getManagerHome();
    expect(h.stats).toMatchObject({ revenue: 179626, paidOrders: 1, ordersToday: 3, ordersCompleted: 1, ordersInProgress: 2, tablesServing: 1, tablesTotal: 2, guestsAtTables: 3 });
    expect(h.revenueByType).toEqual({ dineIn: 179626, takeaway: 80000 });
    expect(h.tableStatus.find((x) => x.status === 'SERVING').count).toBe(1);
    expect(h.recentOrders.map((o) => o.code).sort()).toEqual(['DH-40', 'DH-41']);
    expect(h.attention.map((a) => a.id)).toEqual(['r-40', 'late']);
    expect(revenueByHour([{ paidAt: '2026-11-21T12:30:00Z', total: 1250000 }, { paidAt: '2026-11-21T12:50:00Z', total: 250000 }])).toEqual([{ label: '19–20h', value: 1.5 }]);
  });

  it('Phục vụ: đặt bàn hôm nay, đơn mở, tiến độ bếp, hóa đơn; không có món sẵn sàng thì không có readyNotice', async () => {
    route('GET', '/orders', () => ok(ORDERS));
    route('GET', '/bookings', () => ok([ROW, { ...ROW, ma_dat_ban: 8, trang_thai_dat_ban: 'DA_NHAN_BAN' }]));
    route('GET', '/kitchen/tickets', () => fail(403, 'ROLE_NOT_ALLOWED', 'x'));
    route('GET', '/invoices', () => ok({ data: [INV] }));
    const h = await dashboard.getServerHome();
    expect(h.stats).toMatchObject({ bookingsToday: 2, ordersNew: 1, ordersReady: 1, unpaid: 2, unpaidAmount: 200000 });
    expect(h.readyNotice).toMatchObject({ orderCode: 'DH-40', table: '05' });
    expect(h.bookings[0]).toMatchObject({ id: 'DB007', customer: 'Nguyễn Khách', table: 'Bàn 05', status: 'BOOKED' });
    expect(h.kitchenPulse).toEqual([]);
    expect(h.payment).toMatchObject({ paidCount: 1, paidAmount: 179626, highlight: { code: 'DH-40' } });
    routes = [];
    route('GET', '/orders', () => ok([ORDERS[1]]));
    expect((await dashboard.getServerHome()).readyNotice).toBeNull();
  });

  it('Khách: đơn đang mở mới nhất từ /orders/mine, giờ mở cửa từ /settings/public', async () => {
    route('GET', '/orders/mine', () => ok([ORDERS[2], ORDERS[1]]));
    route('GET', '/settings/public', () => ok({ GIO_MO_CUA: '10:00', GIO_DONG_CUA: '22:00' }));
    const h = await dashboard.getCustomerHome();
    expect(h.activeOrder).toMatchObject({ code: 'DH-41', orderType: 'TAKEAWAY', status: 'NEW', total: 80000 });
    expect(h).toMatchObject({ openingHours: 'Mở cửa 10:00–22:00', lastOrderTime: '21:30' });
  });
});

describe('Báo cáo tuần/tháng, xuất Excel, in hóa đơn, thêm danh mục', () => {
  it('báo cáo: GET /reports/revenue?group&from&to (cột ky) + /reports/summary (đơn hoàn tất / hủy / gộp)', async () => {
    const reports = await import('../reports.js');
    route('GET', '/reports/revenue', ({ query }) => ok([{ ky: '2026-11-16', so_hoa_don: 3, tong_thu: '750000', thu_tien_mat: '500000', thu_chuyen_khoan: '250000', group: query.group }]));
    route('GET', '/reports/summary', () => ok({ tong_don: 6, don_hoan_tat: 3, don_huy: 1, don_da_gop: 1, don_dang_mo: 1, doanh_thu: '750000' }));
    route('GET', '/reports/best-selling', () => ok([]));
    route('GET', '/reports/kitchen-performance', () => ok([]));
    const r = await reports.getReport({ from: '2026-11-01', to: '2026-11-21', group: 'week' }, MANAGER);
    expect(calls.find((c) => c.path === '/reports/revenue').query).toEqual({ group: 'week', from: '2026-11-01', to: '2026-11-21' });
    expect(r).toMatchObject({ group: 'week', revenue: 750000, invoices: 3, series: [{ period: '2026-11-16', revenue: 750000 }], byStatus: { PAID: 3, CANCELLED: 1 }, mergedExcluded: 1, totalOrders: 5, openOrders: 1 });
  });

  it('xuất Excel: GET /reports/revenue/export có token; lỗi JSON của server báo đúng thông điệp', async () => {
    const reports = await import('../reports.js');
    const blob = new Blob(['xlsx'], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    fetchMock.mockImplementationOnce(async (url, init) => {
      calls.push({ path: new URL(String(url), 'http://x').pathname, headers: init.headers });
      return { ok: true, status: 200, headers: new Headers({ 'Content-Type': blob.type, 'Content-Disposition': 'attachment; filename="BaoCaoDoanhThu.xlsx"' }), blob: async () => blob };
    });
    // jsdom không có URL.createObjectURL: gán tạm để kiểm tra web mở hộp lưu file.
    const saved = { c: URL.createObjectURL, r: URL.revokeObjectURL };
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    // jsdom không điều hướng được khi bấm liên kết tải file: chặn click để không in lỗi "navigation".
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const out = await reports.exportRevenue(MANAGER);
    expect(URL.createObjectURL).toHaveBeenCalledWith(blob);
    expect(click).toHaveBeenCalledTimes(1);
    await new Promise((r) => setTimeout(r, 5)); // để hẹn giờ thu hồi URL chạy trước khi khôi phục
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:x');
    click.mockRestore();
    URL.createObjectURL = saved.c;
    URL.revokeObjectURL = saved.r;
    expect(out.filename).toBe('BaoCaoDoanhThu.xlsx');
    expect(calls.at(-1)).toMatchObject({ path: '/api/v1/reports/revenue/export', headers: { Authorization: 'Bearer acc' } });
    fetchMock.mockImplementationOnce(async () => ({ ok: false, status: 403, headers: new Headers({ 'Content-Type': 'application/json' }), json: async () => ({ success: false, error: { code: 'ROLE_NOT_ALLOWED', message: 'Bạn không có quyền' } }) }));
    await expect(reports.exportRevenue(MANAGER)).rejects.toMatchObject({ status: 403, message: 'Bạn không có quyền' });
    await expect(reports.exportRevenue(SERVER)).rejects.toMatchObject({ status: 403 });
  });

  it('in hóa đơn: POST /invoices/:id/print; mô phỏng không gọi', async () => {
    route('POST', '/invoices/7/print', () => ok({ ...INV, da_in: true, so_lan_in: 1 }));
    expect(await payments.markInvoicePrinted({ invoiceId: '7' })).toMatchObject({ printed: true, printCount: 1 });
    expect(await payments.markInvoicePrinted({ no: 'HD-mock' })).toBeNull();
  });

  it('thêm danh mục: POST /menu/categories { ten_danh_muc }', async () => {
    route('POST', '/menu/categories', ({ body }) => ok({ ma_danh_muc: 9, ...body }, 201));
    await admin.createCategory({ name: ' Đồ uống ' }, MANAGER);
    expect(calls.at(-1).body).toEqual({ ten_danh_muc: 'Đồ uống' });
    await expect(admin.createCategory({ name: ' ' }, MANAGER)).rejects.toMatchObject({ details: { fields: { name: expect.any(String) } } });
    await expect(admin.createCategory({ name: 'X' }, SERVER)).rejects.toMatchObject({ status: 403 });
  });
});
