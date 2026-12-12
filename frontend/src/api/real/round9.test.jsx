// final8 — 8 ý kiến tester (backend v6, hợp đồng backend-nhom/API-BO-SUNG-V6.md). Mô phỏng + chế độ thật (fetch GIẢ, đúng tên trường hợp đồng).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route } from 'react-router-dom';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setApiMode } from '../apiMode.js';
import { resetRealSessionForTest, setTokens, setTableSession } from './session.js';
import * as auth from '../auth.js';
import * as orders from '../orders.js';
import * as payments from '../payments.js';
import * as admin from '../admin.js';
import { getNotifications } from '../kitchen.js';
import { guestCancelItem, guestCancelOrder, guestUpdateQty, guestAddItems, canGuestCancelOrder } from '../guestOrders.js';
import { getTableSlots, createBooking } from '../bookings.js';
import { openTable, orderForTable } from '../staffTables.js';
import { findTableNow } from '../tables.js';
import { currentDishes } from '../menu.js';
import { setMockNow } from '../clock.js';
import { toTable } from './adapters.js';
import { slotQuery } from './bookings.js';
import RegisterPage from '../../pages/auth/RegisterPage.jsx';
import DishCard from '../../components/DishCard.jsx';
import TableQrPayment from '../../pages/payments/TableQrPayment.jsx';
import TableSlotMap from '../../pages/bookings/TableSlotMap.jsx';
import TableDrawer from '../../pages/tables/TableDrawer.jsx';
import { GuestItemActions, GuestCancelOrder } from '../../pages/orders/GuestOrderActions.jsx';
import { renderWithRouter, USERS } from '../../test/utils.jsx';

const ok = (data, status = 200) => ({ status, ok: status < 400, json: async () => ({ success: true, data }) });
const fail = (status, code, message, details) => ({ status, ok: false, json: async () => ({ success: false, error: { code, message, ...(details ? { details } : {}) } }) });
const SERVER = { id: 'u-phucvu01', role: 'SERVER', fullName: 'Phục vụ' };
const MANAGER = { id: 'u-quanly01', role: 'MANAGER', fullName: 'Quản lý' };
const CUSTOMER = { id: 'u-khach01', role: 'CUSTOMER', fullName: 'Nguyễn Linh An' };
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
  vi.stubGlobal('fetch', vi.fn(async (url, init = {}) => {
    const u = new URL(String(url), 'http://x');
    const path = u.pathname.replace('/api/v1', '');
    const method = init.method ?? 'GET';
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ method, path, search: u.search, body, headers: init.headers ?? {} });
    const r = routes.find((x) => x.method === method && x.path === path);
    return r ? r.handler({ body, path }) : fail(404, 'ROUTE_NOT_FOUND', `Không có route ${method} ${path}`);
  }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  setApiMode('mock');
  setMockNow(null);
});

