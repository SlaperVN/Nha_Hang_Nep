import { Link } from 'react-router-dom';

// Logo "nếp" + dấu bông lúa. variant: 'dark' (chữ xanh) | 'light' (chữ kem, dùng trên nền tối)
export default function Logo({ to = '/', variant = 'dark', size = 'md' }) {
  return (
    <Link to={to} className={`logo logo--${variant} logo--${size}`} aria-label="Nếp · Bếp Việt đương đại — về trang chủ">
      <svg className="logo__mark" viewBox="0 0 28 36" aria-hidden="true">
        <g fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round">
          <path d="M3 34 L 22 6" />
          <ellipse cx="8.8" cy="19.5" rx="2.4" ry="4.4" transform="rotate(7 8.8 19.5)" />
          <ellipse cx="13.8" cy="21.9" rx="2.4" ry="4.4" transform="rotate(63 13.8 21.9)" />
          <ellipse cx="12.9" cy="13.4" rx="2.4" ry="4.4" transform="rotate(7 12.9 13.4)" />
          <ellipse cx="18.2" cy="17.1" rx="2.4" ry="4.4" transform="rotate(63 18.2 17.1)" />
          <ellipse cx="16.9" cy="7.7" rx="2.3" ry="4.2" transform="rotate(7 16.9 7.7)" />
          <ellipse cx="22.2" cy="11.4" rx="2.3" ry="4.2" transform="rotate(63 22.2 11.4)" />
          <ellipse cx="23.2" cy="4.4" rx="2" ry="3.6" transform="rotate(35 23.2 4.4)" />
        </g>
      </svg>
      <span className="logo__text">
        <span className="logo__word">nếp</span>
        <span className="logo__tag">Bếp Việt đương đại</span>
      </span>
    </Link>
  );
}
