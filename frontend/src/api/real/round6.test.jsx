// Đợt sửa F1–F7 (lỗi tìm thấy khi chạy thật web + backend v4 + PostgreSQL, claude/BAO-CAO-KIEM-THU-THAT.md).
// fetch GIẢ theo ĐÚNG tên trường backend (tien_tam_tinh, tien_phi_dich_vu, tien_vat, tong_tien, so_dong_mon, so_luot_toi_da null…).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Route } from 'react-router-dom';
import { act, render, screen, waitFor } from '@testing-library/react';
import { setApiMode } from '../apiMode.js';
import { resetRealSessionForTest, setTokens } from './session.js';
import { resetPublicSettingsForTest, feeRatesNow } from './settings.js';
import { toOrder, toVoucher } from './adapters.js';
import * as payments from '../payments.js';
import { pct, voucherUsage } from '../../pages/payments/paymentLabels.js';
import Receipt80 from '../../pages/payments/Receipt80.jsx';
import { defaultReportRange } from '../reports.js';
import { orderItemsTotal, orderMoneyLines } from '../orders.js';
import StaffOrdersPage from '../../pages/server/StaffOrdersPage.jsx';
import TablesPage from '../../pages/tables/TablesPage.jsx';
import AppLayout from '../../layouts/AppLayout.jsx';
import { currentShift, displayNow } from '../shiftInfo.js';
import { MOCK_NOW } from '../../mock/dashboards.js';
import { renderWithRouter, fakeAuth, USERS } from '../../test/utils.jsx';

const ok = (data, status = 200) => ({ status, ok: status < 400, json: async () => ({ success: true, data }) });
const fail = (status, code, message) => ({ status, ok: false, json: async () => ({ success: false, error: { code, message } }) });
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
    calls.push({ method: init.method, path, query: Object.fromEntries(u.searchParams) });
    const r = routes.find((x) => x.method === init.method && (x.path instanceof RegExp ? x.path.test(path) : x.path === path));
    return r ? r.handler({ path }) : fail(404, 'ROUTE_NOT_FOUND', `Không có route ${init.method} ${path}`);
  });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  resetPublicSettingsForTest();
});

// v_don_hang_tong_quan (GET /orders, danh sách: KHÔNG có items) và GET /orders/:id (có items).
const ORDER_ROW = {
  ma_don_hang: 12, ma_don: 'DH-12', loai_don: 'TAI_BAN', trang_thai_don: 'DA_XAC_NHAN', ma_ban: 5, ten_ban: 'Bàn 05',
  tien_tam_tinh: '85000.00', tien_giam_gia: '0.00', tien_phi_dich_vu: '4250.00', tien_vat: '7140.00', tong_tien: '91800.00'.replace('91800', '96390'),
  so_dong_mon: 2, so_mon_cho: 1, so_mon_xong: 1, ngay_tao: '2026-11-21T03:00:00Z',
};

describe('F1 — hóa đơn không còn "NaN%"', () => {
  it('pct() rỗng khi thiếu tỷ lệ; Receipt80 không in NaN', () => {
    expect(pct(undefined)).toBe('');
    expect(pct(null)).toBe('');
    expect(pct(Number.NaN)).toBe('');
    expect(pct(0.05)).toBe('5%');
    const inv = { no: 'HD-1', orderCode: 'DH-12', place: 'Bàn 05', items: [{ name: 'Bún chả', qty: 1, price: 85000 }], subtotal: 85000, discount: 0, serviceFee: 4250, vat: 7140, total: 96390, method: 'CASH', paidAt: '2026-11-21T03:30:00Z', cashier: { name: '' } };
    const { container, rerender } = render(<Receipt80 inv={inv} />);
    expect(container.textContent).not.toMatch(/NaN/);
    rerender(<Receipt80 inv={{ ...inv, serviceRate: 0.05, vatRate: 0.08 }} />);
    expect(container.textContent).toMatch(/Phí dịch vụ 5%/);
    expect(container.textContent).toMatch(/VAT 8%/);
  });

  it('tỷ lệ lấy từ GET /settings/public (PHI_DICH_VU_PHAN_TRAM, VAT_PHAN_TRAM) cho bill và hóa đơn', async () => {
    route('GET', '/settings/public', () => ok({ PHI_DICH_VU_PHAN_TRAM: 5, VAT_PHAN_TRAM: 8, GIA_DA_BAO_GOM_VAT: 0 }));
    route('GET', '/orders/12', () => ok({ ...ORDER_ROW, items: [] }));
    route('GET', '/invoices', () => ok({ data: [{ ma_hoa_don: 7, so_hoa_don: 'HD-202611-000001', ma_don_hang: 12, ma_don: 'DH-12', loai_don: 'TAI_BAN', tong_tien_hoa_don: '141750.00' }] }));
    route('GET', '/invoices/7', () => ok({ ma_hoa_don: 7, so_hoa_don: 'HD-202611-000001', ma_don_hang: 12, ma_don: 'DH-12', loai_don: 'TAI_BAN', ten_ban: 'Bàn 05', tong_tien_hoa_don: '141750.00', tien_tam_tinh: '125000.00', tien_giam_gia: '0', tien_phi_dich_vu: '6250.00', tien_vat: '10500.00', items: [], thanh_toan: { phuong_thuc_thanh_toan: 'TIEN_MAT' } }));
    const bill = await payments.getBill('12', USERS.server);
    expect(bill.bill).toMatchObject({ serviceRate: 0.05, vatRate: 0.08 });
    const inv = await payments.getInvoice('HD-202611-000001', USERS.server);
    expect(inv).toMatchObject({ serviceRate: 0.05, vatRate: 0.08, serviceFee: 6250, vat: 10500, total: 141750 });
    expect(pct(inv.serviceRate)).toBe('5%');
  });

  it('thiếu khóa trong /settings/public: tỷ lệ null (ẩn dấu %), không NaN', async () => {
    route('GET', '/settings/public', () => ok({ GIA_DA_BAO_GOM_VAT: 0 }));
    route('GET', '/orders/12', () => ok({ ...ORDER_ROW, items: [] }));
    const bill = await payments.getBill('12', USERS.server);
    expect(bill.bill.serviceRate).toBeNull();
    expect(bill.bill.vatRate).toBeNull();
    expect(feeRatesNow()).toEqual({ serviceRate: null, vatRate: null });
  });
});

