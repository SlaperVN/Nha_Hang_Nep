// Đợt F8–F10 (sau lần chạy thật final6 + backend v5):
// F8 hiện SỐ BÀN (từ ten_ban), không hiện ma_ban nội bộ; F9 thu ngân ghi "Thu ngân"; F10 ví dụ ô "Số bàn" khớp dữ liệu mẫu.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Route, MemoryRouter } from 'react-router-dom';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setApiMode } from '../apiMode.js';
import { resetRealSessionForTest, setTokens } from './session.js';
import { EVENT_NOTICE, rememberTableNames } from './realtimeEvents.js';
import { tableNo, orderTableNo } from '../../utils/tableCode.js';
import { roleLabelOf } from '../../auth/roles.js';
import { AuthContext } from '../../auth/authContext.js';
import TablesPage from '../../pages/tables/TablesPage.jsx';
import TableDrawer from '../../pages/tables/TableDrawer.jsx';
import { TableFormDialog } from '../../pages/tables/TableDialogs.jsx';
import AccountMenu from '../../layouts/AccountMenu.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import { renderWithRouter, fakeAuth, USERS } from '../../test/utils.jsx';

const ok = (data, status = 200) => ({ status, ok: status < 400, json: async () => ({ success: true, data }) });
const fail = (status, code, message) => ({ status, ok: false, json: async () => ({ success: false, error: { code, message } }) });
let routes;
const route = (method, path, handler) => routes.push({ method, path, handler });
const CASHIER = { ...USERS.server, id: '9', username: 'thungan01', fullName: 'Thu Ngân', backendRole: 'THU_NGAN' };

