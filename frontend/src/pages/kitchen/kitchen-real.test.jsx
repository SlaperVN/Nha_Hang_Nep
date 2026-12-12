import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Route } from 'react-router-dom';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import KitchenHome from './KitchenHome.jsx';
import KitchenHistoryPage from './KitchenHistoryPage.jsx';
import KitchenProgressPage from '../server/KitchenProgressPage.jsx';
import NotificationBell from '../../layouts/NotificationBell.jsx';
import { renderWithRouter, fakeAuth, USERS } from '../../test/utils.jsx';
import { setApiMode } from '../../api/apiMode.js';
import { resetRealSessionForTest, setTokens } from '../../api/real/session.js';
import { getKitchenHistory } from '../../api/kitchen.js';
import { REALTIME_EVENT, rememberTableNames } from '../../api/real/realtimeEvents.js';

// Đợt sửa 3 lỗi (bếp, tiến độ bếp, thông báo) — fetch GIẢ theo đúng tên trường backend v3, không gọi backend thật.
const ok = (data) => ({ status: 200, ok: true, json: async () => ({ success: true, data }) });
const fail = (status, code, message) => ({ status, ok: false, json: async () => ({ success: false, error: { code, message } }) });

// v_man_hinh_bep: phiếu 3 đang chế biến (DANG_CHE_BIEN, có món DANG_NAU), phiếu 4 chờ tiếp nhận (CHO_TIEP_NHAN, món CHO_NAU).
const TICKETS = [
  {
    ma_phieu_bep: 3, ma_don_hang: 12, ma_don: 'DH-0012', ma_tram: 1, ten_tram: 'Bếp nóng', trang_thai_phieu_bep: 'DANG_CHE_BIEN', muc_uu_tien: 0, lan_gui: 1,
    thoi_gian_tao: '2026-11-15T03:00:00Z', thoi_gian_tiep_nhan: '2026-11-15T03:02:00Z', ten_nguoi_tiep_nhan: 'Bếp C', ten_ban: 'Bàn 05', loai_don: 'TAI_BAN', so_phut_cho: 8, muc_canh_bao: 'BINH_THUONG',
    danh_sach_mon: [{ ma_chi_tiet_don_hang: 101, ten_mon: 'Bún chả Hà Nội', so_luong: 2, ghi_chu: null, trang_thai: 'DANG_NAU' }],
  },
  {
    ma_phieu_bep: 4, ma_don_hang: 13, ma_don: 'DH-0013', ma_tram: 1, ten_tram: 'Bếp nóng', trang_thai_phieu_bep: 'CHO_TIEP_NHAN', muc_uu_tien: 0, lan_gui: 1,
    thoi_gian_tao: '2026-11-15T03:05:00Z', ten_ban: 'Bàn 02', loai_don: 'TAI_BAN', so_phut_cho: 3, muc_canh_bao: 'BINH_THUONG',
    danh_sach_mon: [{ ma_chi_tiet_don_hang: 120, ten_mon: 'Gỏi cuốn', so_luong: 1, ghi_chu: null, trang_thai: 'CHO_NAU' }],
  },
];

