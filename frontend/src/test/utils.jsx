import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { vi } from 'vitest';
import { AuthContext } from '../auth/authContext.js';
import { ToastProvider } from '../components/Toast.jsx';

/** Hiện đường dẫn hiện tại để test kiểm tra chuyển trang. */
export function LocationProbe() {
  const loc = useLocation();
  return <output data-testid="location">{loc.pathname + loc.search}</output>;
}

/** Giá trị AuthContext giả để render thành phần cần đăng nhập. */
export function fakeAuth(user = null, overrides = {}) {
  return {
    user,
    isAuthenticated: Boolean(user),
    login: vi.fn(),
    devLogin: vi.fn(),
    logout: vi.fn().mockResolvedValue(undefined),
    updateUser: vi.fn(),
    sessionMessage: '',
    clearSessionMessage: vi.fn(),
    ...overrides,
  };
}

/**
 * Render một cây route trong MemoryRouter + ToastProvider + AuthContext.
 * routes: các phần tử <Route>; luôn có thêm route "*" hiện LocationProbe.
 */
export function renderWithRouter(routes, { path = '/', auth = fakeAuth() } = {}) {
  return render(
    <ToastProvider>
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            {routes}
            <Route path="*" element={<LocationProbe />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </ToastProvider>,
  );
}

export const USERS = {
  customer: { id: 'u-khach01', username: 'khach01', email: 'linhan@example.com', phone: '0900000000', fullName: 'Nguyễn Linh An', role: 'CUSTOMER', status: 'ACTIVE' },
  server: { id: 'u-phucvu01', username: 'phucvu01', email: 'khang.tran@example.com', phone: '0900000002', fullName: 'Trần Minh Khang', role: 'SERVER', status: 'ACTIVE' },
  kitchen: { id: 'u-daubep01', username: 'daubep01', email: 'nam.le@example.com', phone: '0900000007', fullName: 'Lê Hoàng Nam', role: 'KITCHEN', status: 'ACTIVE' },
  manager: { id: 'u-quanly01', username: 'quanly01', email: 'ha.pham@example.com', phone: '0900000001', fullName: 'Phạm Thu Hà', role: 'MANAGER', status: 'ACTIVE' },
};