beforeEach(() => {
  localStorage.clear();
  resetRealSessionForTest();
  setApiMode('mock');
  routes = [];
  vi.stubGlobal('fetch', vi.fn(async (url, init = {}) => {
    const path = new URL(String(url), 'http://x').pathname.replace('/api/v1', '');
    const r = routes.find((x) => x.method === (init.method ?? 'GET') && x.path === path);
    return r ? r.handler() : fail(404, 'ROUTE_NOT_FOUND', `Không có route ${init.method} ${path}`);
  }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  setApiMode('mock');
});

describe('F8 — hiện số bàn, không hiện ma_ban', () => {
  it('tableNo / orderTableNo: "Bàn 08" -> "08"; mock (id = số bàn) giữ nguyên; thiếu tên mới dùng id', () => {
    expect(tableNo({ id: '2', name: 'Bàn 08' })).toBe('08');
    expect(tableNo({ id: 'A03', name: 'Bàn A03' })).toBe('A03');
    expect(tableNo({ id: '2', name: '' })).toBe('2');
    expect(orderTableNo({ table: '2', tableName: 'Bàn 08' })).toBe('08');
    expect(orderTableNo({ tableId: '2', tableName: 'Bàn 08' })).toBe('08');
  });

  it('sơ đồ bàn (thật): bàn id="2", tên "Bàn 08" -> thẻ, ô thống kê và nhãn đọc màn hình ghi "08", không ghi "2"', async () => {
    setApiMode('real');
    setTokens({ accessToken: 'acc', refreshToken: 'r' });
    const row = {
      ma_ban: 2, ten_ban: 'Bàn 08', suc_chua: 4, trang_thai_ban: 'CHO_DON_DEP', vi_tri: null, ma_khu_vuc: 1, ten_khu_vuc: 'Khu A', tang: 1,
      ma_don_dang_mo: null, tien_don_hien_tai: null, so_khach_hien_tai: null, thoi_gian_bat_dau_ngoi: null, so_phut_da_ngoi: null, ma_phuc_vu_phu_trach: null, ten_phuc_vu: null,
    };
    route('GET', '/tables/map', () => ok([row]));
    route('GET', '/orders', () => ok([]));
    route('GET', '/tables', () => ok([]));
    route('GET', '/areas', () => ok([]));
    const user = userEvent.setup();
    renderWithRouter(<Route path="/phuc-vu/so-do-ban" element={<TablesPage title="Sơ đồ bàn" ordersBase="/phuc-vu/don-mon" payBase="/phuc-vu/thanh-toan" />} />, { path: '/phuc-vu/so-do-ban', auth: fakeAuth(USERS.server) });
    const card = await screen.findByTestId('table-card');
    expect(card).toHaveAttribute('data-table-id', '2'); // id vẫn dùng cho thao tác nội bộ
    expect(within(card).getByRole('heading', { level: 3 })).toHaveTextContent(/^08$/);
    expect(within(card).getByTestId('btn-table-detail')).toHaveAttribute('aria-label', 'Xem chi tiết bàn 08');
    expect(screen.getByTestId('stat-CLEANING')).toHaveTextContent('08');
    expect(screen.getByTestId('stat-CLEANING')).not.toHaveTextContent(/\b2\b/);
    // Ngăn chi tiết: tiêu đề và hộp đổi trạng thái cũng ghi số bàn.
    await user.click(within(card).getByTestId('btn-table-detail'));
    const drawer = await screen.findByTestId('table-drawer');
    expect(drawer).toHaveTextContent('Bàn 08');
    await user.click(within(drawer).getByTestId('btn-update-status'));
    expect(await screen.findByText(/Bàn 08 · Khu A/)).toBeInTheDocument();
    expect(screen.queryByText(/Bàn 2 /)).toBeNull();
  });

  it('ngăn chi tiết: mã QR ghi "Bàn 08 · Quét để gọi món"', () => {
    const t = { id: '2', name: 'Bàn 08', code: '08', area: 'Khu A', floor: 'Tầng 1', seats: 4, status: 'EMPTY', guests: 0, qr: 'qr-hex', note: '', reservation: null, order: null };
    render(<MemoryRouter><TableDrawer table={t} manage onClose={() => {}} onAction={() => {}} ordersBase="/quan-ly/don-hang" payBase="/quan-ly/thanh-toan" /></MemoryRouter>);
    expect(screen.getByTestId('table-drawer')).toHaveTextContent('Bàn 08 · Quét để gọi món');
    expect(screen.getByTestId('table-drawer')).not.toHaveTextContent('Bàn 2 ');
  });

  it('toast socket: payload chỉ có ma_ban -> tra tên bàn đã tải; chưa biết tên thì không hiện ma_ban', () => {
    // ma_ban 31 chưa có trong bảng tên (bảng tên là trạng thái chung của module, test sơ đồ bàn đã nạp ma_ban 2).
    expect(EVENT_NOTICE['table:freed'].text({ ma_ban: 31 })).toBe('Một bàn vừa thanh toán, chờ dọn.');
    rememberTableNames([{ id: '31', name: 'Bàn 08' }]);
    expect(EVENT_NOTICE['table:freed'].text({ ma_ban: 31 })).toBe('Bàn 08 đã thanh toán, chờ dọn.');
    expect(EVENT_NOTICE['item:ready'].text({ ma_ban: 31, ten_mon: 'Phở bò' })).toBe('Phở bò đã nấu xong · bàn 08 — mang ra cho khách.');
    expect(EVENT_NOTICE['item:ready'].text({ ma_ban: 99, ten_mon: 'Phở bò' })).toBe('Phở bò đã nấu xong — mang ra cho khách.');
  });
});

describe('F9 — thu ngân ghi "Thu ngân", không phải "Nhân viên phục vụ"', () => {
  it('nhãn vai trò ở menu tài khoản (thanh bên/đầu trang) và nhãn đầu trang', () => {
    expect(roleLabelOf(CASHIER)).toBe('Thu ngân');
    expect(roleLabelOf(USERS.server)).toBe('Nhân viên phục vụ');
    const { unmount } = render(<MemoryRouter><AccountMenu user={CASHIER} onLogout={() => {}} /></MemoryRouter>);
    expect(document.body).toHaveTextContent('Thu ngân');
    expect(document.body).not.toHaveTextContent('Nhân viên phục vụ');
    unmount();
    render(
      <AuthContext.Provider value={{ user: CASHIER }}>
        <PageHeader eyebrow="Nhân viên phục vụ · Sơ đồ bàn" title="Sơ đồ bàn" />
      </AuthContext.Provider>,
    );
    expect(screen.getByText('Thu ngân · Sơ đồ bàn')).toBeInTheDocument();
  });

  it('Phục vụ vẫn ghi "Nhân viên phục vụ"', () => {
    render(
      <AuthContext.Provider value={{ user: USERS.server }}>
        <PageHeader eyebrow="Nhân viên phục vụ · Sơ đồ bàn" title="Sơ đồ bàn" />
      </AuthContext.Provider>,
    );
    expect(screen.getByText('Nhân viên phục vụ · Sơ đồ bàn')).toBeInTheDocument();
  });
});

describe('F10 — ô "Số bàn" khi tạo bàn', () => {
  const MANAGER = { id: '1', role: 'MANAGER', fullName: 'Quản lý' };
  it('backend thật: ví dụ "05" và báo trước sẽ lưu thành "Bàn 05"; mô phỏng giữ ví dụ A07 (dữ liệu mẫu A01–B06)', async () => {
    setApiMode('real');
    setTokens({ accessToken: 'acc', refreshToken: 'r' });
    route('GET', '/areas', () => ok([{ ma_khu_vuc: 1, ten_khu_vuc: 'Tầng 1', tang: 1 }]));
    const { unmount } = render(<MemoryRouter><TableFormDialog tables={[]} actor={MANAGER} onClose={() => {}} onDone={() => {}} /></MemoryRouter>);
    const input = await screen.findByTestId('input-table-id');
    expect(input).toHaveAttribute('placeholder', 'Ví dụ: 05');
    expect(document.body).toHaveTextContent('Nhập 05 sẽ lưu thành “Bàn 05”.');
    unmount();
    setApiMode('mock');
    render(<MemoryRouter><TableFormDialog tables={[]} actor={MANAGER} onClose={() => {}} onDone={() => {}} /></MemoryRouter>);
    expect(await screen.findByTestId('input-table-id')).toHaveAttribute('placeholder', 'Ví dụ: A07');
  });

  it('câu báo lỗi số bàn sai định dạng: thật ví dụ 05, mô phỏng ví dụ A07', async () => {
    const { validateTableInput } = await import('../tableOps.js');
    setApiMode('real');
    expect(validateTableInput({ id: 'x', area: 'Khu A', seats: '4' }, { tables: [], areas: [{ id: 'Khu A' }] }).id).toBe('Số bàn gồm 2–6 chữ cái hoặc chữ số, ví dụ 05.');
    setApiMode('mock');
    expect(validateTableInput({ id: 'x', area: 'Khu A', seats: '4' }, { tables: [], areas: [{ id: 'Khu A' }] }).id).toBe('Số bàn gồm 2–6 chữ cái hoặc chữ số, ví dụ A07.');
  });
});
