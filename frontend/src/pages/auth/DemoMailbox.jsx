import { peekDemoOtp } from '../../api/auth.js';
import { formatTime } from '../../utils/format.js';

/**
 * Hộp thư mô phỏng — CHỈ hiện khi chạy `npm run dev` để kiểm thử luồng OTP khi chưa có email thật.
 * Bản build không có khung này; mã OTP vẫn được ghi ra console (đặc tả cho phép "hiển thị hoặc ghi log").
 */
export default function DemoMailbox({ email }) {
  if (!import.meta.env.DEV) return null;
  const rec = peekDemoOtp(email);
  // Không hiện gì khi email không tồn tại, để giao diện vẫn không lộ thông tin tài khoản.
  if (!rec) return null;
  return (
    <div className="demo-accounts" data-testid="demo-mailbox">
      <p className="demo-accounts__title">Hộp thư mô phỏng · chỉ hiện ở chế độ phát triển</p>
      <p>
        Mã OTP gửi tới <strong>{rec.email}</strong>: <code className="demo-otp">{rec.otp}</code> · hết hạn lúc {formatTime(rec.expiresAt)}
      </p>
    </div>
  );
}
