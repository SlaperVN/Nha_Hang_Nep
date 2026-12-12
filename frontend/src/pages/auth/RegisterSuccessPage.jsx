import { Link, Navigate, useLocation } from 'react-router-dom';
import AuthShell from '../../layouts/AuthShell.jsx';
import Alert from '../../components/Alert.jsx';
import Button from '../../components/Button.jsx';
import Icon from '../../components/Icon.jsx';

/** Đăng ký thành công (ảnh "Đăng ký thành công"). Chỉ mở được ngay sau khi đăng ký. */
export default function RegisterSuccessPage() {
  const { state } = useLocation();
  if (!state?.email) return <Navigate to="/dang-ky" replace />;
  return (
    <AuthShell title="Chào bạn đến với Nếp." testId="register-success">
      <span className="auth-success-icon" aria-hidden="true">
        <Icon name="check" size={24} />
      </span>
      <p className="muted">
        Đăng ký tài khoản thành công. Cảm ơn {state.name ? <strong>{state.name}</strong> : 'bạn'} đã trở thành một người bạn của Nếp.
      </p>
      <hr className="auth-divider" />
      <p className="muted">
        Bạn có thể đăng nhập ngay bằng email <strong>{state.email}</strong> và mật khẩu vừa tạo để xem thông tin cá nhân.
      </p>
      <Button size="lg" block iconRight="arrowUpRight" to="/dang-nhap">
        Đăng nhập
      </Button>
      <p className="auth-form__switch">
        <Link to="/" className="link-underline">
          Về trang chủ Nếp
        </Link>
      </p>
      <Alert tone="info">Chỉ dành cho khách hàng. Tài khoản nhân viên do quản lý cấp.</Alert>
    </AuthShell>
  );
}
