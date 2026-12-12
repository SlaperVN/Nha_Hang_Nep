import { useState } from 'react';
import { Link } from 'react-router-dom';
import AuthShell from '../../layouts/AuthShell.jsx';
import Alert from '../../components/Alert.jsx';
import Button from '../../components/Button.jsx';
import { TextField } from '../../components/Field.jsx';
import { requestPasswordReset, OTP_TTL_MINUTES } from '../../api/auth.js';
import { isEmail } from '../../utils/validation.js';
import DemoMailbox from './DemoMailbox.jsx';

/**
 * Quên mật khẩu (ảnh "Quên mật khẩu").
 * Luôn hiện cùng một thông báo dù email có tồn tại hay không (TC-AUTH-16).
 */
export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim()) return setError('Vui lòng nhập email.');
    if (!isEmail(email)) return setError('Email chưa đúng định dạng. Ví dụ: ban@example.com.');
    setError('');
    setSubmitting(true);
    try {
      await requestPasswordReset({ email });
      setSentTo(email.trim());
    } catch (err) {
      // Backend thật: xin mã quá nhiều lần (429 OTP_RATE_LIMITED), email không hợp lệ… — hiện đúng thông điệp; mất mạng mới dùng câu chung.
      setError(err.status === 0 || err.code === 'NETWORK_ERROR' || !err.status ? 'Kết nối tạm thời gián đoạn. Vui lòng thử lại.' : err.details?.fields?.email ?? err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Tìm lại lối về Nếp."
      subtitle="Nhập email bạn đã dùng để đăng ký. Nếp sẽ gửi mã OTP để bạn đặt lại mật khẩu."
      testId="forgot-page"
    >
      {sentTo ? (
        <Alert tone="success" title="Đã tiếp nhận yêu cầu" data-testid="forgot-result">
          Nếu email này có tài khoản tại Nếp, bạn sẽ nhận được mã OTP (hiệu lực {OTP_TTL_MINUTES} phút, dùng một lần) để đặt lại
          mật khẩu. Vui lòng kiểm tra cả thư mục thư rác.
        </Alert>
      ) : null}
      <form className="auth-form" onSubmit={onSubmit} noValidate>
        <TextField
          label="Email"
          type="email"
          placeholder="ban@example.com"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={error}
          data-testid="input-email"
        />
        {sentTo ? (
          <Button size="lg" block iconRight="arrowRight" to={`/quen-mat-khau/dat-lai?email=${encodeURIComponent(sentTo)}`} data-testid="btn-enter-otp">
            Nhập mã OTP
          </Button>
        ) : null}
        <Button type="submit" size="lg" block variant={sentTo ? 'secondary' : 'primary'} iconRight={sentTo ? 'refresh' : 'arrowUpRight'} loading={submitting} data-testid="btn-request-otp">
          {sentTo ? 'Gửi lại yêu cầu' : 'Gửi yêu cầu đặt lại mật khẩu'}
        </Button>
        <p className="auth-form__switch">
          <Link to="/dang-nhap" className="link-underline">
            Quay lại Đăng nhập
          </Link>
        </p>
      </form>
      {sentTo ? <DemoMailbox email={sentTo} /> : null}
    </AuthShell>
  );
}
