// Đợt nối web với API backend v5 (hợp đồng thiết kế): nhận bàn bằng QR, tồn kho theo số phần, khách check-in QR đặt bàn,
// thu ngân chỉ đọc, phiếu bếp HOAN_THANH còn món chưa phục vụ. Mô phỏng + chế độ thật (fetch GIẢ theo đúng tên trường hợp đồng).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Route } from 'react-router-dom';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setApiMode } from '../apiMode.js';
import { resetRealSessionForTest, setTokens, setTableSession, getTableSession } from './session.js';
import { toKitchenTickets } from './adapters.js';
import { stockError } from './orders.js';
import * as realMenu from './menu.js';
import * as tables from '../tables.js';
import * as orders from '../orders.js';
import * as admin from '../admin.js';
import * as bookings from '../bookings.js';
import { showStockLabel, LOW_STOCK, currentDishes } from '../menu.js';
import { setMockNow } from '../clock.js';
import { isReadOnlyStaff } from '../../auth/readOnly.js';
import QrLayout from '../../pages/qr/QrLayout.jsx';
import StaffOrdersPage from '../../pages/server/StaffOrdersPage.jsx';
import TableDrawer from '../../pages/tables/TableDrawer.jsx';
import { renderWithRouter, fakeAuth, USERS } from '../../test/utils.jsx';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const ok = (data, status = 200) => ({ status, ok: status < 400, json: async () => ({ success: true, data }) });
const fail = (status, code, message, details) => ({ status, ok: false, json: async () => ({ success: false, error: { code, message, ...(details ? { details } : {}) } }) });
const MANAGER = { id: 'u-quanly01', role: 'MANAGER', fullName: 'Quản lý' };
const CUSTOMER = { id: 'u-khach01', role: 'CUSTOMER', fullName: 'Nguyễn Linh An', phone: '0900000000' };
let fetchMock;
let calls;
let routes;
const route = (method, path, handler) => routes.push({ method, path, handler });
beforeEach(() => {
  localStorage.clear();
  resetRealSessionForTest();
  setApiMode('mock');
  setMockNow(null);
  calls = [];
  routes = [];
  fetchMock = vi.fn(async (url, init = {}) => {
    const u = new URL(String(url), 'http://x');
    const path = u.pathname.replace('/api/v1', '');
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ method: init.method, path, body, headers: init.headers ?? {} });
    const r = routes.find((x) => x.method === init.method && (x.path instanceof RegExp ? x.path.test(path) : x.path === path));
    return r ? r.handler({ body, path }) : fail(404, 'ROUTE_NOT_FOUND', `Không có route ${init.method} ${path}`);
  });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  setMockNow(null);
});