describe('Ý 1 — đăng ký chặn trùng số điện thoại', () => {
  const form = { fullName: 'Người Mới', email: 'moi@example.com', phone: '0900000000', password: 'Abc@12345', confirmPassword: 'Abc@12345' };
  it('mô phỏng: SĐT đã có tài khoản -> 409, lỗi ở ô số điện thoại, không tạo tài khoản', async () => {
    const e = await auth.register(form).catch((x) => x);
    expect(e).toMatchObject({ status: 409, details: { fields: { phone: expect.stringContaining('Số điện thoại này đã được dùng') } } });
    await expect(auth.login({ identifier: 'moi@example.com', password: 'Abc@12345' })).rejects.toMatchObject({ status: 401 });
  });

  it('thật: gửi so_dien_thoai ở cả POST /auth/register/otp và POST /auth/register; 409 DUPLICATE_DATA theo details.field', async () => {
    setApiMode('real');
    route('POST', '/auth/register/otp', ({ body }) => (body.so_dien_thoai === '0911111111' ? fail(409, 'DUPLICATE_DATA', 'Số điện thoại đã được sử dụng', { field: 'so_dien_thoai' }) : ok({ ok: true })));
    await auth.requestRegisterOtp({ identifier: 'an@example.com', phone: '0901 234 567' });
    expect(calls[0].body).toEqual({ identifier: 'an@example.com', so_dien_thoai: '0901234567' });
    await expect(auth.requestRegisterOtp({ identifier: 'an@example.com', phone: '0911111111' })).rejects.toMatchObject({ status: 409, code: 'DUPLICATE_DATA', details: { fields: { phone: expect.stringContaining('Số điện thoại') } } });
    route('POST', '/auth/register', () => fail(409, 'DUPLICATE_DATA', 'Email đã được sử dụng', { field: 'email' }));
    const e = await auth.register({ ...form, phone: '0901234567', otp: '123456' }).catch((x) => x);
    expect(calls.at(-1).body).toMatchObject({ identifier: 'moi@example.com', so_dien_thoai: '0901234567' });
    expect(e.details.fields).toEqual({ email: expect.stringContaining('Email này đã được dùng') });
    expect(calls.some((c) => c.path === '/auth/me')).toBe(false);
  });

  it('màn đăng ký (mô phỏng): trùng SĐT hiện lỗi ngay dưới ô số điện thoại', async () => {
    const user = userEvent.setup();
    renderWithRouter(<Route path="/dang-ky" element={<RegisterPage />} />, { path: '/dang-ky' });
    await user.type(screen.getByTestId('input-fullname'), form.fullName);
    await user.type(screen.getByTestId('input-phone'), form.phone);
    await user.type(screen.getByTestId('input-email'), form.email);
    await user.type(screen.getByTestId('input-password'), form.password);
    await user.type(screen.getByTestId('input-confirm-password'), form.confirmPassword);
    await user.click(screen.getByTestId('btn-register'));
    expect(await screen.findByText('Số điện thoại này đã được dùng cho một tài khoản khác. Hãy đăng nhập hoặc dùng số khác.')).toBeInTheDocument();
    expect(screen.getByTestId('error-message')).toHaveTextContent('Số điện thoại này đã có tài khoản tại Nếp.');
  });
});

describe('Ý 2 — xóa món khỏi giỏ ngay trên màn đặt món', () => {
  it('thẻ món đã có trong giỏ có nút "Xóa khỏi giỏ"; chưa chọn thì không có', async () => {
    const dish = { id: 'd1', name: 'Phở bò', price: 60000, status: 'AVAILABLE', image: '', shortDescription: '', description: '', stock: null };
    const onRemove = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(<MemoryRouter><DishCard dish={dish} variant="menu" onAdd={() => {}} inCart={0} onRemove={onRemove} /></MemoryRouter>);
    expect(screen.queryByTestId('btn-remove-from-cart')).toBeNull();
    rerender(<MemoryRouter><DishCard dish={dish} variant="menu" onAdd={() => {}} inCart={2} onRemove={onRemove} /></MemoryRouter>);
    expect(screen.getByTestId('dish-in-cart')).toHaveTextContent('Đã chọn 2');
    await user.click(screen.getByTestId('btn-remove-from-cart'));
    expect(onRemove).toHaveBeenCalledWith(dish);
  });
});