describe('F2 — khoảng ngày mặc định của Báo cáo', () => {
  it('backend thật: 30 ngày gần nhất tới hôm nay (giờ VN); mô phỏng giữ 01–28/10/2026', () => {
    // 21/11/2026 23:30 giờ VN = 21/11/2026 16:30Z
    expect(defaultReportRange(Date.parse('2026-11-21T16:30:00Z'))).toEqual({ from: '2026-10-23', to: '2026-11-21', group: 'day' });
    // 22/11/2026 00:30 giờ VN (17:30Z hôm trước) phải tính là ngày 22
    expect(defaultReportRange(Date.parse('2026-11-21T17:30:00Z')).to).toBe('2026-11-22');
    setApiMode('mock');
    expect(defaultReportRange()).toEqual({ from: '2026-10-01', to: '2026-10-28', group: 'day' });
  });
});

describe('F3 — "Tổng tiền món (chưa gồm phí dịch vụ và VAT)" dùng tien_tam_tinh', () => {
  it('orderItemsTotal = tien_tam_tinh, không phải tong_tien; có đủ dòng phí, VAT, tổng', () => {
    const o = toOrder({ ...ORDER_ROW, tien_tam_tinh: '85000.00', tien_phi_dich_vu: '0.00', tien_vat: '6800.00', tong_tien: '91800.00', items: [] });
    expect(orderItemsTotal(o)).toBe(85000);
    expect(orderMoneyLines(o)).toEqual({ items: 85000, serviceFee: 0, vat: 6800, total: 91800 });
    // Đơn mô phỏng: cộng món chưa hủy; không có dòng tiền backend.
    const mock = { source: undefined, items: [{ price: 50000, qty: 2, status: 'NEW' }, { price: 30000, qty: 1, status: 'CANCELLED' }] };
    expect(orderItemsTotal(mock)).toBe(100000);
    expect(orderMoneyLines(mock)).toBeNull();
  });
});

describe('F4 — danh sách đơn của Phục vụ / Quản lý', () => {
  it('GET /orders không có items: tiền món = tien_tam_tinh, cột món = so_dong_mon, tên bàn từ ten_ban', async () => {
    route('GET', '/orders', () => ok([{ ...ORDER_ROW, tong_tien: '96390.00' }]));
    renderWithRouter(<Route path="/phuc-vu/don-mon" element={<StaffOrdersPage base="/phuc-vu/don-mon" />} />, { path: '/phuc-vu/don-mon', auth: fakeAuth(USERS.server) });
    const row = await screen.findByText('DH-12');
    const tr = row.closest('[data-testid="staff-order-row"]');
    expect(tr.querySelector('[data-testid="order-items-total"]').textContent.replace(/\s/g, '')).toMatch(/^85\.000/);
    expect(tr.querySelector('[data-testid="order-line-count"]')).toHaveTextContent('2 dòng món · 1 đã xong');
    expect(tr).toHaveTextContent('Bàn 05');
    expect(tr.textContent).not.toMatch(/(^|\D)0đ/);
  });
});