describe('A1 — khách tự nhận bàn bằng QR', () => {
  it('mô phỏng: bàn Trống nhận được (giữ 10 phút như QR_NHAN_CHO_PHUT mặc định); đặt trước / đang dọn / đang có khách -> 409 rõ lý do', async () => {
    const a01 = (await tables.getTableByQr('QR-BAN-01'));
    expect(a01.status).toBe('EMPTY');
    const r = await tables.claimTable(a01.id);
    expect(r).toMatchObject({ claimed: true, holdMinutes: 10 });
    expect((await tables.getTableByQr('QR-BAN-01')).status).toBe('SERVING');
    await expect(tables.claimTable('A06')).rejects.toMatchObject({ status: 409, code: 'TABLE_RESERVED', message: 'Bàn đã được đặt trước.' });
    await expect(tables.claimTable('B03')).rejects.toMatchObject({ status: 409, code: 'TABLE_CLEANING', message: 'Bàn đang dọn.' });
    await expect(tables.claimTable('A03')).rejects.toMatchObject({ status: 409, code: 'TABLE_OCCUPIED', message: 'Bàn đã có người.' });
  });

  it('thật: POST /public/table-session/claim bằng table token; lỗi 409/403 đổi sang câu rõ; backend v4 chưa có route thì coi như đã nhận', async () => {
    setApiMode('real');
    setTableSession('5', { tableToken: 'tbl-5', code: 'abc123', at: Date.now() });
    route('POST', '/public/table-session/claim', () => ok({ ma_ban: 5, ten_ban: 'Bàn 05', thoi_gian_nhan_cho: '2026-11-21T12:00:00Z', da_nhan: true, giu_cho_phut: 10 }));
    expect(await tables.claimTable('5')).toMatchObject({ claimed: true, holdMinutes: 10, claimedAt: '2026-11-21T12:00:00Z', tableName: 'Bàn 05' });
    expect(calls[0].headers.Authorization).toBe('Bearer tbl-5');
    expect(getTableSession('5')).toMatchObject({ claimed: true, holdMinutes: 10 });
    for (const [status, code, msg] of [[409, 'TABLE_OCCUPIED', 'Bàn đã có người.'], [409, 'TABLE_RESERVED', 'Bàn đã được đặt trước.'], [409, 'TABLE_CLEANING', 'Bàn đang dọn.'], [403, 'TABLE_UNAVAILABLE', 'Bàn đang tạm ngưng phục vụ.']]) {
      routes = [];
      route('POST', '/public/table-session/claim', () => fail(status, code, 'x'));
      await expect(tables.claimTable('5')).rejects.toMatchObject({ status, code, message: msg });
    }
    routes = [];
    await expect(tables.claimTable('5')).resolves.toMatchObject({ claimed: true, legacy: true, holdMinutes: null });
  });

  it('giao diện QR (thật): bàn chưa có đơn -> "Nhận bàn" -> báo giữ chỗ; 409 -> báo lỗi, không cho đặt món', async () => {
    setApiMode('real');
    route('GET', '/public/qr/abc123', () => ok({ table_token: 'tbl-5', ma_ban: 5, ten_ban: 'Bàn 05', existing_order_id: null }));
    route('GET', '/public/table-session/order', () => ok({ order: null, items: [] }));
    route('POST', '/public/table-session/claim', () => ok({ ma_ban: 5, ten_ban: 'Bàn 05', da_nhan: true, giu_cho_phut: 15 }));
    const user = userEvent.setup();
    renderWithRouter(
      <Route path="/qr/:code" element={<QrLayout />}>
        <Route index element={<p data-testid="qr-menu">Thực đơn</p>} />
      </Route>,
      { path: '/qr/abc123' },
    );
    const box = await screen.findByTestId('qr-table-closed');
    expect(box).toHaveAttribute('data-table-status', 'EMPTY');
    expect(screen.queryByTestId('qr-menu')).toBeNull();
    await user.click(screen.getByTestId('btn-claim-table'));
    expect(await screen.findByTestId('qr-claimed')).toHaveTextContent('Bàn được giữ 15 phút nếu chưa gọi món.');
    expect(screen.getByTestId('qr-menu')).toBeInTheDocument();
  });

  it('giao diện QR (thật): bàn đã có người -> thông báo rõ, gợi ý gọi nhân viên, không hiện thực đơn', async () => {
    setApiMode('real');
    route('GET', '/public/qr/abc123', () => ok({ table_token: 'tbl-5', ma_ban: 5, ten_ban: 'Bàn 05', existing_order_id: null }));
    route('GET', '/public/table-session/order', () => ok({ order: null, items: [] }));
    route('POST', '/public/table-session/claim', () => fail(409, 'TABLE_OCCUPIED', 'Ban da co nguoi'));
    const user = userEvent.setup();
    renderWithRouter(
      <Route path="/qr/:code" element={<QrLayout />}>
        <Route index element={<p data-testid="qr-menu">Thực đơn</p>} />
      </Route>,
      { path: '/qr/abc123' },
    );
    await user.click(await screen.findByTestId('btn-claim-table'));
    const err = await screen.findByTestId('qr-claim-error');
    expect(err).toHaveTextContent('Bàn đã có người.');
    expect(err).toHaveTextContent('gọi nhân viên');
    expect(screen.queryByTestId('qr-menu')).toBeNull();
    expect(screen.queryByTestId('btn-claim-table')).toBeNull();
  });
});

