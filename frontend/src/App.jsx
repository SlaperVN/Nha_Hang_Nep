import { Navigate, Route, Routes } from 'react-router-dom';
import { ToastProvider } from './components/Toast.jsx';
import AuthProvider from './auth/AuthProvider.jsx';
import RequireRole from './auth/RequireRole.jsx';
import { ROLES, ROLE_CONFIG } from './auth/roles.js';
import PublicLayout from './layouts/PublicLayout.jsx';
import AppLayout from './layouts/AppLayout.jsx';
import HomePage from './pages/public/HomePage.jsx';
import LoginPage from './pages/auth/LoginPage.jsx';
import CustomerHome from './pages/customer/CustomerHome.jsx';
import ServerHome from './pages/server/ServerHome.jsx';
import KitchenHome from './pages/kitchen/KitchenHome.jsx';
import KitchenOverview from './pages/kitchen/KitchenOverview.jsx';
import KitchenOrderPage from './pages/kitchen/KitchenOrderPage.jsx';
import ManagerHome from './pages/manager/ManagerHome.jsx';
import PlaceholderPage from './pages/PlaceholderPage.jsx';
import MenuPage from './pages/customer/MenuPage.jsx';
import DishDetailPage from './pages/customer/DishDetailPage.jsx';
import CartPage from './pages/customer/CartPage.jsx';
import CheckoutPage from './pages/customer/CheckoutPage.jsx';
import OrdersPage from './pages/customer/OrdersPage.jsx';
import OrderDetailPage from './pages/customer/OrderDetailPage.jsx';
import StockPage from './pages/kitchen/StockPage.jsx';
import KitchenProgressPage from './pages/server/KitchenProgressPage.jsx';
import StaffOrdersPage from './pages/server/StaffOrdersPage.jsx';
import OrderFormPage from './pages/server/OrderFormPage.jsx';
import OrderEditorPage from './pages/server/OrderEditorPage.jsx';
import { lazyPage } from './routes/lazyPage.jsx';

// Trang bàn và thanh toán tải theo route (tách khỏi bundle chính).
const TablesPage = lazyPage(() => import('./pages/tables/TablesPage.jsx'));
const PaymentsPage = lazyPage(() => import('./pages/payments/PaymentsPage.jsx'));
const PaymentPage = lazyPage(() => import('./pages/payments/PaymentPage.jsx'));
const InvoicePage = lazyPage(() => import('./pages/payments/InvoicePage.jsx'));
const CustomerPayPage = lazyPage(() => import('./pages/customer/CustomerPayPage.jsx'));
const CustomerInvoicePage = lazyPage(() => import('./pages/customer/CustomerInvoicePage.jsx'));
const BookingPage = lazyPage(() => import('./pages/bookings/BookingPage.jsx'));
const StaffBookingsPage = lazyPage(() => import('./pages/bookings/StaffBookingsPage.jsx'));
const CustomersPage = lazyPage(() => import('./pages/manager/CustomersPage.jsx'));
const KitchenHistoryPage = lazyPage(() => import('./pages/kitchen/KitchenHistoryPage.jsx'));
const ManagerMenuPage = lazyPage(() => import('./pages/manager/ManagerMenuPage.jsx'));
const ManagerVoucherPage = lazyPage(() => import('./pages/manager/ManagerVoucherPage.jsx'));
const adminPage = (name) => lazyPage(() => import('./pages/manager/ManagerAdminPages.jsx').then((m) => ({ default: m[name] })));
const ReportsPage = adminPage('ReportsPage');
const StaffPage = adminPage('StaffPage');
const ConfigPage = adminPage('ConfigPage');
const AuditLogPage = adminPage('AuditLogPage');
import QrLayout from './pages/qr/QrLayout.jsx';
import QrMenuPage from './pages/qr/QrMenuPage.jsx';
import QrCartPage from './pages/qr/QrCartPage.jsx';
import QrOrderPage from './pages/qr/QrOrderPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';
import UiKitPage from './pages/dev/UiKitPage.jsx';
import DevLoginPage from './pages/dev/DevLoginPage.jsx';
import { accountRoutes, authRoutes } from './routes/authRoutes.jsx';

