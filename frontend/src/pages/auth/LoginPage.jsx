import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import AuthShell from '../../layouts/AuthShell.jsx';
import Alert from '../../components/Alert.jsx';
import Button from '../../components/Button.jsx';
import { TextField, PasswordField } from '../../components/Field.jsx';
import { useAuth } from '../../auth/authContext.js';
import { homePathFor, ROLE_CONFIG } from '../../auth/roles.js';
import { demoAccounts, DEFAULT_PASSWORD } from '../../mock/users.js';
import { resetMockAccounts, LOCK_MINUTES, MAX_FAILED_ATTEMPTS } from '../../api/auth.js';
import { formatTime } from '../../utils/format.js';
import { isRealApi } from '../../api/apiMode.js';

/**
 * Đăng nhập (ảnh "Đăng nhập khách hàng", "Đăng nhập không thành công").
 * Dùng chung cho cả 4 vai trò; sau khi đăng nhập chuyển vào khu làm việc của vai trò.
 */
export default function LoginPage() {
  const { user, login, sessionMessage, clearSessionMessage } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const next = params.get('next');

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState(null); // { kind, title, text }
  const [submitting, setSubmitting] = useState(false);
  const [resetDone, setResetDone] = useState(false);

  if (user) return <Navigate to={homePathFor(user.role)} replace />;

  const onSubmit = async (e) => {
    e.preventDefault();
    const fe = {};
    if (!identifier.trim()) fe.identifier = 'Vui lòng nhập email hoặc tên đăng nhập.';
    if (!password) fe.password = 'Vui lòng nhập mật khẩu.';
    setFieldErrors(fe);
    setError(null);
    if (Object.keys(fe).length) return;

    setSubmitting(true);
    try {
      const u = await login(identifier, password);
      clearSessionMessage();
      const base = ROLE_CONFIG[u.role].base;
      const target = next && next.startsWith(base) ? next : homePathFor(u.role);
      navigate(target, { replace: true });
    } catch (err) {
      if (err.code === 'ACCOUNT_TEMP_LOCKED') {
        setError({
          kind: 'locked',
          title: `Tài khoản tạm khóa ${LOCK_MINUTES} phút`,
          text: `Bạn đã nhập sai mật khẩu ${MAX_FAILED_ATTEMPTS} lần liên tiếp. Vui lòng thử lại sau ${formatTime(
            err.details.lockedUntil,
          )} hoặc dùng "Quên mật khẩu" để đặt lại.`,
        });
      } else if (err.code === 'ACCOUNT_LOCKED') {
        // Backend thật: tài khoản đang bị khóa đến một thời điểm (thông điệp do backend gửi).
        setError({ kind: 'locked', title: 'Tài khoản tạm khóa', text: err.message });
      } else if (err.code === 'ACCOUNT_DISABLED' || err.code === 'ACCOUNT_INACTIVE') {
        setError({
          kind: 'disabled',
          title: 'Tài khoản đã bị khóa',
          text: 'Tài khoản này đã bị quản lý ngừng kích hoạt. Vui lòng liên hệ quản lý nhà hàng để được hỗ trợ.',
        });
      } else if (err.code === 'INVALID_CREDENTIALS') {
        setError({
          kind: 'invalid',
          title: 'Chưa thể đăng nhập',
          text:
            err.details?.so_lan_con_lai != null
              ? `Email, tên đăng nhập hoặc mật khẩu chưa đúng. Còn ${err.details.so_lan_con_lai} lần thử trước khi tài khoản bị khóa tạm thời.`
              : 'Email, tên đăng nhập hoặc mật khẩu chưa đúng. Vui lòng kiểm tra và thử lại.',
        });
      } else if (isRealApi() && err.status !== 0) {
        // Backend thật: 429 quá nhiều lần thử, vai trò chưa có màn hình, lỗi máy chủ… hiện đúng thông điệp đã chuyển đổi.
        setError({ kind: 'network', title: 'Chưa thể đăng nhập', text: err.message });
      } else {
        setError({ kind: 'network', title: 'Chưa thể đăng nhập', text: 'Kết nối tạm thời gián đoạn. Vui lòng thử lại.' });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const info =
    sessionMessage ||
    (location.state?.loggedOut ? 'Bạn đã đăng xuất. Hẹn gặp lại bạn tại Nếp.' : '') ||
    (location.state?.passwordReset ? 'Mật khẩu đã được đặt lại. Vui lòng đăng nhập bằng mật khẩu mới.' : '') ||
    (next ? 'Vui lòng đăng nhập để tiếp tục.' : '');

  return (
    <AuthShell title="Mừng bạn trở lại." subtitle="Đăng nhập để tiếp tục những cuộc hẹn cùng Nếp." eyebrow="Tài khoản Nếp" testId="login-page">
      {error ? (
        <Alert tone="error" title={error.title} data-testid="error-message" icon={error.kind === 'locked' ? 'lock' : undefined}>
          {error.text}
        </Alert>
      ) : info ? (
        <Alert tone={sessionMessage ? 'warning' : 'info'}>{info}</Alert>
      ) : null}

      <form className="auth-form" onSubmit={onSubmit} noValidate>
        <TextField
          label="Email hoặc tên đăng nhập"
          placeholder="Nhập email hoặc tên đăng nhập"
          autoComplete="username"
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          error={fieldErrors.identifier}
          data-testid="input-username"
        />
        <PasswordField
          label="Mật khẩu"
          placeholder="Nhập mật khẩu của bạn"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={fieldErrors.password}
          data-testid="input-password"
        />
        <div className="auth-form__aside">
          <Link to="/quen-mat-khau" className="link-underline">
            Quên mật khẩu
          </Link>
        </div>
        <Button type="submit" size="lg" block iconRight="arrowUpRight" loading={submitting} data-testid="btn-login">
          Đăng nhập
        </Button>
        {isRealApi() ? (
          // Backend v3: khách tự đăng ký (OTP) và đăng nhập; nhân viên dùng tài khoản do Quản lý cấp.
          <p className="auth-form__note" data-testid="real-login-note">
            Đang dùng backend thật: khách hàng đăng nhập hoặc đăng ký bên dưới; nhân viên dùng tài khoản do Quản lý cấp.
          </p>
        ) : null}
        <p className="auth-form__switch">
          Bạn chưa có tài khoản?{' '}
          <Link to="/dang-ky" className="link-underline">
            Đăng ký tài khoản
          </Link>
        </p>
      </form>

      {/* Tài khoản mẫu chỉ có ở chế độ mô phỏng; backend thật dùng tài khoản do nhóm cấp. */}
      {!isRealApi() && (
      <div className="demo-accounts" data-testid="demo-accounts">
        <p className="demo-accounts__title">
          Tài khoản mẫu · mật khẩu <code>{DEFAULT_PASSWORD}</code>
        </p>
        <div className="demo-accounts__list">
          {demoAccounts.map((a) => (
            <button
              key={a.username}
              type="button"
              className="demo-accounts__item"
              onClick={() => {
                setIdentifier(a.username);
                setPassword(DEFAULT_PASSWORD);
                setError(null);
                setFieldErrors({});
              }}
            >
              <strong>{a.username}</strong>
              <span>{a.label}</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          className="demo-accounts__reset"
          onClick={() => {
            resetMockAccounts();
            setResetDone(true);
            setError(null);
          }}
        >
          {resetDone ? 'Đã khôi phục dữ liệu tài khoản mẫu.' : 'Khôi phục dữ liệu tài khoản mẫu (mở khóa, mật khẩu gốc)'}
        </button>
      </div>
      )}
    </AuthShell>
  );
}