describe('A2 — tồn kho theo số phần (so_luong_ton)', () => {
  it('nhãn "Còn X phần" chỉ khi 1..5; null = không giới hạn', () => {
    expect(LOW_STOCK).toBe(5);
    expect([null, 0, 1, 5, 6].map((stock) => showStockLabel({ stock }))).toEqual([false, false, true, true, false]);
  });

  it('mô phỏng: Quản lý đặt số phần; đặt vượt -> 409 OUT_OF_STOCK, giỏ không bị trừ; đặt đủ -> trừ kho, về 0 thì Hết món', async () => {
    const dish = currentDishes().find((d) => d.id === 'm-com-nieu');
    await admin.updateDish('m-com-nieu', { name: dish.name, price: String(dish.price), categoryId: dish.categoryId, description: '', stock: '2' }, MANAGER);
    expect(currentDishes().find((d) => d.id === 'm-com-nieu')).toMatchObject({ stock: 2, status: 'AVAILABLE' });
    await expect(orders.placeTableOrder({ tableId: 'A03', items: [{ dishId: 'm-com-nieu', name: dish.name, qty: 2 }, { dishId: 'm-com-nieu', name: dish.name, qty: 1 }] }, { idempotencyKey: 'k1' }))
      .rejects.toMatchObject({ status: 409, code: 'OUT_OF_STOCK', message: `Món ${dish.name} chỉ còn 2 phần.`, details: { dishId: 'm-com-nieu', remaining: 2 } });
    expect(currentDishes().find((d) => d.id === 'm-com-nieu').stock).toBe(2);
    await orders.placeTableOrder({ tableId: 'A03', items: [{ dishId: 'm-com-nieu', name: dish.name, qty: 2 }] }, { idempotencyKey: 'k2' });
    expect(currentDishes().find((d) => d.id === 'm-com-nieu')).toMatchObject({ stock: 0, status: 'SOLD_OUT' });
    // Ô trống = không giới hạn; số sai bị chặn.
    await expect(admin.updateDish('m-com-nieu', { name: dish.name, price: String(dish.price), categoryId: dish.categoryId, stock: '-1' }, MANAGER)).rejects.toMatchObject({ details: { fields: { stock: expect.any(String) } } });
    await admin.updateDish('m-com-nieu', { name: dish.name, price: String(dish.price), categoryId: dish.categoryId, stock: '' }, MANAGER);
    expect(currentDishes().find((d) => d.id === 'm-com-nieu').stock).toBeNull();
  });

  it('thật: PATCH /menu/items/:id gửi so_luong_ton (số hoặc null); lỗi đặt món 409 OUT_OF_STOCK / DISH_UNAVAILABLE dùng details { ma_mon_an, con_lai }', async () => {
    setApiMode('real');
    setTokens({ accessToken: 'acc', refreshToken: 'r' });
    route('PATCH', '/menu/items/4', ({ body }) => ok({ ma_mon_an: 4, ma_danh_muc: 1, ten_mon_an: body.ten_mon_an, don_gia: body.don_gia, so_luong_ton: body.so_luong_ton, trang_thai_phuc_vu: 'CON_BAN' }));
    await admin.updateDish('4', { name: 'Bún chả', price: '68000', categoryId: 'dm-1', description: '', stock: '3' }, MANAGER);
    expect(calls.at(-1).body).toMatchObject({ so_luong_ton: 3 });
    await admin.updateDish('4', { name: 'Bún chả', price: '68000', categoryId: 'dm-1', description: '', stock: '' }, MANAGER);
    expect(calls.at(-1).body.so_luong_ton).toBeNull();
    // tên món lấy từ thực đơn vừa tải
    route('GET', '/menu', () => ok([{ ma_mon_an: 4, ma_danh_muc: 1, ten_danh_muc: 'Món chính', ten_mon_an: 'Bún chả Hà Nội', don_gia: '68000', trang_thai_phuc_vu: 'CON_BAN', so_luong_ton: 1 }]));
    const menu = await realMenu.fetchMenu();
    expect(menu.dishes[0]).toMatchObject({ stock: 1, status: 'AVAILABLE' });
    const { ApiError } = await import('../client.js');
    const e1 = stockError(new ApiError(409, 'OUT_OF_STOCK', 'x', { ma_mon_an: 4, con_lai: 1 }));
    expect(e1).toMatchObject({ code: 'OUT_OF_STOCK', message: 'Món Bún chả Hà Nội chỉ còn 1 phần. Vui lòng giảm số lượng trong giỏ.', details: { dishId: '4', remaining: 1 } });
    const e2 = stockError(new ApiError(409, 'DISH_UNAVAILABLE', 'x', { ma_mon_an: 4, con_lai: 0 }));
    expect(e2.message).toBe('Món Bún chả Hà Nội đã hết. Vui lòng bỏ khỏi giỏ hoặc chọn món khác.');
    // Qua đường đặt món thật: POST /orders trả 409 -> lỗi đã dịch
    setTableSession('5', { tableToken: 'tbl-5', code: 'abc123', at: Date.now() });
    route('POST', '/orders', () => fail(409, 'OUT_OF_STOCK', 'Khong du', { ma_mon_an: 4, con_lai: 1 }));
    await expect(orders.placeTableOrder({ tableId: '5', items: [{ dishId: '4', name: 'Bún chả Hà Nội', qty: 2 }], source: 'QR' }, { idempotencyKey: 'k' })).rejects.toMatchObject({ code: 'OUT_OF_STOCK', message: expect.stringContaining('chỉ còn 1 phần') });
  });
});

