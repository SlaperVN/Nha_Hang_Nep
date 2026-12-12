import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setApiMode } from '../apiMode.js';
import { resetRealSessionForTest, getTokens, setTokens, setTableSession } from './session.js';
import { resetPublicSettingsForTest, loadPublicSettings, openingHoursNow } from './settings.js';
import * as auth from '../auth.js';
import * as orders from '../orders.js';
import * as payments from '../payments.js';
import { requestTablePayment, getTablePayment } from './payments.js';
import { now, pickupWindows, isValidPickup, PICKUP_WINDOWS, setMockNow, prepMinutes } from '../clock.js';
import { MOCK_NOW } from '../../mock/dashboards.js';
import { luhnOk, validateCard, maskCard, formatCardInput, formatExpiryInput } from '../../utils/card.js';

// Backend v3 GIẢ (fetch giả) — KHÔNG gọi backend thật. Tên trường theo auth.account.service.js, order.repository.js,
// table.admin.service.js (presentQr), setting.routes.js (/settings/public).
const ok = (data, status = 200) => ({ status, ok: status < 400, json: async () => ({ success: true, data }) });
const fail = (status, code, message, details) => ({ status, ok: false, json: async () => ({ success: false, error: { code, message, details } }) });

let calls;
let routes;
function route(method, path, handler) {
  routes.push({ method, path, handler });
}
beforeEach(() => {
  resetRealSessionForTest();
  resetPublicSettingsForTest();
  setApiMode('real');
  calls = [];
  routes = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init = {}) => {
      const u = new URL(String(url), 'http://x');
      const path = u.pathname.replace(/^\/api\/v1/, '') + u.search;
      const call = { method: init.method, path, body: init.body ? JSON.parse(init.body) : undefined, headers: init.headers ?? {} };
      calls.push(call);
      const r = routes.find((x) => x.method === init.method && (x.path instanceof RegExp ? x.path.test(path) : x.path === path));
      return r ? r.handler(call) : fail(404, 'ROUTE_NOT_FOUND', `Không có route ${init.method} ${path}`);
    }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  setMockNow(null);
});

const KHACH = { id: 21, ten_dang_nhap: 'khach_moi', ho_ten: 'Nguyễn An', role: 'KHACH' };

