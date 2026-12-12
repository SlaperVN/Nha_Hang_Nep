import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Route } from 'react-router-dom';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ManagerMenuPage from './ManagerMenuPage.jsx';
import TablesPage from '../tables/TablesPage.jsx';
import { renderWithRouter, fakeAuth, USERS } from '../../test/utils.jsx';
import { setApiMode } from '../../api/apiMode.js';
import { resetRealSessionForTest, setTokens } from '../../api/real/session.js';
import { actionsFor, changeTableStatus, TABLE_ACTIONS } from '../../api/tableOps.js';
import * as menuAdmin from '../../api/real/menuAdmin.js';

// Đợt sửa 3 lỗi (trạng thái bàn, thực đơn quản lý, khách hàng) — fetch GIẢ theo tên trường backend v3, không gọi backend thật.
const ok = (data) => ({ status: 200, ok: true, json: async () => ({ success: true, data }) });
const fail = (status, code, message) => ({ status, ok: false, json: async () => ({ success: false, error: { code, message } }) });
const pathOf = (url) => new URL(String(url), 'http://x').pathname.replace('/api/v1', '');

let fetchMock;
let calls;
beforeEach(() => {
  resetRealSessionForTest();
  setApiMode('real');
  calls = [];
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
const route = (handlers) =>
  fetchMock.mockImplementation(async (url, init = {}) => {
    const key = `${init.method} ${pathOf(url)}`;
    calls.push({ key, body: init.body ? JSON.parse(init.body) : undefined });
    const h = handlers[key];
    return h ? h(init.body ? JSON.parse(init.body) : undefined) : fail(404, 'ROUTE_NOT_FOUND', key);
  });

// v_so_do_ban (sơ đồ bàn) và getTable (PATCH /tables/:id/status trả lại bàn).
const seat = (ma_ban, trang_thai_ban, extra = {}) => ({
  ma_ban, ten_ban: `Bàn 0${ma_ban}`, suc_chua: 4, trang_thai_ban, vi_tri: null, ma_khu_vuc: 1, ten_khu_vuc: 'Khu A', tang: 1,
  ma_don_dang_mo: null, tien_don_hien_tai: null, so_khach_hien_tai: null, thoi_gian_bat_dau_ngoi: null, so_phut_da_ngoi: null, ten_phuc_vu: null, ...extra,
});

describe('[Lỗi 1] Trạng thái bàn ở chế độ thật', () => {
  it('thao tác theo đúng luật backend (table.admin.service.js MANUAL) và vai trò', () => {
    expect(actionsFor('CLEANING', 'SERVER').map((a) => a.key)).toEqual(['CLEANED']);
    expect(actionsFor('CLEANING', 'MANAGER').map((a) => a.key)).toEqual(['CLEANED', 'MAINTENANCE_ON']);
    expect(actionsFor('RESERVED', 'SERVER').map((a) => a.key)).toEqual(['CANCEL_RESERVATION']);
    expect(actionsFor('EMPTY', 'SERVER')).toEqual([]); // bàn trống -> Đang phục vụ do trigger khi có đơn
    expect(actionsFor('EMPTY', 'MANAGER').map((a) => a.key)).toEqual(['MAINTENANCE_ON']);
    expect(actionsFor('MAINTENANCE', 'SERVER')).toEqual([]);
    expect(actionsFor('MAINTENANCE', 'MANAGER').map((a) => a.key)).toEqual(['MAINTENANCE_OFF']);
    expect(actionsFor('SERVING', 'MANAGER')).toEqual([]);
    setApiMode('mock');
    expect(actionsFor('SERVING').map((a) => a.key)).toEqual(Object.keys(TABLE_ACTIONS).filter((k) => TABLE_ACTIONS[k].from.includes('SERVING')));
  });

  it('Dọn xong / bảo trì: PATCH /tables/:id/status { trang_thai: CON_TRONG | BAO_TRI }; lỗi chuyển trạng thái của backend giữ nguyên thông điệp', async () => {
    setTokens({ accessToken: 'acc-QUAN_LY', refreshToken: 'r' });
    route({
      'PATCH /tables/8/status': (b) => ok(seat(8, b.trang_thai)),
      'PATCH /tables/5/status': () => fail(409, 'TABLE_HAS_OPEN_ORDER', 'Bàn đang có đơn mở'),
    });
    expect(await changeTableStatus('8', { action: 'CLEANED' }, USERS.manager)).toMatchObject({ id: '8', status: 'EMPTY', floor: 'Tầng 1' });
    expect(calls.at(-1)).toEqual({ key: 'PATCH /tables/8/status', body: { trang_thai: 'CON_TRONG' } });
    expect(await changeTableStatus('8', { action: 'MAINTENANCE_ON' }, USERS.manager)).toMatchObject({ status: 'MAINTENANCE' });
    expect(calls.at(-1).body).toEqual({ trang_thai: 'BAO_TRI' });
    await expect(changeTableStatus('5', { action: 'MAINTENANCE_ON' }, USERS.manager)).rejects.toMatchObject({ status: 409, message: 'Bàn đang có đơn mở' });
    await expect(changeTableStatus('5', { action: 'LEAVE' }, USERS.manager)).rejects.toMatchObject({ code: 'NOT_ON_BACKEND' });
  });

  it('sơ đồ bàn: chú giải đúng 5 trạng thái của backend (có Bảo trì, không có Chờ thanh toán); tự làm mới mỗi 15 giây', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    setTokens({ accessToken: 'acc-QUAN_LY', refreshToken: 'r' });
    let n = 0;
    route({
      'GET /tables/map': () => {
        n += 1;
        return ok([seat(5, n === 1 ? 'CHO_DON_DEP' : 'CON_TRONG'), seat(9, 'BAO_TRI')]);
      },
      'GET /orders': () => ok([]),
    });
    renderWithRouter(<Route path="/quan-ly/ban" element={<TablesPage manage />} />, { path: '/quan-ly/ban', auth: fakeAuth(USERS.manager) });
    const legend = await screen.findByTestId('table-legend');
    expect(within(legend).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Trống', 'Đã đặt trước', 'Đang phục vụ', 'Đang dọn', 'Bảo trì']);
    // Lần tải đầu: bàn 5 Chờ dọn (CHO_DON_DEP -> CLEANING); sau 15 giây tải lại: Trống (CON_TRONG -> EMPTY).
    await waitFor(() => expect(document.querySelector('[data-testid="table-card"][data-table-id="5"]')).toHaveAttribute('data-status', 'CLEANING'));
    expect(document.querySelector('[data-testid="table-card"][data-table-id="9"]')).toHaveAttribute('data-status', 'MAINTENANCE');
    const mapCallsBefore = calls.filter((c) => c.key === 'GET /tables/map').length;
    await act(async () => {
      vi.advanceTimersByTime(15000);
    });
    await waitFor(() => expect(calls.filter((c) => c.key === 'GET /tables/map').length).toBeGreaterThan(mapCallsBefore));
    await waitFor(() => expect(document.querySelector('[data-testid="table-card"][data-table-id="5"]')).toHaveAttribute('data-status', 'EMPTY'));
  });
});

// GET /menu/admin/items (ITEM_SELECT): có la_combo, kể cả món AN.
const ITEM = (id, ten, gia, st, extra = {}) => ({
  ma_mon_an: id, ten_mon_an: ten, mo_ta: null, don_gia: gia, duong_dan_hinh_anh: null, trang_thai_phuc_vu: st, ma_tram: 1, ten_tram: 'Bếp nóng',
  la_mon_chay: false, thanh_phan: null, thong_tin_di_ung: null, thoi_gian_che_bien_du_kien: 10, ma_danh_muc: 2, ten_danh_muc: 'Món chính', la_combo: false, ...extra,
});
const ITEMS = [
  ITEM(4, 'Bún chả Hà Nội', 68000, 'CON_BAN'),
  ITEM(5, 'Cơm tấm', 70000, 'HET_MON'),
  ITEM(6, 'Phở cuốn', 60000, 'AN'),
  ITEM(20, 'Combo gia đình', 299000, 'CON_BAN', { ma_danh_muc: 9, ten_danh_muc: 'Combo', la_combo: true }),
];
const CATS = [
  { ma_danh_muc: 2, ten_danh_muc: 'Món chính', mo_ta: null, trang_thai_danh_muc: 'HIEN_THI', thu_tu_hien_thi: 2, so_mon: 3 },
  { ma_danh_muc: 9, ten_danh_muc: 'Combo', mo_ta: null, trang_thai_danh_muc: 'HIEN_THI', thu_tu_hien_thi: 9, so_mon: 1 },
];
const COMBOS = [{ ma_mon_an: 20, ten_mon_an: 'Combo gia đình', mo_ta: null, don_gia: 299000, trang_thai_phuc_vu: 'CON_BAN', ma_tram: 1, thanh_phan: [{ ma_mon_an: 4, ten_mon_an: 'Bún chả Hà Nội', so_luong: 2, don_gia: 68000 }], gia_goc: 136000 }];

describe('[Lỗi 2] Thực đơn màn Quản lý cùng nguồn DB (backend v3)', () => {
  beforeEach(() => setTokens({ accessToken: 'acc-QUAN_LY', refreshToken: 'r' }));

  it('đọc: GET /menu/admin/items (kể cả món ẩn, tách combo), /menu/admin/categories (bỏ "Combo"), /menu/admin/combos', async () => {
    route({ 'GET /menu/admin/items': () => ok(ITEMS), 'GET /menu/admin/categories': () => ok(CATS), 'GET /menu/admin/combos': () => ok(COMBOS) });
    expect((await menuAdmin.listItems()).map((d) => [d.id, d.status, d.categoryName])).toEqual([
      ['4', 'AVAILABLE', 'Món chính'],
      ['5', 'SOLD_OUT', 'Món chính'],
      ['6', 'HIDDEN', 'Món chính'],
    ]);
    expect(await menuAdmin.listCategories()).toEqual([{ id: 'dm-2', name: 'Món chính', hidden: false, count: 3 }]);
    expect((await menuAdmin.listCombos())[0]).toMatchObject({ id: '20', price: 299000, status: 'AVAILABLE', combo: { name: 'Combo gia đình', disabled: false, parts: [{ dishId: '4', name: 'Bún chả Hà Nội', qty: 2 }], originalPrice: 136000 } });
  });

  it('ghi: tạo/sửa món (ma_danh_muc, ten_mon_an, don_gia, mo_ta), đổi trạng thái CON_BAN/HET_MON/AN, tạo combo, bật/tắt combo', async () => {
    route({
      'POST /menu/items': (b) => ok({ ...ITEM(30, b.ten_mon_an, b.don_gia, 'CON_BAN'), ma_danh_muc: b.ma_danh_muc }),
      'PATCH /menu/items/4': (b) => ok({ ...ITEM(4, b.ten_mon_an, b.don_gia, 'CON_BAN') }),
      'PATCH /menu/items/4/status': () => ok({}),
      'POST /menu/combos': () => ok({ ma_mon_an: 21 }),
      'PATCH /menu/combos/20': () => ok({}),
    });
    await menuAdmin.createItem({ name: ' Chả giò ', price: '45000', categoryId: 'dm-2', description: 'Giòn' });
    expect(calls.at(-1)).toEqual({ key: 'POST /menu/items', body: { ma_danh_muc: 2, ten_mon_an: 'Chả giò', don_gia: 45000, mo_ta: 'Giòn' } });
    await menuAdmin.updateItem('4', { name: 'Bún chả', price: '70000', categoryId: 'dm-2', description: '' });
    expect(calls.at(-1)).toEqual({ key: 'PATCH /menu/items/4', body: { ma_danh_muc: 2, ten_mon_an: 'Bún chả', don_gia: 70000, mo_ta: null } });
    for (const s of ['SOLD_OUT', 'HIDDEN', 'AVAILABLE']) await menuAdmin.setItemStatus('4', s);
    expect(calls.filter((c) => c.key === 'PATCH /menu/items/4/status').map((c) => c.body.status)).toEqual(['HET_MON', 'AN', 'CON_BAN']);
    await menuAdmin.createCombo({ name: 'Combo đôi', price: '199000', description: '', items: [{ dishId: '4', qty: '2' }, { dishId: '', qty: 1 }] });
    expect(calls.at(-1)).toEqual({ key: 'POST /menu/combos', body: { ten_combo: 'Combo đôi', gia: 199000, thanh_phan: [{ ma_mon_an: 4, so_luong: 2 }] } });
    await menuAdmin.setComboDisabled('20', true);
    expect(calls.at(-1)).toEqual({ key: 'PATCH /menu/combos/20', body: { trang_thai_phuc_vu: 'AN' } });
  });

  it('dữ liệu sai: lỗi theo ô, không gọi mạng; lỗi zod của backend đổi về ô của form', async () => {
    await expect(menuAdmin.createItem({ name: '', price: '-1', categoryId: '' })).rejects.toMatchObject({ details: { fields: { name: expect.any(String), price: expect.any(String), categoryId: 'Chọn danh mục.' } } });
    expect(fetchMock).not.toHaveBeenCalled();
    fetchMock.mockResolvedValueOnce({ status: 400, ok: false, json: async () => ({ success: false, error: { code: 'VALIDATION_ERROR', message: 'x', details: [{ path: 'don_gia', message: 'Giá không được âm' }] } }) });
    await expect(menuAdmin.updateItem('4', { name: 'A', price: '1', categoryId: 'dm-2' })).rejects.toMatchObject({ details: { fields: { price: 'Giá không được âm' } } });
  });

  it('màn Quản lý · Thực đơn: hiện món từ DB (cả món ngừng bán), danh mục backend; bấm "Hết món" gửi HET_MON', async () => {
    route({ 'GET /menu/admin/items': () => ok(ITEMS), 'GET /menu/admin/categories': () => ok(CATS), 'GET /menu/admin/combos': () => ok(COMBOS), 'PATCH /menu/items/4/status': () => ok({}) });
    const user = userEvent.setup();
    renderWithRouter(<Route path="/quan-ly/thuc-don" element={<ManagerMenuPage />} />, { path: '/quan-ly/thuc-don', auth: fakeAuth(USERS.manager) });
    const rows = await screen.findAllByTestId('admin-dish-row');
    expect(rows.map((r) => [r.getAttribute('data-dish-id'), r.getAttribute('data-status')])).toEqual([['4', 'AVAILABLE'], ['5', 'SOLD_OUT'], ['6', 'HIDDEN']]);
    expect(rows[0]).toHaveTextContent('Món chính');
    expect(await screen.findAllByTestId('admin-combo-row')).toHaveLength(1);
    await user.click(within(rows[0]).getByTestId('btn-dish-sold-out'));
    await waitFor(() => expect(calls.some((c) => c.key === 'PATCH /menu/items/4/status' && c.body.status === 'HET_MON')).toBe(true));
  });
});
