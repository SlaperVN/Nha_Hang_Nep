import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import AuthShell from '../../layouts/AuthShell.jsx';
import Alert from '../../components/Alert.jsx';
import Button from '../../components/Button.jsx';
import { TextField, PasswordField } from '../../components/Field.jsx';
import { register, requestRegisterOtp } from '../../api/auth.js';
import { isRealApi } from '../../api/apiMode.js';
import OtpInput from '../../components/OtpInput.jsx';
import DemoMailbox from './DemoMailbox.jsx';
import { useAuth } from '../../auth/authContext.js';
import { homePathFor } from '../../auth/roles.js';
import { PASSWORD_RULE_TEXT, validateRegister } from '../../utils/validation.js';

const EMPTY = { fullName: '', phone: '', email: '', password: '', confirmPassword: '' };

/** Đăng ký khách hàng (ảnh "Đăng ký khách hàng", "Kiểm tra thông tin đăng ký"). */
export default function RegisterPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [summary, setSummary] = useState('');
  const [submitting, setSubmitting] = useState(false);
  // Backend thật (v3): đăng ký 2 bước — xin OTP rồi nhập OTP. otpFor = định danh đã nhận mã (email).
  const [otpFor, setOtpFor] = useState('');
  const [otp, setOtp] = useState('');

  if (user) return <Navigate to={homePathFor(user.role)} replace />;

  const set = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    if (errors[key]) setErrors((er) => ({ ...er, [key]: undefined }));
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    const fe = validateRegister(form);
    setErrors(fe);
    if (Object.keys(fe).length) {
      setSummary('Sửa các mục được đánh dấu bên dưới để tiếp tục đăng ký.');
      return;
    }
    setSummary('');
    setSubmitting(true);
    try {
      if (isRealApi() && !otpFor) {
        await requestRegisterOtp({ identifier: form.email, phone: form.phone });
        setOtpFor(form.email.trim());
        setOtp('');
        return;
      }
      if (isRealApi() && !/^\d{6}$/.test(otp)) {
        setErrors({ otp: 'Nhập đủ 6 chữ số của mã xác thực.' });
        return;
      }
      const { user: created } = await register(isRealApi() ? { ...form, otp } : form);
      navigate('/dang-ky/thanh-cong', { replace: true, state: { name: created.fullName, email: created.email } });
    } catch (err) {
      if (['OTP_INVALID', 'OTP_EXPIRED', 'OTP_TOO_MANY_TRIES'].includes(err.code)) {
        // Mã sai: nhập lại; hết hạn / sai quá số lần: phải xin mã mới.
        setErrors({ otp: err.message });
        if (err.code !== 'OTP_INVALID') setOtpFor('');
      } else if (err.details?.fields) {
        setErrors(err.details.fields);
        // Trùng email/SĐT (409): quay lại bước nhập thông tin để sửa đúng ô.
        if (err.status === 409) setOtpFor('');
        const dup = err.status !== 409 ? null : err.details.fields.phone ? 'Số điện thoại này đã có tài khoản tại Nếp.' : 'Email này đã có tài khoản tại Nếp.';
        setSummary(dup ?? 'Sửa các mục được đánh dấu bên dưới để tiếp tục đăng ký.');
      } else if (err.status === 0 || err.code === 'NETWORK_ERROR' || !err.status) {
        setSummary('Kết nối tạm thời gián đoạn. Vui lòng thử lại.');
      } else {
        // Lỗi thật của backend: đã có tài khoản (409), xin mã quá nhiều lần (429), định danh không hợp lệ…
        if (err.code === 'DUPLICATE_DATA') setOtpFor('');
        setSummary(err.message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell title="Thêm một người bạn." subtitle="Tạo tài khoản để những lần ghé Nếp thêm gần gũi." testId="register-page">
      <Alert tone="info">Chỉ dành cho khách hàng. Tài khoản nhân viên do quản lý cấp.</Alert>
      {summary ? (
        <Alert tone="error" title="Vui lòng kiểm tra thông tin" data-testid="error-message">
          {summary}
        </Alert>
      ) : null}
      <form className="auth-form" onSubmit={onSubmit} noValidate>
        <div className="auth-form__row">
          <TextField label="Họ và tên" placeholder="Nhập họ và tên" autoComplete="name" value={form.fullName} onChange={set('fullName')} error={errors.fullName} data-testid="input-fullname" />
          <TextField label="Số điện thoại" placeholder="Nhập số điện thoại" inputMode="tel" autoComplete="tel" value={form.phone} onChange={set('phone')} error={errors.phone} data-testid="input-phone" />
        </div>
        <TextField label="Email" type="email" placeholder="ban@example.com" autoComplete="email" value={form.email} onChange={set('email')} error={errors.email} data-testid="input-email" />
        <PasswordField label="Mật khẩu" placeholder="Tạo mật khẩu" autoComplete="new-password" hint={PASSWORD_RULE_TEXT} value={form.password} onChange={set('password')} error={errors.password} data-testid="input-password" />
        <PasswordField label="Xác nhận mật khẩu" placeholder="Nhập lại mật khẩu" autoComplete="new-password" value={form.confirmPassword} onChange={set('confirmPassword')} error={errors.confirmPassword} data-testid="input-confirm-password" />
        {otpFor ? (
          <div className="auth-otp" data-testid="register-otp-step">
            <Alert tone="info">Mã xác thực 6 số đã gửi tới {otpFor} (hiệu lực 5 phút). Nhập mã để hoàn tất đăng ký.</Alert>
            <OtpInput value={otp} onChange={setOtp} error={errors.otp} label="Mã xác thực" />
            <DemoMailbox email={otpFor} />
            <Button variant="ghost" type="button" onClick={() => setOtpFor('')} data-testid="btn-change-info">
              Sửa thông tin / xin mã mới
            </Button>
          </div>
        ) : null}
        <Button type="submit" size="lg" block iconRight="arrowUpRight" loading={submitting} data-testid="btn-register">
          {otpFor ? 'Hoàn tất đăng ký' : isRealApi() ? 'Nhận mã xác thực' : 'Đăng ký tài khoản'}
        </Button>
        <p className="auth-form__switch">
          Bạn đã có tài khoản?
          <Link to="/dang-nhap" className="link-underline">
            Đăng nhập
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