describe('A3 — khách đặt bàn quét QR để nhận bàn', () => {
  it('mô phỏng: đúng bàn, trong 30 phút -> nhận bàn; QR sai, bàn khác, đến sớm, chưa đăng nhập -> lỗi rõ; nhận lại -> alreadyCheckedIn', async () => {
    setMockNow('2026-10-28T19:30:00+07:00');
    const near = await bookings.createBooking({ date: '2026-10-28', time: '19:45', guests: 2, name: 'Nguyễn Linh An', phone: '0900000000', purpose: 'Ăn thường' }, CUSTOMER);
    const qr = tables.findTableNow(near.tableId).qr;
    await expect(bookings.checkInByQr('QR-KHONG-CO', CUSTOMER)).rejects.toMatchObject({ status: 404, code: 'QR_INVALID' });
    // Bàn mà khách KHÔNG có lượt đặt nào (dữ liệu mẫu có sẵn vài lượt đặt của khach01 ở bàn khác).
    const mineTables = new Set((await bookings.getMyBookings(CUSTOMER)).map((b) => b.tableId));
    const other = tables.allTablesNow().find((t) => !mineTables.has(t.id));
    await expect(bookings.checkInByQr(other.qr, CUSTOMER)).rejects.toMatchObject({ status: 404, code: 'NO_BOOKING_FOR_TABLE', message: expect.stringContaining('chưa có lượt đặt của bạn') });
    await expect(bookings.checkInByQr(qr, null)).rejects.toMatchObject({ status: 401 });
    // 19:00 là sớm 45 phút so với hẹn 19:45 (> 30 phút) -> chưa cho nhận.
    setMockNow('2026-10-28T19:00:00+07:00');
    await expect(bookings.checkInByQr(qr, CUSTOMER)).rejects.toMatchObject({ status: 400, code: 'TOO_EARLY_TO_CHECK_IN' });
    setMockNow('2026-10-28T19:30:00+07:00');
    const done = await bookings.checkInByQr(qr.toLowerCase(), CUSTOMER);
    expect(done).toMatchObject({ id: near.id, status: 'CHECKED_IN', alreadyCheckedIn: false });
    expect(tables.findTableNow(near.tableId).status).toBe('SERVING');
    expect(await bookings.checkInByQr(qr, CUSTOMER)).toMatchObject({ id: near.id, alreadyCheckedIn: true });
  });

  it('thật: POST /bookings/check-in-qr { ma_xac_thuc_qr }; da_nhan_truoc_do; lỗi 404/400 đổi sang câu rõ', async () => {
    setApiMode('real');
    setTokens({ accessToken: 'acc', refreshToken: 'r' });
    const ROW = { ma_dat_ban: 7, ma_tai_khoan: 21, ten_khach: 'Khách', so_dien_thoai: '0900000001', ma_ban: 5, so_nguoi: 2, thoi_gian_hen: '2026-11-22T12:00:00Z', trang_thai_dat_ban: 'DA_NHAN_BAN', ten_ban: 'Bàn 05' };
    route('POST', '/bookings/check-in-qr', () => ok({ ...ROW, da_nhan_truoc_do: true }));
    const r = await bookings.checkInByQr('qr-hex-5', CUSTOMER);
    expect(calls.at(-1)).toMatchObject({ method: 'POST', path: '/bookings/check-in-qr', body: { ma_xac_thuc_qr: 'qr-hex-5' } });
    expect(r).toMatchObject({ id: '7', status: 'CHECKED_IN', tableName: 'Bàn 05', alreadyCheckedIn: true });
    for (const [status, code, re] of [[404, 'QR_INVALID', /không hợp lệ/], [404, 'NO_BOOKING_FOR_TABLE', /chưa có lượt đặt của bạn/], [400, 'TOO_EARLY_TO_CHECK_IN', /sớm quá 30 phút/]]) {
      routes = [];
      route('POST', '/bookings/check-in-qr', () => fail(status, code, 'x'));
      await expect(bookings.checkInByQr('qr', CUSTOMER)).rejects.toMatchObject({ status, code, message: expect.stringMatching(re) });
    }
    routes = [];
    route('POST', '/bookings/check-in-qr', () => fail(401, 'UNAUTHORIZED', 'Phiên đăng nhập đã hết hạn'));
    route('POST', '/auth/refresh', () => fail(401, 'UNAUTHORIZED', 'x'));
    await expect(bookings.checkInByQr('qr', CUSTOMER)).rejects.toMatchObject({ status: 401 });
    await expect(bookings.checkInByQr('qr', null)).rejects.toMatchObject({ status: 401, code: 'LOGIN_REQUIRED' });
  });
});