describe('Ý 3 — khách tại bàn chuyển khoản bằng mã QR / gọi nhân viên thanh toán', () => {
  it('mô phỏng: tạo mã QR đúng tổng hóa đơn, đếm ngược; nhân viên thu tiền -> SUCCESS; gọi nhân viên -> thông báo cho Phục vụ', async () => {
    const p = await payments.startTableQrPayment('A03');
    expect(p).toMatchObject({ status: 'PENDING', amount: expect.any(Number), secondsLeft: 300 });
    expect(p.reference).toContain('TIEN:');
    expect(await payments.startTableQrPayment('A03')).toMatchObject({ paymentId: p.paymentId }); // mã còn hạn thì dùng lại
    await payments.callStaffToPay('A03');
    expect((await getNotifications('SERVER'))[0].text).toContain('Bàn A03 yêu cầu thanh toán');
    await expect(payments.startTableQrPayment('A01')).rejects.toMatchObject({ status: 404 });
  });

  it('thật: nút "Gọi nhân viên thanh toán" gọi POST /public/table-session/request-payment bằng table token; không có form thẻ', async () => {
    setApiMode('real');
    setTableSession('5', { tableToken: 'tbl-5', code: 'QR-BAN-05', at: Date.now() });
    route('POST', '/public/table-session/request-payment', () => ok({ ok: true }));
    const user = userEvent.setup();
    render(<TableQrPayment tableId="5" total={150000} />);
    expect(screen.getByTestId('btn-pay-qr')).toHaveTextContent('Chuyển khoản bằng mã QR');
    expect(document.body.textContent).not.toMatch(/thẻ/i);
    await user.click(screen.getByTestId('btn-call-staff-pay'));
    expect(await screen.findByTestId('staff-called')).toBeInTheDocument();
    expect(calls[0]).toMatchObject({ method: 'POST', path: '/public/table-session/request-payment', headers: { Authorization: 'Bearer tbl-5' } });
  });

  it('thật: theo dõi GET /public/table-session/payments/:id -> nhân viên xác nhận (THANH_CONG) thì báo thành công', async () => {
    setApiMode('real');
    setTableSession('5', { tableToken: 'tbl-5', code: 'QR-BAN-05', at: Date.now() });
    expect(await payments.getTableQrPayment('5', '15').catch((e) => e)).toMatchObject({ status: 404 });
    route('GET', '/public/table-session/payments/15', () => ok({ ma_thanh_toan: 15, ma_don_hang: 33, so_tien: 122472, noi_dung_chuyen_khoan: 'NEP DH-0033', trang_thai: 'THANH_CONG', con_lai_giay: 0 }));
    expect(await payments.getTableQrPayment('5', '15')).toMatchObject({ status: 'SUCCESS', amount: 122472 });
  });
});

