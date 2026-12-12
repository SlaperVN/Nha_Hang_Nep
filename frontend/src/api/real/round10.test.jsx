// final9 — F11 (nhãn đợt), F12 (gọi thêm món phải gửi bếp: backend v6.1 confirm nhiều lần), F13 (ngày mặc định đặt bàn = ngày mai).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Outlet, Route } from 'react-router-dom';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setApiMode } from '../apiMode.js';
import { resetRealSessionForTest, setTokens } from './session.js';
import { toOrder } from './adapters.js';
import * as kitchen from '../kitchen.js';
import { orderForTable } from '../staffTables.js';
import { tomorrowKey } from '../bookings.js';
import { setMockNow } from '../clock.js';
import { ticketCount, batchText, sentToKitchenNotice } from '../../utils/kitchenSend.js';
import OrderEditorPage from '../../pages/server/OrderEditorPage.jsx';
import QrOrderPage from '../../pages/qr/QrOrderPage.jsx';
import BookingPage from '../../pages/bookings/BookingPage.jsx';
import { renderWithRouter, fakeAuth, USERS } from '../../test/utils.jsx';

const ok = (data, status = 200) => ({ status, ok: status < 400, json: async () => ({ success: true, data }) });
const fail = (status, code, message) => ({ status, ok: false, json: async () => ({ success: false, error: { code, message } }) });
const SERVER = { ...USERS.server, id: '3', backendRole: 'PHUC_VU' };
const ORDER = {
  ma_don_hang: 12, ma_don: 'DH-0012', loai_don: 'TAI_BAN', trang_thai_don: 'DANG_CHUAN_BI', ngay_tao: '2026-11-24T12:00:00Z', ma_ban: 5, ten_ban: 'Bàn 05',
  tien_tam_tinh: 136000, tien_giam_gia: 0, tien_phi_dich_vu: 6800, tien_vat: 11424, tong_tien: 154224, so_dong_mon: 2, so_mon_cho: 1, so_mon_xong: 0,
  items: [
    { ma_chi_tiet_don_hang: 101, ma_mon_an: 4, ten_mon_an: 'Bún chả Hà Nội', so_luong: 1, don_gia: 68000, thanh_tien: 68000, trang_thai_bep: 'DANG_NAU' },
    { ma_chi_tiet_don_hang: 103, ma_mon_an: 4, ten_mon_an: 'Bún chả Hà Nội', so_luong: 1, don_gia: 68000, thanh_tien: 68000, trang_thai_bep: 'CHO_NAU' },
  ],
};
const MENU = [{ ma_mon_an: 4, ma_danh_muc: 1, ten_danh_muc: 'Món chính', ten_mon_an: 'Bún chả Hà Nội', don_gia: '68000', trang_thai_phuc_vu: 'CON_BAN', so_luong_ton: null }];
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
  setMockNow(null);
});