describe('[AUTH-01] Đăng ký khách bằng OTP (backend v3)', () => {
  it('xin OTP: POST /auth/register/otp { identifier }; otp_demo (dev) hiện ở hộp thư mô phỏng', async () => {
    route('POST', '/auth/register/otp', () => ok({ ok: true, kenh: 'EMAIL', het_han_sau_giay: 300, otp_demo: '123456' }));
    const r = await auth.requestRegisterOtp({ identifier: ' an@example.com ' });
    expect(calls[0]).toMatchObject({ method: 'POST', path: '/auth/register/otp', body: { identifier: 'an@example.com' } });
    expect(calls[0].headers.Authorization).toBeUndefined();
    expect(r).toMatchObject({ ok: true, channel: 'EMAIL', expiresInSeconds: 300 });
    expect(auth.peekDemoOtp('AN@example.com')).toMatchObject({ otp: '123456', email: 'an@example.com' });
    expect(auth.peekDemoOtp('khac@example.com')).toBeNull();
  });

  // Yêu cầu đổi (final8, ý 1, backend v6): SĐT gửi luôn trong POST /auth/register (so_dien_thoai), không còn PATCH /auth/me sau đó.
  it('đăng ký: POST /auth/register { ho_ten, identifier, mat_khau, otp, so_dien_thoai } -> thu hồi phiên (POST /auth/logout)', async () => {
    route('POST', '/auth/register', () => ok({ accessToken: 'acc-k', refreshToken: 'ref-k', user: KHACH, stations: [] }, 201));
    route('POST', '/auth/logout', () => ok({ ok: true }));
    const { user } = await auth.register({ fullName: ' Nguyễn An ', email: 'an@example.com', phone: '0901 234 567', password: 'Abc@12345', confirmPassword: 'Abc@12345', otp: '123456' });
    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual(['POST /auth/register', 'POST /auth/logout']);
    expect(calls[0].body).toEqual({ ho_ten: 'Nguyễn An', identifier: 'an@example.com', mat_khau: 'Abc@12345', otp: '123456', so_dien_thoai: '0901234567' });
    expect(user).toMatchObject({ role: 'CUSTOMER', fullName: 'Nguyễn An', email: 'an@example.com' });
    expect(getTokens()).toBeNull();
  });

  it('lỗi thật của backend: đã có tài khoản (409), OTP sai/hết hạn (400), sai định dạng -> lỗi theo ô của màn đăng ký', async () => {
    route('POST', '/auth/register/otp', () => fail(409, 'DUPLICATE_DATA', 'Email đã được sử dụng'));
    await expect(auth.requestRegisterOtp({ identifier: 'an@example.com' })).rejects.toMatchObject({ status: 409, code: 'DUPLICATE_DATA', message: 'Email đã được sử dụng' });
    let reply = fail(400, 'OTP_INVALID', 'Mã xác thực không đúng');
    route('POST', '/auth/register', () => reply);
    const dto = { fullName: 'An', email: 'an@example.com', phone: '', password: 'Abc12345', otp: '000000' };
    await expect(auth.register(dto)).rejects.toMatchObject({ code: 'OTP_INVALID', message: 'Mã xác thực không đúng' });
    reply = fail(400, 'OTP_EXPIRED', 'Mã xác thực đã hết hạn');
    await expect(auth.register(dto)).rejects.toMatchObject({ code: 'OTP_EXPIRED' });
    reply = fail(400, 'VALIDATION_ERROR', 'Dữ liệu đầu vào không hợp lệ', [{ path: 'mat_khau', message: 'Mật khẩu phải có chữ số' }, { path: 'ho_ten', message: 'Họ tên tối thiểu 2 ký tự' }]);
    await expect(auth.register(dto)).rejects.toMatchObject({ details: { fields: { password: 'Mật khẩu phải có chữ số', fullName: 'Họ tên tối thiểu 2 ký tự' } } });
    expect(getTokens()).toBeNull();
  });
});

describe('[AUTH-05] Quên mật khẩu (backend v3)', () => {
  it('POST /auth/forgot-password/otp { identifier } rồi POST /auth/reset-password { identifier, otp, mat_khau_moi }; OTP hết hạn báo đúng mã', async () => {
    route('POST', '/auth/forgot-password/otp', () => ok({ ok: true, kenh: 'EMAIL', het_han_sau_giay: 300, otp_demo: '654321' }));
    let reply = ok({ ok: true });
    route('POST', '/auth/reset-password', () => reply);
    await auth.requestPasswordReset({ email: 'an@example.com' });
    expect(calls[0].body).toEqual({ identifier: 'an@example.com' });
    expect(auth.peekDemoOtp('an@example.com').otp).toBe('654321');
    await auth.resetPasswordWithOtp({ email: 'an@example.com', otp: '654321', newPassword: 'Moi@12345' });
    expect(calls[1].body).toEqual({ identifier: 'an@example.com', otp: '654321', mat_khau_moi: 'Moi@12345' });
    reply = fail(400, 'OTP_EXPIRED', 'Mã xác thực đã hết hạn');
    await expect(auth.resetPasswordWithOtp({ email: 'an@example.com', otp: '654321', newPassword: 'Moi@12345' })).rejects.toMatchObject({ code: 'OTP_EXPIRED' });
    reply = fail(400, 'VALIDATION_ERROR', 'x', [{ path: 'mat_khau_moi', message: 'Mật khẩu tối thiểu 8 ký tự' }]);
    await expect(auth.resetPasswordWithOtp({ email: 'an@example.com', otp: '654321', newPassword: 'a' })).rejects.toMatchObject({ details: { fields: { newPassword: 'Mật khẩu tối thiểu 8 ký tự' } } });
  });
});