const HOME_BY_ROLE = {
  [ROLES.CUSTOMER]: <CustomerHome />,
  [ROLES.SERVER]: <ServerHome />,
  [ROLES.KITCHEN]: <KitchenOverview />,
  [ROLES.MANAGER]: <ManagerHome />,
};

// Màn đã dựng (đường dẫn tương đối với gốc của vai trò). Mục menu trùng đường dẫn sẽ không dùng trang tạm.
const ROLE_PAGES = {
  [ROLES.CUSTOMER]: [
    { path: 'thuc-don', element: <MenuPage /> },
    { path: 'thuc-don/:id', element: <DishDetailPage /> },
    { path: 'gio-hang', element: <CartPage /> },
    { path: 'dat-mon', element: <CheckoutPage /> },
    { path: 'don-hang', element: <OrdersPage /> },
    { path: 'don-hang/:id', element: <OrderDetailPage /> },
    { path: 'don-hang/:id/thanh-toan', element: <CustomerPayPage /> },
    { path: 'don-hang/:id/hoa-don', element: <CustomerInvoicePage /> },
    { path: 'dat-ban', element: <BookingPage /> },
  ],
  [ROLES.SERVER]: [
    { path: 'tien-do-bep', element: <KitchenProgressPage /> },
    { path: 'dat-ban', element: <StaffBookingsPage eyebrow="Nhân viên phục vụ · Đặt bàn" /> },
    { path: 'thanh-toan', element: <PaymentsPage base="/phuc-vu/thanh-toan" eyebrow="Nhân viên phục vụ · Thanh toán" /> },
    { path: 'thanh-toan/hoa-don/:no', element: <InvoicePage base="/phuc-vu/thanh-toan" eyebrow="Nhân viên phục vụ · Hóa đơn" tablesPath="/phuc-vu/so-do-ban" /> },
    { path: 'thanh-toan/:orderId', element: <PaymentPage base="/phuc-vu/thanh-toan" eyebrow="Nhân viên phục vụ · Thanh toán đơn" /> },
    { path: 'so-do-ban', element: <TablesPage eyebrow="Nhân viên phục vụ · Sơ đồ bàn" title="Sơ đồ bàn" ordersBase="/phuc-vu/don-mon" payBase="/phuc-vu/thanh-toan" /> },
    { path: 'don-mon', element: <StaffOrdersPage base="/phuc-vu/don-mon" eyebrow="Nhân viên phục vụ · Đơn món" /> },
    { path: 'don-mon/tao', element: <OrderFormPage base="/phuc-vu/don-mon" eyebrow="Nhân viên phục vụ · Tạo đơn" /> },
    { path: 'don-mon/:id', element: <OrderEditorPage payBase="/phuc-vu/thanh-toan" base="/phuc-vu/don-mon" eyebrow="Nhân viên phục vụ · Cập nhật đơn" /> },
  ],
  [ROLES.KITCHEN]: [
    { path: 'don-vao-bep', element: <KitchenHome eyebrow="Nhân viên bếp · Đơn vào bếp" title="Đơn vào bếp" /> },
    { path: 'don-vao-bep/:orderId', element: <KitchenOrderPage /> },
    // Trước đây hai mục menu này không có route nên rơi vào trang tạm "đang chuẩn bị" (cả mô phỏng lẫn thật).
    { path: 'mon-dang-lam', element: <KitchenHome eyebrow="Nhân viên bếp · Món đang làm" title="Món đang làm" only={['PREPARING']} /> },
    { path: 'lich-su', element: <KitchenHistoryPage /> },
    { path: 'tinh-trang-mon', element: <StockPage /> },
  ],
  [ROLES.MANAGER]: [
    { path: 'dat-ban', element: <StaffBookingsPage eyebrow="Quản lý · Đặt bàn" /> },
    { path: 'thuc-don', element: <ManagerMenuPage /> },
    { path: 'voucher', element: <ManagerVoucherPage /> },
    { path: 'bao-cao', element: <ReportsPage /> },
    { path: 'nhan-su', element: <StaffPage /> },
    { path: 'khach-hang', element: <CustomersPage /> },
    { path: 'cau-hinh', element: <ConfigPage /> },
    { path: 'nhat-ky', element: <AuditLogPage /> },
    { path: 'thanh-toan', element: <PaymentsPage base="/quan-ly/thanh-toan" eyebrow="Quản lý · Thanh toán" /> },
    { path: 'thanh-toan/hoa-don/:no', element: <InvoicePage base="/quan-ly/thanh-toan" eyebrow="Quản lý · Hóa đơn" tablesPath="/quan-ly/ban" /> },
    { path: 'thanh-toan/:orderId', element: <PaymentPage base="/quan-ly/thanh-toan" eyebrow="Quản lý · Thanh toán đơn" /> },
    { path: 'ban', element: <TablesPage manage eyebrow="Quản lý · Không gian nhà hàng" title="Quản lý bàn" ordersBase="/quan-ly/don-hang" payBase="/quan-ly/thanh-toan" /> },
    { path: 'don-hang', element: <StaffOrdersPage allStatuses payBase="/quan-ly/thanh-toan" base="/quan-ly/don-hang" eyebrow="Quản lý · Đơn hàng" /> },
    { path: 'don-hang/tao', element: <OrderFormPage base="/quan-ly/don-hang" eyebrow="Quản lý · Tạo đơn" /> },
    { path: 'don-hang/:id', element: <OrderEditorPage payBase="/quan-ly/thanh-toan" base="/quan-ly/don-hang" eyebrow="Quản lý · Cập nhật đơn" /> },
  ],
};