describe('F12 — gọi thêm món vào đơn đã gửi bếp phải gửi bếp tiếp (backend v6.1)', () => {
  it('helper: so_phieu 0 / null / số; không còn "đợt null"', () => {
    expect([ticketCount({ ticketNo: 0 }), ticketCount({ ticketNo: null }), ticketCount({ ticketNo: 2 }), ticketCount({})]).toEqual([0, null, 2, null]);
    expect(sentToKitchenNotice('DH-1', { ticketNo: 0 })).toEqual({ tone: 'info', text: 'Đơn DH-1: không có món mới cần gửi bếp.' });
    expect(sentToKitchenNotice('DH-1', { ticketNo: 2 }).text).toBe('Đã gửi bếp đơn DH-1 · bếp đã nhận 2 phiếu');
    expect(sentToKitchenNotice('DH-1', { ticketNo: null }).text).toBe('Đã gửi bếp đơn DH-1');
    expect([batchText(null), batchText(0), batchText(undefined), batchText(3)]).toEqual(['món', 'món', 'món', 'đợt 3']);
  });

  it('adapter thật: POST /orders/:id/items rồi POST /orders/:id/confirm; confirm lỗi -> báo lỗi thật (KITCHEN_SEND_FAILED), không giả là đã gửi', async () => {
    setApiMode('real');
    setTokens({ accessToken: 'acc', refreshToken: 'r' });
    route('POST', '/orders/12/items', () => ok(ORDER, 201));
    route('POST', '/orders/12/confirm', () => ok({ so_phieu: 1, ma_don_hang: 12 }));
    const r = await kitchen.addItemsToOrder('12', [{ dishId: '4', qty: 1 }], SERVER, { idempotencyKey: 'k' });
    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual(['POST /orders/12/items', 'POST /orders/12/confirm']);
    expect(r).toMatchObject({ sentToKitchen: true, ticketNo: 1, batch: null });
    routes = [];
    route('POST', '/orders/12/items', () => ok(ORDER, 201));
    route('POST', '/orders/12/confirm', () => fail(409, 'ORDER_ENDED', 'Đơn đã kết thúc, không thể gửi bếp'));
    await expect(kitchen.addItemsToOrder('12', [{ dishId: '4', qty: 1 }], SERVER, {})).rejects.toMatchObject({
      code: 'KITCHEN_SEND_FAILED',
      message: expect.stringContaining('chưa gửi được xuống bếp: Đơn đã kết thúc, không thể gửi bếp'),
    });
  });

  it('đặt món hộ khách (thật): confirm lỗi -> KITCHEN_SEND_FAILED kèm mã đơn để mở và gửi lại', async () => {
    setApiMode('real');
    setTokens({ accessToken: 'acc', refreshToken: 'r' });
    route('POST', '/tables/5/open', () => ok({ ...ORDER, ma_don_hang: 40, trang_thai_don: 'MOI_TAO', items: [] }, 201));
    route('POST', '/orders/40/items', () => ok({ ...ORDER, ma_don_hang: 40 }, 201));
    route('POST', '/orders/40/confirm', () => fail(500, 'DATABASE_ERROR', 'Lỗi hệ thống'));
    await expect(orderForTable({ tableId: '5', items: [{ dishId: '4', qty: 1 }] }, SERVER)).rejects.toMatchObject({ code: 'KITCHEN_SEND_FAILED', details: { orderId: '40' } });
  });

  it('màn cập nhật đơn (thật): đơn ĐANG_CHUẨN_BỊ còn món chờ bếp vẫn có "Gửi bếp"; so_phieu = 0 -> báo không có món mới, không báo "bếp đã nhận"', async () => {
    setApiMode('real');
    setTokens({ accessToken: 'acc', refreshToken: 'r' });
    route('GET', '/orders/12', () => ok(ORDER));
    route('POST', '/orders/12/confirm', () => ok({ so_phieu: 0, ma_don_hang: 12 }));
    const user = userEvent.setup();
    renderWithRouter(<Route path="/phuc-vu/don-mon/:id" element={<OrderEditorPage base="/phuc-vu/don-mon" payBase="/phuc-vu/thanh-toan" />} />, { path: '/phuc-vu/don-mon/12', auth: fakeAuth(SERVER) });
    await user.click(await screen.findByTestId('btn-send-kitchen'));
    expect(await screen.findByText('Đơn DH-0012: không có món mới cần gửi bếp.')).toBeInTheDocument();
    expect(screen.queryByText(/bếp đã nhận/)).toBeNull();
  });

  it('màn cập nhật đơn (thật): "Gửi thêm xuống bếp" -> thêm món + confirm; confirm lỗi -> hiện lỗi thật, KHÔNG hiện "bếp đã nhận phiếu"', async () => {
    setApiMode('real');
    setTokens({ accessToken: 'acc', refreshToken: 'r' });
    route('GET', '/orders/12', () => ok(ORDER));
    route('GET', '/menu', () => ok(MENU));
    route('POST', '/orders/12/items', () => ok(ORDER, 201));
    route('POST', '/orders/12/confirm', () => fail(409, 'ORDER_ENDED', 'Đơn đã kết thúc, không thể gửi bếp'));
    const user = userEvent.setup();
    renderWithRouter(<Route path="/phuc-vu/don-mon/:id" element={<OrderEditorPage base="/phuc-vu/don-mon" payBase="/phuc-vu/thanh-toan" />} />, { path: '/phuc-vu/don-mon/12', auth: fakeAuth(SERVER) });
    const picker = await screen.findByTestId('dish-picker');
    await user.click(await within(picker).findByTestId('btn-pick'));
    await user.click(screen.getByTestId('btn-add-items'));
    expect(await screen.findByTestId('error-message')).toHaveTextContent('chưa gửi được xuống bếp: Đơn đã kết thúc, không thể gửi bếp');
    expect(calls.filter((c) => c.method === 'POST').map((c) => c.path)).toEqual(['/orders/12/items', '/orders/12/confirm']);
    expect(screen.queryByText(/bếp đã nhận phiếu/)).toBeNull();
  });

  it('màn cập nhật đơn (thật): confirm thành công -> "Đã gọi thêm món · bếp đã nhận phiếu" (không có "đợt null")', async () => {
    setApiMode('real');
    setTokens({ accessToken: 'acc', refreshToken: 'r' });
    route('GET', '/orders/12', () => ok(ORDER));
    route('GET', '/menu', () => ok(MENU));
    route('POST', '/orders/12/items', () => ok(ORDER, 201));
    route('POST', '/orders/12/confirm', () => ok({ so_phieu: 1, ma_don_hang: 12 }));
    const user = userEvent.setup();
    renderWithRouter(<Route path="/phuc-vu/don-mon/:id" element={<OrderEditorPage base="/phuc-vu/don-mon" payBase="/phuc-vu/thanh-toan" />} />, { path: '/phuc-vu/don-mon/12', auth: fakeAuth(SERVER) });
    await user.click(await within(await screen.findByTestId('dish-picker')).findByTestId('btn-pick'));
    await user.click(screen.getByTestId('btn-add-items'));
    expect(await screen.findByText('Đã gọi thêm món · bếp đã nhận phiếu')).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/null/);
  });

  it('mô phỏng: gọi thêm món = gửi bếp ngay, toast ghi đúng số đợt', async () => {
    const o = (await kitchen.getOpenOrders()).find((x) => x.type === 'DINE_IN');
    const r = await kitchen.addItemsToOrder(o.id, [{ dishId: 'm-che-sen', qty: 1 }], USERS.server, { idempotencyKey: 'k-f9' });
    expect(batchText(r.batch)).toBe(`đợt ${o.batches.length + 1}`);
  });
});

