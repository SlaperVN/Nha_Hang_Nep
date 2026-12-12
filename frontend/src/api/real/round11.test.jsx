// final10 — backend v6.2: F14 (SĐT/email khi đăng nhập và khôi phục phiên), BR-12 trên giao diện, nút "Gửi bếp" theo da_gui_bep,
// mở bàn khi bàn đã có đơn (409 TABLE_HAS_OPEN_ORDER) và các mã lỗi mở bàn khác. Fetch GIẢ, đúng tên trường hợp đồng.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route } from 'react-router-dom';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setApiMode } from '../apiMode.js';
import { resetRealSessionForTest, setTokens } from './session.js';
import * as auth from '../auth.js';
import { openTable } from '../staffTables.js';
import AuthProvider from '../../auth/AuthProvider.jsx';
import { useAuth } from '../../auth/authContext.js';
import OrderEditorPage from '../../pages/server/OrderEditorPage.jsx';
import { OpenTableDialog } from '../../pages/tables/TableDialogs.jsx';
import { renderWithRouter, fakeAuth, USERS } from '../../test/utils.jsx';

const ok = (data, status = 200) => ({ status, ok: status < 400, json: async () => ({ success: true, data }) });
const fail = (status, code, message, details) => ({ status, ok: false, json: async () => ({ success: false, error: { code, message, ...(details ? { details } : {}) } }) });
const SERVER = { ...USERS.server, id: '3', backendRole: 'PHUC_VU', source: 'backend' };
const MANAGER = { ...USERS.manager, id: '1', backendRole: 'QUAN_LY', source: 'backend' };
const item = (id, trang_thai_bep, extra = {}) => ({ ma_chi_tiet_don_hang: id, ma_mon_an: 4, ten_mon_an: `Món ${id}`, so_luong: 1, don_gia: 68000, thanh_tien: 68000, trang_thai_bep, ...extra });
const order = (items, trang_thai_don = 'DANG_CHUAN_BI') => ({
  ma_don_hang: 12, ma_don: 'DH-0012', loai_don: 'TAI_BAN', trang_thai_don, ngay_tao: '2026-11-24T12:00:00Z', ma_ban: 5, ten_ban: 'Bàn 05',
  tien_tam_tinh: 136000, tien_giam_gia: 0, tien_phi_dich_vu: 6800, tien_vat: 11424, tong_tien: 154224, so_dong_mon: items.length, items,
});
let calls;
let routes;
const route = (method, path, handler) => routes.push({ method, path, handler });
beforeEach(() => {
  localStorage.clear();
  resetRealSessionForTest();
  setApiMode('real');
  setTokens({ accessToken: 'acc', refreshToken: 'r' });
  calls = [];
  routes = [];
  vi.stubGlobal('fetch', vi.fn(async (url, init = {}) => {
    const path = new URL(String(url), 'http://x').pathname.replace('/api/v1', '');
    const method = init.method ?? 'GET';
    calls.push({ method, path, body: init.body ? JSON.parse(init.body) : undefined });
    const r = routes.find((x) => x.method === method && x.path === path);
    return r ? r.handler() : fail(404, 'ROUTE_NOT_FOUND', `Không có route ${method} ${path}`);
  }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  setApiMode('mock');
});

const renderEditor = (user) =>
  renderWithRouter(<Route path="/phuc-vu/don-mon/:id" element={<OrderEditorPage base="/phuc-vu/don-mon" payBase="/phuc-vu/thanh-toan" />} />, { path: '/phuc-vu/don-mon/12', auth: fakeAuth(user) });

describe('F14 — SĐT, email của người dùng thật', () => {
  it('POST /auth/login (v6.2) trả user.email, user.so_dien_thoai -> user.phone, user.email', async () => {
    route('POST', '/auth/login', () => ok({ accessToken: 'a', refreshToken: 'r', user: { id: 21, ten_dang_nhap: 'khach01', ho_ten: 'Khách Một', role: 'KHACH', email: 'k1@example.com', so_dien_thoai: '0901234567' }, stations: [] }));
    const { user } = await auth.login({ identifier: 'khach01', password: 'x' });
    expect(user).toMatchObject({ role: 'CUSTOMER', phone: '0901234567', email: 'k1@example.com' });
  });

  it('tải lại trang với phiên cũ thiếu SĐT -> GET /auth/me bổ sung SĐT, email (một lần) và lưu lại phiên', async () => {
    localStorage.setItem('nep.session', JSON.stringify({ token: 'backend-session', lastActive: Date.now(), user: { id: '21', role: 'CUSTOMER', backendRole: 'KHACH', fullName: 'Khách Một', phone: '', email: '', source: 'backend' } }));
    route('GET', '/auth/me', () => ok({ id: 21, ten_dang_nhap: 'khach01', ho_ten: 'Khách Một', role: 'KHACH', email: 'k1@example.com', so_dien_thoai: '0901234567' }));
    function Probe() {
      const { user } = useAuth();
      return <p data-testid="phone">{user?.phone || '(trống)'}</p>;
    }
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(screen.getByTestId('phone')).toHaveTextContent('0901234567'));
    expect(calls.filter((c) => c.path === '/auth/me')).toHaveLength(1);
    expect(JSON.parse(localStorage.getItem('nep.session')).user).toMatchObject({ phone: '0901234567', email: 'k1@example.com', role: 'CUSTOMER' });
  });
});

describe('Nút "Gửi bếp" theo da_gui_bep (v6.2)', () => {
  it('còn món chờ bếp chưa gửi (da_gui_bep = false) -> có nút; gửi xong (đọc lại da_gui_bep = true) -> nút biến mất', async () => {
    let sent = false;
    route('GET', '/orders/12', () => ok(order([item(101, 'DANG_NAU', { da_gui_bep: true }), item(103, 'CHO_NAU', { da_gui_bep: sent })])));
    route('POST', '/orders/12/confirm', () => {
      sent = true;
      return ok({ so_phieu: 1, ma_don_hang: 12 });
    });
    const user = userEvent.setup();
    renderEditor(SERVER);
    await user.click(await screen.findByTestId('btn-send-kitchen'));
    expect(await screen.findByText('Đã gửi bếp đơn DH-0012 · bếp đã nhận 1 phiếu')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByTestId('btn-send-kitchen')).toBeNull());
  });

  it('mọi món chờ bếp đã có phiếu (da_gui_bep = true) -> không có nút "Gửi bếp"', async () => {
    route('GET', '/orders/12', () => ok(order([item(103, 'CHO_NAU', { da_gui_bep: true })])));
    renderEditor(SERVER);
    expect(await screen.findByTestId('order-code')).toHaveTextContent('DH-0012');
    expect(screen.queryByTestId('btn-send-kitchen')).toBeNull();
  });
});

