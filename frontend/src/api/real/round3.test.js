import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setApiMode } from '../apiMode.js';
import { resetRealSessionForTest, setTokens } from './session.js';
import { request } from './http.js';
import { toStock, toDish } from './menuAdapter.js';
import { toNotification } from './adapters.js';
import * as kitchen from '../kitchen.js';
import { todayAtVN, pickupProblem, setMockNow } from '../clock.js';
import { cartStore } from '../cart.js';
import { getCustomers, setCustomerLocked } from '../customers.js';
import { login } from '../auth.js';
import { tableCodeOf } from '../../utils/tableCode.js';

// Đợt sửa 6 lỗi BE báo (chế độ thật, backend v3 GIẢ — không gọi backend thật).
const ok = (data, status = 200) => ({ status, ok: status < 400, json: async () => ({ success: true, data }) });
const fail = (status, code, message) => ({ status, ok: false, json: async () => ({ success: false, error: { code, message } }) });
const MANAGER = { id: 'u-quanly01', role: 'MANAGER', fullName: 'Quản lý' };

let fetchMock;
beforeEach(() => {
  resetRealSessionForTest();
  setApiMode('real');
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  setMockNow(null);
});

describe('[Lỗi 1] Đặt món: backend đã tạo đơn nhưng web báo lỗi', () => {
  beforeEach(() => setTokens({ accessToken: 'acc-KHACH', refreshToken: 'r' }));

  it('POST /orders có Idempotency-Key: lỗi mạng/hết giờ -> tự gửi lại ĐÚNG khóa đó một lần, nhận đơn đã tạo (không tạo trùng)', async () => {
    const created = { ma_don_hang: 40, ma_don: 'DH-0040', loai_don: 'MANG_DI', trang_thai_don: 'MOI_TAO', tong_tien: 77112 };
    fetchMock.mockRejectedValueOnce(new DOMException('The operation was aborted.', 'AbortError')).mockResolvedValueOnce(ok(created, 201));
    const data = await request('POST', '/orders', { body: { loai_don: 'MANG_DI' }, headers: { 'Idempotency-Key': 'idem-1' } });
    expect(data).toEqual(created);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls.map(([, init]) => init.headers['Idempotency-Key'])).toEqual(['idem-1', 'idem-1']);
  });

  it('không gửi lại khi KHÔNG có Idempotency-Key (tránh tạo trùng) hoặc với GET; lỗi mạng hai lần thì báo BACKEND_UNREACHABLE', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(request('POST', '/orders/12/confirm', { body: {} })).rejects.toMatchObject({ code: 'BACKEND_UNREACHABLE' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await expect(request('POST', '/orders', { body: {}, headers: { 'Idempotency-Key': 'k' } })).rejects.toMatchObject({ code: 'BACKEND_UNREACHABLE' });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('lệnh ghi chờ tới 30 giây (lệnh đọc 8 giây): backend chậm không bị trình duyệt hủy giữa chừng', async () => {
    vi.useFakeTimers();
    let aborted = false;
    fetchMock.mockImplementation((url, init) => new Promise((resolve, reject) => {
      init.signal.addEventListener('abort', () => {
        aborted = true;
        reject(new DOMException('aborted', 'AbortError'));
      });
      setTimeout(() => resolve(ok({ ma_don_hang: 41 }, 201)), 12000);
    }));
    const p = request('POST', '/orders', { body: {}, headers: { 'Idempotency-Key': 'k2' } });
    await vi.advanceTimersByTimeAsync(12000);
    await expect(p).resolves.toEqual({ ma_don_hang: 41 });
    expect(aborted).toBe(false);
    vi.useRealTimers();
  });

  it('409 IDEMPOTENCY_KEY_MISMATCH: báo rõ đơn trước có thể đã được tạo (không phải lỗi chung)', async () => {
    fetchMock.mockResolvedValue(fail(409, 'IDEMPOTENCY_KEY_MISMATCH', 'Mã Idempotency-Key đã được dùng với dữ liệu khác'));
    await expect(request('POST', '/orders', { body: {}, headers: { 'Idempotency-Key': 'k3' } })).rejects.toMatchObject({
      status: 409,
      code: 'IDEMPOTENCY_KEY_MISMATCH',
      message: 'Lần gửi trước của đơn này có thể đã được tạo. Vui lòng kiểm tra danh sách đơn trước khi đặt lại.',
    });
  });
});

describe('[Lỗi 2] Thông báo: GET /notifications (notification.routes.js)', () => {
  const ROWS = [
    { ma_thong_bao: 9, loai_thong_bao: 'MON_SAN_SANG', tieu_de: 'Món đã xong', noi_dung: 'Bàn 05: Bún chả Hà Nội', ma_don_hang: 12, da_doc: false, ngay_tao: '2026-11-15T03:10:00Z' },
    { ma_thong_bao: 8, loai_thong_bao: 'DON_MOI', tieu_de: 'Phiếu bếp mới', noi_dung: null, ma_don_hang: 12, da_doc: true, ngay_tao: '2026-11-15T03:00:00Z' },
  ];
  beforeEach(() => setTokens({ accessToken: 'acc-PHUC_VU', refreshToken: 'r' }));

  it('chuông: { chua_doc, data } -> số chưa đọc + danh sách; danh sách Phục vụ cùng nguồn; đánh dấu đã đọc từng cái / tất cả', async () => {
    fetchMock.mockImplementation(async (url, init) => {
      const path = new URL(String(url), 'http://x').pathname.replace('/api/v1', '');
      if (init.method === 'GET' && path === '/notifications') return ok({ chua_doc: 1, data: ROWS });
      if (init.method === 'POST' && (path === '/notifications/9/read' || path === '/notifications/read-all')) return ok({ ok: true });
      return fail(404, 'ROUTE_NOT_FOUND', 'x');
    });
    const bell = await kitchen.getBellNotifications();
    expect(bell.unread).toBe(1);
    expect(bell.items[0]).toEqual({ id: '9', type: 'MON_SAN_SANG', title: 'Món đã xong', text: 'Bàn 05: Bún chả Hà Nội', orderId: '12', read: false, at: '2026-11-15T03:10:00.000Z', source: 'backend' });
    expect(bell.items[1]).toMatchObject({ text: 'Phiếu bếp mới', read: true });
    expect((await kitchen.getNotifications('SERVER')).map((n) => n.id)).toEqual(['9', '8']);
    await kitchen.markNotificationRead('9');
    await kitchen.markAllNotificationsRead();
    const posts = fetchMock.mock.calls.filter(([, i]) => i.method === 'POST').map(([u]) => new URL(String(u), 'http://x').pathname);
    expect(posts).toEqual(['/api/v1/notifications/9/read', '/api/v1/notifications/read-all']);
    expect(toNotification({})).toMatchObject({ id: '', read: false, orderId: null });
  });

  it('chế độ mô phỏng: chuông không gọi mạng', async () => {
    setApiMode('mock');
    expect(await kitchen.getBellNotifications()).toEqual({ unread: 0, items: [] });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('[Lỗi 3] Hết món / số phần còn lại', () => {
  const row = (extra = {}) => ({ ma_mon_an: 4, ten_mon_an: 'Bún chả', don_gia: 68000, trang_thai_phuc_vu: 'CON_BAN', con_ban: true, ma_danh_muc: 2, ten_danh_muc: 'Món chính', ...extra });

  it('HET_MON -> SOLD_OUT; backend chưa có cột tồn: stock = null (không bịa số); khi có so_luong_ton thì đọc, 0 = hết món', () => {
    expect(toDish(row({ trang_thai_phuc_vu: 'HET_MON', con_ban: false }))).toMatchObject({ status: 'SOLD_OUT', stock: null });
    expect(toDish(row())).toMatchObject({ status: 'AVAILABLE', stock: null });
    expect(toDish(row({ so_luong_ton: 3 }))).toMatchObject({ status: 'AVAILABLE', stock: 3 });
    expect(toDish(row({ so_luong_ton: 0 }))).toMatchObject({ status: 'SOLD_OUT', stock: 0 });
    expect(toStock({ so_luong_ton: 'abc' })).toBeNull();
  });

  it('giỏ hàng: món hết bị từ chối; khi có số phần còn lại thì không cho vượt', async () => {
    setApiMode('mock');
    const cart = cartStore('cart-stock-test');
    await expect(cart.addToCart({ id: 'x1', name: 'Món hết', price: 1, status: 'SOLD_OUT' }, 1)).rejects.toMatchObject({ code: 'DISH_SOLD_OUT' });
    await cart.addToCart({ id: 'x2', name: 'Chè', price: 1, status: 'AVAILABLE', stock: 2 }, 2);
    await expect(cart.addToCart({ id: 'x2', name: 'Chè', price: 1, status: 'AVAILABLE', stock: 2 }, 1)).rejects.toMatchObject({ code: 'NOT_ENOUGH_STOCK', message: 'Chè chỉ còn 2 phần.' });
  });
});

describe('[Lỗi 4] Giờ nhập tay: giờ Việt Nam (UTC+7), hợp lệ trong giờ mở cửa, không quá khứ, cách hiện tại >= 15 phút', () => {
  const at = new Date('2026-11-15T03:00:00Z'); // 10:00 giờ VN

  it('"HH:mm" hôm nay giờ VN -> ISO UTC (lệch 7 giờ); sai định dạng -> null', () => {
    expect(todayAtVN('10:30', at)).toBe('2026-11-15T03:30:00.000Z');
    expect(todayAtVN('00:15', at)).toBe('2026-11-14T17:15:00.000Z');
    expect(todayAtVN('23:59', at)).toBe('2026-11-15T16:59:00.000Z');
    expect(todayAtVN('24:00', at)).toBeNull();
    expect(todayAtVN('9h30', at)).toBeNull();
  });

  it('lý do cụ thể: quá khứ, chưa đủ 15 phút, ngoài giờ nhận đơn (cấu hình tạm 08:00–22:00, nhận đến 21:30); hợp lệ -> null', () => {
    setMockNow(at.toISOString());
    expect(pickupProblem(todayAtVN('09:00', at), at)).toBe('Giờ này đã qua. Vui lòng chọn giờ sau hiện tại.');
    expect(pickupProblem(todayAtVN('10:10', at), at)).toBe('Bếp cần ít nhất 15 phút chuẩn bị: chọn giờ từ 10:15 trở đi.');
    expect(pickupProblem(todayAtVN('21:45', at), at)).toBe('Ngoài giờ nhận đơn: 08:00–21:30.');
    expect(pickupProblem(todayAtVN('14:30', at), at)).toBeNull();
    expect(pickupProblem(null, at)).toBe('Nhập giờ dạng HH:mm, ví dụ 11:30.');
  });
});

describe('[Lỗi 5] Ăn tại bàn: mã bàn từ ô nhập hoặc đường dẫn quét QR', () => {
  it('nhận "qr-ban-05", "QR-BAN-05 ", đường dẫn http(s)://.../qr/QR-BAN-05[/gio-hang]', () => {
    expect(tableCodeOf('qr-ban-05')).toBe('QR-BAN-05');
    expect(tableCodeOf('  QR-BAN-05 ')).toBe('QR-BAN-05');
    expect(tableCodeOf('http://localhost:5173/qr/QR-BAN-05')).toBe('QR-BAN-05');
    expect(tableCodeOf('https://nep.vn/qr/QR-BAN-05/gio-hang?x=1')).toBe('QR-BAN-05');
    expect(tableCodeOf('')).toBe('');
  });
});

describe('[Lỗi 6] Quản lý tài khoản khách hàng', () => {
  it('mô phỏng: danh sách khách (không lẫn nhân viên), tìm kiếm, phân trang, số đơn', async () => {
    setApiMode('mock');
    const all = await getCustomers({}, MANAGER);
    expect(all.items.length).toBeGreaterThan(0);
    expect(all.items.every((c) => c.role === 'CUSTOMER' && !('password' in c))).toBe(true);
    expect(all.items.find((c) => c.username === 'khach01').orderCount).toBeGreaterThan(0);
    expect((await getCustomers({ q: 'KHACH01' }, MANAGER)).items.map((c) => c.username)).toEqual(['khach01']);
    expect((await getCustomers({ q: 'khong-co-ai' }, MANAGER)).total).toBe(0);
    const paged = await getCustomers({ page: 9, pageSize: 1 }, MANAGER);
    expect(paged).toMatchObject({ pageSize: 1, page: paged.pages });
    await expect(getCustomers({}, { role: 'SERVER' })).rejects.toMatchObject({ status: 403 });
  });

  it('mô phỏng: khóa thì khách không đăng nhập được; mở khóa thì đăng nhập lại được', async () => {
    setApiMode('mock');
    const { id } = (await getCustomers({ q: 'khach01' }, MANAGER)).items[0];
    await setCustomerLocked(id, true, MANAGER);
    expect((await getCustomers({ q: 'khach01' }, MANAGER)).items[0].status).toBe('LOCKED');
    await expect(login({ identifier: 'khach01', password: 'Abc@12345' })).rejects.toMatchObject({ code: 'ACCOUNT_DISABLED' });
    await setCustomerLocked(id, false, MANAGER);
    await expect(login({ identifier: 'khach01', password: 'Abc@12345' })).resolves.toMatchObject({ user: { username: 'khach01' } });
    await expect(setCustomerLocked('u-phucvu01', true, MANAGER)).rejects.toMatchObject({ code: 'CUSTOMER_NOT_FOUND' });
  });

  // Yêu cầu đổi (backend v4 đã có /customers): chỉ backend CŨ (route không tồn tại) mới báo "chưa có API khách hàng".
  it('chế độ thật, backend cũ (v3) không có route /customers -> báo CUSTOMERS_NOT_ON_BACKEND, không lỗi chung', async () => {
    setTokens({ accessToken: 'acc-QUAN_LY', refreshToken: 'r' });
    fetchMock.mockResolvedValue(fail(404, 'ROUTE_NOT_FOUND', 'Không tìm thấy đường dẫn'));
    await expect(getCustomers({}, MANAGER)).rejects.toMatchObject({ code: 'CUSTOMERS_NOT_ON_BACKEND', message: expect.stringContaining('GET /customers') });
    await expect(setCustomerLocked('21', true, MANAGER)).rejects.toMatchObject({ code: 'CUSTOMERS_NOT_ON_BACKEND' });
    await expect(getCustomers({}, { role: 'SERVER' })).rejects.toMatchObject({ status: 403 });
  });
});
