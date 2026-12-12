import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { initials } from '../utils/format.js';
import { ROLE_CONFIG, roleLabelOf } from '../auth/roles.js';

/** Nút tài khoản ở góc phải + menu mở rộng (theo ảnh "Menu tài khoản mở rộng"). */
export default function AccountMenu({ user, onLogout, variant = 'app' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const base = ROLE_CONFIG[user.role]?.base ?? '';
  const roleLabel = roleLabelOf(user);

  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className={`account account--${variant}`} ref={ref}>
      <button
        type="button"
        className="account__trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        data-testid="account-menu"
      >
        {variant === 'app' ? (
          <span className="avatar" aria-hidden="true">
            {initials(user.fullName)}
          </span>
        ) : (
          <Icon name="user" size={18} />
        )}
        <span className="account__name">
          <strong>{user.fullName}</strong>
          <span>{roleLabel}</span>
        </span>
        <Icon name={open ? 'chevronUp' : 'chevronDown'} size={16} />
      </button>
      {open ? (
        <div className="account__menu" role="menu">
          <div className="account__head">
            <strong>{user.fullName}</strong>
            <span>
              {roleLabel} · {user.email}
            </span>
          </div>
          {variant === 'public' ? (
            <Link role="menuitem" className="account__item" to={base} onClick={() => setOpen(false)}>
              <Icon name="home" size={18} /> Trang của tôi
            </Link>
          ) : null}
          <Link role="menuitem" className="account__item" to={`${base}/thong-tin-ca-nhan`} onClick={() => setOpen(false)}>
            <Icon name="user" size={18} /> Thông tin cá nhân
          </Link>
          <Link role="menuitem" className="account__item" to={`${base}/doi-mat-khau`} onClick={() => setOpen(false)}>
            <Icon name="key" size={18} /> Đổi mật khẩu
          </Link>
          <button
            type="button"
            role="menuitem"
            className="account__item"
            onClick={() => {
              setOpen(false);
              onLogout();
            }}
            data-testid="btn-logout"
          >
            <Icon name="logout" size={18} /> Đăng xuất
          </button>
          <p className="account__foot">Đăng xuất để trở về màn hình đăng nhập.</p>
        </div>
      ) : null}
    </div>
  );
}