describe('F11 — nhãn đợt', () => {
  it('đơn thật: một đợt "Đợt 1", nguồn không rõ (không ghi nhầm "Nhân viên gọi"); trang khách ghi "Khách gọi"', async () => {
    setApiMode('real');
    const order = toOrder(ORDER);
    expect(order.batches).toEqual([expect.objectContaining({ no: 1, source: 'BACKEND' })]);
    renderWithRouter(
      <Route path="/qr/:code" element={<Outlet context={{ order, base: '/qr/abc', table: { id: '5', name: 'Bàn 05' } }} />}>
        <Route path="don" element={<QrOrderPage />} />
      </Route>,
      { path: '/qr/abc/don' },
    );
    const batch = await screen.findByTestId('order-batch');
    expect(batch).toHaveTextContent('Đợt 1');
    expect(batch).toHaveTextContent('Khách gọi');
    expect(batch).not.toHaveTextContent('Nhân viên gọi');
    expect(batch).not.toHaveTextContent('null');
  });
});

describe('F13 — đặt bàn: mặc định ngày mai, điền sẵn họ tên / SĐT', () => {
  it('ngày mai theo đồng hồ của ứng dụng (thật = giờ máy; đổi ngày theo giờ Việt Nam)', () => {
    setApiMode('real');
    setMockNow('2026-11-24T23:30:00+07:00');
    expect(tomorrowKey()).toBe('2026-11-25');
    setMockNow('2026-11-24T00:30:00+07:00');
    expect(tomorrowKey()).toBe('2026-11-25');
    setMockNow(null);
    setApiMode('mock');
    expect(tomorrowKey()).toBe('2026-10-29'); // mốc mô phỏng 28/10/2026
  });

  it('màn đặt bàn: ô ngày là ngày mai (không còn 29/10/2026 cứng), họ tên và SĐT điền sẵn', async () => {
    setApiMode('real');
    setMockNow('2026-11-24T10:00:00+07:00');
    route('GET', '/bookings/mine', () => ok([]));
    route('GET', '/settings/public', () => ok({}));
    route('GET', '/areas', () => ok([]));
    const customer = { ...USERS.customer, id: '21', fullName: 'Khách Thật', phone: '0901234567' };
    renderWithRouter(<Route path="/khach/dat-ban" element={<BookingPage />} />, { path: '/khach/dat-ban', auth: fakeAuth(customer) });
    expect(await screen.findByTestId('input-booking-date')).toHaveValue('2026-11-25');
    expect(screen.getByTestId('input-booking-name')).toHaveValue('Khách Thật');
    expect(screen.getByTestId('input-booking-phone')).toHaveValue('0901234567');
  });
});