describe('BR-12 trên giao diện (chế độ thật)', () => {
  it('Phục vụ: không có "Hủy món" cho món đã vào bếp, không có "Hủy toàn bộ đơn" khi đơn có món đã vào bếp, có chú thích', async () => {
    route('GET', '/orders/12', () => ok(order([item(101, 'DANG_NAU', { da_gui_bep: true }), item(103, 'CHO_NAU', { da_gui_bep: true })])));
    renderEditor(SERVER);
    expect(await screen.findByTestId('br12-note')).toHaveTextContent('Chỉ Quản lý được hủy món đã vào bếp');
    expect(screen.getAllByTestId('btn-cancel-item')).toHaveLength(1); // chỉ món 103 (chờ bếp)
    expect(screen.queryByTestId('btn-cancel-order')).toBeNull();
  });

  it('Phục vụ: mọi món còn chờ bếp -> được hủy toàn bộ đơn; Quản lý: đủ nút dù món đã vào bếp, không có chú thích', async () => {
    route('GET', '/orders/12', () => ok(order([item(103, 'CHO_NAU', { da_gui_bep: true })])));
    const v = renderEditor(SERVER);
    expect(await screen.findByTestId('btn-cancel-order')).toBeInTheDocument();
    expect(screen.queryByTestId('br12-note')).toBeNull();
    v.unmount();
    routes = [];
    route('GET', '/orders/12', () => ok(order([item(101, 'DANG_NAU', { da_gui_bep: true }), item(102, 'DA_XONG', { da_gui_bep: true })])));
    renderEditor(MANAGER);
    expect(await screen.findByTestId('btn-cancel-order')).toBeInTheDocument();
    expect(screen.getAllByTestId('btn-cancel-item')).toHaveLength(2);
    expect(screen.queryByTestId('br12-note')).toBeNull();
  });

  it('vẫn nhận 403 BR12_MANAGER_ONLY (dữ liệu cũ) -> hiện đúng thông báo của backend, không báo lỗi chung', async () => {
    route('GET', '/orders/12', () => ok(order([item(103, 'CHO_NAU', { da_gui_bep: true })])));
    route('POST', '/orders/items/103/cancel', () => fail(403, 'BR12_MANAGER_ONLY', 'Món đã được bếp xử lý, chỉ Quản lý mới được hủy (BR-12)'));
    const user = userEvent.setup();
    renderEditor(SERVER);
    await user.click(await screen.findByTestId('btn-cancel-item'));
    await user.type(screen.getByTestId('input-cancel-reason'), 'Khách đổi món');
    await user.click(screen.getByTestId('btn-confirm'));
    expect(await screen.findByText('Món đã được bếp xử lý, chỉ Quản lý mới được hủy (BR-12)')).toBeInTheDocument();
    expect(screen.queryByText('Bạn không có quyền thực hiện thao tác này.')).toBeNull();
  });
});