describe('Ý 4, 5 — khách hủy / sửa / gọi thêm món còn chờ bếp', () => {
  const openGuestOrder = async () => (await orders.placeTableOrder({ tableId: 'A01', items: [{ dishId: 'm-com-nieu', name: 'Cơm niêu', qty: 2 }, { dishId: 'm-che-sen', name: 'Chè sen', qty: 1 }], source: 'STAFF' }, { idempotencyKey: 'k-g' })).order;

  it('mô phỏng: sửa số lượng, hủy món, gọi thêm món còn chờ; món bếp đã nhận -> ITEM_NOT_PENDING; đơn bàn khác -> 404; hủy cả đơn khi mọi món còn chờ', async () => {
    const o = await openGuestOrder();
    const [com, che] = o.items;
    expect((await guestUpdateQty({ orderId: o.id, itemId: com.id, qty: 3, tableId: 'A01' })).items[0].qty).toBe(3);
    await expect(guestUpdateQty({ orderId: o.id, itemId: com.id, qty: 0, tableId: 'A01' })).rejects.toMatchObject({ status: 400 });
    await expect(guestCancelItem({ orderId: o.id, itemId: com.id, tableId: 'B05' })).rejects.toMatchObject({ status: 404 });
    const after = await guestCancelItem({ orderId: o.id, itemId: che.id, tableId: 'A01' });
    expect(after.items.find((i) => i.id === che.id)).toMatchObject({ status: 'CANCELLED', cancelReason: 'Khách hủy món' });
    const more = await guestAddItems({ orderId: o.id, tableId: 'A01', items: [{ dishId: 'm-che-sen', name: 'Chè sen', qty: 2 }] });
    expect(more.batches).toHaveLength(2);
    expect(canGuestCancelOrder(more)).toBe(true);
    orders.setItemStatusNow(o.id, com.id, 'COOKING');
    await expect(guestCancelItem({ orderId: o.id, itemId: com.id, tableId: 'A01' })).rejects.toMatchObject({ status: 409, code: 'ITEM_NOT_PENDING', message: expect.stringContaining('gọi nhân viên') });
    await expect(guestCancelOrder({ orderId: o.id, tableId: 'A01' })).rejects.toMatchObject({ status: 409, code: 'ORDER_NOT_PENDING' });
  });

  it('mô phỏng: khách hủy cả đơn còn chờ -> đơn Đã hủy, bàn trống lại; gọi thêm vượt tồn -> 409 OUT_OF_STOCK', async () => {
    const o = await openGuestOrder();
    const dish = currentDishes().find((d) => d.id === 'm-che-sen');
    await admin.updateDish('m-che-sen', { name: dish.name, price: String(dish.price), categoryId: dish.categoryId, description: '', stock: '1' }, MANAGER);
    await expect(guestAddItems({ orderId: o.id, tableId: 'A01', items: [{ dishId: 'm-che-sen', name: dish.name, qty: 3 }] })).rejects.toMatchObject({ status: 409, code: 'OUT_OF_STOCK' });
    const done = await guestCancelOrder({ orderId: o.id, tableId: 'A01' });
    expect(done.status).toBe('CANCELLED');
    expect(findTableNow('A01').status).toBe('EMPTY');
  });

  it('thật: table token (khách ngồi bàn) và token khách đăng nhập; đúng endpoint và body của v6; lỗi 409 dịch rõ', async () => {
    setApiMode('real');
    setTableSession('5', { tableToken: 'tbl-5', code: 'QR-BAN-05', at: Date.now() });
    const OV = { ma_don_hang: 12, ma_don: 'DH-0012', loai_don: 'TAI_BAN', trang_thai_don: 'MOI_TAO', tong_tien: 100000 };
    route('PATCH', '/orders/items/101', () => ok({ ok: true, don_hang: OV }));
    route('POST', '/orders/items/101/cancel', () => ok({ ok: true, don_hang: OV }));
    route('POST', '/orders/12/items', () => ok(OV, 201));
    route('POST', '/orders/12/cancel', () => ok({ ok: true, ma_don_hang: 12 }));
    await guestUpdateQty({ orderId: '12', itemId: '101', qty: 3, tableId: '5' });
    expect(calls.at(-1)).toMatchObject({ method: 'PATCH', path: '/orders/items/101', body: { so_luong: 3 }, headers: { Authorization: 'Bearer tbl-5' } });
    await guestCancelItem({ orderId: '12', itemId: '101', tableId: '5' });
    expect(calls.at(-1)).toMatchObject({ method: 'POST', path: '/orders/items/101/cancel', body: {} });
    setTokens({ accessToken: 'acc-k', refreshToken: 'r' });
    await guestAddItems({ orderId: '12', items: [{ dishId: '4', qty: 2, note: ' ít cay ' }] }, CUSTOMER);
    expect(calls.at(-1)).toMatchObject({ path: '/orders/12/items', body: { items: [{ ma_mon_an: 4, so_luong: 2, ghi_chu: 'ít cay' }] }, headers: { Authorization: 'Bearer acc-k' } });
    await guestCancelOrder({ orderId: '12' }, CUSTOMER);
    expect(calls.at(-1)).toMatchObject({ path: '/orders/12/cancel', headers: { Authorization: 'Bearer acc-k' } });
    routes = [];
    route('POST', '/orders/items/101/cancel', () => fail(409, 'ITEM_NOT_PENDING', 'Món đã được bếp nhận'));
    route('POST', '/orders/12/cancel', () => fail(409, 'ORDER_NOT_PENDING', 'x'));
    route('POST', '/orders/12/items', () => fail(409, 'OUT_OF_STOCK', 'Món "Bún chả" chỉ còn 1 phần, không đủ 2 phần.', { ma_mon_an: 4, con_lai: 1 }));
    await expect(guestCancelItem({ orderId: '12', itemId: '101' }, CUSTOMER)).rejects.toMatchObject({ code: 'ITEM_NOT_PENDING', message: expect.stringContaining('Vui lòng gọi nhân viên') });
    await expect(guestCancelOrder({ orderId: '12' }, CUSTOMER)).rejects.toMatchObject({ code: 'ORDER_NOT_PENDING', message: expect.stringContaining('gọi nhân viên') });
    await expect(guestAddItems({ orderId: '12', items: [{ dishId: '4', qty: 2 }] }, CUSTOMER)).rejects.toMatchObject({ code: 'OUT_OF_STOCK', message: 'Món Bún chả chỉ còn 1 phần. Vui lòng giảm số lượng trong giỏ.' });
  });

  it('giao diện: nút "Hủy món" chỉ có ở món còn chờ bếp; "Hủy đơn" khi mọi món còn chờ, ngược lại gợi ý gọi nhân viên', async () => {
    const order = { id: '12', code: 'DH-12', status: 'NEW', items: [{ id: '1', name: 'Phở', qty: 1, status: 'NEW' }, { id: '2', name: 'Chè', qty: 1, status: 'COOKING' }] };
    const { unmount } = render(<>{order.items.map((i) => <GuestItemActions key={i.id} order={order} item={i} tableId="5" />)}<GuestCancelOrder order={order} tableId="5" /></>);
    expect(screen.getAllByTestId('btn-guest-cancel-item')).toHaveLength(1);
    expect(screen.queryByTestId('btn-guest-cancel-order')).toBeNull();
    expect(screen.getByTestId('guest-cancel-hint')).toHaveTextContent('gọi nhân viên');
    unmount();
    render(<GuestCancelOrder order={{ ...order, items: [order.items[0]] }} tableId="5" />);
    expect(screen.getByTestId('btn-guest-cancel-order')).toHaveTextContent('Hủy đơn');
  });
});