// Dòng của v_don_hang_tong_quan (GET /orders/mine không kèm items) và đơn chi tiết GET /orders/:id (có items).
const MY_ROW = (id, ma_don, trang_thai_don, extra = {}) => ({
  ma_don_hang: id, ma_don, loai_don: 'MANG_DI', trang_thai_don, ngay_tao: '2026-11-15T03:00:00Z', ngay_cap_nhat: '2026-11-15T03:00:00Z',
  ma_ban: null, ten_ban: null, ma_tai_khoan: 21, ma_phuc_vu_phu_trach: null, ten_phuc_vu: null,
  tien_tam_tinh: 108000, tien_giam_gia: 0, tien_phi_dich_vu: 5400, tien_vat: 9072, tong_tien: 122472, so_khach: null, so_dong_mon: 2, so_mon_cho: 2, so_mon_xong: 0,
  ...extra,
});

describe('[ORD-06] Lịch sử và chi tiết đơn của khách (backend v3)', () => {
  beforeEach(() => setTokens({ accessToken: 'acc-KHACH', refreshToken: 'r' }));

  it('GET /orders/mine (token khách): mã trạng thái nội bộ, tổng tong_tien backend, lọc ở FE; dòng danh sách không kèm món', async () => {
    route('GET', '/orders/mine', ({ headers }) => (headers.Authorization === 'Bearer acc-KHACH' ? ok([MY_ROW(31, 'DH-0031', 'MOI_TAO'), MY_ROW(30, 'DH-0030', 'DA_THANH_TOAN')]) : fail(401, 'UNAUTHORIZED', 'x')));
    const list = await orders.getMyOrders('21');
    expect(list.map((o) => [o.code, o.status, o.total, o.lineCount, o.itemsKnown])).toEqual([
      ['DH-0031', 'NEW', 122472, 2, false],
      ['DH-0030', 'PAID', 122472, 2, false],
    ]);
    expect(orders.orderTotal(list[0])).toBe(122472);
    expect((await orders.getMyOrders('21', { status: 'PAID' })).map((o) => o.code)).toEqual(['DH-0030']);
    expect((await orders.getMyOrders('21', { q: '0031' })).map((o) => o.code)).toEqual(['DH-0031']);
  });

  it('GET /orders/:id: đơn của khách kèm items; mã không hợp lệ -> 404, không gọi mạng; đơn người khác (backend 404) giữ thông điệp', async () => {
    route('GET', '/orders/31', () => ok({
      ...MY_ROW(31, 'DH-0031', 'MOI_TAO'), ghi_chu: 'Ít cay · Giờ lấy: 11:30 15/11', ten_nguoi_nhan: 'Nguyễn An', so_dien_thoai_nhan: '0901234567', ma_giam_gia_ap_dung: null,
      items: [{ ma_chi_tiet_don_hang: 401, ma_mon_an: 4, ten_mon_an: 'Bún chả Hà Nội', so_luong: 1, don_gia: 68000, thanh_tien: 68000, ghi_chu: null, trang_thai_bep: 'CHO_NAU', ly_do_huy: null }],
    }));
    route('GET', '/orders/99', () => fail(404, 'NOT_FOUND', 'Không tìm thấy đơn hàng'));
    const o = await orders.getOrder('31', '21');
    expect(o).toMatchObject({ code: 'DH-0031', type: 'TAKEAWAY', customer: { name: 'Nguyễn An', phone: '0901234567' }, backendStatus: 'MOI_TAO', items: [{ name: 'Bún chả Hà Nội', status: 'NEW' }] });
    await expect(orders.getOrder('99', '21')).rejects.toMatchObject({ status: 404, message: 'Không tìm thấy đơn hàng' });
    const before = calls.length;
    await expect(orders.getOrder('o-abc', '21')).rejects.toMatchObject({ status: 404 });
    expect(calls.length).toBe(before);
  });
});

