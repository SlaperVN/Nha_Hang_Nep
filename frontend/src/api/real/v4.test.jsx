// Backend v4 (API-BO-SUNG-V4.md): khách hàng, lịch sử bếp, X-Customer-Token, giờ mở cửa, socket.
// Mọi test dùng fetch GIẢ với tên trường của backend — không gọi backend thật.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Route } from 'react-router-dom';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setApiMode } from '../apiMode.js';
import { resetRealSessionForTest, setTokens, setTableSession, tokenRole, customerAccessToken } from './session.js';
import { toCustomer, toKitchenHistory, toAccountStatus, ACCOUNT_STATUS_TO_BACKEND } from './adapters.js';
import * as realCustomers from './customers.js';
import * as realKitchen from './kitchen.js';
import { placeTableOrder } from './orders.js';
import { confirmManualPayment } from './payments.js';
import { resetPublicSettingsForTest } from './settings.js';
import { SOCKET_EVENT_KEYS } from './socket.js';
import { EVENT_NOTICE, rememberTableNames } from './realtimeEvents.js';
import { bookingTimes, BOOKING_TIMES } from '../bookings.js';
import { ACCOUNT_STATUS } from '../../utils/status.js';
import CustomersPage from '../../pages/manager/CustomersPage.jsx';
import { renderWithRouter, fakeAuth } from '../../test/utils.jsx';

const ok = (data, status = 200) => ({ status, ok: status < 400, json: async () => ({ success: true, data }) });
const pathOf = (u) => new URL(String(u), 'http://x').pathname.replace('/api/v1', '');
const paramsOf = (u) => Object.fromEntries(new URL(String(u), 'http://x').searchParams);
// JWT giả: chỉ phần payload có nghĩa (FE đọc vai trò, không kiểm chữ ký).
const b64url = (o) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const fakeJwt = (payload) => `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url(payload)}.chu-ky-gia`;
const MANAGER = { id: '1', username: 'admin', fullName: 'Quản lý', role: 'MANAGER' };

const CUSTOMER_ROWS = [
  { ma_tai_khoan: 21, ho_ten: 'Nguyễn Khách', ten_dang_nhap: 'khach01', email: 'k1@nep.vn', so_dien_thoai: '0900000001', trang_thai_tai_khoan: 'HOAT_DONG', ngay_tao: '2026-11-01T03:00:00Z', so_don: 4 },
  { ma_tai_khoan: 22, ho_ten: 'Trần Khóa', ten_dang_nhap: 'khach02', email: null, so_dien_thoai: null, trang_thai_tai_khoan: 'BI_KHOA', ngay_tao: '2026-11-02T03:00:00Z', so_don: 0 },
];

let fetchMock;
beforeEach(() => {
  resetRealSessionForTest();
  resetPublicSettingsForTest();
  setApiMode('real');
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  resetPublicSettingsForTest();
});

