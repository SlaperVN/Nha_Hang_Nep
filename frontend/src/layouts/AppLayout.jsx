import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import Logo from '../components/Logo.jsx';
import Icon from '../components/Icon.jsx';
import Alert from '../components/Alert.jsx';
import AccountMenu from './AccountMenu.jsx';
import LogoutDialog from './LogoutDialog.jsx';
import { useAuth } from '../auth/authContext.js';
import { ROLE_CONFIG, ROLES, visibleMenu } from '../auth/roles.js';
import { isRealApi } from '../api/apiMode.js';
import NotificationBell from './NotificationBell.jsx';
import useShift from '../hooks/useShift.js';
import { formatDate } from '../utils/format.js';
import { useCartCount } from '../hooks/useCartCount.js';

/**
 * Khung khu làm việc dùng chung cho 4 vai trò: thanh bên trái (menu theo vai trò) + thanh trên + nội dung.
 * Menu lấy từ ROLE_CONFIG nên mỗi vai trò chỉ thấy mục của mình.
 */
export default function AppLayout() {
  const { user } = useAuth();
  const shift = useShift();
  const config = ROLE_CONFIG[user.role];
  const location = useLocation();
  const navigate = useNavigate();
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [denied, setDenied] = useState(location.state?.denied ?? null);
  const cartCount = useCartCount(user.role === ROLES.CUSTOMER);

  // Thông báo khi bị chuyển hướng vì mở trang của vai trò khác; xóa state để F5 không hiện lại.
  useEffect(() => {
    if (location.state?.denied) {
      setDenied(location.state.denied);
      navigate(location.pathname + location.search, { replace: true, state: null });
    }
  }, [location, navigate]);

  useEffect(() => setDrawerOpen(false), [location.pathname]);

  const current =
    [...config.menu].sort((a, b) => b.to.length - a.to.length).find((m) => location.pathname.startsWith(m.to)) ??
    config.menu[0];
  const isProfile = location.pathname.endsWith('/thong-tin-ca-nhan');
  const isPassword = location.pathname.endsWith('/doi-mat-khau');
  const extraTitle = config.titles?.[location.pathname];
  const pageTitle = isProfile ? 'Thông tin cá nhân' : isPassword ? 'Đổi mật khẩu' : (extraTitle ?? current.label);

  return (
    <div className={`app ${drawerOpen ? 'is-drawer-open' : ''}`}>
      <aside className="sidebar" aria-label="Menu chính">
        <div className="sidebar__logo">
          <Logo to={config.base} />
        </div>
        <p className="sidebar__section">{config.workspaceLabel}</p>
        <nav className="sidebar__nav">
          {visibleMenu(config, isRealApi()).map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `sidebar__link ${isActive ? 'is-active' : ''}`}
              data-testid="menu-item"
            >
              <Icon name={item.icon} size={18} />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar__bottom">
          {user.role === ROLES.CUSTOMER ? (
            <div className="sidebar__card">
              <p className="eyebrow">Hẹn gặp bạn tại Nếp</p>
              <p className="sidebar__card-title">Ngon là khi có nhau.</p>
              <p className="sidebar__card-note">Bếp nhận đơn đến {shift.lastOrder}</p>
            </div>
          ) : (
            <div className="sidebar__card">
              <p className="eyebrow">
                {shift.name} · {formatDate(shift.date)}
              </p>
              <p className="sidebar__card-title">
                {shift.start} – {shift.end}
              </p>
              <p className="sidebar__card-note">{shift.branch}</p>
            </div>
          )}
          <Link to={`${config.base}/thong-tin-ca-nhan`} className="sidebar__foot-link">
            <Icon name="user" size={18} /> Thông tin cá nhân
          </Link>
          <button type="button" className="sidebar__foot-link" onClick={() => setLogoutOpen(true)} data-testid="sidebar-logout">
            <Icon name="logout" size={18} /> Đăng xuất
          </button>
        </div>
      </aside>
      <button type="button" className="app__scrim" aria-label="Đóng menu" onClick={() => setDrawerOpen(false)} />

      <div className="app__main">
        <header className="topbar">
          <button
            type="button"
            className="topbar__burger"
            aria-label="Mở menu"
            aria-expanded={drawerOpen}
            onClick={() => setDrawerOpen(true)}
          >
            <Icon name="grid" size={20} />
          </button>
          <div className="topbar__left">
            <span className="topbar__title">{pageTitle}</span>
            {config.topLink && config.topLink.to !== location.pathname && !isProfile && !isPassword ? (
              <Link to={config.topLink.to} className="topbar__sublink">
                {config.topLink.label}
              </Link>
            ) : null}
            {config.search ? (
              <label className="topbar__search">
                <Icon name="search" size={16} />
                <input type="search" placeholder={config.search} aria-label={config.search} />
              </label>
            ) : null}
          </div>
          <div className="topbar__right">
            {user.role === ROLES.CUSTOMER ? (
              <Link to="/khach/gio-hang" className="topbar__cart" data-testid="cart-link">
                <Icon name="cart" size={18} /> <span className="topbar__cart-label">Giỏ hàng </span>({cartCount})
              </Link>
            ) : null}
            {isRealApi() ? (
              <NotificationBell />
            ) : (
              <button type="button" className="topbar__bell" aria-label="Thông báo (có thông báo mới)">
                <Icon name="bell" size={20} />
                <span className="topbar__bell-dot" aria-hidden="true" />
              </button>
            )}
            <span className="topbar__divider" aria-hidden="true" />
            <AccountMenu user={user} onLogout={() => setLogoutOpen(true)} />
          </div>
        </header>

        <main className="app__content">
          {denied ? (
            <Alert
              tone="warning"
              className="app__denied"
              title="Không có quyền truy cập"
              action={
                <button type="button" className="link-arrow" onClick={() => setDenied(null)}>
                  Đã hiểu
                </button>
              }
              data-testid="access-denied"
            >
              Trang <strong>{denied}</strong> không thuộc vai trò {config.label}. Bạn đã được chuyển về trang phù hợp.
            </Alert>
          ) : null}
          <Outlet />
        </main>
        <footer className="app__footer">
          <span>© 2026 Nếp · Bếp Việt đương đại</span>
          {/* F6: chế độ thật không ghi "Dữ liệu minh họa". */}
          <span className="app__footer-note" data-testid="footer-data-note">{isRealApi() ? 'Dữ liệu từ hệ thống' : 'Dữ liệu minh họa'}</span>
        </footer>
      </div>
      <LogoutDialog open={logoutOpen} onClose={() => setLogoutOpen(false)} />
    </div>
  );
}