describe('[ORD-03] Khách đặt mang đi (backend v3) và giờ lấy', () => {
  beforeEach(() => {
    setTokens({ accessToken: 'acc-KHACH', refreshToken: 'r' });
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-15T03:00:00Z')); // 10:00 giờ VN
  });

  it('chế độ thật dùng GIỜ THẬT (không phải mốc mô phỏng 28/10 19:30); mô phỏng giữ mốc cũ', () => {
    expect(now().toISOString()).toBe('2026-11-15T03:00:00.000Z');
    setApiMode('mock');
    expect(now().toISOString()).toBe(new Date(MOCK_NOW).toISOString());
  });

  it('khung giờ: mô phỏng 2 khung trưa/tối; thật: cấu hình tạm 08:00–22:00 (nhận đến 21:30), đọc GIO_MO_CUA/GIO_DONG_CUA nếu /settings/public có', async () => {
    expect(pickupWindows()).toEqual([{ from: '08:00', to: '21:30' }]);
    expect(isValidPickup('2026-11-15T07:30:00Z')).toBe(true); // 14:30 VN — giữa trưa và tối, mô phỏng không cho
    expect(isValidPickup('2026-11-15T03:10:00Z')).toBe(false); // chưa đủ 15 phút
    expect(isValidPickup('2026-11-15T14:45:00Z')).toBe(false); // 21:45 VN, quá giờ nhận
    route('GET', '/settings/public', () => ok({ PHI_DICH_VU_PHAN_TRAM: 5, VAT_PHAN_TRAM: 8, GIA_DA_BAO_GOM_VAT: 0, GIO_MO_CUA: '09:00', GIO_DONG_CUA: '23:00' }));
    await loadPublicSettings();
    expect(openingHoursNow()).toEqual({ open: '09:00', close: '23:00' });
    expect(pickupWindows()).toEqual([{ from: '09:00', to: '22:30' }]);
    setApiMode('mock');
    expect(pickupWindows()).toBe(PICKUP_WINDOWS);
  });

  it('/settings/public chưa có giờ mở cửa (như backend v3 hiện tại) hoặc lỗi mạng: dùng mặc định, không chặn màn hình', async () => {
    route('GET', '/settings/public', () => ok({ PHI_DICH_VU_PHAN_TRAM: 5, VAT_PHAN_TRAM: 8, GIA_DA_BAO_GOM_VAT: 0 }));
    await loadPublicSettings();
    expect(openingHoursNow()).toEqual({ open: '08:00', close: '22:00' });
    resetPublicSettingsForTest();
    vi.mocked(fetch).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(loadPublicSettings()).resolves.toEqual({});
  });

  it('POST /orders { loai_don: MANG_DI, ten_nguoi_nhan, so_dien_thoai_nhan, ghi_chu (kèm giờ lấy), items } bằng token khách, Idempotency-Key', async () => {
    route('POST', '/orders', () => ok(MY_ROW(32, 'DH-0032', 'MOI_TAO', { items: [] }), 201));
    const r = await orders.placeTakeawayOrder(
      { customer: { name: ' Nguyễn An ', phone: '0901 234 567' }, pickupAt: '2026-11-15T04:30:00Z', note: 'Ít cay', items: [{ dishId: '4', name: 'Bún chả', qty: 2, note: '' }] },
      { idempotencyKey: 'idem-k1', userId: '21' },
    );
    const post = calls.at(-1);
    expect(post.headers).toMatchObject({ Authorization: 'Bearer acc-KHACH', 'Idempotency-Key': 'idem-k1' });
    expect(post.body).toEqual({ loai_don: 'MANG_DI', ten_nguoi_nhan: 'Nguyễn An', so_dien_thoai_nhan: '0901234567', gio_lay_mon: '2026-11-15T04:30:00.000Z', ghi_chu: 'Ít cay · Giờ lấy: 15/11/2026 11:30', items: [{ ma_mon_an: 4, so_luong: 2, ghi_chu: null }] });
    expect(r.order).toMatchObject({ id: '32', code: 'DH-0032', status: 'NEW' });
  });

  it('thiếu tên/SĐT, giờ lấy ngoài giờ mở cửa: lỗi theo ô (details.fields), không gọi mạng', async () => {
    await expect(orders.placeTakeawayOrder({ customer: { name: '', phone: '12' }, pickupAt: '2026-11-15T15:30:00Z', items: [{ dishId: '4', qty: 1 }] }, { idempotencyKey: 'k' })).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      details: { fields: { name: expect.any(String), phone: expect.any(String), pickupAt: 'Ngoài giờ nhận đơn: 08:00–21:30.' } },
    });
    expect(calls).toHaveLength(0);
  });

  it('[ORD-05] khách đăng nhập đặt TAI_BAN bị backend chặn (USE_TABLE_QR) -> web đi đường mã bàn: table token', async () => {
    // Đường "Ăn tại bàn" của màn đặt món: GET /public/qr/:ma rồi POST /orders bằng table token (không dùng token khách).
    route('GET', '/public/qr/QR-BAN-05', () => ok({ table_token: 'tbl-5', ma_ban: 5, ten_ban: 'Bàn 05', existing_order_id: null }));
    route('POST', '/orders', ({ headers }) => (headers.Authorization === 'Bearer tbl-5' ? ok(MY_ROW(33, 'DH-0033', 'MOI_TAO', { loai_don: 'TAI_BAN', ma_ban: 5, ten_ban: 'Bàn 05', ma_tai_khoan: null, items: [] }), 201) : fail(403, 'USE_TABLE_QR', 'Khách đặt tại bàn bằng cách quét mã QR trên bàn')));
    const { getTableByQr } = await import('../tables.js');
    const t = await getTableByQr('QR-BAN-05');
    const r = await orders.placeTableOrder({ tableId: t.id, items: [{ dishId: '4', qty: 1 }], source: 'QR' }, { idempotencyKey: 'k2' });
    expect(calls.at(-1)).toMatchObject({ headers: { Authorization: 'Bearer tbl-5' }, body: { loai_don: 'TAI_BAN' } });
    expect(r.order).toMatchObject({ code: 'DH-0033', type: 'DINE_IN', tableName: 'Bàn 05' });
  });
});

