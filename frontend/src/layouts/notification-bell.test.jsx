import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Route } from 'react-router-dom';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import NotificationBell from './NotificationBell.jsx';
import CustomersPage from '../pages/manager/CustomersPage.jsx';
import { renderWithRouter, fakeAuth } from '../test/utils.jsx';
import { setApiMode } from '../api/apiMode.js';
import { resetRealSessionForTest, setTokens } from '../api/real/session.js';

// fetch GIẢ — không gọi backend thật.
const ok = (data) => ({ status: 200, ok: true, json: async () => ({ success: true, data }) });
const MANAGER = { id: 'u-quanly01', username: 'quanly01', fullName: 'Quản lý', role: 'MANAGER' };

afterEach(() => vi.unstubAllGlobals());

describe('[Lỗi 2] Chuông thông báo (chế độ thật)', () => {
  beforeEach(() => {
    resetRealSessionForTest();
    setApiMode('real');
    setTokens({ accessToken: 'acc-PHUC_VU', refreshToken: 'r' });
  });

  it('hiện số chưa đọc, mở danh sách, bấm thông báo chưa đọc -> POST /notifications/:id/read', async () => {
    let unread = 1;
    const fetchMock = vi.fn(async (url, init) => {
      const path = new URL(String(url), 'http://x').pathname.replace('/api/v1', '');
      if (init.method === 'POST') {
        unread = 0;
        return ok({ ok: true });
      }
      return ok({ chua_doc: unread, data: [{ ma_thong_bao: 9, loai_thong_bao: 'MON_SAN_SANG', tieu_de: 'Món đã xong', noi_dung: 'Bàn 05: Bún chả', ma_don_hang: 12, da_doc: unread === 0, ngay_tao: '2026-11-15T03:10:00Z', path }] });
    });
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    renderWithRouter(<Route path="/" element={<NotificationBell />} />);
    expect(await screen.findByTestId('notification-unread')).toHaveTextContent('1');
    await user.click(screen.getByTestId('notification-bell'));
    const item = screen.getByTestId('notification-item');
    expect(item).toHaveAttribute('data-read', 'false');
    expect(item).toHaveTextContent('Bàn 05: Bún chả');
    await user.click(item.querySelector('button'));
    await waitFor(() => expect(screen.queryByTestId('notification-unread')).toBeNull());
    expect(fetchMock.mock.calls.some(([u, i]) => i.method === 'POST' && String(u).endsWith('/api/v1/notifications/9/read'))).toBe(true);
  });
});

describe('[Lỗi 6] Trang Quản lý · Khách hàng', () => {
  it('mô phỏng: danh sách, tìm kiếm, khóa có xác nhận', async () => {
    setApiMode('mock');
    const user = userEvent.setup();
    renderWithRouter(<Route path="/quan-ly/khach-hang" element={<CustomersPage />} />, { path: '/quan-ly/khach-hang', auth: fakeAuth(MANAGER) });
    const row = await screen.findByText('khach01');
    expect(row.closest('[data-testid="customer-row"]')).toHaveAttribute('data-status', 'ACTIVE');
    await user.type(screen.getByTestId('customer-search'), 'khong-co-ai');
    expect(await screen.findByText('Không có khách hàng khớp "khong-co-ai".')).toBeInTheDocument();
    await user.clear(screen.getByTestId('customer-search'));
    await user.click(await screen.findByTestId('btn-lock-customer'));
    expect(screen.getByText('Khóa tài khoản khach01?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Khóa tài khoản' }));
    await waitFor(() => expect(screen.getByText('khach01').closest('[data-testid="customer-row"]')).toHaveAttribute('data-status', 'LOCKED'));
  });

  // Yêu cầu đổi (backend v4 có /customers): hộp "Chờ backend" chỉ còn cho backend cũ không có route.
  it('chế độ thật, backend cũ không có route: báo rõ "Chờ backend có API khách hàng", không trống im lặng', async () => {
    resetRealSessionForTest();
    setApiMode('real');
    setTokens({ accessToken: 'acc-QUAN_LY', refreshToken: 'r' });
    const fetchMock = vi.fn(async () => ({ status: 404, ok: false, json: async () => ({ success: false, error: { code: 'ROUTE_NOT_FOUND', message: 'Không tìm thấy' } }) }));
    vi.stubGlobal('fetch', fetchMock);
    renderWithRouter(<Route path="/quan-ly/khach-hang" element={<CustomersPage />} />, { path: '/quan-ly/khach-hang', auth: fakeAuth(MANAGER) });
    const box = await screen.findByTestId('customers-waiting-backend');
    expect(box).toHaveTextContent('Chờ backend có API khách hàng');
    expect(box).toHaveTextContent('GET /customers');
    expect(String(fetchMock.mock.calls[0][0])).toContain('/api/v1/customers?');
  });
});
