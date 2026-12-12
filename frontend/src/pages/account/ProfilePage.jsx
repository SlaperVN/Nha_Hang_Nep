import { useState } from 'react';
import { Link } from 'react-router-dom';
import PageHeader from '../../components/PageHeader.jsx';
import Alert from '../../components/Alert.jsx';
import Button from '../../components/Button.jsx';
import Icon from '../../components/Icon.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import { TextField } from '../../components/Field.jsx';
import { updateProfile } from '../../api/auth.js';
import { useAuth } from '../../auth/authContext.js';
import { ROLE_CONFIG, roleLabelOf } from '../../auth/roles.js';
import { shortName } from '../../utils/format.js';

/** Thông tin cá nhân (ảnh "Thông tin cá nhân"), đặt trong khu làm việc của từng vai trò. */
export default function ProfilePage({ eyebrow }) {
  const { user, updateUser } = useAuth();
  const [form, setForm] = useState({ fullName: user.fullName, phone: user.phone, email: user.email });
  const [errors, setErrors] = useState({});
  const [result, setResult] = useState(null);
  const [saving, setSaving] = useState(false);
  const base = ROLE_CONFIG[user.role].base;

  const set = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setResult(null);
    if (errors[key]) setErrors((er) => ({ ...er, [key]: undefined }));
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setResult(null);
    try {
      const { user: updated } = await updateProfile(user.id, form);
      updateUser(updated);
      setErrors({});
      setResult('success');
    } catch (err) {
      setErrors(err.details?.fields ?? {});
      setResult('error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div data-testid="profile-page">
      <PageHeader eyebrow={eyebrow} title="Thông tin cá nhân" description={`Chào ${shortName(user.fullName)}, bạn có thể xem và cập nhật thông tin của mình tại đây.`} />
      <div className="account-grid">
        <form className="card account-form" onSubmit={onSubmit} noValidate>
          {result === 'success' ? (
            <Alert tone="success" title="Đã lưu thông tin">
              Thông tin cá nhân của bạn đã được cập nhật.
            </Alert>
          ) : null}
          {result === 'error' ? (
            <Alert tone="error" title="Chưa thể lưu thông tin" data-testid="error-message">
              Sửa các mục được đánh dấu bên dưới rồi lưu lại.
            </Alert>
          ) : null}
          <TextField label="Họ và tên" value={form.fullName} onChange={set('fullName')} error={errors.fullName} autoComplete="name" />
          <TextField label="Số điện thoại" value={form.phone} onChange={set('phone')} error={errors.phone} inputMode="tel" autoComplete="tel" />
          <TextField label="Email" type="email" value={form.email} onChange={set('email')} error={errors.email} autoComplete="email" />
          <Button type="submit" size="lg" iconRight="arrowUpRight" loading={saving} data-testid="btn-save-profile">
            Lưu thay đổi
          </Button>
        </form>
        <aside className="card account-side">
          <p className="eyebrow">Tài khoản</p>
          <dl className="account-side__list">
            <div>
              <dt>Tên đăng nhập</dt>
              <dd>{user.username}</dd>
            </div>
            <div>
              <dt>Vai trò</dt>
              <dd>{roleLabelOf(user)}</dd>
            </div>
            <div>
              <dt>Trạng thái</dt>
              <dd>
                <StatusBadge kind="account" status={user.status ?? 'ACTIVE'} />
              </dd>
            </div>
          </dl>
          <hr className="auth-divider" />
          <p className="eyebrow">Bảo mật</p>
          <p className="muted">Nên đổi mật khẩu định kỳ và không chia sẻ mật khẩu với người khác.</p>
          <Link to={`${base}/doi-mat-khau`} className="link-arrow">
            <Icon name="key" size={16} /> Đổi mật khẩu <Icon name="arrowRight" size={14} />
          </Link>
          {user.role !== 'CUSTOMER' ? (
            <p className="subtle">Vai trò và trạng thái tài khoản nhân viên do Quản lý thay đổi.</p>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
