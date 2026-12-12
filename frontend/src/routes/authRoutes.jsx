import { Route } from 'react-router-dom';
import RegisterPage from '../pages/auth/RegisterPage.jsx';
import RegisterSuccessPage from '../pages/auth/RegisterSuccessPage.jsx';
import ForgotPasswordPage from '../pages/auth/ForgotPasswordPage.jsx';
import ResetPasswordPage from '../pages/auth/ResetPasswordPage.jsx';
import ProfilePage from '../pages/account/ProfilePage.jsx';
import ChangePasswordPage from '../pages/account/ChangePasswordPage.jsx';

/** Màn công khai: đăng ký, đăng ký thành công, quên mật khẩu, nhập OTP và đặt lại mật khẩu. */
export function authRoutes() {
  return (
    <>
      <Route path="dang-ky" element={<RegisterPage />} />
      <Route path="dang-ky/thanh-cong" element={<RegisterSuccessPage />} />
      <Route path="quen-mat-khau" element={<ForgotPasswordPage />} />
      <Route path="quen-mat-khau/dat-lai" element={<ResetPasswordPage />} />
    </>
  );
}

/** Màn tài khoản trong khu làm việc của từng vai trò. eyebrow(label) tạo nhãn "Vai trò · Tên màn". */
export function accountRoutes(eyebrow) {
  return (
    <>
      <Route path="thong-tin-ca-nhan" element={<ProfilePage eyebrow={eyebrow('Thông tin cá nhân')} />} />
      <Route path="doi-mat-khau" element={<ChangePasswordPage eyebrow={eyebrow('Đổi mật khẩu')} />} />
    </>
  );
}
