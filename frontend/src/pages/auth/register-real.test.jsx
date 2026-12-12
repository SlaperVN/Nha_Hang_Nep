import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Route } from 'react-router-dom';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import RegisterPage from './RegisterPage.jsx';
import { renderWithRouter, LocationProbe } from '../../test/utils.jsx';
import { setApiMode } from '../../api/apiMode.js';
import { resetRealSessionForTest } from '../../api/real/session.js';

// Màn đăng ký ở chế độ backend thật (v3): 2 bước xin OTP -> nhập OTP. fetch GIẢ, không gọi backend thật.
const ok = (data, status = 200) => ({ status, ok: status < 400, json: async () => ({ success: true, data }) });
const fail = (status, code, message) => ({ status, ok: false, json: async () => ({ success: false, error: { code, message } }) });

let replies;
let calls;
beforeEach(() => {
  resetRealSessionForTest();
  setApiMode('real');
  calls = [];
  replies = {};
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init) => {
      const path = new URL(String(url), 'http://x').pathname.replace('/api/v1', '');
      calls.push({ path, body: init.body ? JSON.parse(init.body) : undefined });
      return replies[path] ?? fail(404, 'ROUTE_NOT_FOUND', 'x');
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

async function fillForm(user) {
  renderWithRouter([<Route key="r" path="/dang-ky" element={<RegisterPage />} />, <Route key="s" path="/dang-ky/thanh-cong" element={<LocationProbe />} />], { path: '/dang-ky' });
  await user.type(screen.getByTestId('input-fullname'), 'Nguyễn An');
  await user.type(screen.getByTestId('input-phone'), '0901234567');
  await user.type(screen.getByTestId('input-email'), 'an@example.com');
  await user.type(screen.getByTestId('input-password'), 'Abc@12345');
  await user.type(screen.getByTestId('input-confirm-password'), 'Abc@12345');
}

describe('[AUTH-01] Đăng ký khách ở chế độ backend thật', () => {
  it('bước 1 xin OTP (hộp thư mô phỏng hiện otp_demo), bước 2 nhập OTP -> tạo tài khoản -> màn đăng ký thành công', async () => {
    replies['/auth/register/otp'] = ok({ ok: true, kenh: 'EMAIL', het_han_sau_giay: 300, otp_demo: '246810' });
    replies['/auth/register'] = ok({ accessToken: 'a', refreshToken: 'r', user: { id: 21, ten_dang_nhap: 'an', ho_ten: 'Nguyễn An', role: 'KHACH' } }, 201);
    replies['/auth/me'] = ok({ ok: true });
    replies['/auth/logout'] = ok({ ok: true });
    const user = userEvent.setup();
    await fillForm(user);
    expect(screen.getByTestId('btn-register')).toHaveTextContent('Nhận mã xác thực');
    await user.click(screen.getByTestId('btn-register'));
    expect(await screen.findByTestId('register-otp-step')).toBeInTheDocument();
    expect(screen.getByTestId('demo-mailbox')).toHaveTextContent('246810');
    // Yêu cầu đổi (final8, ý 1): gửi so_dien_thoai ở cả hai bước để backend v6 chặn trùng SĐT.
    expect(calls[0]).toEqual({ path: '/auth/register/otp', body: { identifier: 'an@example.com', so_dien_thoai: '0901234567' } });
    const cells = screen.getAllByRole('textbox').filter((el) => el.closest('[data-testid="register-otp-step"]'));
    await user.click(cells[0]);
    await user.keyboard('246810');
    await user.click(screen.getByTestId('btn-register'));
    expect(await screen.findByTestId('location')).toHaveTextContent('/dang-ky/thanh-cong');
    expect(calls.find((c) => c.path === '/auth/register').body).toEqual({ ho_ten: 'Nguyễn An', identifier: 'an@example.com', mat_khau: 'Abc@12345', otp: '246810', so_dien_thoai: '0901234567' });
    expect(calls.some((c) => c.path === '/auth/me')).toBe(false);
  });

  it('email đã có tài khoản: hiện đúng thông điệp backend (không phải "Kết nối tạm thời gián đoạn")', async () => {
    replies['/auth/register/otp'] = fail(409, 'DUPLICATE_DATA', 'Email đã được sử dụng');
    const user = userEvent.setup();
    await fillForm(user);
    await user.click(screen.getByTestId('btn-register'));
    expect(await screen.findByText('Email đã được sử dụng')).toBeInTheDocument();
    expect(screen.queryByText(/Kết nối tạm thời gián đoạn/)).toBeNull();
    expect(screen.queryByTestId('register-otp-step')).toBeNull();
  });

  it('mất mạng thật mới hiện "Kết nối tạm thời gián đoạn"', async () => {
    vi.mocked(fetch).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const user = userEvent.setup();
    await fillForm(user);
    await user.click(screen.getByTestId('btn-register'));
    expect(await screen.findByText('Kết nối tạm thời gián đoạn. Vui lòng thử lại.')).toBeInTheDocument();
  });
});
