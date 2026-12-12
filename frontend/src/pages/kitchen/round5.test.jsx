// Đợt sửa 2 lỗi BE báo (sơ đồ bàn trống/có khách, bếp tiếp nhận phiếu) — fetch GIẢ theo tên cột backend v4, không gọi backend thật.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Route } from 'react-router-dom';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import TablesPage from '../tables/TablesPage.jsx';
import KitchenHome from './KitchenHome.jsx';
import { renderWithRouter, fakeAuth, USERS } from '../../test/utils.jsx';
import { setApiMode } from '../../api/apiMode.js';
import { resetRealSessionForTest, setTokens } from '../../api/real/session.js';
import * as realTables from '../../api/real/tables.js';
import * as realKitchen from '../../api/real/kitchen.js';
import { publish } from '../../api/realtime.js';

const ok = (data) => ({ status: 200, ok: true, json: async () => ({ success: true, data }) });
const fail = (status, code, message) => ({ status, ok: false, json: async () => ({ success: false, error: { code, message } }) });
const pathOf = (url) => new URL(String(url), 'http://x').pathname.replace('/api/v1', '');

let fetchMock;
let calls;
const route = (handlers) =>
  fetchMock.mockImplementation(async (url, init = {}) => {
    const key = `${init.method} ${pathOf(url)}`;
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ key, body });
    const h = handlers[key] ?? handlers[key.replace(/\/\d+\//, '/:id/')];
    return h ? h(body, key) : fail(404, 'ROUTE_NOT_FOUND', key);
  });