describe('[PAY-14] Thanh toán của khách (backend v3)', () => {
  // presentQr (table.admin.service.js)
  const QR = (trang_thai) => ({ ma_thanh_toan: 15, ma_don_hang: 33, ma_don: 'DH-0033', so_tien: 122472, noi_dung_chuyen_khoan: 'NEP DH-0033', ma_giao_dich: 'QR-DH-0033-a1b2c3', trang_thai, het_han_luc: '2026-11-15T03:05:00Z', con_lai_giay: 300 });

  it('khách tại bàn: POST /public/table-session/pay-qr (table token, KHÔNG gửi dữ liệu thẻ) -> giao dịch chờ; GET /public/table-session/payments/:id', async () => {
    setTableSession('5', { tableToken: 'tbl-5', code: 'QR-BAN-05', at: Date.now() });
    route('POST', '/public/table-session/pay-qr', () => ok(QR('CHO_XU_LY'), 201));
    route('GET', '/public/table-session/payments/15', () => ok(QR('THANH_CONG')));
    const p = await requestTablePayment('5');
    expect(calls[0]).toMatchObject({ method: 'POST', path: '/public/table-session/pay-qr', body: {}, headers: { Authorization: 'Bearer tbl-5' } });
    expect(JSON.stringify(calls[0].body)).not.toMatch(/\d{12,}/); // không có số thẻ trong yêu cầu
    expect(p).toMatchObject({ paymentId: '15', orderCode: 'DH-0033', amount: 122472, status: 'PENDING', reference: 'NEP DH-0033', secondsLeft: 300 });
    expect((await getTablePayment('5', '15')).status).toBe('SUCCESS');
  });

  it('không còn phiên tại bàn: báo quét lại QR, không gọi mạng', async () => {
    await expect(requestTablePayment('7')).rejects.toMatchObject({ code: 'TABLE_TOKEN_MISSING' });
    expect(calls).toHaveLength(0);
  });

  it('khách đăng nhập: trạng thái thanh toán từ GET /orders/:id (backend chưa cho khách tự ghi nhận)', async () => {
    setTokens({ accessToken: 'acc-KHACH', refreshToken: 'r' });
    route('GET', '/orders/31', () => ok({ ...MY_ROW(31, 'DH-0031', 'DA_PHUC_VU'), items: [] }));
    expect(await payments.getMyPayState('31', { role: 'CUSTOMER' })).toEqual({ payable: true, invoiceNo: null, total: 122472, selfPayOnBackend: false });
  });

  it('nhân viên ghi nhận thẻ: POST /orders/:id/payments { phuong_thuc: THE, so_tien = tong_tien }; xác nhận giao dịch khách: PATCH /payments/:id/confirm', async () => {
    setTokens({ accessToken: 'acc-QUAN_LY', refreshToken: 'r' });
    route('GET', '/orders/31', () => ok({ ...MY_ROW(31, 'DH-0031', 'DA_PHUC_VU'), items: [] }));
    route('POST', '/orders/31/payments', () => ok({ payment: { ma_thanh_toan: 16 }, invoice: { so_hoa_don: 'HD-0005', tong_tien_hoa_don: 122472 }, ma_ban: null, ma_don_hang: 31 }, 201));
    route('PATCH', '/payments/15/confirm', () => ok({ ok: true }));
    const r = await payments.payOrder('31', { method: 'CARD' }, { id: '1', role: 'MANAGER', fullName: 'Quản lý' });
    // Đợt F1: sau khi ghi nhận, hóa đơn đọc thêm GET /settings/public (tỷ lệ phí/VAT) nên POST không còn là lệnh cuối.
    expect(calls.find((c) => c.method === 'POST' && c.path === '/orders/31/payments').body).toEqual({ phuong_thuc: 'THE', so_tien: 122472 });
    expect(calls.filter((c) => c.method === 'POST').map((c) => c.path)).toEqual(['/orders/31/payments']);
    expect(r.invoice).toMatchObject({ no: 'HD-0005', method: 'CARD', total: 122472, cashGiven: null });
    const { confirmManualPayment } = await import('./payments.js');
    await confirmManualPayment('15');
    expect(calls.at(-1)).toMatchObject({ method: 'PATCH', path: '/payments/15/confirm' });
  });
});

