// Quy tắc kiểm tra dữ liệu nhập dùng chung (giao diện kiểm tra trước; backend sẽ kiểm tra lại).

export const PASSWORD_RULE_TEXT = 'Ít nhất 8 ký tự, gồm chữ hoa, chữ thường và số.';

export function isStrongPassword(pw = '') {
  return pw.length >= 8 && /[A-Z]/.test(pw) && /[a-z]/.test(pw) && /\d/.test(pw);
}

/** Mô tả cụ thể phần còn thiếu của mật khẩu, ví dụ "Mật khẩu chưa đủ 8 ký tự, thiếu chữ hoa và số." */
export function describeWeakPassword(pw = '') {
  const missing = [];
  if (!/[A-Z]/.test(pw)) missing.push('chữ hoa');
  if (!/[a-z]/.test(pw)) missing.push('chữ thường');
  if (!/\d/.test(pw)) missing.push('số');
  const parts = [];
  if (pw.length < 8) parts.push('chưa đủ 8 ký tự');
  if (missing.length) parts.push(`thiếu ${missing.join(' và ')}`);
  return parts.length ? `Mật khẩu ${parts.join(', ')}.` : '';
}

export function isEmail(v = '') {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
}

export function isVietnamPhone(v = '') {
  return /^0\d{9}$/.test(v.replace(/\s/g, ''));
}

export function validateRegister({ fullName, phone, email, password, confirmPassword }) {
  const e = {};
  if (!fullName?.trim()) e.fullName = 'Vui lòng nhập họ và tên.';
  if (!phone?.trim()) e.phone = 'Vui lòng nhập số điện thoại.';
  else if (!isVietnamPhone(phone)) e.phone = 'Nhập số điện thoại gồm 10 chữ số, bắt đầu bằng 0.';
  if (!email?.trim()) e.email = 'Vui lòng nhập email.';
  else if (!isEmail(email)) e.email = 'Email chưa đúng định dạng. Ví dụ: ban@example.com.';
  if (!password) e.password = 'Vui lòng tạo mật khẩu.';
  else if (!isStrongPassword(password)) e.password = describeWeakPassword(password);
  if (!confirmPassword) e.confirmPassword = 'Vui lòng nhập lại mật khẩu.';
  else if (password !== confirmPassword) e.confirmPassword = 'Mật khẩu xác nhận chưa khớp. Vui lòng nhập lại.';
  return e;
}

export function validateNewPassword({ oldPassword, newPassword, confirmPassword }, { requireOld = true } = {}) {
  const e = {};
  if (requireOld && !oldPassword) e.oldPassword = 'Vui lòng nhập mật khẩu hiện tại.';
  if (!newPassword) e.newPassword = 'Vui lòng nhập mật khẩu mới.';
  else if (!isStrongPassword(newPassword)) e.newPassword = describeWeakPassword(newPassword);
  else if (requireOld && oldPassword && newPassword === oldPassword)
    e.newPassword = 'Mật khẩu mới phải khác mật khẩu hiện tại.';
  if (!confirmPassword) e.confirmPassword = 'Vui lòng nhập lại mật khẩu mới.';
  else if (newPassword !== confirmPassword) e.confirmPassword = 'Mật khẩu xác nhận chưa khớp. Vui lòng nhập lại.';
  return e;
}