describe('Mở bàn khi bàn đã có đơn (409) và các mã lỗi khác', () => {
  const T = { id: '5', name: 'Bàn 05', area: 'Tầng 1', seats: 4, status: 'EMPTY' };
  it('thật: 409 TABLE_HAS_OPEN_ORDER -> thông báo rõ + link-open-existing-order tới đơn details.ma_don_hang', async () => {
    route('POST', '/tables/5/open', () => fail(409, 'TABLE_HAS_OPEN_ORDER', 'Bàn đã có đơn đang mở', { ma_don_hang: 41 }));
    const user = userEvent.setup();
    render(<MemoryRouter><OpenTableDialog table={T} actor={SERVER} ordersBase="/phuc-vu/don-mon" bookingsPath="/phuc-vu/dat-ban" onClose={() => {}} onOpened={() => {}} /></MemoryRouter>);
    await user.click(screen.getByTestId('btn-confirm-open-table'));
    expect(await screen.findByTestId('open-table-error')).toHaveTextContent('Bàn đã có đơn đang mở.');
    expect(screen.getByTestId('link-open-existing-order')).toHaveAttribute('href', '/phuc-vu/don-mon/41');
    expect(calls.at(-1).body).toEqual({ so_khach: 2 });
  });

  it('thật: TABLE_RESERVED (link nhận bàn), TABLE_UNAVAILABLE, TABLE_CLEANING, CAPACITY_EXCEEDED (giữ câu backend)', async () => {
    const cases = [
      [409, 'TABLE_RESERVED', 'x', /đã được đặt trước.*check-in/],
      [409, 'TABLE_UNAVAILABLE', 'x', /bảo trì/],
      [409, 'TABLE_CLEANING', 'x', /chờ dọn/],
      [400, 'CAPACITY_EXCEEDED', 'Bàn chỉ chứa tối đa 4 người', /^Bàn chỉ chứa tối đa 4 người$/],
    ];
    for (const [status, code, msg, re] of cases) {
      routes = [];
      route('POST', '/tables/5/open', () => fail(status, code, msg));
      await expect(openTable('5', { guests: 2 }, SERVER)).rejects.toMatchObject({ status, code, message: expect.stringMatching(re) });
    }
    routes = [];
    route('POST', '/tables/5/open', () => fail(409, 'TABLE_RESERVED', 'x'));
    const user = userEvent.setup();
    render(<MemoryRouter><OpenTableDialog table={T} actor={SERVER} ordersBase="/phuc-vu/don-mon" bookingsPath="/phuc-vu/dat-ban" onClose={() => {}} onOpened={() => {}} /></MemoryRouter>);
    await user.click(screen.getByTestId('btn-confirm-open-table'));
    expect(await screen.findByTestId('link-check-in-booking')).toHaveAttribute('href', '/phuc-vu/dat-ban');
  });

  it('mô phỏng: bàn A03 đã có đơn mở -> cùng thông báo và link tới đơn đang mở', async () => {
    setApiMode('mock');
    const user = userEvent.setup();
    render(<MemoryRouter><OpenTableDialog table={{ id: 'A03', name: 'Bàn A03', area: 'Khu A', seats: 6, status: 'SERVING' }} actor={USERS.server} ordersBase="/phuc-vu/don-mon" bookingsPath="/phuc-vu/dat-ban" onClose={() => {}} onOpened={() => {}} /></MemoryRouter>);
    await user.click(screen.getByTestId('btn-confirm-open-table'));
    expect(await screen.findByTestId('open-table-error')).toHaveTextContent('Bàn đã có đơn đang mở.');
    expect(screen.getByTestId('link-open-existing-order').getAttribute('href')).toMatch(/^\/phuc-vu\/don-mon\/o-/);
  });
});
