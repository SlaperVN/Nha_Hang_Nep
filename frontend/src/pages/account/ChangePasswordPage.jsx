import { useState } from 'react';
import { Link } from 'react-router-dom';
import PageHeader from '../../components/PageHeader.jsx';
import Alert from '../../components/Alert.jsx';
import Button from '../../components/Button.jsx';
import { PasswordField } from '../../components/Field.jsx';
import { changePassword } from '../../api/auth.js';
import { useAuth } from '../../auth/authContext.js';
import { ROLE_CONFIG } from '../../auth/roles.js';
import { PASSWORD_RULE_TEXT, validateNewPassword } from '../../utils/validation.js';

const EMPTY = { oldPassword: '', newPassword: '', confirmPassword: '' };

/** Đổi mật khẩu (màn bổ sung theo phong cách "Thông tin cá nhân"). TC-AUTH-12, 13, 14. */
export default function ChangePasswordPage({ eyebrow }) {
  const { user } = useAuth();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [result, setResult] = useState(null);
  const [saving, setSaving] = useState(false);

  const set = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setResult(null);
    if (errors[key]) setErrors((er) => ({ ...er, [key]: undefined }));
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    const fe = validateNewPassword(form);
    setErrors(fe);
    setResult(null);
    if (Object.keys(fe).length) return;
    setSaving(true);
    try {
      await changePassword(user.id, form);
      setForm(EMPTY);
      setResult('success');
    } catch (err) {
      setErrors(err.details?.fields ?? {});
      setResult(err.details?.fields ? null : 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div data-testid="change-password-page">
      <PageHeader eyebrow={eyebrow} title="Đổi mật khẩu" description="Nhập mật khẩu hiện tại và tạo mật khẩu mới cho tài khoản của bạn." />
      <div className="account-grid">
        <form className="card account-form" onSubmit={onSubmit} noValidate>
          {result === 'success' ? (
            <Alert tone="success" title="Đã đổi mật khẩu" data-testid="change-password-success">
              Lần đăng nhập tới, hãy dùng mật khẩu mới. Mật khẩu cũ không còn dùng được.
            </Alert>
          ) : null}
          {result === 'error' ? (
            <Alert tone="error" title="Chưa thể đổi mật khẩu" data-testid="error-message">
              Kết nối tạm thời gián đoạn. Vui lòng thử lại.
            </Alert>
          ) : null}
          <PasswordField label="Mật khẩu hiện tại" autoComplete="current-password" value={form.oldPassword} onChange={set('oldPassword')} error={errors.oldPassword} data-testid="input-old-password" />
          <PasswordField label="Mật khẩu mới" autoComplete="new-password" hint={PASSWORD_RULE_TEXT} value={form.newPassword} onChange={set('newPassword')} error={errors.newPassword} data-testid="input-new-password" />
          <PasswordField label="Xác nhận mật khẩu mới" autoComplete="new-password" value={form.confirmPassword} onChange={set('confirmPassword')} error={errors.confirmPassword} data-testid="input-confirm-password" />
          <div className="row wrap">
            <Button type="submit" size="lg" iconRight="arrowUpRight" loading={saving} data-testid="btn-change-password">
              Lưu mật khẩu mới
            </Button>
            <Link to={`${ROLE_CONFIG[user.role].base}/thong-tin-ca-nhan`} className="link-underline">
              Quay lại Thông tin cá nhân
            </Link>
          </div>
        </form>
        <aside className="card account-side">
          <p className="eyebrow">Mật khẩu an toàn</p>
          <ul className="account-side__rules">
            <li>Ít nhất 8 ký tự.</li>
            <li>Có chữ hoa, chữ thường và số.</li>
            <li>Khác mật khẩu hiện tại.</li>
          </ul>
          <p className="subtle">Quên mật khẩu hiện tại? Đăng xuất và chọn "Quên mật khẩu" ở màn đăng nhập để nhận mã OTP.</p>
        </aside>
      </div>
    </div>
  );
}