describe('Khách hàng (GET /customers, POST /customers/:id/lock|unlock)', () => {
  it('adapter: trạng thái BI_KHOA/HOAT_DONG/NGUNG_HOAT_DONG -> mã nội bộ có trong ACCOUNT_STATUS; không mang mật khẩu', () => {
    expect([toAccountStatus('HOAT_DONG'), toAccountStatus('bi_khoa'), toAccountStatus('NGUNG_HOAT_DONG')]).toEqual(['ACTIVE', 'LOCKED', 'INACTIVE']);
    for (const code of ['ACTIVE', 'LOCKED', 'INACTIVE']) expect(ACCOUNT_STATUS[code]).toBeTruthy();
    expect(ACCOUNT_STATUS_TO_BACKEND).toEqual({ ACTIVE: 'HOAT_DONG', LOCKED: 'BI_KHOA', INACTIVE: 'NGUNG_HOAT_DONG' });
    const c = toCustomer({ ...CUSTOMER_ROWS[1], mat_khau_ma_hoa: 'khong-duoc-lo' });
    expect(c).toMatchObject({ id: '22', username: 'khach02', fullName: 'Trần Khóa', email: '', phone: '', status: 'LOCKED', orderCount: 0, role: 'CUSTOMER' });
    expect(JSON.stringify(c)).not.toContain('khong-duoc-lo');
  });

  it('danh sách gửi q, trang_thai, page, limit và đọc pagination', async () => {
    setTokens({ accessToken: 'acc', refreshToken: 'r' });
    fetchMock.mockResolvedValue(ok({ data: [CUSTOMER_ROWS[1]], pagination: { total: 11, page: 2, limit: 10, total_pages: 2 } }));
    const r = await realCustomers.listCustomers({ q: ' khach ', status: 'LOCKED', page: 2, pageSize: 10 });
    const [u, init] = fetchMock.mock.calls[0];
    expect(init.method).toBe('GET');
    expect(pathOf(u)).toBe('/customers');
    expect(paramsOf(u)).toEqual({ q: 'khach', trang_thai: 'BI_KHOA', page: '2', limit: '10' });
    expect(r).toMatchObject({ total: 11, page: 2, pages: 2, pageSize: 10 });
    expect(r.items[0]).toMatchObject({ id: '22', status: 'LOCKED' });
    await realCustomers.listCustomers({ status: 'all' });
    expect(paramsOf(fetchMock.mock.calls[1][0])).not.toHaveProperty('trang_thai');
  });

  it('khóa / mở khóa gọi đúng đường dẫn', async () => {
    setTokens({ accessToken: 'acc', refreshToken: 'r' });
    fetchMock.mockResolvedValue(ok({ ma_tai_khoan: 21 }));
    await expect(realCustomers.setLocked('21', true)).resolves.toEqual({ ok: true, status: 'LOCKED' });
    await realCustomers.setLocked('21', false);
    expect(fetchMock.mock.calls.map(([u, i]) => `${i.method} ${pathOf(u)}`)).toEqual(['POST /customers/21/lock', 'POST /customers/21/unlock']);
  });

  it('trang Khách hàng (chế độ thật): hiện số đơn, lọc trạng thái, Khóa có xác nhận -> POST lock', async () => {
    setTokens({ accessToken: 'acc', refreshToken: 'r' });
    const rows = CUSTOMER_ROWS.map((r) => ({ ...r }));
    fetchMock.mockImplementation(async (u, init) => {
      if (init.method === 'POST') {
        rows[0].trang_thai_tai_khoan = 'BI_KHOA';
        return ok(rows[0]);
      }
      const st = paramsOf(u).trang_thai;
      const data = rows.filter((r) => !st || r.trang_thai_tai_khoan === st);
      return ok({ data, pagination: { total: data.length, page: 1, limit: 10, total_pages: 1 } });
    });
    const user = userEvent.setup();
    renderWithRouter(<Route path="/quan-ly/khach-hang" element={<CustomersPage />} />, { path: '/quan-ly/khach-hang', auth: fakeAuth(MANAGER) });
    const row = (await screen.findByText('khach01')).closest('[data-testid="customer-row"]');
    expect(row).toHaveAttribute('data-status', 'ACTIVE');
    expect(row).toHaveTextContent('4');
    expect(screen.queryByTestId('customers-waiting-backend')).toBeNull();

    await user.click(within(row).getByTestId('btn-lock-customer'));
    await user.click(screen.getByRole('button', { name: 'Khóa tài khoản' }));
    await waitFor(() => expect(screen.getByText('khach01').closest('[data-testid="customer-row"]')).toHaveAttribute('data-status', 'LOCKED'));
    expect(fetchMock.mock.calls.some(([u, i]) => i.method === 'POST' && pathOf(u) === '/customers/21/lock')).toBe(true);

    await user.selectOptions(screen.getByTestId('customer-status-filter'), 'LOCKED');
    await waitFor(() => expect(fetchMock.mock.calls.some(([u]) => paramsOf(u).trang_thai === 'BI_KHOA')).toBe(true));
  });
});