describe('Ý 6 — sơ đồ bàn theo khung giờ', () => {
  it('thật: GET /bookings/table-slots, "+07:00" gửi thành %2B07:00; tinh_trang -> state; lich_dat (nhân viên có tên, SĐT)', async () => {
    setApiMode('real');
    setTokens({ accessToken: 'acc', refreshToken: 'r' });
    expect(slotQuery({ at: '2026-11-25T19:00:00+07:00', guests: 4 })).toBe('thoi_gian_hen=2026-11-25T19%3A00%3A00%2B07%3A00&so_nguoi=4');
    route('GET', '/bookings/table-slots', () =>
      ok({
        thoi_gian_hen: '2026-11-25T12:00:00Z',
        thoi_gian_ket_thuc: '2026-11-25T14:00:00Z',
        ngay: '2026-11-25',
        ban: [
          { ma_ban: 1, ten_ban: 'Bàn 01', suc_chua: 4, ten_khu_vuc: 'Tầng 1', tang: 1, tinh_trang: 'TRONG', lich_dat: [{ thoi_gian_hen: '2026-11-25T05:00:00Z', thoi_gian_ket_thuc: '2026-11-25T07:00:00Z', trung_khung_gio: false }] },
          { ma_ban: 2, ten_ban: 'Bàn 08', suc_chua: 4, tinh_trang: 'DA_DAT', lich_dat: [{ thoi_gian_hen: '2026-11-25T12:30:00Z', thoi_gian_ket_thuc: '2026-11-25T14:30:00Z', trung_khung_gio: true, ma_dat_ban: 7, ten_khach: 'Chị Mai', so_dien_thoai: '0900000009', so_nguoi: 4, trang_thai_dat_ban: 'DA_DAT' }] },
          { ma_ban: 3, ten_ban: 'Bàn 03', suc_chua: 2, tinh_trang: 'KHONG_DU_CHO', lich_dat: [] },
          { ma_ban: 4, ten_ban: 'Bàn 04', suc_chua: 6, tinh_trang: 'BAO_TRI', lich_dat: [] },
        ],
      }),
    );
    const s = await getTableSlots({ at: '2026-11-25T19:00:00+07:00', guests: 4 }, SERVER);
    expect(calls[0].search).toContain('%2B07%3A00');
    expect(s.tables.map((t) => t.state)).toEqual(['FREE', 'BOOKED', 'TOO_SMALL', 'MAINTENANCE']);
    expect(s.tables[1].schedule[0]).toMatchObject({ overlaps: true, customer: 'Chị Mai', phone: '0900000009', guests: 4, status: 'BOOKED' });
    // Sơ đồ: chỉ bàn Trống chọn được; bàn khác mờ đi; nhân viên thấy tên khách.
    const onSelect = vi.fn();
    const user = userEvent.setup();
    render(<TableSlotMap slots={s} onSelect={onSelect} staff />);
    const cards = screen.getAllByTestId('slot-table');
    expect(cards.map((c) => c.getAttribute('data-state'))).toEqual(['FREE', 'BOOKED', 'TOO_SMALL', 'MAINTENANCE']);
    expect(within(cards[1]).getByTestId('btn-slot-table')).toBeDisabled();
    expect(cards[1]).toHaveClass('is-dim');
    expect(within(cards[1]).getByTestId('slot-schedule')).toHaveTextContent('Chị Mai · 0900000009 · 4 khách');
    await user.click(within(cards[0]).getByTestId('btn-slot-table'));
    expect(onSelect).toHaveBeenCalledWith('1');
  });

  it('mô phỏng: bàn đã có người đặt trùng khung giờ -> BOOKED và hiện lịch; khách không thấy tên người đặt', async () => {
    setMockNow('2026-10-28T09:00:00+07:00');
    const b = await createBooking({ date: '2026-10-29', time: '19:00', guests: 2, name: 'Nguyễn Linh An', phone: '0900000000', purpose: 'Ăn thường' }, CUSTOMER);
    const s = await getTableSlots({ at: '2026-10-29T19:30:00+07:00', guests: 2 }, CUSTOMER);
    const t = s.tables.find((x) => x.id === b.tableId);
    expect(t.state).toBe('BOOKED');
    expect(t.schedule.find((x) => x.overlaps)).toBeTruthy();
    expect(t.schedule[0]).not.toHaveProperty('customer');
    // 21:00 = đúng 2 giờ sau lượt 19:00: không còn trùng khung giữ bàn.
    const later = await getTableSlots({ at: '2026-10-29T21:00:00+07:00', guests: 2 }, SERVER);
    expect(later.tables.find((x) => x.id === b.tableId).state).toBe('FREE');
    expect(later.tables.find((x) => x.id === b.tableId).schedule[0]).toMatchObject({ customer: 'Nguyễn Linh An', overlaps: false });
  });
});