beforeEach(() => {
  resetRealSessionForTest();
  setApiMode('real');
  setTokens({ accessToken: 'acc', refreshToken: 'r' });
  calls = [];
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

// v_so_do_ban với khu_vuc đúng như seed của nep_day_du.sql: 'Tầng 1' (tang 1), 'Tầng 2' (tang 2), 'Ngoài trời' (tang NULL).
const seat = (ma_ban, trang_thai_ban, ten_khu_vuc, tang, extra = {}) => ({
  ma_ban, ten_ban: `Bàn ${String(ma_ban).padStart(2, '0')}`, suc_chua: 4, trang_thai_ban, vi_tri: null, ma_khu_vuc: tang ?? 3, ten_khu_vuc, tang,
  ma_don_dang_mo: null, tien_don_hien_tai: null, so_khach_hien_tai: null, thoi_gian_bat_dau_ngoi: null, so_phut_da_ngoi: null, ma_phuc_vu_phu_trach: null, ten_phuc_vu: null, ...extra,
});
const MAP = [
  seat(1, 'CON_TRONG', 'Tầng 1', 1),
  seat(2, 'DANG_PHUC_VU', 'Tầng 1', 1, { ma_don_dang_mo: 40, tien_don_hien_tai: '120000.00', so_khach_hien_tai: 3, thoi_gian_bat_dau_ngoi: '2026-11-21T03:00:00Z', so_phut_da_ngoi: '25', ten_phuc_vu: 'Phục vụ 01' }),
  seat(7, 'CHO_DON_DEP', 'Tầng 2', 2),
  seat(9, 'CON_TRONG', 'Ngoài trời', null),
];

describe('[Lỗi 1] Sơ đồ bàn với khu vực thật của DB', () => {
  it('adapter: khu vực và tầng lấy từ DB; khu không có tầng nhóm theo tên khu', async () => {
    route({ 'GET /tables/map': () => ok(MAP), 'GET /orders': () => ok([{ ma_don_hang: 40, ma_don: 'DH-40', trang_thai_don: 'DA_XAC_NHAN', loai_don: 'TAI_BAN', ma_ban: 2 }]) });
    const list = await realTables.getTableMap();
    expect(list.map((t) => [t.id, t.status, t.area, t.floor])).toEqual([
      ['1', 'EMPTY', 'Tầng 1', 'Tầng 1'],
      ['2', 'SERVING', 'Tầng 1', 'Tầng 1'],
      ['7', 'CLEANING', 'Tầng 2', 'Tầng 2'],
      ['9', 'EMPTY', 'Ngoài trời', 'Ngoài trời'],
    ]);
    expect(list[1]).toMatchObject({ guests: 3, server: 'Phục vụ 01', order: { id: '40', code: 'DH-40', total: 120000 } });
  });

  it('trang Sơ đồ bàn hiện ĐỦ bàn trống và bàn có khách (trước đây không hiện thẻ nào vì nhóm theo khu mô phỏng)', async () => {
    route({ 'GET /tables/map': () => ok(MAP), 'GET /orders': () => ok([]) });
    const user = userEvent.setup();
    renderWithRouter(<Route path="/phuc-vu/so-do-ban" element={<TablesPage eyebrow="x" title="Sơ đồ bàn" ordersBase="/phuc-vu/don-mon" payBase="/phuc-vu/thanh-toan" />} />, {
      path: '/phuc-vu/so-do-ban',
      auth: fakeAuth(USERS.server),
    });
    await waitFor(() => expect(document.querySelectorAll('[data-testid="table-card"]').length).toBe(4));
    const card = (id) => document.querySelector(`[data-testid="table-card"][data-table-id="${id}"]`);
    expect(card(1)).toHaveAttribute('data-status', 'EMPTY');
    expect(card(2)).toHaveAttribute('data-status', 'SERVING');
    expect(card(9)).toHaveAttribute('data-status', 'EMPTY');
    // Bộ lọc khu vực theo dữ liệu thật (không còn "Khu A", "Khu B").
    const areaOptions = [...screen.getByTestId('filter-area').querySelectorAll('option')].map((o) => o.value);
    expect(areaOptions).toEqual(['all', 'Tầng 1', 'Tầng 2', 'Ngoài trời']);
    await user.selectOptions(screen.getByTestId('filter-area'), 'Ngoài trời');
    await waitFor(() => expect(document.querySelectorAll('[data-testid="table-card"]').length).toBe(1));
  });

  it('vai trò không được xem (403): hiện đúng lỗi của backend, không phải câu "mất kết nối"', async () => {
    route({ 'GET /tables/map': () => fail(403, 'ROLE_NOT_ALLOWED', 'Vai trò của bạn không được phép'), 'GET /orders': () => ok([]) });
    renderWithRouter(<Route path="/phuc-vu/so-do-ban" element={<TablesPage eyebrow="x" title="Sơ đồ bàn" />} />, { path: '/phuc-vu/so-do-ban', auth: fakeAuth(USERS.server) });
    expect(await screen.findByText('Vai trò này không được xem sơ đồ bàn')).toBeInTheDocument();
    expect(screen.getByTestId('error-message')).toHaveTextContent('Vai trò của bạn không được phép');
  });
});

// v_man_hinh_bep: danh_sach_mon[].trang_thai là chi_tiet_phieu_bep.trang_thai_che_bien.
const ticket = (trangThaiMon = ['CHO_NAU', 'CHO_NAU'], extra = {}) => ({
  ma_phieu_bep: 31, ma_don_hang: 12, ma_don: 'DH-12', ma_tram: 1, ten_tram: 'Bếp nóng', trang_thai_phieu_bep: 'CHO_TIEP_NHAN', muc_uu_tien: 0, lan_gui: 1,
  thoi_gian_tao: '2026-11-21T03:00:00Z', thoi_gian_tiep_nhan: null, nguoi_tiep_nhan: null, ten_nguoi_tiep_nhan: null, ten_ban: 'Bàn 05', loai_don: 'TAI_BAN',
  so_phut_cho: '3', muc_canh_bao: 'BINH_THUONG',
  danh_sach_mon: trangThaiMon.map((s, i) => ({ ma_chi_tiet_don_hang: 101 + i, ten_mon: i ? 'Chả giò' : 'Bún chả', so_luong: 1, ghi_chu: null, trang_thai: s })),
  ...extra,
});

describe('[Lỗi 2] Bếp tiếp nhận phiếu', () => {
  it('"Tiếp nhận": PATCH DANG_NAU cho TỪNG món (theo ma_chi_tiet_don_hang) song song, tải lại một lần', async () => {
    const pending = [];
    route({
      'GET /kitchen/tickets': () => ok([ticket()]),
      'PATCH /kitchen/items/:id/status': () => new Promise((resolve) => pending.push(() => resolve(ok({ ok: true })))),
    });
    const done = realKitchen.startTicket('12', 1);
    // Cả hai yêu cầu đã gửi trước khi yêu cầu nào trả về = song song.
    await waitFor(() => expect(pending.length).toBe(2));
    const patches = calls.filter((c) => c.key.startsWith('PATCH'));
    expect(patches.map((c) => c.key)).toEqual(['PATCH /kitchen/items/101/status', 'PATCH /kitchen/items/102/status']);
    expect(patches.every((c) => c.body.status === 'DANG_NAU' && c.body.trang_thai === 'DANG_NAU')).toBe(true);
    pending.forEach((r) => r());
    await expect(done).resolves.toMatchObject({ ok: true, count: 2 });
  });

  it('lỗi của backend được báo đúng thông điệp (không nuốt); món đã đang nấu thì không gửi lại', async () => {
    route({
      'GET /kitchen/tickets': () => ok([ticket(['DANG_NAU', 'CHO_NAU'])]),
      'PATCH /kitchen/items/:id/status': () => fail(403, 'ROLE_NOT_ALLOWED', 'Chỉ Đầu bếp và Quản lý được đổi trạng thái món'),
    });
    await expect(realKitchen.startTicket('12', 1)).rejects.toMatchObject({ status: 403, message: expect.stringContaining('Chỉ Đầu bếp và Quản lý') });
    expect(calls.filter((c) => c.key.startsWith('PATCH')).map((c) => c.key)).toEqual(['PATCH /kitchen/items/102/status']);
  });

  it('"Đã xong" từng món gửi DA_XONG; báo xong cả phiếu đi đủ Đang nấu rồi Đã xong cho mỗi món', async () => {
    route({ 'GET /kitchen/tickets': () => ok([ticket(['DANG_NAU', 'CHO_NAU'])]), 'PATCH /kitchen/items/:id/status': () => ok({ ok: true }) });
    await realKitchen.setItemStatus('101', 'READY');
    expect(calls.at(-1)).toMatchObject({ key: 'PATCH /kitchen/items/101/status', body: { status: 'DA_XONG' } });
    calls.length = 0;
    await realKitchen.markTicketReady('12', 1);
    const seq = calls.filter((c) => c.key.startsWith('PATCH')).map((c) => `${c.key.split('/')[3]}:${c.body.status}`);
    expect(seq.filter((s) => s.startsWith('102'))).toEqual(['102:DANG_NAU', '102:DA_XONG']);
    expect(seq.filter((s) => s.startsWith('101'))).toEqual(['101:DA_XONG']);
  });

  it('màn bếp: bấm Bắt đầu chế biến -> phiếu chuyển "Đang chế biến" theo dữ liệu backend trả lại (phiếu 1 món)', async () => {
    // Đổi 12/12: phiếu từ 2 món trở lên nhận TỪNG món (xem test bên dưới); nút nhận cả phiếu chỉ còn cho phiếu 1 món.
    let state = ['CHO_NAU'];
    route({
      'GET /kitchen/tickets': () => ok([ticket(state, state.includes('DANG_NAU') ? { trang_thai_phieu_bep: 'DANG_CHE_BIEN', ten_nguoi_tiep_nhan: 'Đầu bếp 01' } : {})]),
      'PATCH /kitchen/items/:id/status': () => {
        state = state.map(() => 'DANG_NAU');
        return ok({ ok: true });
      },
    });
    const user = userEvent.setup();
    renderWithRouter(<Route path="/bep" element={<KitchenHome title="Bếp" />} />, { path: '/bep', auth: fakeAuth(USERS.kitchen) });
    const t = await screen.findByTestId('kitchen-ticket');
    expect(t).toHaveAttribute('data-status', 'NEW');
    await user.click(within(t).getByTestId('btn-start-ticket'));
    await waitFor(() => expect(screen.getByTestId('kitchen-ticket')).toHaveAttribute('data-status', 'PREPARING'));
    expect(screen.getByTestId('ticket-cook')).toHaveTextContent('Đầu bếp 01');
  });

  it('phiếu nhiều món: nhận và làm từng món, món này xong mới làm món kế', async () => {
    let state = ['CHO_NAU', 'CHO_NAU'];
    route({
      'GET /kitchen/tickets': () => ok([ticket(state, state.includes('DANG_NAU') ? { trang_thai_phieu_bep: 'DANG_CHE_BIEN', ten_nguoi_tiep_nhan: 'Đầu bếp 01' } : {})]),
      'PATCH /kitchen/items/:id/status': () => {
        state = ['DANG_NAU', 'CHO_NAU']; // chỉ món được bấm chuyển sang đang nấu
        return ok({ ok: true });
      },
    });
    const user = userEvent.setup();
    renderWithRouter(<Route path="/bep" element={<KitchenHome title="Bếp" />} />, { path: '/bep', auth: fakeAuth(USERS.kitchen) });
    const t = await screen.findByTestId('kitchen-ticket');
    expect(within(t).queryByTestId('btn-start-ticket')).toBeNull();
    expect(within(t).getByTestId('per-item-hint')).toBeInTheDocument();
    const starts = within(t).getAllByTestId('btn-item-start');
    expect(starts).toHaveLength(2);
    await user.click(starts[0]);
    await waitFor(() => expect(screen.getByTestId('kitchen-ticket')).toHaveAttribute('data-status', 'PREPARING'));
    // món 1 đang nấu -> món 2 bị khóa cho tới khi món 1 xong
    expect(screen.getAllByTestId('btn-item-start')).toHaveLength(1);
    expect(screen.getByTestId('btn-item-start')).toBeDisabled();
    expect(screen.getByTestId('btn-item-done')).toBeInTheDocument();
  });

  it('màn bếp đang trống vẫn tự hiện phiếu mới (sự kiện socket -> "orders")', async () => {
    let rows = [];
    route({ 'GET /kitchen/tickets': () => ok(rows) });
    renderWithRouter(<Route path="/bep" element={<KitchenHome title="Bếp" />} />, { path: '/bep', auth: fakeAuth(USERS.kitchen) });
    expect(await screen.findByText('Đã xử lý hết đơn trong bếp')).toBeInTheDocument();
    rows = [ticket()];
    act(() => publish('orders'));
    expect(await screen.findByTestId('kitchen-ticket')).toHaveAttribute('data-order-code', 'DH-12');
  });
});