describe('Bếp (GET /kitchen/history, GET /kitchen/tickets)', () => {
  it('lịch sử: gửi from/to YYYY-MM-DD và limit; adapter đọc cột v4', async () => {
    setTokens({ accessToken: 'acc', refreshToken: 'r' });
    fetchMock.mockResolvedValue(
      ok([
        {
          ma_phieu_bep: 31, ma_don_hang: 12, ma_don: 'DH-20261115-0012', ma_tram: 2, ten_tram: 'Bếp nóng', ten_ban: 'Bàn 05', loai_don: 'TAI_BAN',
          trang_thai_phieu_bep: 'HOAN_THANH', lan_gui: 2, thoi_gian_tao: '2026-11-15T03:00:00Z', thoi_gian_tiep_nhan: '2026-11-15T03:02:00Z',
          thoi_gian_hoan_thanh: '2026-11-15T03:14:00Z', nguoi_tiep_nhan: 3, ten_nguoi_lam: 'Đầu bếp 01', so_phut_che_bien: '12',
          danh_sach_mon: [{ ma_chi_tiet_don_hang: 88, ten_mon: 'Bún chả', so_luong: 2, ghi_chu: null, trang_thai: 'DA_XONG' }],
        },
      ]),
    );
    const list = await realKitchen.getHistory({ from: '2026-11-01', to: '2026-11-15', limit: 50 });
    const [u] = fetchMock.mock.calls[0];
    expect(pathOf(u)).toBe('/kitchen/history');
    expect(paramsOf(u)).toEqual({ from: '2026-11-01', to: '2026-11-15', limit: '50' });
    expect(list[0]).toMatchObject({ code: 'DH-20261115-0012', station: 'Bếp nóng', tableName: 'Bàn 05', cook: 'Đầu bếp 01', minutes: 12, batch: 2, orderType: 'DINE_IN' });
    expect(list[0].items[0]).toMatchObject({ id: '88', name: 'Bún chả', qty: 2, status: 'READY' });
    // Tên cột của đề xuất cũ vẫn đọc được.
    expect(toKitchenHistory([{ ma_phieu_bep: 1, ten_nguoi_tiep_nhan: 'A', so_phut_hoan_thanh: 5 }])[0]).toMatchObject({ cook: 'A', minutes: 5 });
  });

  it('Món đang làm / tiến độ của Phục vụ đọc GET /kitchen/tickets', async () => {
    setTokens({ accessToken: 'acc', refreshToken: 'r' });
    fetchMock.mockResolvedValue(ok([]));
    await realKitchen.getTickets();
    expect(pathOf(fetchMock.mock.calls[0][0])).toBe('/kitchen/tickets');
    expect(fetchMock.mock.calls[0][1].method).toBe('GET');
  });
});

