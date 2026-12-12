import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from './authContext.js';
import { homePathFor } from './roles.js';

/**
 * Chặn truy cập theo vai trò.
 * - Chưa đăng nhập: chuyển về /dang-nhap?next=<trang đang mở>.
 * - Sai vai trò: chuyển về trang chủ của vai trò hiện tại, kèm thông báo (TC-AUTH-21).
 */
export default function RequireRole({ role }) {
  const { user } = useAuth();
  const location = useLocation();

  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/dang-nhap?next=${next}`} replace />;
  }
  if (user.role !== role) {
    return <Navigate to={homePathFor(user.role)} replace state={{ denied: location.pathname }} />;
  }
  return <Outlet />;
}