describe('F5 — voucher không giới hạn lượt', () => {
  it('so_luot_toi_da null -> "Không giới hạn"', () => {
    const v = toVoucher({ ma_giam_gia: 1, ma_code_giam_gia: 'NEP10', loai_giam_gia: 'PHAN_TRAM', gia_tri_giam: '10', so_luot_toi_da: null, so_luot_da_dung: 0, trang_thai_giam_gia: 'HOAT_DONG' });
    expect(v.usageLimit).toBeNull();
    expect(voucherUsage(v)).toBe('0 / Không giới hạn');
    expect(voucherUsage({ used: 3, usageLimit: 50 })).toBe('3 / 50');
    expect(voucherUsage({ used: null, usageLimit: undefined })).toBe('0 / Không giới hạn');
  });
});

describe('F6 — chế độ thật không hiện chữ hay ngày mô phỏng', () => {
  it('ca hiện tại: thật = hôm nay + giờ mở cửa; mô phỏng giữ ca tối 28/10/2026', () => {
    resetPublicSettingsForTest({ GIO_MO_CUA: '10:00', GIO_DONG_CUA: '22:00' });
    const s = currentShift('2026-11-21T08:00:00.000Z');
    expect(s).toMatchObject({ name: 'Hôm nay', date: '2026-11-21T08:00:00.000Z', start: '10:00', end: '22:00', lastOrder: '21:30', real: true });
    expect(displayNow()).not.toBe(MOCK_NOW);
    setApiMode('mock');
    expect(currentShift()).toMatchObject({ name: 'Ca tối', start: '17:30', end: '22:00', real: false });
    expect(displayNow()).toBe(MOCK_NOW);
  });

  it('thanh bên và chân trang (AppLayout): thật không có "28/10/2026", "Ca tối", "Dữ liệu minh họa"; mô phỏng giữ nguyên', async () => {
    route('GET', '/settings/public', () => ok({ GIO_MO_CUA: '10:00', GIO_DONG_CUA: '22:00' }));
    route('GET', '/notifications', () => ok({ chua_doc: 0, data: [] }));
    const view = renderWithRouter(
      <Route path="/phuc-vu" element={<AppLayout />}>
        <Route index element={<p>Nội dung</p>} />
      </Route>,
      { path: '/phuc-vu', auth: fakeAuth(USERS.server) },
    );
    await waitFor(() => expect(document.body.textContent).toMatch(/10:00 – 22:00/));
    expect(document.body.textContent).not.toMatch(/28\/10\/2026|Ca tối|Dữ liệu minh họa/);
    expect(screen.getByTestId('footer-data-note')).toHaveTextContent('Dữ liệu từ hệ thống');
    view.unmount();
    setApiMode('mock');
    renderWithRouter(
      <Route path="/phuc-vu" element={<AppLayout />}>
        <Route index element={<p>Nội dung</p>} />
      </Route>,
      { path: '/phuc-vu', auth: fakeAuth(USERS.server) },
    );
    expect(screen.getByTestId('footer-data-note')).toHaveTextContent('Dữ liệu minh họa');
    expect(document.body.textContent).toMatch(/Ca tối · 28\/10\/2026/);
  });
});

describe('F7 — 403 (THU_NGAN) hiện đúng thông điệp, không tự tải lại liên tục', () => {
  it('sơ đồ bàn: 403 thì dừng làm mới 15 giây', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    route('GET', '/tables/map', () => fail(403, 'ROLE_NOT_ALLOWED', 'Bạn không có quyền thực hiện thao tác này'));
    route('GET', '/orders', () => fail(403, 'ROLE_NOT_ALLOWED', 'Bạn không có quyền thực hiện thao tác này'));
    route('GET', '/tables', () => fail(403, 'ROLE_NOT_ALLOWED', 'Bạn không có quyền thực hiện thao tác này'));
    renderWithRouter(<Route path="/phuc-vu/so-do-ban" element={<TablesPage title="Sơ đồ bàn" />} />, { path: '/phuc-vu/so-do-ban', auth: fakeAuth(USERS.server) });
    expect(await screen.findByText('Vai trò này không được xem sơ đồ bàn')).toBeInTheDocument();
    expect(screen.getByTestId('error-message')).toHaveTextContent('Bạn không có quyền thực hiện thao tác này');
    const before = calls.filter((c) => c.path === '/tables/map').length;
    await act(async () => {
      vi.advanceTimersByTime(15000 * 4);
    });
    expect(calls.filter((c) => c.path === '/tables/map').length).toBe(before);
  });
});
