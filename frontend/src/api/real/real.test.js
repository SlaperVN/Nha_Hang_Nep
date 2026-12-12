import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setApiMode } from '../apiMode.js';
import { resetRealSessionForTest, getTokens, setTokens, AUTH_EXPIRED_EVENT, getTableSession } from './session.js';
import { request } from './http.js';
import { setSocketFactoryForTest, ensureRealtime, stopRealtime } from './socket.js';
import { toOrder, toKitchenTickets, toUser, toTable, toVoucher } from './adapters.js';
import * as auth from '../auth.js';
import * as orders from '../orders.js';
import * as kitchen from '../kitchen.js';
import * as tables from '../tables.js';
import * as tableOps from '../tableOps.js';
import * as payments from '../payments.js';
import * as reports from '../reports.js';
import * as staff from '../staff.js';
import * as audit from '../audit.js';
import * as admin from '../admin.js';
import { subscribe, startRealtimeIfNeeded } from '../realtime.js';

// Bước 2B: backend GIẢ (fetch giả + socket giả). KHÔNG test nào gọi backend hay database thật.
const ok = (data, status = 200) => ({ status, ok: status < 400, json: async () => ({ success: true, data }) });
const fail = (status, code, message, details) => ({ status, ok: false, json: async () => ({ success: false, error: { code, message, details } }) });

const MANAGER = { id: '1', role: 'MANAGER', fullName: 'Quản lý A' };
const SERVER = { id: '2', role: 'SERVER', fullName: 'Phục vụ B' };

// Đơn theo backend v3: cột của v_don_hang_tong_quan (04_views.sql) + ghi_chu, ten_nguoi_nhan, ma_giam_gia_ap_dung, items[]
// (order.repository.js). Tiền là SỐ. VAT cộng thêm: 176.000 + phí 5% (8.800) + VAT 8% (14.784) = 199.584.
const ORDER_ROW = {
  ma_don_hang: 12,
  ma_don: 'DH-0012',
  loai_don: 'TAI_BAN',
  trang_thai_don: 'MOI_TAO',
  ngay_tao: '2026-11-14T12:00:00Z',
  ngay_cap_nhat: '2026-11-14T12:05:00Z',
  ma_ban: 5,
  ten_ban: 'Bàn 05',
  ten_phuc_vu: 'Phục vụ B',
  tien_tam_tinh: 176000,
  tien_giam_gia: 0,
  tien_phi_dich_vu: 8800,
  tien_vat: 14784,
  tong_tien: 199584,
  so_khach: 3,
  so_dong_mon: 2,
  so_mon_cho: 1,
  so_mon_xong: 1,
  ghi_chu: null,
  ten_nguoi_nhan: null,
  so_dien_thoai_nhan: null,
  ma_giam_gia_ap_dung: null,
  items: [
    { ma_chi_tiet_don_hang: 101, ma_mon_an: 4, ten_mon_an: 'Bún chả Hà Nội', so_luong: 2, don_gia: 68000, thanh_tien: 136000, ghi_chu: null, trang_thai_bep: 'CHO_NAU', ly_do_huy: null },
    { ma_chi_tiet_don_hang: 102, ma_mon_an: 1, ten_mon_an: 'Salad rau củ', so_luong: 1, don_gia: 40000, thanh_tien: 40000, ghi_chu: null, trang_thai_bep: 'DA_XONG', ly_do_huy: null },
  ],
};

let calls;
let routes;
let fetchMock;
function route(method, path, handler) {
  routes.push({ method, path, handler });
}
beforeEach(() => {
  resetRealSessionForTest();
  setApiMode('real');
  calls = [];
  routes = [];
  fetchMock = vi.fn(async (url, init = {}) => {
    const u = new URL(String(url), 'http://x');
    const path = u.pathname.replace(/^\/api\/v1/, '') + u.search;
    const body = init.body ? JSON.parse(init.body) : undefined;
    const call = { method: init.method, path, body, headers: init.headers ?? {} };
    calls.push(call);
    const r = routes.find((x) => x.method === init.method && (x.path instanceof RegExp ? x.path.test(path) : x.path === path));
    if (!r) return fail(404, 'ROUTE_NOT_FOUND', `Không có route ${init.method} ${path}`);
    return r.handler(call);
  });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  stopRealtime();
  setSocketFactoryForTest(null);
});

const loginAsBackend = (role = 'QUAN_LY') => setTokens({ accessToken: `acc-${role}`, refreshToken: 'ref-1' });

