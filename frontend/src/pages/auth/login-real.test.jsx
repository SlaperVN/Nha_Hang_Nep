import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Route } from 'react-router-dom';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import LoginPage from './LoginPage.jsx';
import { renderWithRouter, fakeAuth } from '../../test/utils.jsx';
import { setApiMode } from '../../api/apiMode.js';
import { resetRealSessionForTest } from '../../api/real/session.js';
import * as authApi from '../../api/auth.js';

// Bước v3: màn đăng nhập ở chế độ backend thật (fetch GIẢ, không gọi backend thật).
// Backend v3 (auth.service.js): sai mật khẩu -> 401 INVALID_CREDENTIALS, error.details.so_lan_con_lai; sai đủ số lần -> 403 ACCOUNT_LOCKED.
const fail = (status, code, message, details) => ({ status, ok: false, json: async () => ({ success: false, error: { code, message, details } }) });

let reply;
beforeEach(() => {
  resetRealSessionForTest();
  setApiMode('real');
  vi.stubGlobal('fetch', vi.fn(async () => reply));
});
afterEach(() => vi.unstubAllGlobals());

function renderLogin() {
  const auth = fakeAuth(null, { login: (identifier, password) => authApi.login({ identifier, password }).then((r) => r.user) });
  renderWithRouter(<Route path="/dang-nhap" element={<LoginPage />} />, { path: '/dang-nhap', auth });
}

async function submit(user) {
  await user.type(screen.getByTestId('input-username'), 'admin');
  await user.type(screen.getByTestId('input-password'), 'sai-mat-khau');
  await user.click(screen.getByTestId('btn-login'));
}

describe('Đăng nhập với backend thật (v3)', () => {
  it('[AUTH-07] sai mật khẩu: hiện số lần thử còn lại từ error.details.so_lan_con_lai', async () => {
    reply = fail(401, 'INVALID_CREDENTIALS', 'Sai tên đăng nhập hoặc mật khẩu', { so_lan_con_lai: 2 });
    const user = userEvent.setup();
    renderLogin();
    await submit(user);
    expect(await screen.findByText(/Còn 2 lần thử trước khi tài khoản bị khóa tạm thời/)).toBeInTheDocument();
  });

  it('[AUTH-08] sai quá số lần: 403 ACCOUNT_LOCKED hiện thông báo khóa tạm của backend', async () => {
    reply = fail(403, 'ACCOUNT_LOCKED', 'Sai mật khẩu quá nhiều lần, tài khoản bị khóa tạm thời');
    const user = userEvent.setup();
    renderLogin();
    await submit(user);
    expect(await screen.findByText('Tài khoản tạm khóa')).toBeInTheDocument();
    expect(screen.getByText('Sai mật khẩu quá nhiều lần, tài khoản bị khóa tạm thời')).toBeInTheDocument();
  });

  it('backend không gửi so_lan_con_lai: giữ thông báo chung, không hiện "Còn … lần"', async () => {
    reply = fail(401, 'INVALID_CREDENTIALS', 'Sai tên đăng nhập hoặc mật khẩu');
    const user = userEvent.setup();
    renderLogin();
    await submit(user);
    expect(await screen.findByText('Email, tên đăng nhập hoặc mật khẩu chưa đúng. Vui lòng kiểm tra và thử lại.')).toBeInTheDocument();
    expect(screen.queryByText(/lần thử/)).toBeNull();
  });
});