describe('Thẻ tượng trưng (utils/card.js)', () => {
  it('Luhn, hạn MM/YY (còn dùng đến hết tháng), CVV 3–4 số, tên chủ thẻ; che số thẻ', () => {
    expect(luhnOk('4111 1111 1111 1111')).toBe(true);
    expect(luhnOk('4111 1111 1111 1112')).toBe(false);
    expect(luhnOk('4111')).toBe(false);
    const at = new Date('2026-11-15T03:00:00Z');
    expect(validateCard({ number: '4111111111111111', holder: 'NGUYEN VAN A', expiry: '11/26', cvv: '123' }, at)).toEqual({ fields: {}, last4: '1111' });
    const bad = validateCard({ number: '1234', holder: '1', expiry: '10/26', cvv: '12' }, at).fields;
    expect(Object.keys(bad).sort()).toEqual(['cvv', 'expiry', 'holder', 'number']);
    expect(bad.expiry).toBe('Thẻ đã hết hạn.');
    expect(validateCard({ number: '4111111111111111', holder: 'A B', expiry: '13/27', cvv: '1234' }, at).fields).toEqual({ expiry: 'Tháng hết hạn không hợp lệ.' });
    expect(maskCard('4111 1111 1111 1111')).toBe('•••• •••• •••• 1111');
    expect(formatCardInput('41111111111111112222')).toBe('4111 1111 1111 1111 222');
    expect(formatExpiryInput('1126')).toBe('11/26');
  });

  it('không ghi số thẻ hay CVV vào localStorage/sessionStorage', () => {
    const ls = vi.spyOn(Storage.prototype, 'setItem');
    validateCard({ number: '4111111111111111', holder: 'A B', expiry: '11/27', cvv: '123' });
    expect(ls).not.toHaveBeenCalled();
  });
});

describe('[v6.6] cấu hình thời gian chuẩn bị món mang đi', () => {
  it('đọc MON_MANG_DI_CHUAN_BI_PHUT từ /settings/public; thiếu thì mặc định 15; giờ lấy sớm hơn bị từ chối', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-15T03:00:00Z')); // 10:00 giờ VN
    route('GET', '/settings/public', () => ok({ MON_MANG_DI_CHUAN_BI_PHUT: 30, GIO_MO_CUA: '08:00', GIO_DONG_CUA: '22:00' }));
    await loadPublicSettings();
    expect(prepMinutes()).toBe(30);
    expect(isValidPickup('2026-11-15T03:20:00Z')).toBe(false); // 20 phút: chưa đủ 30
    expect(isValidPickup('2026-11-15T03:40:00Z')).toBe(true);
    resetPublicSettingsForTest({ GIO_MO_CUA: '08:00', GIO_DONG_CUA: '22:00' });
    expect(prepMinutes()).toBe(15);
  });
});