describe('Đăng nhập với backend thật', () => {
  it('[AUTH-02] POST /auth/login { identifier, mat_khau }; lưu token; vai trò backend -> vai trò FE (THU_NGAN dùng màn Phục vụ)', async () => {
    route('POST', '/auth/login', () => ok({ accessToken: 'acc-1', refreshToken: 'ref-1', user: { id: 7, ten_dang_nhap: 'thungan01', ho_ten: 'Lê Thu', role: 'THU_NGAN' }, stations: [] }));
    const { user } = await auth.login({ identifier: ' thungan01 ', password: 'x' });
    expect(calls[0]).toMatchObject({ method: 'POST', path: '/auth/login', body: { identifier: 'thungan01', mat_khau: 'x' } });
    expect(calls[0].headers.Authorization).toBeUndefined();
    expect(user).toMatchObject({ id: '7', username: 'thungan01', fullName: 'Lê Thu', role: 'SERVER', backendRole: 'THU_NGAN', source: 'backend' });
    expect(getTokens()).toEqual({ accessToken: 'acc-1', refreshToken: 'ref-1' });
    expect(['QUAN_LY', 'PHUC_VU', 'DAU_BEP', 'KHACH'].map((r) => toUser({ role: r }).role)).toEqual(['MANAGER', 'SERVER', 'KITCHEN', 'CUSTOMER']);
  });

  it('[AUTH-07] sai mật khẩu: 401 INVALID_CREDENTIALS giữ thông điệp backend; 429 quá nhiều lần thử; không lưu token', async () => {
    route('POST', '/auth/login', ({ body }) => (body.identifier === 'nhieu' ? fail(429, 'RATE_LIMITED', 'Quá nhiều lần thử, vui lòng đợi 1 phút') : fail(401, 'INVALID_CREDENTIALS', 'Sai tên đăng nhập hoặc mật khẩu')));
    await expect(auth.login({ identifier: 'a', password: 'b' })).rejects.toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS', message: 'Sai tên đăng nhập hoặc mật khẩu' });
    await expect(auth.login({ identifier: 'nhieu', password: 'b' })).rejects.toMatchObject({ status: 429, code: 'RATE_LIMITED' });
    expect(getTokens()).toBeNull();
  });

  it('lệnh cần đăng nhập mà chưa có token: báo cần đăng nhập, không gọi mạng', async () => {
    await expect(kitchen.getKitchenTickets()).rejects.toMatchObject({ status: 401, code: 'NOT_LOGGED_IN' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('401 -> làm mới token MỘT lần cho nhiều lệnh cùng lúc (hàng đợi), rồi gọi lại bằng token mới', async () => {
    loginAsBackend();
    let refreshCount = 0;
    route('POST', '/auth/refresh', ({ body }) => {
      refreshCount += 1;
      expect(body).toEqual({ refreshToken: 'ref-1' });
      return ok({ accessToken: 'acc-moi', refreshToken: 'ref-2' });
    });
    route('GET', '/orders', ({ headers }) => (headers.Authorization === 'Bearer acc-moi' ? ok([ORDER_ROW]) : fail(401, 'INVALID_TOKEN', 'Token không hợp lệ hoặc đã hết hạn')));
    const [a, b, c] = await Promise.all([request('GET', '/orders'), request('GET', '/orders'), request('GET', '/orders')]);
    expect(refreshCount).toBe(1);
    expect([a, b, c].every((x) => x.length === 1)).toBe(true);
    expect(getTokens()).toEqual({ accessToken: 'acc-moi', refreshToken: 'ref-2' });
  });

  it('làm mới thất bại: xóa token, phát sự kiện hết phiên, lỗi 401 thân thiện', async () => {
    loginAsBackend();
    route('POST', '/auth/refresh', () => fail(401, 'SESSION_REVOKED', 'Phiên đã bị thu hồi'));
    route('GET', '/orders', () => fail(401, 'INVALID_TOKEN', 'x'));
    const onExpired = vi.fn();
    window.addEventListener(AUTH_EXPIRED_EVENT, onExpired);
    await expect(request('GET', '/orders')).rejects.toMatchObject({ status: 401, message: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' });
    window.removeEventListener(AUTH_EXPIRED_EVENT, onExpired);
    expect(onExpired).toHaveBeenCalledTimes(1);
    expect(getTokens()).toBeNull();
  });

  it('đăng xuất: POST /auth/logout rồi xóa token (kể cả khi backend lỗi); /auth/me đổi sang người dùng FE; đổi mật khẩu đúng tên trường', async () => {
    loginAsBackend();
    route('POST', '/auth/change-password', () => ok({ ok: true }));
    route('GET', '/auth/me', () => ok({ id: 3, ten_dang_nhap: 'daubep01', ho_ten: 'Bếp C', role: 'DAU_BEP' }));
    route('POST', '/auth/logout', () => fail(500, 'INTERNAL_ERROR', 'boom'));
    await auth.changePassword('3', { oldPassword: 'cu', newPassword: 'moi' });
    expect(calls.at(-1).body).toEqual({ mat_khau_cu: 'cu', mat_khau_moi: 'moi' });
    expect(await (await import('./auth.js')).me()).toMatchObject({ role: 'KITCHEN', username: 'daubep01' });
    await auth.logout();
    expect(calls.at(-1).path).toBe('/auth/logout');
    expect(getTokens()).toBeNull();
  });

  it('lỗi backend -> thông điệp thân thiện: 500 không lộ chi tiết; VALIDATION_ERROR thành details.fields; mất mạng = BACKEND_UNREACHABLE', async () => {
    loginAsBackend();
    route('GET', '/orders', () => fail(500, 'INTERNAL_ERROR', 'relation "x" does not exist'));
    route('POST', '/auth/employees', () => fail(400, 'VALIDATION_ERROR', 'Dữ liệu đầu vào không hợp lệ', [{ path: 'mat_khau', message: 'Mật khẩu tối thiểu 8 ký tự' }]));
    await expect(kitchen.getOpenOrders()).rejects.toMatchObject({ status: 500, message: 'Máy chủ gặp lỗi. Vui lòng thử lại sau.' });
    await expect(staff.createStaff({ fullName: 'A B', username: 'abc', password: '1', role: 'SERVER' }, MANAGER)).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      details: { fields: { mat_khau: 'Mật khẩu tối thiểu 8 ký tự' } },
    });
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(kitchen.getOpenOrders()).rejects.toMatchObject({ status: 0, code: 'BACKEND_UNREACHABLE' });
  });
});

describe('Khách quét QR và gọi món', () => {
  it('[QR-01] GET /public/qr/:token -> bàn + table token; gọi món dùng table token, Idempotency-Key, món đổi sang ma_mon_an/so_luong', async () => {
    route('GET', '/public/qr/abc123', () => ok({ table_token: 'tbl-5', ma_ban: 5, ten_ban: 'Bàn 05', existing_order_id: null }));
    route('POST', '/orders', () => ok(ORDER_ROW, 201));
    const t = await tables.getTableByQr('abc123');
    // Yêu cầu đổi (backend v5, nhận bàn bằng QR): bàn chưa có đơn và khách chưa nhận -> Trống (cần "Nhận bàn").
    expect(t).toMatchObject({ id: '5', name: 'Bàn 05', status: 'EMPTY', existingOrderId: null });
    expect(getTableSession('5')).toMatchObject({ tableToken: 'tbl-5' });
    const r = await orders.placeTableOrder({ tableId: '5', items: [{ dishId: '4', name: 'Bún chả', qty: 2, note: ' ít cay ' }], source: 'QR' }, { idempotencyKey: 'idem-1' });
    const post = calls.at(-1);
    expect(post.headers).toMatchObject({ Authorization: 'Bearer tbl-5', 'Idempotency-Key': 'idem-1' });
    expect(post.body).toEqual({ loai_don: 'TAI_BAN', items: [{ ma_mon_an: 4, so_luong: 2, ghi_chu: 'ít cay' }] });
    expect(r.order).toMatchObject({ id: '12', code: 'DH-0012', table: '5', total: 199584, status: 'NEW' });
    // Đã gọi món: bàn đang dùng -> quét lại QR là Đang phục vụ, không cần nhận bàn nữa.
    expect((await tables.getTableByQr('abc123')).status).toBe('SERVING');
  });

  it('QR sai: 404 thân thiện; bàn bảo trì 403; số lượng > 20 bị chặn trước khi gửi; mất table token thì yêu cầu quét lại', async () => {
    route('GET', '/public/qr/sai', () => fail(404, 'NOT_FOUND', 'Mã QR không hợp lệ hoặc đã hết hạn'));
    route('GET', '/public/qr/baotri', () => fail(403, 'TABLE_UNAVAILABLE', 'Bàn đang bảo trì'));
    await expect(tables.getTableByQr('sai')).rejects.toMatchObject({ status: 404, message: 'Mã QR không hợp lệ hoặc đã hết hạn' });
    await expect(tables.getTableByQr('baotri')).rejects.toMatchObject({ status: 403, code: 'TABLE_UNAVAILABLE' });
    await expect(orders.placeTableOrder({ tableId: '5', items: [{ dishId: '4', qty: 1 }], source: 'QR' }, { idempotencyKey: 'k' })).rejects.toMatchObject({ code: 'TABLE_TOKEN_MISSING' });
    await expect(orders.placeTableOrder({ tableId: '5', items: [{ dishId: '4', qty: 21 }], source: 'STAFF' }, { idempotencyKey: 'k' })).rejects.toMatchObject({ code: 'QTY_INVALID' });
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(0);
  });

  it('[ORD-14] khách xem đơn của bàn: GET /public/table-session/order trả { order, items } (v3); chưa có đơn { order: null } -> null', async () => {
    route('GET', '/public/qr/abc', () => ok({ table_token: 'tbl-5', ma_ban: 5, ten_ban: 'Bàn 05', existing_order_id: 12 }));
    let has = true;
    // Dạng thật (table.service.js getTableSessionOrder): order = orderRepo.getOrderById (kèm items, don_gia); items ngoài = ctdh.* (don_gia_tai_thoi_diem_dat).
    const outer = ORDER_ROW.items.map((i) => {
      const x = { ...i, don_gia_tai_thoi_diem_dat: i.don_gia };
      delete x.don_gia;
      delete x.thanh_tien;
      return x;
    });
    route('GET', '/public/table-session/order', ({ headers }) => (headers.Authorization !== 'Bearer tbl-5' ? fail(401, 'INVALID_TABLE_TOKEN', 'x') : ok(has ? { order: ORDER_ROW, items: outer } : { order: null, items: [] })));
    await tables.getTableByQr('abc');
    expect(await orders.getTableOrder('5')).toMatchObject({ id: '12', code: 'DH-0012', total: 199584, status: 'NEW', items: [{ name: 'Bún chả Hà Nội', price: 68000 }, { name: 'Salad rau củ', price: 40000 }] });
    has = false;
    expect(await orders.getTableOrder('5')).toBeNull();
  });
});

describe('Đơn hàng (nhân viên)', () => {
  beforeEach(() => {
    loginAsBackend('PHUC_VU');
    route('GET', '/orders', () => ok([ORDER_ROW, { ...ORDER_ROW, ma_don_hang: 13, ma_don: 'DH-0013', trang_thai_don: 'DA_THANH_TOAN', ma_ban: 6, ten_ban: 'Bàn 06' }]));
    route('GET', /^\/orders\/12$/, () => ok(ORDER_ROW));
  });

  it('[MGMT-01] danh sách: trạng thái MOI_TAO/DA_THANH_TOAN -> NEW/PAID, mã đơn ma_don, tổng tong_tien (số); lọc và tìm ở FE', async () => {
    const all = await kitchen.getAllOrders({}, SERVER);
    expect(all.map((o) => [o.code, o.status, o.total])).toEqual([
      ['DH-0012', 'NEW', 199584],
      ['DH-0013', 'PAID', 199584],
    ]);
    expect((await kitchen.getAllOrders({ status: 'PAID' }, SERVER)).map((o) => o.code)).toEqual(['DH-0013']);
    expect((await kitchen.getAllOrders({ q: 'bàn 06' }, SERVER)).map((o) => o.code)).toEqual(['DH-0013']);
    expect((await kitchen.getOpenOrders()).map((o) => o.code)).toEqual(['DH-0012']);
    expect(await kitchen.getStaffOrder('12')).toMatchObject({ backendStatus: 'MOI_TAO', items: [{ id: '101', status: 'NEW', price: 68000 }, { id: '102', status: 'READY' }] });
  });

  // Yêu cầu đổi (final8, ý kiến tester 7, backend v6): gọi thêm món = POST /orders/:id/items (trước: POST /orders cùng bàn).
  it('[ORD-05] nhân viên tạo đơn tại bàn: access token + ma_ban số; gọi thêm món = POST /orders/:id/items; gửi bếp POST /orders/:id/confirm', async () => {
    route('POST', '/orders', () => ok(ORDER_ROW, 201));
    route('POST', '/orders/12/items', () => ok(ORDER_ROW, 201));
    route('POST', '/orders/12/confirm', () => ok({ so_phieu: 3, ma_don_hang: 12 }));
    await orders.placeTableOrder({ tableId: '5', items: [{ dishId: '1', qty: 1 }], source: 'STAFF' }, { idempotencyKey: 'k1' });
    expect(calls.at(-1)).toMatchObject({ headers: { Authorization: 'Bearer acc-PHUC_VU', 'Idempotency-Key': 'k1' }, body: { loai_don: 'TAI_BAN', ma_ban: 5 } });
    const r = await kitchen.addItemsToOrder('12', [{ dishId: '4', qty: 1 }], SERVER, { idempotencyKey: 'k2' });
    expect(r.appended).toBe(true);
    // Yêu cầu đổi (final9, F12, backend v6.1): thêm món xong phải gửi bếp ngay (POST /orders/:id/confirm) để món mới có phiếu.
    expect(calls.slice(-2).map((c) => `${c.method} ${c.path}`)).toEqual(['POST /orders/12/items', 'POST /orders/12/confirm']);
    expect(calls.at(-2)).toMatchObject({ headers: { Authorization: 'Bearer acc-PHUC_VU' } });
    expect(calls.at(-2).body).toEqual({ items: [{ ma_mon_an: 4, so_luong: 1 }] });
    expect(r).toMatchObject({ sentToKitchen: true, ticketNo: 3 });
    expect(await kitchen.sendToKitchen('12')).toEqual({ ticketNo: 3, orderId: '12' });
  });

  it('[KIT-07] phục vụ món PATCH /orders/items/:id/serve; món chưa xong: 400 của backend giữ nguyên thông điệp', async () => {
    route('PATCH', '/orders/items/102/serve', () => ok({ ok: true }));
    route('PATCH', '/orders/items/101/serve', () => fail(400, 'BAD_REQUEST', 'Chỉ món đã nấu xong (DA_XONG) mới được phục vụ'));
    await kitchen.confirmServed('12', '102', SERVER);
    await expect(kitchen.confirmServed('12', '101', SERVER)).rejects.toMatchObject({ status: 400, message: 'Chỉ món đã nấu xong (DA_XONG) mới được phục vụ' });
  });

  // Yêu cầu đổi (final10, backend v6.2 ép BR-12): Phục vụ được hủy đơn khi mọi món còn chờ bếp; món đã vào bếp -> backend trả
  // 403 BR12_MANAGER_ONLY và web hiện đúng câu của backend. Thu ngân vẫn bị chặn ở web.
  it('[MGMT-12] hủy cả đơn: BR-12 do backend ép (Phục vụ 403 BR12_MANAGER_ONLY khi đã vào bếp), thu ngân bị chặn, bắt buộc lý do; hủy món gửi ly_do', async () => {
    let br12 = true;
    route('POST', '/orders/12/cancel', () => (br12 ? fail(403, 'BR12_MANAGER_ONLY', 'Đơn đã được bếp xử lý, chỉ Quản lý mới được hủy (BR-12)') : ok({ ok: true })));
    route('POST', '/orders/items/101/cancel', () => ok({ ok: true }));
    await expect(kitchen.cancelOrder('12', 'Khách đổi ý', SERVER)).rejects.toMatchObject({ status: 403, code: 'BR12_MANAGER_ONLY', message: 'Đơn đã được bếp xử lý, chỉ Quản lý mới được hủy (BR-12)' });
    br12 = false;
    const before = calls.length;
    await expect(kitchen.cancelOrder('12', 'Khách đổi ý', { ...SERVER, backendRole: 'THU_NGAN' })).rejects.toMatchObject({ status: 403 });
    await expect(kitchen.cancelOrder('12', '  ', MANAGER)).rejects.toMatchObject({ code: 'REASON_REQUIRED' });
    expect(calls.length).toBe(before);
    await kitchen.cancelOrder('12', 'Khách đổi ý', MANAGER);
    expect(calls.at(-1)).toMatchObject({ path: '/orders/12/cancel', body: { ly_do: 'Khách đổi ý' } });
    await kitchen.cancelItem('12', '101', 'Hết nguyên liệu', SERVER);
    expect(calls.at(-1)).toMatchObject({ path: '/orders/items/101/cancel', body: { ly_do: 'Hết nguyên liệu' } });
  });

  it('[PAY-04] áp/gỡ voucher: POST/DELETE /orders/:id/coupons rồi đọc lại hóa đơn; mã sai: lỗi của backend', async () => {
    route('POST', '/orders/12/coupons', ({ body }) => (body.code === 'NEP10' ? ok({ so_tien_giam: '20000' }) : fail(400, 'BUSINESS_RULE_VIOLATION', 'Mã giảm giá không hợp lệ')));
    route('DELETE', '/orders/12/coupons', () => ok({ ok: true }));
    const b = await payments.applyVoucher('12', ' nep10 ', SERVER);
    expect(calls.find((c) => c.path === '/orders/12/coupons').body).toEqual({ code: 'NEP10' });
    expect(b.bill.total).toBe(199584);
    await expect(payments.applyVoucher('12', 'SAI', SERVER)).rejects.toMatchObject({ message: 'Mã giảm giá không hợp lệ' });
    await payments.removeVoucher('12', SERVER);
    expect(calls.some((c) => c.method === 'DELETE')).toBe(true);
  });
});

describe('Bếp', () => {
  // Cột của v_man_hinh_bep (04_views.sql): một dòng = một phiếu, món trong danh_sach_mon (json); view KHÔNG có ma_ban.
  const TICKET_ROWS = [
    {
      ma_phieu_bep: 3, ma_don_hang: 12, ma_don: 'DH-0012', ma_tram: 1, ten_tram: 'Bếp nóng',
      trang_thai_phieu_bep: 'DA_TIEP_NHAN', muc_uu_tien: 0, lan_gui: 1,
      thoi_gian_tao: '2026-11-14T12:00:00Z', thoi_gian_tiep_nhan: '2026-11-14T12:02:00Z', nguoi_tiep_nhan: 3, ten_nguoi_tiep_nhan: 'Bếp C',
      ten_ban: 'Bàn 05', loai_don: 'TAI_BAN', so_phut_cho: 12, muc_canh_bao: 'VANG',
      danh_sach_mon: [
        { ma_chi_tiet_don_hang: 101, ten_mon: 'Bún chả Hà Nội', so_luong: 2, ghi_chu: 'Dị ứng đậu phộng', trang_thai: 'CHO_NAU' },
        { ma_chi_tiet_don_hang: 103, ten_mon: 'Cơm tấm', so_luong: 1, ghi_chu: null, trang_thai: 'DANG_NAU' },
      ],
    },
    {
      ma_phieu_bep: 4, ma_don_hang: 14, ma_don: 'DH-0014', ma_tram: 2, ten_tram: 'Bếp lạnh',
      trang_thai_phieu_bep: 'DANG_CHE_BIEN', muc_uu_tien: 1, lan_gui: 1,
      thoi_gian_tao: '2026-11-14T11:50:00Z', thoi_gian_tiep_nhan: null, nguoi_tiep_nhan: null, ten_nguoi_tiep_nhan: null,
      ten_ban: null, loai_don: 'MANG_DI', so_phut_cho: 22, muc_canh_bao: 'DO',
      danh_sach_mon: [{ ma_chi_tiet_don_hang: 120, ten_mon: 'Chè', so_luong: 1, ghi_chu: null, trang_thai: 'DA_XONG' }],
    },
    {
      ma_phieu_bep: 5, ma_don_hang: 15, ma_don: 'DH-0015', ma_tram: 1, ten_tram: 'Bếp nóng',
      trang_thai_phieu_bep: 'CHO_TIEP_NHAN', muc_uu_tien: 0, lan_gui: 1,
      thoi_gian_tao: '2026-11-14T12:10:00Z', ten_ban: 'Bàn 02', loai_don: 'TAI_BAN', so_phut_cho: 2, muc_canh_bao: 'BINH_THUONG',
      danh_sach_mon: [{ ma_chi_tiet_don_hang: 130, ten_mon: 'Gỏi cuốn', so_luong: 2, ghi_chu: null, trang_thai: 'CHO_NAU' }],
    },
  ];
  beforeEach(() => {
    loginAsBackend('DAU_BEP');
    route('GET', '/kitchen/tickets', () => ok(TICKET_ROWS));
  });

  it('[KIT-02] GET /kitchen/tickets (v_man_hinh_bep): món từ danh_sach_mon; trạng thái phiếu suy từ món; mức cảnh báo, số phút chờ, người nhận phiếu; dị ứng nổi bật', async () => {
    const list = await kitchen.getKitchenTickets();
    expect(list.map((t) => [t.code, t.status, t.items.length])).toEqual([
      ['DH-0012', 'PREPARING', 2],
      ['DH-0014', 'READY', 1],
      ['DH-0015', 'NEW', 1],
    ]);
    expect(list[0]).toMatchObject({
      orderId: '12', table: null, tableName: 'Bàn 05', station: 'Bếp nóng', batch: 1, allergy: true,
      waitMinutes: 12, alertLevel: 'WARNING', backendStatus: 'DA_TIEP_NHAN', cook: { name: 'Bếp C' }, startedAt: '2026-11-14T12:02:00.000Z',
      items: [{ id: '101', name: 'Bún chả Hà Nội', qty: 2, status: 'NEW' }, { id: '103', name: 'Cơm tấm', status: 'COOKING' }],
    });
    expect(list[1]).toMatchObject({ orderType: 'TAKEAWAY', tableName: null, alertLevel: 'LATE', priority: 1, cook: undefined });
    expect(list[2]).toMatchObject({ alertLevel: 'NORMAL', backendStatus: 'CHO_TIEP_NHAN' });
    expect(toKitchenTickets([]).length).toBe(0);
  });

  it('[KIT-05] đổi trạng thái món: COOKING/READY -> DANG_NAU/DA_XONG; trạng thái khác bị chặn trước khi gửi', async () => {
    route('PATCH', /^\/kitchen\/items\/\d+\/status$/, () => ok({}));
    await kitchen.changeItemStatus('12', '101', 'COOKING', MANAGER);
    expect(calls.at(-1)).toMatchObject({ method: 'PATCH', path: '/kitchen/items/101/status', body: { status: 'DANG_NAU' } });
    await kitchen.changeItemStatus('12', '101', 'READY', MANAGER);
    // Body gửi status (backend v4 đọc req.body.status) kèm trang_thai cùng giá trị (theo tài liệu BE).
    expect(calls.at(-1).body).toEqual({ status: 'DA_XONG', trang_thai: 'DA_XONG' });
    await expect(kitchen.changeItemStatus('12', '101', 'SERVED', MANAGER)).rejects.toMatchObject({ code: 'INVALID_TRANSITION' });
  });

  it('[KIT-03] nhận phiếu = món Chờ nấu -> Đang nấu; báo xong cả phiếu đi đủ bước, không bỏ bước', async () => {
    route('PATCH', /^\/kitchen\/items\/\d+\/status$/, () => ok({}));
    await kitchen.startTicket('12', 1, MANAGER);
    expect(calls.filter((c) => c.method === 'PATCH').map((c) => `${c.path} ${c.body.status}`)).toEqual(['/kitchen/items/101/status DANG_NAU']);
    calls.length = 0;
    await kitchen.markTicketReady('12', 1, MANAGER);
    // Yêu cầu đổi: các món chạy song song (Promise.all) nên thứ tự GIỮA các món không cố định; trong MỖI món vẫn đủ bước.
    const seq = calls.filter((c) => c.method === 'PATCH').map((c) => `${c.path.split('/')[3]} ${c.body.status}`);
    expect(seq.filter((s) => s.startsWith('101 '))).toEqual(['101 DANG_NAU', '101 DA_XONG']);
    expect(seq.filter((s) => s.startsWith('103 '))).toEqual(['103 DA_XONG']);
    expect(seq).toHaveLength(3);
  });

  it('[KIT-11] báo hết món / bán lại: PATCH /menu/items/:id/status HET_MON / CON_BAN', async () => {
    route('PATCH', /^\/menu\/items\/4\/status$/, () => ok({}));
    await kitchen.reportOutOfStock('4', MANAGER);
    await kitchen.restockDish('4', MANAGER);
    expect(calls.map((c) => c.body.status)).toEqual(['HET_MON', 'CON_BAN']);
  });
});

describe('Bàn', () => {
  // Cột của v_so_do_ban (04_views.sql): không có ma_don -> FE ghép mã đơn từ GET /orders.
  const seat = (ma_ban, trang_thai_ban, tang, extra = {}) => ({
    ma_ban, ten_ban: `Bàn 0${ma_ban}`, suc_chua: 4, trang_thai_ban, vi_tri: null, ma_khu_vuc: tang, ten_khu_vuc: tang === 1 ? 'Khu A' : 'Khu B', tang,
    ma_don_dang_mo: null, tien_don_hien_tai: null, so_khach_hien_tai: null, thoi_gian_bat_dau_ngoi: null, so_phut_da_ngoi: null, ma_phuc_vu_phu_trach: null, ten_phuc_vu: null,
    ...extra,
  });
  const MAP = [
    seat(5, 'DANG_PHUC_VU', 1, { vi_tri: 'Cửa sổ', ma_don_dang_mo: 12, tien_don_hien_tai: 199584, so_khach_hien_tai: 3, thoi_gian_bat_dau_ngoi: '2026-11-14T12:00:00Z', so_phut_da_ngoi: 25, ten_phuc_vu: 'Phục vụ B' }),
    seat(6, 'CON_TRONG', 1),
    seat(7, 'DANG_PHUC_VU', 2, { ma_don_dang_mo: 14, tien_don_hien_tai: 90000, so_khach_hien_tai: 2 }),
    seat(8, 'CHO_DON_DEP', 2),
    seat(9, 'BAO_TRI', 2),
  ];
  let ordersDown = false;
  beforeEach(() => {
    ordersDown = false;
    loginAsBackend('PHUC_VU');
    route('GET', '/tables/map', () => ok(MAP));
    route('GET', '/orders', () => (ordersDown ? fail(500, 'INTERNAL_ERROR', 'x') : ok([ORDER_ROW, { ...ORDER_ROW, ma_don_hang: 14, ma_don: 'DH-0014', trang_thai_don: 'DANG_CHUAN_BI', so_dong_mon: 1, so_mon_xong: 0 }])));
    route('POST', '/transfer-order', () => ok({ ok: true }));
    route('POST', '/merge-orders', () => ok({ ok: true }));
  });

  it('[TBL-01] GET /tables/map (v_so_do_ban): CON_TRONG/DANG_PHUC_VU/CHO_DON_DEP/BAO_TRI -> EMPTY/SERVING/CLEANING/MAINTENANCE; tiền, số khách, giờ ngồi; mã đơn ghép từ GET /orders', async () => {
    const board = await tableOps.getTableBoard();
    expect(board.map((t) => [t.id, t.status, t.order?.id ?? null])).toEqual([
      ['5', 'SERVING', '12'],
      ['6', 'EMPTY', null],
      ['7', 'SERVING', '14'],
      ['8', 'CLEANING', null],
      ['9', 'MAINTENANCE', null],
    ]);
    expect(board[0]).toMatchObject({
      name: 'Bàn 05', area: 'Khu A', floor: 'Tầng 1', seats: 4, guests: 3, position: 'Cửa sổ', server: 'Phục vụ B',
      order: { id: '12', code: 'DH-0012', status: 'NEW', total: 199584, createdAt: '2026-11-14T12:00:00.000Z', minutesSeated: 25, portions: null, lines: 2, readyLines: 1 },
    });
    expect(board[2]).toMatchObject({ floor: 'Tầng 2', guests: 2, order: { code: 'DH-0014', status: 'PREPARING', total: 90000 } });
    // GET /orders lỗi: vẫn hiện sơ đồ, mã đơn tạm "#số".
    ordersDown = true;
    expect((await tableOps.getTableBoard())[0].order).toMatchObject({ id: '12', code: '#12', total: 199584 });
    expect(toTable({ ma_ban: 9, trang_thai_ban: 'LA' }).status).toBe('EMPTY');
  });

  it('[TBL-05] chuyển bàn theo đơn của bàn nguồn; [TBL-07] gộp: đơn bàn nguồn gộp vào đơn bàn đích; bàn không có đơn: 409', async () => {
    const moved = await tableOps.transferTable('5', '6', SERVER);
    // Sau khi chuyển, adapter còn tải lại sơ đồ bàn (để trả { order, from, to } như mô phỏng) nên lệnh chuyển không còn là lệnh cuối.
    expect(calls.filter((c) => c.path === '/transfer-order').at(-1)).toMatchObject({ path: '/transfer-order', body: { ma_don_hang: 12, ma_ban_dich: 6 } });
    // Lỗi tester 24/11: giao diện đọc res.order.code / res.to nên adapter thật phải trả đủ hình dạng đó.
    expect(moved.order).toBeTruthy();
    expect(moved.order.code).toBeTruthy();
    expect(moved.to).toMatchObject({ id: '6' });
    const merged = await tableOps.mergeTables('5', '7', SERVER);
    expect(calls.filter((c) => c.path === '/merge-orders').at(-1)).toMatchObject({ path: '/merge-orders', body: { ma_don_nguon: 14, ma_don_dich: 12 } });
    expect(merged.order.code).toBeTruthy();
    expect(typeof merged.total).toBe('number');
    await expect(tableOps.transferTable('6', '5', SERVER)).rejects.toMatchObject({ status: 409, code: 'NO_OPEN_ORDER' });
  });
});

describe('Thanh toán', () => {
  beforeEach(() => {
    loginAsBackend('THU_NGAN');
    // Đơn đã phục vụ hết, đang áp NEP10: 176.000 − 17.600 + phí 5% (7.920) + VAT 8% (13.306) = 179.626 (số do backend tính).
    route('GET', /^\/orders\/12$/, () => ok({ ...ORDER_ROW, tien_giam_gia: 17600, tien_phi_dich_vu: 7920, tien_vat: 13306, tong_tien: 179626, ma_giam_gia_ap_dung: 'NEP10', items: ORDER_ROW.items.map((i) => ({ ...i, trang_thai_bep: 'DA_PHUC_VU' })) }));
    route('GET', '/orders', () => ok([ORDER_ROW]));
  });

  it('[PAY-01] hóa đơn tạm tính: tien_tam_tinh, tien_giam_gia, tien_phi_dich_vu, tien_vat, tong_tien của backend (KHÔNG tự tính lại); mã đang áp ma_giam_gia_ap_dung', async () => {
    const b = await payments.getBill('12', SERVER);
    expect(b.bill).toEqual({ subtotal: 176000, discount: 17600, serviceRate: null, serviceFee: 7920, vatRate: null, vat: 13306, total: 179626, portions: 3, fromBackend: true });
    expect(b.voucher).toEqual({ code: 'NEP10', name: 'NEP10' });
    expect(b.place).toBe('Bàn 05');
    expect(b.unserved).toHaveLength(0);
    const board = await payments.getPaymentBoard(SERVER);
    expect(board.open[0]).toMatchObject({ code: 'DH-0012', total: 199584, place: 'Bàn 05' });
  });

  it('[PAY-11] tiền mặt: POST /orders/:id/payments { phuong_thuc, so_tien = tong_tien backend, tien_khach_dua }; xem lại hóa đơn vừa lập', async () => {
    route('POST', '/orders/12/payments', () => ok({ payment: { ma_thanh_toan: 9, tien_thua: 70374 }, invoice: { so_hoa_don: 'HD-0001', tong_tien_hoa_don: 179626 }, ma_ban: 5, ma_don_hang: 12 }, 201));
    const r = await payments.payOrder('12', { method: 'CASH', cashGiven: 250000 }, SERVER);
    expect(calls.at(-1).body).toEqual({ phuong_thuc: 'TIEN_MAT', so_tien: 179626, tien_khach_dua: 250000 });
    expect(r.invoice).toMatchObject({ no: 'HD-0001', subtotal: 176000, discount: 17600, serviceFee: 7920, vat: 13306, total: 179626, change: 70374, method: 'CASH', place: 'Bàn 05' });
    expect(await payments.getInvoice('HD-0001', SERVER)).toMatchObject({ no: 'HD-0001' });
  });

  // Yêu cầu đổi (đợt nối API v4): lịch sử hóa đơn đã nối GET /invoices; QR phía nhân viên vẫn chưa có trên backend.
  it('[PAY-12] tiền khách đưa thiếu bị chặn trước khi gửi; QR phía nhân viên: chưa có trên backend; lịch sử hóa đơn: GET /invoices', async () => {
    await expect(payments.payOrder('12', { method: 'CASH', cashGiven: 100000 }, SERVER)).rejects.toMatchObject({ code: 'CASH_NOT_ENOUGH' });
    await expect(payments.payOrder('12', { method: 'QR' }, SERVER)).rejects.toMatchObject({ code: 'NOT_ON_BACKEND' });
    await expect(payments.createQrPayment('12', SERVER)).rejects.toMatchObject({ code: 'NOT_ON_BACKEND' });
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
    route('GET', /^\/invoices\?/, () => ok({ data: [{ ma_hoa_don: 7, so_hoa_don: 'HD-0001', ma_don_hang: 12, ma_don: 'DH-12', loai_don: 'TAI_BAN', ten_ban: 'Bàn 05', tong_tien_hoa_don: '179626.00', ngay_phat_hanh: '2026-11-14T12:30:00Z', phuong_thuc_thanh_toan: 'TIEN_MAT' }], pagination: { total: 1, page: 1, limit: 100, total_pages: 1 } }));
    expect(await payments.getInvoices({ q: 'HD' })).toEqual([expect.objectContaining({ no: 'HD-0001', orderCode: 'DH-12', place: 'Bàn 05', total: 179626, method: 'CASH' })]);
  });

  it('xác nhận chuyển khoản thủ công: PATCH /payments/:id/confirm', async () => {
    route('PATCH', '/payments/9/confirm', () => ok({ ok: true }));
    const { confirmManualPayment } = await import('./payments.js');
    await confirmManualPayment('9');
    expect(calls.at(-1)).toMatchObject({ method: 'PATCH', path: '/payments/9/confirm' });
  });
});

describe('Quản lý', () => {
  beforeEach(() => loginAsBackend('QUAN_LY'));

  it('[ADM-01] dashboard, [ADM-02] doanh thu theo ngày (lọc khoảng ở FE), món bán chạy, hiệu suất bếp', async () => {
    // v_dashboard_van_hanh, v_doanh_thu_ngay (ngay: date -> "YYYY-MM-DD"), v_mon_ban_chay, v_hieu_suat_bep (ngay: date_trunc -> mốc thời gian).
    route('GET', '/reports/dashboard', () => ok({ ngay: '2026-11-14', so_don_dang_mo: 4, so_ban_dang_phuc_vu: 3, so_ban_trong: 7, so_phieu_bep_dang_xu_ly: 5, so_phieu_bep_qua_gio: 1, doanh_thu_hom_nay: 1250000, so_hoa_don_hom_nay: 5 }));
    route('GET', '/reports/revenue/daily', () => ok([
      { ngay: '2026-11-14', so_hoa_don: 3, tong_thu: 750000, thu_tien_mat: 500000, thu_chuyen_khoan: 250000, thu_the: null, thu_vi_dien_tu: null, tong_giam_gia: 0, tong_vat: 55000 },
      { ngay: '2026-11-13', so_hoa_don: 2, tong_thu: 500000, thu_tien_mat: 500000, thu_chuyen_khoan: null, thu_the: null, thu_vi_dien_tu: null, tong_giam_gia: 0, tong_vat: 37000 },
    ]));
    route('GET', '/reports/best-selling', () => ok([{ ma_mon_an: 4, ten_mon_an: 'Bún chả', ten_danh_muc: 'Món chính', so_luong_ban: 9, doanh_thu_mang_lai: 612000 }]));
    route('GET', '/reports/kitchen-performance', () => ok([
      { ma_tram: 1, ten_tram: 'Bếp nóng', ngay: '2026-11-13T17:00:00.000Z', so_phieu: 10, tb_phut_hoan_thanh: 12, max_phut_hoan_thanh: 20, so_hoan_thanh: 8, so_huy: 1 },
      { ma_tram: 2, ten_tram: 'Bếp lạnh', ngay: '2026-11-13T17:00:00.000Z', so_phieu: 6, tb_phut_hoan_thanh: 6, max_phut_hoan_thanh: 9, so_hoan_thanh: 4, so_huy: 0 },
      { ma_tram: 1, ten_tram: 'Bếp nóng', ngay: '2026-11-12T17:00:00.000Z', so_phieu: 3, tb_phut_hoan_thanh: 15, max_phut_hoan_thanh: 18, so_hoan_thanh: 3, so_huy: 0 },
    ]));
    expect(await reports.getDashboard(MANAGER)).toEqual({ revenue: 1250000, invoices: 5, openOrders: 4, tablesServing: 3, tablesEmpty: 7, kitchen: { inProgress: 5, late: 1 }, source: 'backend' });
    const r = await reports.getReport({ from: '2026-11-14', to: '2026-11-14', group: 'day' }, MANAGER);
    expect(r.series).toEqual([{ period: '2026-11-14', revenue: 750000, invoices: 3, cash: 500000, transfer: 250000 }]);
    expect(r).toMatchObject({ revenue: 750000, topDishes: [{ name: 'Bún chả', category: 'Món chính', qty: 9, revenue: 612000 }], byStatus: {} });
    // Gộp theo ngày (giờ VN): 2 trạm ngày 14/11 -> 16 phiếu, 12 hoàn thành, TB có trọng số (12×8 + 6×4)/12 = 10 phút; ngày 13/11 nằm ngoài khoảng.
    expect(r.kitchenPerformance).toEqual([{ day: '2026-11-14', tickets: 16, done: 12, cancelled: 1, maxMinutes: 20, stations: ['Bếp nóng', 'Bếp lạnh'], avgMinutes: 10 }]);
  });

  it('[ADM-14] khuyến mãi: danh sách, tạo, bật/tắt theo mã (tra ma_giam_gia); Phục vụ xem bị 403', async () => {
    route('GET', '/promotions', ({ headers }) => (headers.Authorization === 'Bearer acc-PHUC_VU' ? fail(403, 'ROLE_NOT_ALLOWED', 'Không có quyền') : ok([{ ma_giam_gia: 3, ma_code_giam_gia: 'NEP10', loai_giam_gia: 'PHAN_TRAM', gia_tri_giam: '10', gia_tri_don_toi_thieu: '200000', giam_toi_da: '50000', trang_thai_giam_gia: 'HOAT_DONG' }])));
    route('POST', '/promotions', ({ body }) => ok({ ma_giam_gia: 4, ma_code_giam_gia: body.code, loai_giam_gia: body.loai, gia_tri_giam: body.gia_tri }, 201));
    route('PATCH', '/promotions/3/status', ({ body }) => ok({ ma_giam_gia: 3, ma_code_giam_gia: 'NEP10', trang_thai_giam_gia: body.status }));
    expect((await payments.getVouchers())[0]).toMatchObject({ code: 'NEP10', type: 'PERCENT', value: 10, minOrder: 200000, maxDiscount: 50000, state: 'VALID' });
    await admin.createVoucher({ code: 'giam20', type: 'AMOUNT', value: 20000, minOrder: 0 }, MANAGER);
    expect(calls.at(-1).body).toEqual({ code: 'GIAM20', loai: 'SO_TIEN', gia_tri: 20000, don_toi_thieu: 0, giam_toi_da: null });
    const v = await admin.setVoucherDisabled('NEP10', true, MANAGER);
    expect(calls.at(-1)).toMatchObject({ method: 'PATCH', path: '/promotions/3/status', body: { status: 'TAM_NGUNG' } });
    expect(v).toMatchObject({ disabled: true, state: 'DISABLED' });
    await admin.setVoucherDisabled('NEP10', false, MANAGER);
    expect(calls.at(-1).body).toEqual({ status: 'HOAT_DONG' });
    expect(toVoucher({ trang_thai_giam_gia: 'HOAT_DONG' }).disabled).toBe(false);
    expect(toVoucher({ trang_thai_giam_gia: 'HET_HAN' })).toMatchObject({ disabled: false, state: 'EXPIRED' });
    setTokens({ accessToken: 'acc-PHUC_VU' });
    await expect(payments.getVouchers()).rejects.toMatchObject({ status: 403 });
  });

  it('[ADM-15] cấu hình khóa–giá trị; [ADM-20] nhật ký; [ADM-17] nhân viên: danh sách và tạo (vai trò FE -> PHUC_VU/DAU_BEP)', async () => {
    route('GET', '/settings', () => ok([{ ma_cau_hinh: 1, khoa_cau_hinh: 'PHI_PHUC_VU', gia_tri: '5', mo_ta: 'Phí phục vụ (%)' }]));
    route('PATCH', '/settings/PHI_PHUC_VU', () => ok({ khoa_cau_hinh: 'PHI_PHUC_VU', gia_tri: '6' }));
    route('GET', '/audit-logs?page=1', () => ok([{ ma_nhat_ky: 1, hanh_dong: 'HUY_DON', ten_doi_tuong: 'don_hang', chi_tiet_nhat_ky: { ma_don_hang: 12 }, ngay_tao: '2026-11-14T10:00:00Z', nguoi_thuc_hien: 'Quản lý A' }]));
    route('GET', /^\/auth\/employees\?/, () => ok({ data: [{ ma_tai_khoan: 2, ten_dang_nhap: 'phucvu01', ho_ten: 'Phục vụ B', ten_vai_tro: 'PHUC_VU', trang_thai_tai_khoan: 'HOAT_DONG' }], total: 1 }));
    route('POST', '/auth/employees', ({ body }) => ok({ ma_tai_khoan: 9, ten_dang_nhap: body.ten_dang_nhap, ho_ten: body.ho_ten, ten_vai_tro: body.ma_vai_tro }, 201));
    const { getSettings, updateSetting } = await import('./manager.js');
    expect(await getSettings()).toEqual([{ key: 'PHI_PHUC_VU', value: '5', description: 'Phí phục vụ (%)', updatedAt: null }]);
    await updateSetting('PHI_PHUC_VU', '6');
    expect(calls.at(-1).body).toEqual({ gia_tri: '6' });
    const log = await audit.getAuditLog({ q: 'huy' }, MANAGER);
    expect(log[0]).toMatchObject({ by: 'Quản lý A', type: 'HUY_DON' });
    expect(log[0].text).toContain('don_hang');
    expect((await staff.getStaff(MANAGER))[0]).toMatchObject({ username: 'phucvu01', role: 'SERVER', status: 'ACTIVE' });
    const s = await staff.createStaff({ fullName: 'Đầu Bếp Mới', username: 'bepmoi', password: 'Abc@12345', role: 'KITCHEN' }, MANAGER);
    expect(calls.at(-1).body).toMatchObject({ ho_ten: 'Đầu Bếp Mới', ten_dang_nhap: 'bepmoi', ma_vai_tro: 'DAU_BEP' });
    expect(s).toMatchObject({ role: 'KITCHEN' });
  });

  // Đăng ký, quên mật khẩu, đơn của khách, khách đặt mang đi: đã nối backend v3 (xem describe "Khách hàng (backend v3)").
  // Yêu cầu đổi (đợt nối API v4): đặt bàn, CRUD bàn, sửa voucher, khóa nhân viên đã nối (test ở v4b.test.jsx).
  // Chỉ còn chặn chỗ backend thật sự không có: thao tác trạng thái bàn ngoài luật backend, sửa số lượng món.
  it('chức năng backend KHÔNG có báo "chưa có trên backend", không bịa endpoint: thao tác trạng thái bàn ngoài luật, sửa số lượng món', async () => {
    const missing = [
      tableOps.changeTableStatus('5', { action: 'clean' }, MANAGER),
      kitchen.updateItemQty('12', '101', 3, SERVER),
    ];
    const res = await Promise.allSettled(missing);
    expect(res.every((r) => r.status === 'rejected' && r.reason.code === 'NOT_ON_BACKEND' && /chưa có trên backend/.test(r.reason.message))).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('Thời gian thực (socket giả)', () => {
  function fakeSocketFactory() {
    const sockets = [];
    const factory = vi.fn((url, opts) => {
      const handlers = {};
      const s = { url, opts, handlers, on: (e, fn) => (handlers[e] = fn), disconnect: vi.fn(), fire: (e, d) => handlers[e]?.(d) };
      sockets.push(s);
      return s;
    });
    return { factory, sockets };
  }

  it('xác thực bằng accessToken; 5 sự kiện -> khóa dữ liệu; đổi token thì kết nối lại; chưa đăng nhập thì không kết nối', () => {
    const { factory, sockets } = fakeSocketFactory();
    setSocketFactoryForTest(factory);
    const keys = [];
    ensureRealtime((k) => keys.push(k));
    expect(factory).not.toHaveBeenCalled();
    setTokens({ accessToken: 'acc-1', refreshToken: 'r' });
    expect(sockets).toHaveLength(1);
    expect(sockets[0].opts.auth).toEqual({ token: 'acc-1' });
    // 5 sự kiện backend v3 phát + order:created (đề xuất ĐX-C, nghe sẵn để khi backend phát là chạy).
    expect(Object.keys(sockets[0].handlers).sort()).toEqual(['item:ready', 'item:served', 'kitchen:newTicket', 'order:created', 'order:updated', 'payment:completed', 'table:changed', 'table:freed']);
    sockets[0].fire('kitchen:newTicket', { ma_don_hang: 12 });
    sockets[0].fire('table:freed', { ma_ban: 5 });
    sockets[0].fire('payment:completed', { ma_don_hang: 12 });
    // Mỗi sự kiện còn làm chuông thông báo tải lại (khóa 'notifications').
    expect(keys).toEqual(['orders', 'notifications', 'tables', 'notifications', 'orders', 'invoices', 'payment-drafts', 'tables', 'notifications']);
    setTokens({ accessToken: 'acc-2', refreshToken: 'r' });
    expect(sockets[0].disconnect).toHaveBeenCalled();
    expect(sockets[1].opts.auth).toEqual({ token: 'acc-2' });
  });

  it('subscribe() ở chế độ thật nạp socket và chuyển sự kiện tới màn hình đang nghe khóa đó', async () => {
    const { factory, sockets } = fakeSocketFactory();
    setSocketFactoryForTest(factory);
    loginAsBackend();
    const cb = vi.fn();
    const off = subscribe(['orders'], cb);
    await startRealtimeIfNeeded();
    const s = sockets.at(-1);
    s.fire('item:served', {});
    s.fire('table:freed', {});
    off();
    expect(cb).toHaveBeenCalledTimes(1);
    expect(cb).toHaveBeenCalledWith('orders');
  });
});

describe('Chế độ mô phỏng (mặc định) không đổi', () => {
  it('công tắc tắt: đăng nhập, bếp, bàn, thanh toán dùng dữ liệu mô phỏng, không gọi mạng', async () => {
    setApiMode(null);
    const { user } = await auth.login({ identifier: 'quanly01', password: 'Abc@12345' });
    expect(user.role).toBe('MANAGER');
    expect((await kitchen.getKitchenTickets()).length).toBeGreaterThan(0);
    expect((await tableOps.getTableBoard()).length).toBeGreaterThan(0);
    expect((await payments.getPaymentBoard(user)).open.length).toBeGreaterThan(0);
    await expect(kitchen.sendToKitchen('o-x')).resolves.toMatchObject({ ok: true });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('adapter: món, đơn mang đi, đơn không kèm danh sách món', () => {
    const o = toOrder({ ma_don_hang: 20, ma_don: 'DH-0020', loai_don: 'MANG_DI', ten_nguoi_nhan: 'An', so_dien_thoai_nhan: '0901', trang_thai_don: 'DA_PHUC_VU', tong_tien: 90000 });
    expect(o).toMatchObject({ type: 'TAKEAWAY', customer: { name: 'An', phone: '0901' }, status: 'COMPLETED', code: 'DH-0020', items: [], itemsKnown: false });
    expect(toOrder({ ma_don_hang: 1, items: [{ ma_chi_tiet_don_hang: 5, so_luong: 1, trang_thai_bep: 'DA_HUY', ly_do_huy: 'Khách đổi ý' }] }).items[0]).toMatchObject({ status: 'CANCELLED', cancelReason: 'Khách đổi ý' });
    // Không có ma_don: mã tạm "#số" (không bịa mã DH-).
    expect(toOrder({ ma_don_hang: 21 }).code).toBe('#21');
  });
});

describe('Ánh xạ trạng thái backend v3 (CHECK trong 01_schema.sql) -> mã nội bộ FE (utils/status.js)', () => {
  it('đơn, món, bàn, phiếu bếp: đủ mọi giá trị; kết quả luôn là khóa của status.js (không phải nhãn tiếng Việt)', async () => {
    const { ORDER_STATUS: FE_ORDER, ITEM_STATUS: FE_ITEM, TABLE_STATUS: FE_TABLE } = await import('../../utils/status.js');
    const { toOrderStatus, toItemStatus, toTableStatus, TICKET_STATUS } = await import('./adapters.js');
    const order = ['MOI_TAO', 'DA_XAC_NHAN', 'DANG_CHUAN_BI', 'SAN_SANG', 'DA_PHUC_VU', 'DA_THANH_TOAN', 'DA_HUY', 'DA_GOP'].map(toOrderStatus);
    expect(order).toEqual(['NEW', 'NEW', 'PREPARING', 'READY', 'COMPLETED', 'PAID', 'CANCELLED', 'CANCELLED']);
    const item = ['CHO_NAU', 'DANG_NAU', 'DA_XONG', 'DA_PHUC_VU', 'DA_HUY'].map(toItemStatus);
    expect(item).toEqual(['NEW', 'COOKING', 'READY', 'SERVED', 'CANCELLED']);
    const table = ['CON_TRONG', 'DANG_PHUC_VU', 'DA_DAT_TRUOC', 'CHO_DON_DEP', 'BAO_TRI'].map(toTableStatus);
    expect(table).toEqual(['EMPTY', 'SERVING', 'RESERVED', 'CLEANING', 'MAINTENANCE']);
    expect(['CHO_TIEP_NHAN', 'DA_TIEP_NHAN', 'DANG_CHE_BIEN', 'HOAN_THANH', 'DA_HUY'].map((x) => TICKET_STATUS[x])).toEqual(['NEW', 'PREPARING', 'PREPARING', 'READY', 'CANCELLED']);
    expect(order.every((k) => k in FE_ORDER)).toBe(true);
    expect(item.every((k) => k in FE_ITEM)).toBe(true);
    expect(table.every((k) => k in FE_TABLE)).toBe(true);
    expect(FE_TABLE.MAINTENANCE.label).toBe('Bảo trì');
  });
});