describe('Ý 7 — phục vụ mở bàn, gửi bếp', () => {
  it('mô phỏng: mở bàn Trống -> Đang phục vụ kèm số khách; bàn đặt trước / đang dọn / đã có đơn / vượt sức chứa -> lỗi rõ', async () => {
    expect(await openTable('A01', { guests: 3 }, SERVER)).toMatchObject({ orderId: null });
    expect(findTableNow('A01')).toMatchObject({ status: 'SERVING', guests: 3 });
    await expect(openTable('A06', {}, SERVER)).rejects.toMatchObject({ status: 409, code: 'TABLE_RESERVED', message: expect.stringContaining('check-in') });
    await expect(openTable('B03', {}, SERVER)).rejects.toMatchObject({ status: 409, code: 'TABLE_CLEANING' });
    await expect(openTable('A03', {}, SERVER)).rejects.toMatchObject({ status: 409, code: 'TABLE_HAS_OPEN_ORDER', details: { orderId: expect.any(String) } });
    await expect(openTable('B05', { guests: 9 }, SERVER)).rejects.toMatchObject({ status: 400, code: 'CAPACITY_EXCEEDED' });
    await expect(openTable('B05', {}, { ...SERVER, backendRole: 'THU_NGAN' })).rejects.toMatchObject({ status: 403 });
  });

  it('thật: POST /tables/:id/open { so_khach } -> POST /orders/:id/items -> POST /orders/:id/confirm; bàn có đơn mở thì dùng đơn đó', async () => {
    setApiMode('real');
    setTokens({ accessToken: 'acc-PHUC_VU', refreshToken: 'r' });
    const OV = (id) => ({ ma_don_hang: id, ma_don: `DH-00${id}`, loai_don: 'TAI_BAN', ma_ban: 5, trang_thai_don: 'MOI_TAO', tong_tien: 0 });
    route('POST', '/tables/5/open', () => ok(OV(40), 201));
    route('POST', '/orders/40/items', () => ok(OV(40), 201));
    route('POST', '/orders/40/confirm', () => ok({ so_phieu: 1, ma_don_hang: 40 }));
    const r = await orderForTable({ tableId: '5', guests: 2, items: [{ dishId: '4', qty: 1 }] }, SERVER);
    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual(['POST /tables/5/open', 'POST /orders/40/items', 'POST /orders/40/confirm']);
    expect(calls[0].body).toEqual({ so_khach: 2 });
    expect(r).toMatchObject({ order: { id: '40' }, appended: false });
    routes = [];
    calls = [];
    route('POST', '/tables/6/open', () => fail(409, 'TABLE_HAS_OPEN_ORDER', 'Bàn đã có đơn đang mở', { ma_don_hang: 41 }));
    route('POST', '/orders/41/items', () => ok(OV(41), 201));
    route('POST', '/orders/41/confirm', () => ok({ so_phieu: 2, ma_don_hang: 41 }));
    expect(await orderForTable({ tableId: '6', items: [{ dishId: '4', qty: 1 }] }, SERVER)).toMatchObject({ order: { id: '41' }, appended: true });
    route('POST', '/tables/7/open', () => fail(409, 'TABLE_RESERVED', 'Bàn đã được đặt trước, hãy check-in đặt bàn'));
    await expect(openTable('7', {}, SERVER)).rejects.toMatchObject({ code: 'TABLE_RESERVED', message: expect.stringContaining('Quản lý đặt bàn') });
  });
});