describe('Đơn tại bàn: header X-Customer-Token (ĐX-5)', () => {
  const order = { ma_don_hang: 7, ma_don: 'DH-7', trang_thai_don: 'MOI_TAO', loai_don: 'TAI_BAN', ma_ban: 5, tong_thanh_toan: 50000 };
  const place = () => placeTableOrder({ tableId: '5', items: [{ dishId: '3', qty: 1 }], source: 'QR' }, { idempotencyKey: 'k-1' });

  beforeEach(() => {
    setTableSession('5', { tableToken: 'table-tok', at: Date.now() });
    fetchMock.mockResolvedValue(ok(order, 201));
  });

  it('khách đã đăng nhập: gửi table token ở Authorization và access token của khách ở X-Customer-Token', async () => {
    const cust = fakeJwt({ sub: 21, role: 'KHACH', sid: 'p1' });
    setTokens({ accessToken: cust, refreshToken: 'r' });
    expect(tokenRole(cust)).toBe('KHACH');
    expect(customerAccessToken()).toBe(cust);
    await place();
    const h = fetchMock.mock.calls[0][1].headers;
    expect(h.Authorization).toBe('Bearer table-tok');
    expect(h['X-Customer-Token']).toBe(cust);
    expect(h['Idempotency-Key']).toBe('k-1');
  });

  it('khách chưa đăng nhập hoặc token nhân viên: không gửi header', async () => {
    await place();
    expect(fetchMock.mock.calls[0][1].headers).not.toHaveProperty('X-Customer-Token');
    setTokens({ accessToken: fakeJwt({ sub: 2, role: 'PHUC_VU' }), refreshToken: 'r' });
    await place();
    expect(fetchMock.mock.calls[1][1].headers).not.toHaveProperty('X-Customer-Token');
    setTokens({ accessToken: 'khong-phai-jwt', refreshToken: 'r' });
    expect(customerAccessToken()).toBeNull();
  });
});

describe('Thanh toán, giờ mở cửa, socket', () => {
  it('xác nhận giao dịch: PATCH /payments/:id/confirm (Phục vụ cũng gọi được ở backend v4)', async () => {
    setTokens({ accessToken: fakeJwt({ sub: 2, role: 'PHUC_VU' }), refreshToken: 'r' });
    fetchMock.mockResolvedValue(ok({ ok: true }));
    await confirmManualPayment('15');
    expect(`${fetchMock.mock.calls[0][1].method} ${pathOf(fetchMock.mock.calls[0][0])}`).toBe('PATCH /payments/15/confirm');
  });

  it('giờ đặt bàn theo GIO_MO_CUA / GIO_DONG_CUA; thiếu thì giữ giờ cũ', () => {
    resetPublicSettingsForTest({ VAT_PHAN_TRAM: 8, GIO_MO_CUA: '10:00', GIO_DONG_CUA: '22:00' });
    const t = bookingTimes();
    expect(t[0]).toBe('10:00');
    expect(t.at(-1)).toBe('21:00');
    expect(t).toContain('15:30');
    expect(bookingTimes(30)).toContain('14:00');
    resetPublicSettingsForTest({ VAT_PHAN_TRAM: 8 });
    expect(bookingTimes()).toEqual(BOOKING_TIMES);
    setApiMode('mock');
    resetPublicSettingsForTest({ GIO_MO_CUA: '10:00', GIO_DONG_CUA: '22:00' });
    expect(bookingTimes()).toEqual(BOOKING_TIMES);
  });

  it('socket: order:created tải lại đơn + chuông, có toast cho Phục vụ/Quản lý; table:changed tải lại sơ đồ bàn', () => {
    expect(SOCKET_EVENT_KEYS['order:created']).toEqual(expect.arrayContaining(['orders', 'notifications']));
    expect(SOCKET_EVENT_KEYS['table:changed']).toEqual(['tables']);
    const n = EVENT_NOTICE['order:created'];
    expect(n.roles).toEqual(['SERVER', 'MANAGER']);
    // Yêu cầu đổi (F8): không hiện ma_ban. Chưa biết tên bàn thì bỏ số bàn; đã tải sơ đồ thì ghi số bàn từ ten_ban.
    expect(n.text({ type: 'order_created', ma_don_hang: 12, ma_don: 'DH-12', loai_don: 'TAI_BAN', ma_ban: 5 })).toBe('Có đơn mới DH-12 chờ xác nhận gửi bếp.');
    rememberTableNames([{ id: '5', name: 'Bàn 05' }]);
    expect(n.text({ type: 'order_created', ma_don_hang: 12, ma_don: 'DH-12', loai_don: 'TAI_BAN', ma_ban: 5 })).toBe('Có đơn mới DH-12 · bàn 05 chờ xác nhận gửi bếp.');
  });
});
