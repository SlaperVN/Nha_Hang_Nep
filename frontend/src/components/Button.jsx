import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';

/**
 * Nút dùng chung.
 * variant: 'primary' (nền xanh) | 'secondary' (viền) | 'light' (nền kem, dùng trên ảnh tối)
 *          | 'ghost' (chỉ chữ) | 'danger' | 'outline-light' (viền sáng trên nền tối)
 * size: 'sm' | 'md' | 'lg'
 * to: nếu có thì render thành Link.
 */
export default function Button({
  variant = 'primary',
  size = 'md',
  icon,
  iconRight,
  block = false,
  loading = false,
  to,
  className = '',
  children,
  disabled,
  type = 'button',
  ...rest
}) {
  const cls = [
    'btn',
    `btn--${variant}`,
    `btn--${size}`,
    block ? 'btn--block' : '',
    loading ? 'is-loading' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const content = (
    <>
      {loading ? <span className="spinner" aria-hidden="true" /> : icon ? <Icon name={icon} size={18} /> : null}
      {children ? <span>{children}</span> : null}
      {iconRight ? <Icon name={iconRight} size={16} /> : null}
    </>
  );

  if (to) {
    return (
      <Link to={to} className={cls} {...rest}>
        {content}
      </Link>
    );
  }

  return (
    <button type={type} className={cls} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {content}
    </button>
  );
}