describe('A4 — thu ngân chỉ đọc', () => {
  const CASHIER = { ...USERS.server, id: '9', username: 'thungan01', fullName: 'Thu Ngân', backendRole: 'THU_NGAN' };
  it('nhận biết THU_NGAN; danh sách đơn không có "Tạo đơn mới" cho thu ngân, Phục vụ vẫn có', async () => {
    expect(isReadOnlyStaff(CASHIER)).toBe(true);
    expect(isReadOnlyStaff(USERS.server)).toBe(false);
    const view = renderWithRouter(<Route path="/phuc-vu/don-mon" element={<StaffOrdersPage base="/phuc-vu/don-mon" />} />, { path: '/phuc-vu/don-mon', auth: fakeAuth(CASHIER) });
    await screen.findByTestId('staff-orders-page').catch(() => null);
    await waitFor(() => expect(document.body.textContent).toMatch(/Đơn|đơn/));
    expect(screen.queryByTestId('btn-create-order')).toBeNull();
    view.unmount();
    renderWithRouter(<Route path="/phuc-vu/don-mon" element={<StaffOrdersPage base="/phuc-vu/don-mon" />} />, { path: '/phuc-vu/don-mon', auth: fakeAuth(USERS.server) });
    expect(await screen.findByTestId('btn-create-order')).toBeInTheDocument();
  });

  it('ngăn chi tiết bàn: thu ngân không có nút đổi trạng thái, chuyển, gộp bàn', () => {
    const t = { id: '5', name: 'Bàn 05', area: 'Tầng 1', floor: 'Tầng 1', seats: 4, status: 'SERVING', guests: 2, qr: null, note: '', reservation: null, order: { id: '12', code: 'DH-12', status: 'NEW', total: 100000, createdAt: '2026-11-21T03:00:00Z' } };
    const { unmount } = render(<MemoryRouter><TableDrawer table={t} readOnly onClose={() => {}} onAction={() => {}} ordersBase="/phuc-vu/don-mon" payBase="/phuc-vu/thanh-toan" /></MemoryRouter>);
    expect(screen.queryByTestId('btn-update-status')).toBeNull();
    expect(screen.queryByTestId('btn-transfer')).toBeNull();
    expect(screen.getByTestId('read-only-note')).toHaveTextContent('Thu ngân chỉ xem');
    unmount();
    render(<MemoryRouter><TableDrawer table={t} onClose={() => {}} onAction={() => {}} ordersBase="/phuc-vu/don-mon" payBase="/phuc-vu/thanh-toan" /></MemoryRouter>);
    expect(screen.getByTestId('btn-update-status')).toBeInTheDocument();
  });
});

