import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import Logo from '../components/Logo.jsx';
import Icon from '../components/Icon.jsx';
import AccountMenu from './AccountMenu.jsx';
import LogoutDialog from './LogoutDialog.jsx';
import { useAuth } from '../auth/authContext.js';

const NAV = [
  { to: '/', label: 'Trang chủ', end: true },
  { to: '/#cau-chuyen', label: 'Câu chuyện', hash: '#cau-chuyen' },
  { to: '/thuc-don', label: 'Thực đơn' },
  { to: '/#khong-gian', label: 'Không gian', hash: '#khong-gian' },
  { to: '/lien-he', label: 'Liên hệ' },
];

/** Khung trang công khai: thanh điều hướng ngang + chân trang xanh đậm (theo ảnh Trang chủ nhà hàng / Đăng nhập). */
export default function PublicLayout() {
  const { user } = useAuth();
  const location = useLocation();
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="public">
      <header className="public-header">
        <div className="public-header__inner">
          <Logo />
          <button
            type="button"
            className="public-header__burger"
            aria-label="Mở menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
          >
            <Icon name={menuOpen ? 'x' : 'grid'} size={22} />
          </button>
          <nav className={`public-nav ${menuOpen ? 'is-open' : ''}`} aria-label="Điều hướng chính">
            {NAV.map((item) =>
              item.hash ? (
                <a
                  key={item.label}
                  href={item.to}
                  className={`public-nav__link ${location.pathname === '/' && location.hash === item.hash ? 'is-active' : ''}`}
                  data-testid="menu-item"
                  onClick={() => setMenuOpen(false)}
                >
                  {item.label}
                </a>
              ) : (
                <NavLink
                  key={item.label}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `public-nav__link ${isActive && !(item.end && location.hash) ? 'is-active' : ''}`
                  }
                  data-testid="menu-item"
                  onClick={() => setMenuOpen(false)}
                >
                  {item.label}
                </NavLink>
              ),
            )}
          </nav>
          <div className="public-header__actions">
            {user ? (
              <AccountMenu user={user} variant="public" onLogout={() => setLogoutOpen(true)} />
            ) : (
              <>
                <Link to="/dang-nhap" className="public-header__login">
                  Đăng nhập
                </Link>
                <Link to="/dang-ky" className="btn btn--primary btn--md">
                  Đăng ký
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="public-main">
        <Outlet />
      </main>

      <PublicFooter />
      <LogoutDialog open={logoutOpen} onClose={() => setLogoutOpen(false)} />
    </div>
  );
}

export function PublicFooter() {
  return (
    <footer className="public-footer">
      <div className="public-footer__inner">
        <div className="public-footer__brand">
          <Logo variant="light" />
          <p>
            Một chút nếp nhà trong từng bữa ăn.
            <br />
            Hương vị Việt, được chăm chút mỗi ngày.
          </p>
          <div className="public-footer__social">
            <a href="#" aria-label="Facebook (minh họa)">
              <Icon name="facebook" size={14} />
            </a>
            <a href="#" aria-label="Instagram (minh họa)">
              <Icon name="instagram" size={14} />
            </a>
          </div>
        </div>
        <div>
          <p className="public-footer__title">Khám phá Nếp</p>
          <ul className="public-footer__list">
            <li><a href="/#cau-chuyen">Câu chuyện</a></li>
            <li><Link to="/thuc-don">Thực đơn</Link></li>
            <li><a href="/#khong-gian">Không gian</a></li>
            <li><a href="/#dat-ban">Đặt bàn</a></li>
          </ul>
        </div>
        <div>
          <p className="public-footer__title">Kết nối với chúng tôi</p>
          <ul className="public-footer__list">
            <li>
              28 Đường Vườn Gạo
              <br />
              TP. Hồ Chí Minh · Địa chỉ minh họa
            </li>
            <li>028 0000 2026 · Số minh họa</li>
            <li>hello@nep.example</li>
          </ul>
        </div>
        <div>
          <p className="public-footer__title">Hẹn gặp bạn tại Nếp</p>
          <ul className="public-footer__list">
            <li>Thứ Hai – Chủ Nhật</li>
            <li className="public-footer__hours">
              <span>Bữa trưa</span> 11:00 – 14:30
              <br />
              <span>Bữa tối</span> 17:30 – 22:00
            </li>
          </ul>
          <p className="public-footer__slogan">Ngon là khi có nhau.</p>
        </div>
      </div>
      <div className="public-footer__bottom">
        <p>
          © 2026 Nếp · Thiết kế ý tưởng. Thương hiệu, lời nhắn và thông tin liên hệ là nội dung minh họa, không phải cơ sở
          kinh doanh đã xác minh.
        </p>
        <div className="row">
          <a href="#">Quyền riêng tư</a>
          <a href="#">Điều khoản</a>
        </div>
      </div>
    </footer>
  );
}