let fetchMock;
beforeEach(() => {
  resetRealSessionForTest();
  setApiMode('real');
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());
const path = (url) => new URL(String(url), 'http://x').pathname.replace('/api/v1', '') + new URL(String(url), 'http://x').search;

describe('[Lỗi 1] Bếp: "Món đang làm" và "Lịch sử chế biến" (chế độ thật)', () => {
  beforeEach(() => setTokens({ accessToken: 'acc-DAU_BEP', refreshToken: 'r' }));

  it('"Món đang làm": chỉ phiếu đang chế biến (DANG_CHE_BIEN / món DANG_NAU), không lẫn phiếu chờ tiếp nhận', async () => {
    fetchMock.mockImplementation(async (url) => (path(url) === '/kitchen/tickets' ? ok(TICKETS) : fail(404, 'ROUTE_NOT_FOUND', 'x')));
    renderWithRouter(<Route path="/bep/mon-dang-lam" element={<KitchenHome title="Món đang làm" only={['PREPARING']} />} />, { path: '/bep/mon-dang-lam', auth: fakeAuth(USERS.kitchen) });
    const cards = await screen.findAllByTestId('kitchen-ticket');
    expect(cards.map((c) => c.getAttribute('data-status'))).toEqual(['PREPARING']);
    expect(cards[0]).toHaveTextContent('DH-0012');
    expect(screen.queryByText('DH-0013')).toBeNull();
    expect(screen.getAllByRole('region').map((r) => r.getAttribute('aria-label'))).toEqual(['Đang chế biến']);
  });

  it('"Lịch sử chế biến": backend chưa có GET /kitchen/history (404 ROUTE_NOT_FOUND) -> báo "Chờ backend", không trống im lặng', async () => {
    fetchMock.mockResolvedValue(fail(404, 'ROUTE_NOT_FOUND', 'Không có route GET /api/v1/kitchen/history'));
    renderWithRouter(<Route path="/bep/lich-su" element={<KitchenHistoryPage />} />, { path: '/bep/lich-su', auth: fakeAuth(USERS.kitchen) });
    const box = await screen.findByTestId('history-waiting-backend');
    expect(box).toHaveTextContent('Chờ backend: chưa có API lịch sử');
    expect(box).toHaveTextContent('GET /kitchen/history');
    expect(path(fetchMock.mock.calls[0][0])).toBe('/kitchen/history?limit=50');
  });

  it('khi backend có GET /kitchen/history (hợp đồng ĐX-A): hiện phiếu HOAN_THANH với món, trạm, người làm, thời gian', async () => {
    fetchMock.mockResolvedValue(ok([{
      ma_phieu_bep: 2, ma_don_hang: 11, ma_don: 'DH-0011', ten_tram: 'Bếp nóng', ten_ban: 'Bàn 03', loai_don: 'TAI_BAN',
      thoi_gian_tao: '2026-11-15T02:00:00Z', thoi_gian_tiep_nhan: '2026-11-15T02:01:00Z', thoi_gian_hoan_thanh: '2026-11-15T02:12:00Z',
      ten_nguoi_tiep_nhan: 'Bếp C', so_phut_hoan_thanh: 12,
      danh_sach_mon: [{ ma_chi_tiet_don_hang: 90, ten_mon: 'Cơm tấm', so_luong: 2, ghi_chu: null, trang_thai: 'DA_PHUC_VU' }],
    }]));
    expect(await getKitchenHistory({ from: '2026-11-15', to: '2026-11-15', limit: 20 })).toEqual([expect.objectContaining({
      code: 'DH-0011', tableName: 'Bàn 03', station: 'Bếp nóng', cook: 'Bếp C', doneAt: '2026-11-15T02:12:00.000Z', minutes: 12,
      items: [expect.objectContaining({ name: 'Cơm tấm', qty: 2, status: 'SERVED' })],
    })]);
    expect(path(fetchMock.mock.calls[0][0])).toBe('/kitchen/history?limit=20&from=2026-11-15&to=2026-11-15');
  });

  it('mô phỏng: lịch sử lấy từ các đợt đã nấu xong của dữ liệu mẫu (không gọi mạng)', async () => {
    setApiMode('mock');
    const list = await getKitchenHistory();
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((h) => h.items.filter((i) => i.status !== 'CANCELLED').every((i) => ['READY', 'SERVED'].includes(i.status)))).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('[Lỗi 2] Phục vụ: "Tiến độ bếp" bị 403', () => {
  it('GET /kitchen/tickets trả 403 ROLE_NOT_ALLOWED -> báo rõ vai trò chưa được phép, không để trang trống', async () => {
    setTokens({ accessToken: 'acc-PHUC_VU', refreshToken: 'r' });
    fetchMock.mockImplementation(async (url) => (path(url) === '/kitchen/tickets' ? fail(403, 'ROLE_NOT_ALLOWED', 'Bạn không có quyền thực hiện thao tác này') : ok({ chua_doc: 0, data: [] })));
    renderWithRouter(<Route path="/phuc-vu/tien-do-bep" element={<KitchenProgressPage />} />, { path: '/phuc-vu/tien-do-bep', auth: fakeAuth(USERS.server) });
    const err = await screen.findByTestId('progress-error');
    expect(err).toHaveTextContent('Vai trò Phục vụ chưa được phép xem tiến độ bếp');
    expect(err).toHaveTextContent('GET /kitchen/tickets');
  });

  it('khi backend cho Phục vụ đọc (ĐX-B): hiện phiếu như bình thường', async () => {
    setTokens({ accessToken: 'acc-PHUC_VU', refreshToken: 'r' });
    fetchMock.mockImplementation(async (url) => (path(url) === '/kitchen/tickets' ? ok(TICKETS) : ok({ chua_doc: 0, data: [] })));
    renderWithRouter(<Route path="/phuc-vu/tien-do-bep" element={<KitchenProgressPage />} />, { path: '/phuc-vu/tien-do-bep', auth: fakeAuth(USERS.server) });
    expect(await screen.findAllByTestId('progress-ticket')).toHaveLength(2);
    expect(screen.queryByTestId('progress-error')).toBeNull();
  });
});

describe('[Lỗi 3] Thông báo: toast + số chưa đọc theo sự kiện socket, lọc theo vai trò', () => {
  const fire = (event, data) => act(() => {
    window.dispatchEvent(new CustomEvent(REALTIME_EVENT, { detail: { event, data } }));
  });

  it('Bếp: kitchen:newTicket -> toast "Phiếu bếp mới" + tăng số chưa đọc; item:ready (của Phục vụ) thì bỏ qua', async () => {
    setTokens({ accessToken: 'acc-DAU_BEP', refreshToken: 'r' });
    fetchMock.mockResolvedValue(ok({ chua_doc: 0, data: [] }));
    const user = userEvent.setup();
    renderWithRouter(<Route path="/" element={<NotificationBell />} />, { auth: fakeAuth(USERS.kitchen) });
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(fetchMock.mock.calls.some(([u]) => path(u) === '/notifications')).toBe(true);
    fire('item:ready', { ma_chi_tiet_don_hang: 1, ten_mon: 'Chè', ma_ban: 5 });
    expect(screen.queryByTestId('notification-unread')).toBeNull();
    fire('kitchen:newTicket', { ma_don_hang: 12 });
    expect(await screen.findByTestId('notification-unread')).toHaveTextContent('1');
    expect(screen.getByText('Phiếu bếp mới: Đơn #12 vừa được gửi xuống bếp.')).toBeInTheDocument();
    await user.click(screen.getByTestId('notification-bell'));
    const item = screen.getAllByTestId('notification-item')[0];
    expect(item).toHaveAttribute('data-live', 'true');
    await user.click(item.querySelector('button'));
    await waitFor(() => expect(screen.queryByTestId('notification-unread')).toBeNull());
  });

  it('Phục vụ: item:ready, item:served, payment:completed, table:freed -> 4 toast, số chưa đọc = 4 + số chưa đọc của backend', async () => {
    setTokens({ accessToken: 'acc-PHUC_VU', refreshToken: 'r' });
    fetchMock.mockResolvedValue(ok({ chua_doc: 2, data: [
      { ma_thong_bao: 9, loai_thong_bao: 'MON_SAN_SANG', tieu_de: 'Món sẵn sàng', noi_dung: 'Bún chả', ma_don_hang: 12, da_doc: false, ngay_tao: '2026-11-15T03:10:00Z' },
      { ma_thong_bao: 8, loai_thong_bao: 'YEU_CAU_THANH_TOAN', tieu_de: 'Khách yêu cầu thanh toán', noi_dung: 'Bàn 05', ma_don_hang: 12, da_doc: false, ngay_tao: '2026-11-15T03:09:00Z' },
    ] }));
    renderWithRouter(<Route path="/" element={<NotificationBell />} />, { auth: fakeAuth(USERS.server) });
    expect(await screen.findByTestId('notification-unread')).toHaveTextContent('2');
    // Yêu cầu đổi (F8): toast hiện SỐ BÀN (tên bàn đã tải trên sơ đồ, ma_ban 5 = "Bàn 05"), không hiện ma_ban.
    rememberTableNames([{ id: '5', name: 'Bàn 05' }]);
    fire('kitchen:newTicket', { ma_don_hang: 12 }); // không phải của Phục vụ
    fire('item:ready', { ma_chi_tiet_don_hang: 101, ten_mon: 'Bún chả', ma_ban: 5 });
    fire('item:served', { ma_chi_tiet_don_hang: 101, ma_don_hang: 12, ma_ban: 5 });
    fire('payment:completed', { ma_don_hang: 12 });
    fire('table:freed', { ma_ban: 5 });
    expect(await screen.findByTestId('notification-unread')).toHaveTextContent('6');
    expect(screen.getByText('Món đã xong: Bún chả đã nấu xong · bàn 05 — mang ra cho khách.')).toBeInTheDocument();
    expect(screen.getByText('Bàn chờ dọn: Bàn 05 đã thanh toán, chờ dọn.')).toBeInTheDocument();
  });
});