// Các màn ngoài menu nhưng cần đường dẫn (trang tạm).
const EXTRA_PLACEHOLDERS = {
  [ROLES.CUSTOMER]: [],
  [ROLES.SERVER]: [],
  [ROLES.KITCHEN]: [],
  [ROLES.MANAGER]: [],
};

function roleRoutes(role) {
  const cfg = ROLE_CONFIG[role];
  const eyebrow = (label) => `${cfg.label} · ${label}`;
  return (
    <Route key={role} element={<RequireRole role={role} />}>
      <Route path={cfg.base} element={<AppLayout />}>
        <Route index element={HOME_BY_ROLE[role]} />
        {ROLE_PAGES[role].map((p) => (
          <Route key={p.path} path={p.path} element={p.element} />
        ))}
        {cfg.menu
          .filter((m) => !m.end)
          .filter((m) => !ROLE_PAGES[role].some((p) => `${cfg.base}/${p.path}` === m.to))
          .map((m) => (
            <Route
              key={m.to}
              path={m.to.slice(cfg.base.length + 1)}
              element={<PlaceholderPage title={m.label} eyebrow={eyebrow(m.label)} />}
            />
          ))}
        {EXTRA_PLACEHOLDERS[role].map((p) => (
          <Route key={p.path} path={p.path} element={<PlaceholderPage title={p.label} eyebrow={eyebrow(p.label)} />} />
        ))}
        {accountRoutes(eyebrow)}
        <Route path="*" element={<Navigate to={cfg.base} replace />} />
      </Route>
    </Route>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <Routes>
          <Route element={<PublicLayout />}>
            <Route index element={<HomePage />} />
            <Route path="dang-nhap" element={<LoginPage />} />
            {authRoutes()}
            <Route path="thuc-don" element={<PublicPlaceholder title="Thực đơn" />} />
            <Route path="lien-he" element={<PublicPlaceholder title="Liên hệ" />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
          {/* Gọi món tại bàn qua QR: không cần đăng nhập (BR-17). */}
          <Route path="qr/:code" element={<QrLayout />}>
            <Route index element={<QrMenuPage />} />
            <Route path="gio-hang" element={<QrCartPage />} />
            <Route path="don" element={<QrOrderPage />} />
          </Route>
          {Object.values(ROLES).map(roleRoutes)}
          {import.meta.env.DEV ? (
            <>
              <Route path="ui" element={<main className="dev-page"><UiKitPage /></main>} />
              <Route path="__dev-login" element={<DevLoginPage />} />
            </>
          ) : null}
        </Routes>
      </AuthProvider>
    </ToastProvider>
  );
}

function PublicPlaceholder({ title }) {
  return (
    <div className="public-placeholder">
      <PlaceholderPage title={title} eyebrow={`Nếp · ${title}`} />
    </div>
  );
}
