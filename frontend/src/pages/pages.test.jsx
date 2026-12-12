import { describe, expect, it } from 'vitest';
import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import AuthProvider from '../auth/AuthProvider.jsx';
import { ToastProvider } from '../components/Toast.jsx';
import LoginPage from './auth/LoginPage.jsx';
import RegisterPage from './auth/RegisterPage.jsx';
import KitchenHome from './kitchen/KitchenHome.jsx';
import ManagerHome from './manager/ManagerHome.jsx';
import ServerHome from './server/ServerHome.jsx';
import CustomerHome from './customer/CustomerHome.jsx';
import { renderWithRouter, fakeAuth, LocationProbe, USERS } from '../test/utils.jsx';

/** Render với AuthProvider thật (dùng API mô phỏng). */
function renderApp(path, routes) {
  return render(
    <ToastProvider>
      <AuthProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            {routes}
            <Route path="*" element={<LocationProbe />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </ToastProvider>,
  );
}

describe('LoginPage', () => {
  it('[AUTH-02] bỏ trống thì báo lỗi từng trường, không gọi đăng nhập', async () => {
    const user = userEvent.setup();
    renderApp('/dang-nhap', <Route path="/dang-nhap" element={<LoginPage />} />);
    await user.click(screen.getByTestId('btn-login'));
    expect(screen.getByText('Vui lòng nhập email hoặc tên đăng nhập.')).toBeInTheDocument();
    expect(screen.getByText('Vui lòng nhập mật khẩu.')).toBeInTheDocument();
    expect(screen.queryByTestId('error-message')).not.toBeInTheDocument();
  });

  it('[AUTH-06] sai mật khẩu: thông báo lỗi chung, vẫn ở trang đăng nhập', async () => {
    const user = userEvent.setup();
    renderApp('/dang-nhap', <Route path="/dang-nhap" element={<LoginPage />} />);
    await user.type(screen.getByTestId('input-username'), 'khach01');
    await user.type(screen.getByTestId('input-password'), 'Sai@00000');
    await user.click(screen.getByTestId('btn-login'));
    expect(await screen.findByTestId('error-message')).toHaveTextContent('Email, tên đăng nhập hoặc mật khẩu chưa đúng');
    expect(screen.getByTestId('input-username')).toBeInTheDocument();
  });

  it('[AUTH-05] bấm tài khoản mẫu rồi đăng nhập thì vào đúng trang vai trò', async () => {
    const user = userEvent.setup();
    renderApp('/dang-nhap', <Route path="/dang-nhap" element={<LoginPage />} />);
    await user.click(within(screen.getByTestId('demo-accounts')).getByRole('button', { name: /daubep01/ }));
    expect(screen.getByTestId('input-username')).toHaveValue('daubep01');
    await user.click(screen.getByTestId('btn-login'));
    expect(await screen.findByTestId('location')).toHaveTextContent('/bep');
  });

  it('đăng nhập xong quay lại trang "next" nếu thuộc vai trò', async () => {
    const user = userEvent.setup();
    renderApp('/dang-nhap?next=%2Fquan-ly%2Fbao-cao', <Route path="/dang-nhap" element={<LoginPage />} />);
    expect(screen.getByText('Vui lòng đăng nhập để tiếp tục.')).toBeInTheDocument();
    await user.type(screen.getByTestId('input-username'), 'quanly01');
    await user.type(screen.getByTestId('input-password'), 'Abc@12345');
    await user.click(screen.getByTestId('btn-login'));
    expect(await screen.findByTestId('location')).toHaveTextContent('/quan-ly/bao-cao');
  });
});

describe('RegisterPage', () => {
  it('[AUTH-02] chỉ nhập họ tên: tóm tắt lỗi + lỗi từng trường, không chuyển trang', async () => {
    const user = userEvent.setup();
    renderApp('/dang-ky', <Route path="/dang-ky" element={<RegisterPage />} />);
    await user.type(screen.getByTestId('input-fullname'), 'A');
    await user.click(screen.getByTestId('btn-register'));
    expect(screen.getByTestId('error-message')).toHaveTextContent('Vui lòng kiểm tra thông tin');
    for (const msg of ['Vui lòng nhập số điện thoại.', 'Vui lòng nhập email.', 'Vui lòng tạo mật khẩu.', 'Vui lòng nhập lại mật khẩu.']) {
      expect(screen.getByText(msg)).toBeInTheDocument();
    }
    expect(screen.queryByTestId('location')).not.toBeInTheDocument();
  });
});

describe('Trang chủ theo vai trò', () => {
  it('[KIT-13] bếp: phiếu chờ quá 15 phút được tô đỏ và ghi "quá 15 phút"', async () => {
    renderWithRouter(<Route path="/bep" element={<KitchenHome />} />, { path: '/bep', auth: fakeAuth(USERS.kitchen) });
    const tickets = await screen.findAllByTestId('kitchen-ticket');
    const late = tickets.find((t) => t.dataset.orderCode === '#041');
    expect(late.className).toContain('ticket--late');
    expect(within(late).getByText(/25 phút · quá 15 phút/)).toBeInTheDocument();
    const fresh = tickets.find((t) => t.dataset.orderCode === '#048');
    expect(fresh.className).not.toContain('ticket--late');
  });

  it('[KIT-12] bếp: phiếu có món bị hủy hiện cảnh báo hủy và nhãn Đã hủy', async () => {
    renderWithRouter(<Route path="/bep" element={<KitchenHome />} />, { path: '/bep', auth: fakeAuth(USERS.kitchen) });
    const tickets = await screen.findAllByTestId('kitchen-ticket');
    const t = tickets.find((x) => x.dataset.orderCode === '#044');
    expect(within(t).getByRole('alert')).toHaveTextContent('Quản lý đã hủy 1 Chè sen nhãn lồng');
    expect(within(t).getByText('Đã hủy')).toBeInTheDocument();
  });

  it('[KIT-03] bếp: nhận món đầu tiên của phiếu chuyển phiếu sang cột Đang chế biến', async () => {
    // Đổi 12/12: phiếu 2 món trở lên nhận TỪNG món ("Làm món này"), không còn nút "Bắt đầu chế biến" cho cả phiếu.
    const user = userEvent.setup();
    renderWithRouter(<Route path="/bep" element={<KitchenHome />} />, { path: '/bep', auth: fakeAuth(USERS.kitchen) });
    const col = async (name) => within(await screen.findByRole('region', { name }));
    const t048 = (await col('Đơn mới')).getAllByTestId('kitchen-ticket').find((x) => x.dataset.orderCode === '#048');
    expect(within(t048).queryByRole('button', { name: 'Bắt đầu chế biến' })).toBeNull();
    await user.click(within(t048).getAllByTestId('btn-item-start')[0]);
    // Chờ đến khi phiếu #048 thật sự nằm trong cột Đang chế biến (API mô phỏng trả về bất đồng bộ).
    const t = await waitFor(() => {
      const found = within(screen.getByRole('region', { name: 'Đang chế biến' }))
        .getAllByTestId('kitchen-ticket')
        .find((x) => x.dataset.orderCode === '#048');
      expect(found).toBeTruthy();
      return found;
    });
    expect(within(t).getAllByText('Đang nấu')).toHaveLength(1); // món 1 đang nấu, món 2 chờ tới lượt
    expect(within(t).getByTestId('btn-item-start')).toBeDisabled();
    expect(within(t).getByTestId('order-status')).toHaveTextContent('Đang chế biến');
    // Cột Đơn mới không còn #048.
    expect(
      within(screen.getByRole('region', { name: 'Đơn mới' }))
        .getAllByTestId('kitchen-ticket')
        .map((x) => x.dataset.orderCode),
    ).not.toContain('#048');
  });

  it('bếp: lọc Mang đi chỉ còn phiếu mang đi', async () => {
    const user = userEvent.setup();
    renderWithRouter(<Route path="/bep" element={<KitchenHome />} />, { path: '/bep', auth: fakeAuth(USERS.kitchen) });
    await screen.findAllByTestId('kitchen-ticket');
    await user.click(screen.getByRole('button', { name: /Mang đi \(1\)/ }));
    const tickets = screen.getAllByTestId('kitchen-ticket');
    expect(tickets.map((t) => t.dataset.orderCode)).toEqual(['#M12']);
  });

  it('[TBL-01] quản lý: tình trạng bàn liệt kê đủ 5 trạng thái; tiền dạng 24.800.000đ', async () => {
    renderWithRouter(<Route path="/quan-ly" element={<ManagerHome />} />, { path: '/quan-ly', auth: fakeAuth(USERS.manager) });
    expect(await screen.findByText('24.800.000đ')).toBeInTheDocument();
    for (const label of ['Đang phục vụ', 'Trống', 'Đã đặt trước', 'Chờ thanh toán', 'Đang dọn']) {
      expect(screen.getAllByText(label).length).toBeGreaterThan(0);
    }
    expect(screen.getAllByTestId('order-code')).toHaveLength(4);
  });

  it('[NFR-11] phục vụ: lịch hẹn dạng dd/MM/yyyy HH:mm, không có ký hiệu ₫', async () => {
    const { container } = renderWithRouter(<Route path="/phuc-vu" element={<ServerHome />} />, { path: '/phuc-vu', auth: fakeAuth(USERS.server) });
    expect(await screen.findByText('28/10/2026 20:00')).toBeInTheDocument();
    expect(container.textContent).not.toContain('₫');
  });

  it('khách: thêm món vào giỏ hiện thông báo', async () => {
    const user = userEvent.setup();
    renderWithRouter(<Route path="/khach" element={<CustomerHome />} />, { path: '/khach', auth: fakeAuth(USERS.customer) });
    const [btn] = await screen.findAllByTestId('btn-add-to-cart');
    await user.click(btn);
    expect(await screen.findByText(/Đã thêm Gỏi cuốn tôm vườn vào giỏ/)).toBeInTheDocument();
  });

  it('khách: theo dõi đơn hiện trạng thái order theo quy ước (Đang chế biến)', async () => {
    renderWithRouter(<Route path="/khach" element={<CustomerHome />} />, { path: '/khach', auth: fakeAuth(USERS.customer) });
    const card = await screen.findByTestId('active-order');
    expect(within(card).getByTestId('order-status')).toHaveTextContent('Đang chế biến');
    expect(within(card).getByTestId('order-code')).toHaveTextContent('NEP-M-261028-046');
    expect(card.textContent).not.toMatch(/giao/i);
  });
});
