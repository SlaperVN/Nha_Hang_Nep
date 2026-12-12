import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import AuthShell from '../../layouts/AuthShell.jsx';
import Alert from '../../components/Alert.jsx';
import Button from '../../components/Button.jsx';
import OtpInput from '../../components/OtpInput.jsx';
import { TextField, PasswordField } from '../../components/Field.jsx';
import { requestPasswordReset, resetPasswordWithOtp, OTP_TTL_MINUTES } from '../../api/auth.js';
import { PASSWORD_RULE_TEXT, isEmail, validateNewPassword } from '../../utils/validation.js';
import DemoMailbox from './DemoMailbox.jsx';

const RESEND_SECONDS = 60;

/**
 * Nhập OTP và đặt lại mật khẩu (màn bổ sung, theo phong cách màn "Quên mật khẩu").
 * Lỗi: OTP sai, OTP hết hạn (sau 10 phút), OTP đã dùng — đều cho gửi lại mã (TC-AUTH-17, TC-AUTH-18).
 */
export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [email, setEmail] = useState(params.get('email') ?? '');
  const [otp, setOtp] = useState('');
  const [pw, setPw] = useState({ newPassword: '', confirmPassword: '' });
  const [errors, setErrors] = useState({});
  const [alert, setAlert] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [mailboxKey, setMailboxKey] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const resend = async () => {
    if (!isEmail(email)) {
      setErrors((e) => ({ ...e, email: 'Email chưa đúng định dạng. Ví dụ: ban@example.com.' }));
      return;
    }
    await requestPasswordReset({ email });
    setOtp('');
    setCooldown(RESEND_SECONDS);
    setMailboxKey((k) => k + 1);
    setAlert({ tone: 'success', title: 'Đã gửi lại mã', text: `Nếu email này có tài khoản, mã OTP mới (hiệu lực ${OTP_TTL_MINUTES} phút) đã được gửi.` });
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    const fe = validateNewPassword(pw, { requireOld: false });
    if (!isEmail(email)) fe.email = 'Email chưa đúng định dạng. Ví dụ: ban@example.com.';
    if (otp.length !== 6) fe.otp = 'Vui lòng nhập đủ 6 số của mã OTP.';
    setErrors(fe);
    setAlert(null);
    if (Object.keys(fe).length) return;

    setSubmitting(true);
    try {
      await resetPasswordWithOtp({ email, otp, newPassword: pw.newPassword });
      navigate('/dang-nhap', { replace: true, state: { passwordReset: true } });
    } catch (err) {
      if (err.code === 'OTP_EXPIRED') {
        setAlert({ tone: 'error', title: 'Mã OTP đã hết hạn', text: `Mã chỉ có hiệu lực ${OTP_TTL_MINUTES} phút. Vui lòng gửi lại mã mới.` });
      } else if (err.code === 'OTP_USED') {
        setAlert({ tone: 'error', title: 'Mã OTP đã được sử dụng', text: 'Mỗi mã chỉ dùng được một lần. Vui lòng gửi lại mã mới.' });
      } else if (err.code === 'OTP_INVALID') {
        setErrors({ otp: 'Mã OTP không đúng. Kiểm tra lại hoặc gửi lại mã.' });
      } else if (err.code === 'OTP_TOO_MANY_TRIES') {
        // Backend v3: nhập sai quá 5 lần -> phải xin mã mới.
        setAlert({ tone: 'error', title: 'Nhập sai quá nhiều lần', text: 'Vui lòng gửi lại mã mới.' });
      } else if (err.details?.fields && Object.keys(err.details.fields).length) {
        setErrors(err.details.fields);
      } else if (err.status === 0 || err.code === 'NETWORK_ERROR' || !err.status) {
        setAlert({ tone: 'error', title: 'Chưa thể đặt lại mật khẩu', text: 'Kết nối tạm thời gián đoạn. Vui lòng thử lại.' });
      } else {
        setAlert({ tone: 'error', title: 'Chưa thể đặt lại mật khẩu', text: err.message });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell title="Đặt lại mật khẩu." subtitle="Nhập mã OTP đã gửi tới email của bạn và tạo mật khẩu mới." testId="reset-page">
      {alert ? (
        <Alert tone={alert.tone} title={alert.title} data-testid={alert.tone === 'error' ? 'error-message' : undefined}>
          {alert.text}
        </Alert>
      ) : null}
      <form className="auth-form" onSubmit={onSubmit} noValidate>
        <TextField label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} autoComplete="email" />
        <OtpInput value={otp} onChange={setOtp} error={errors.otp} />
        <div className="auth-form__aside auth-form__aside--start">
          <button type="button" className="link-underline" onClick={resend} disabled={cooldown > 0} data-testid="btn-resend-otp">
            {cooldown > 0 ? `Gửi lại mã sau ${cooldown} giây` : 'Gửi lại mã OTP'}
          </button>
        </div>
        <PasswordField
          label="Mật khẩu mới"
          placeholder="Tạo mật khẩu mới"
          autoComplete="new-password"
          hint={PASSWORD_RULE_TEXT}
          value={pw.newPassword}
          onChange={(e) => setPw({ ...pw, newPassword: e.target.value })}
          error={errors.newPassword}
        />
        <PasswordField
          label="Xác nhận mật khẩu mới"
          placeholder="Nhập lại mật khẩu mới"
          autoComplete="new-password"
          value={pw.confirmPassword}
          onChange={(e) => setPw({ ...pw, confirmPassword: e.target.value })}
          error={errors.confirmPassword}
        />
        <Button type="submit" size="lg" block iconRight="arrowUpRight" loading={submitting} data-testid="btn-reset-password">
          Đặt lại mật khẩu
        </Button>
        <p className="auth-form__switch">
          <Link to="/dang-nhap" className="link-underline">
            Quay lại Đăng nhập
          </Link>
        </p>
      </form>
      <DemoMailbox key={mailboxKey} email={email} />
    </AuthShell>
  );
}