describe('Ý 8 — mã QR bàn ở giao diện phục vụ', () => {
  const t = { id: '2', name: 'Bàn 08', area: 'Tầng 1', floor: 'Tầng 1', seats: 4, status: 'EMPTY', guests: 0, qr: 'a1b2c3', note: '', reservation: null, order: null };
  it('adapter đọc ma_xac_thuc_qr của /tables/map (v6)', () => {
    expect(toTable({ ma_ban: 2, ten_ban: 'Bàn 08', trang_thai_ban: 'CON_TRONG', ma_xac_thuc_qr: 'a1b2c3' }).qr).toBe('a1b2c3');
    expect(toTable({ ma_ban: 2, ten_ban: 'Bàn 08', trang_thai_ban: 'CON_TRONG' }).qr).toBeNull();
  });

  it('phục vụ thấy QR (không có nút đổi QR), có "Mở bàn"; quản lý (thật) có nút đổi QR; thu ngân không thấy QR', async () => {
    const { unmount } = render(<MemoryRouter><TableDrawer table={t} onClose={() => {}} onAction={() => {}} ordersBase="/phuc-vu/don-mon" payBase="/phuc-vu/thanh-toan" /></MemoryRouter>);
    expect(screen.getByTestId('table-qr-card')).toHaveTextContent('a1b2c3');
    expect(await screen.findByTestId('table-qr-image')).toBeInTheDocument(); // QrCode nạp lười (LazyQrCode)
    expect(screen.queryByTestId('btn-regen-table-qr')).toBeNull();
    expect(screen.getByTestId('btn-open-table')).toHaveTextContent('Mở bàn');
    unmount();
    setApiMode('real');
    const m = render(<MemoryRouter><TableDrawer table={t} manage onClose={() => {}} onAction={() => {}} ordersBase="/quan-ly/don-hang" payBase="/quan-ly/thanh-toan" /></MemoryRouter>);
    expect(screen.getByTestId('btn-regen-table-qr')).toBeInTheDocument();
    m.unmount();
    render(<MemoryRouter><TableDrawer table={t} readOnly onClose={() => {}} onAction={() => {}} ordersBase="/phuc-vu/don-mon" payBase="/phuc-vu/thanh-toan" /></MemoryRouter>);
    expect(screen.queryByTestId('table-qr-card')).toBeNull();
    expect(screen.queryByTestId('btn-open-table')).toBeNull();
  });

  it('bàn đang phục vụ có "Đặt món hộ khách" dẫn tới form đặt món đã chọn sẵn bàn', () => {
    render(<MemoryRouter><TableDrawer table={{ ...t, status: 'SERVING' }} onClose={() => {}} onAction={() => {}} ordersBase="/phuc-vu/don-mon" payBase="/phuc-vu/thanh-toan" /></MemoryRouter>);
    expect(screen.getByTestId('btn-order-for-guest')).toHaveAttribute('href', '/phuc-vu/don-mon/tao?ban=2');
  });
});

void USERS;