describe('A5 — phiếu bếp HOAN_THANH còn món DA_XONG chưa phục vụ', () => {
  const ticket = (id, phieu, mon) => ({ ma_phieu_bep: id, ma_don_hang: 12, ma_don: 'DH-12', ten_tram: 'Bếp nóng', trang_thai_phieu_bep: phieu, lan_gui: 1, thoi_gian_tao: '2026-11-21T03:00:00Z', ten_ban: 'Bàn 05', loai_don: 'TAI_BAN', danh_sach_mon: mon.map((s, i) => ({ ma_chi_tiet_don_hang: id * 10 + i, ten_mon: `Món ${i}`, so_luong: 1, trang_thai: s })) });
  it('HOAN_THANH còn món DA_XONG -> cột Sẵn sàng; phục vụ hết (DA_PHUC_VU / DA_HUY) -> rời màn bếp', () => {
    const list = toKitchenTickets([
      ticket(1, 'DANG_CHE_BIEN', ['DANG_NAU', 'CHO_NAU']),
      ticket(2, 'HOAN_THANH', ['DA_XONG', 'DA_PHUC_VU']),
      ticket(3, 'HOAN_THANH', ['DA_PHUC_VU', 'DA_HUY']),
      ticket(4, 'CHO_TIEP_NHAN', ['CHO_NAU']),
    ]);
    expect(list.map((t) => [t.ticketNo, t.status])).toEqual([[1, 'PREPARING'], [2, 'READY'], [4, 'NEW']]);
    expect(toKitchenTickets([ticket(3, 'HOAN_THANH', ['DA_PHUC_VU'])])).toEqual([]);
  });
});

describe('A3 — mã QR thật giữ nguyên chữ hoa/thường', () => {
  it('qrTokenOf tách mã khỏi đường dẫn, không đổi chữ hoa/thường (ma_xac_thuc_qr có phân biệt)', async () => {
    const { qrTokenOf, tableCodeOf } = await import('../../utils/tableCode.js');
    expect(qrTokenOf(' https://nep.vn/qr/e4b1c9aF/don ')).toBe('e4b1c9aF');
    expect(qrTokenOf('e4b1c9af')).toBe('e4b1c9af');
    // tableCodeOf (mã in trên tem, dạng QR-BAN-05) vẫn viết hoa như cũ.
    expect(tableCodeOf('qr-ban-05')).toBe('QR-BAN-05');
  });
});

describe('2b — backend v5: đặt món đã hết trả 409 DISH_UNAVAILABLE (trước là 400 BUSINESS_RULE_VIOLATION)', () => {
  it('đúng câu và details của pg-error-map v5 (NE001/NE002); tên món lấy từ câu báo khi thực đơn chưa tải', async () => {
    setApiMode('real');
    setTableSession('5', { tableToken: 'tbl-5', code: 'abc123', at: Date.now() });
    route('POST', '/orders', () => fail(409, 'DISH_UNAVAILABLE', 'Món "Chả cá Lã Vọng" hiện đã hết hoặc tạm ngưng phục vụ.', { con_lai: 0, ma_mon_an: 77 }));
    const e = await orders.placeTableOrder({ tableId: '5', items: [{ dishId: '77', name: 'Chả cá Lã Vọng', qty: 1 }], source: 'QR' }, { idempotencyKey: 'k77' }).catch((x) => x);
    expect(e).toMatchObject({ status: 409, code: 'DISH_UNAVAILABLE', message: 'Món Chả cá Lã Vọng đã hết. Vui lòng bỏ khỏi giỏ hoặc chọn món khác.', details: { dishId: '77', remaining: 0 } });
    routes = [];
    route('POST', '/orders', () => fail(409, 'OUT_OF_STOCK', 'Món "Chả cá Lã Vọng" chỉ còn 2 phần, không đủ 3 phần.', { con_lai: 2, ma_mon_an: 77 }));
    const e2 = await orders.placeTableOrder({ tableId: '5', items: [{ dishId: '77', name: 'Chả cá Lã Vọng', qty: 3 }], source: 'QR' }, { idempotencyKey: 'k78' }).catch((x) => x);
    expect(e2.message).toBe('Món Chả cá Lã Vọng chỉ còn 2 phần. Vui lòng giảm số lượng trong giỏ.');
  });
});
