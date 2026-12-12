import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route } from 'react-router-dom';
import RequireRole from './RequireRole.jsx';
import AuthProvider from './AuthProvider.jsx';
import { useAuth } from './authContext.js';
import { ROLE_CONFIG, ROLES, homePathFor } from './roles.js';
import AppLayout from '../layouts/AppLayout.jsx';
import { ToastProvider } from '../components/Toast.jsx';
import { renderWithRouter, fakeAuth, LocationProbe, USERS } from '../test/utils.jsx';

const guarded = (role) => (
  <Route element={<RequireRole role={role} />}>
    <Route path={`${ROLE_CONFIG[role].base}/*`} element={<p>Trang {role}</p>} />
  </Route>
);

describe('RequireRole — chặn truy cập theo vai trò', () => {
  it('[AUTH-11] chưa đăng nhập: mở trang quản lý thì về /dang-nhap kèm next', () => {
    renderWithRouter(guarded(ROLES.MANAGER), { path: '/quan-ly/nhan-su' });
    expect(screen.getByTestId('location')).toHaveTextContent('/dang-nhap?next=%2Fquan-ly%2Fnhan-su');
  });

  it('[AUTH-21] nhân viên phục vụ mở URL quản lý: chuyển về trang chủ phục vụ', () => {
    renderWithRouter(guarded(ROLES.MANAGER), { path: '/quan-ly/nhan-su', auth: fakeAuth(USERS.server) });
    expect(screen.getByTestId('location')).toHaveTextContent('/phuc-vu');
    expect(screen.queryByText(/Trang MANAGER/)).not.toBeInTheDocument();
  });

  it('[KIT-14] khách mở URL khu bếp: chuyển về trang khách', () => {
    renderWithRouter(guarded(ROLES.KITCHEN), { path: '/bep', auth: fakeAuth(USERS.customer) });
    expect(screen.getByTestId('location')).toHaveTextContent('/khach');
  });

  it('đúng vai trò thì vào được', () => {
    renderWithRouter(guarded(ROLES.MANAGER), { path: '/quan-ly', auth: fakeAuth(USERS.manager) });
    expect(screen.getByText('Trang MANAGER')).toBeInTheDocument();
  });

  it('homePathFor trả đúng trang chủ từng vai trò', () => {
    expect([ROLES.CUSTOMER, ROLES.SERVER, ROLES.KITCHEN, ROLES.MANAGER].map(homePathFor)).toEqual(['/khach', '/phuc-vu', '/bep', '/quan-ly']);
  });
});

describe('AppLayout — mỗi vai trò chỉ thấy menu của mình', () => {
  const MENUS = {
    CUSTOMER: ['Trang chủ', 'Thực đơn / Đặt món', 'Đặt bàn', 'Đơn hàng & Thanh toán'],
    SERVER: ['Trang chủ', 'Sơ đồ bàn', 'Quản lý đặt bàn', 'Quản lý đơn món', 'Quản lý thanh toán', 'Tiến độ bếp'],
    KITCHEN: ['Trang chủ', 'Đơn vào bếp', 'Món đang làm', 'Lịch sử chế biến', 'Tình trạng món'],
    MANAGER: ['Trang chủ', 'Đơn hàng', 'Quản lý bàn', 'Quản lý đặt bàn', 'Thực đơn', 'Nhân sự', 'Khách hàng', 'Báo cáo', 'Voucher & phí', 'Cấu hình'],
  };
  const userByRole = { CUSTOMER: USERS.customer, SERVER: USERS.server, KITCHEN: USERS.kitchen, MANAGER: USERS.manager };

  it.each(Object.keys(MENUS))('[AUTH-05] menu của vai trò %s', (role) => {
    const base = ROLE_CONFIG[role].base;
    renderWithRouter(
      <Route path={base} element={<AppLayout />}>
        <Route index element={<p>Nội dung</p>} />
      </Route>,
      { path: base, auth: fakeAuth(userByRole[role]) },
    );
    const items = screen.getAllByTestId('menu-item').map((el) => el.textContent.trim());
    expect(items).toEqual(MENUS[role]);
    // Không lọt mục quản trị sang vai trò khác.
    if (role !== 'MANAGER') expect(items).not.toContain('Nhân sự');
  });

  it('[AUTH-11] bấm Đăng xuất hiện hộp xác nhận; xác nhận thì gọi logout và về /dang-nhap', async () => {
    const user = userEvent.setup();
    const auth = fakeAuth(USERS.customer);
    renderWithRouter(
      <Route path="/khach" element={<AppLayout />}>
        <Route index element={<p>Nội dung</p>} />
      </Route>,
      { path: '/khach', auth },
    );
    await user.click(screen.getByTestId('sidebar-logout'));
    expect(screen.getByRole('dialog', { name: 'Bạn muốn đăng xuất?' })).toBeInTheDocument();
    await user.click(screen.getByTestId('btn-confirm'));
    expect(auth.logout).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('location')).toHaveTextContent('/dang-nhap');
  });
});

describe('AuthProvider — phiên đăng nhập', () => {
  function Probe() {
    const { user, sessionMessage } = useAuth();
    return (
      <>
        <p data-testid="who">{user ? user.username : 'khách vãng lai'}</p>
        <p data-testid="msg">{sessionMessage}</p>
      </>
    );
  }
  const renderProvider = () =>
    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter>
            <Probe />
            <LocationProbe />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>,
    );

  afterEach(() => vi.useRealTimers());

  it('khôi phục phiên còn hạn từ localStorage', () => {
    localStorage.setItem('nep.session', JSON.stringify({ token: 't', user: USERS.manager, lastActive: Date.now() }));
    renderProvider();
    expect(screen.getByTestId('who')).toHaveTextContent('quanly01');
  });

  it('[AUTH-23] phiên không hoạt động quá 30 phút bị hủy và báo đăng nhập lại', () => {
    localStorage.setItem('nep.session', JSON.stringify({ token: 't', user: USERS.manager, lastActive: Date.now() - 31 * 60 * 1000 }));
    renderProvider();
    expect(screen.getByTestId('who')).toHaveTextContent('khách vãng lai');
    expect(screen.getByTestId('msg')).toHaveTextContent('hết hạn sau 30 phút');
    expect(localStorage.getItem('nep.session')).toBeNull();
  });

  it('[AUTH-23] phiên đang mở tự hết hạn khi để yên quá 30 phút', () => {
    vi.useFakeTimers();
    localStorage.setItem('nep.session', JSON.stringify({ token: 't', user: USERS.manager, lastActive: Date.now() }));
    renderProvider();
    expect(screen.getByTestId('who')).toHaveTextContent('quanly01');
    act(() => {
      vi.advanceTimersByTime(31 * 60 * 1000);
    });
    expect(screen.getByTestId('who')).toHaveTextContent('khách vãng lai');
  });
});
