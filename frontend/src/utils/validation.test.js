import { describe, expect, it } from 'vitest';
import { isStrongPassword, describeWeakPassword, isEmail, isVietnamPhone, validateRegister, validateNewPassword } from './validation.js';

const VALID = { fullName: 'Nguyễn Văn A', phone: '0901234567', email: 'a01@test.com', password: 'Abc@12345', confirmPassword: 'Abc@12345' };

describe('Chức năng AUTH-01 · Kiểm tra dữ liệu đăng ký', () => {
  it('[AUTH-01] dữ liệu hợp lệ không có lỗi', () => {
    expect(validateRegister(VALID)).toEqual({});
  });
  it('[AUTH-02] chỉ nhập họ tên: báo lỗi tại từng trường thiếu', () => {
    const e = validateRegister({ fullName: 'A', phone: '', email: '', password: '', confirmPassword: '' });
    expect(Object.keys(e).sort()).toEqual(['confirmPassword', 'email', 'password', 'phone']);
  });
  it('[AUTH-04] mật khẩu "123" bị từ chối với lý do cụ thể', () => {
    const e = validateRegister({ ...VALID, password: '123', confirmPassword: '123' });
    expect(e.password).toBe('Mật khẩu chưa đủ 8 ký tự, thiếu chữ hoa và chữ thường.');
  });
  it('xác nhận mật khẩu không khớp', () => {
    expect(validateRegister({ ...VALID, confirmPassword: 'Abc@12346' }).confirmPassword).toMatch(/chưa khớp/);
  });
  it('số điện thoại và email sai định dạng', () => {
    const e = validateRegister({ ...VALID, phone: '09123', email: 'linhan@' });
    expect(e.phone).toMatch(/10 chữ số/);
    expect(e.email).toMatch(/định dạng/);
  });
});

describe('Quy tắc mật khẩu (BR-16)', () => {
  it.each([
    ['Abc@12345', true],
    ['Abcdefg1', true],
    ['abc12345', false],
    ['ABC12345', false],
    ['Abcdefgh', false],
    ['Ab1', false],
  ])('%s -> mạnh = %s', (pw, ok) => {
    expect(isStrongPassword(pw)).toBe(ok);
  });
  it('describeWeakPassword trả rỗng khi mật khẩu đủ mạnh', () => {
    expect(describeWeakPassword('Abc@12345')).toBe('');
  });
});

describe('Chức năng AUTH-04 · Kiểm tra mật khẩu mới', () => {
  it('[AUTH-14] mật khẩu mới trùng mật khẩu cũ bị báo lỗi', () => {
    const e = validateNewPassword({ oldPassword: 'Abc@12345', newPassword: 'Abc@12345', confirmPassword: 'Abc@12345' });
    expect(e.newPassword).toBe('Mật khẩu mới phải khác mật khẩu hiện tại.');
  });
  it('[AUTH-14] xác nhận không khớp bị báo lỗi', () => {
    const e = validateNewPassword({ oldPassword: 'Abc@12345', newPassword: 'Xyz@98765', confirmPassword: 'Xyz@98766' });
    expect(e.confirmPassword).toMatch(/chưa khớp/);
  });
  it('đặt lại bằng OTP không yêu cầu mật khẩu cũ', () => {
    expect(validateNewPassword({ newPassword: 'Xyz@98765', confirmPassword: 'Xyz@98765' }, { requireOld: false })).toEqual({});
  });
});

describe('Định dạng email / số điện thoại', () => {
  it('isEmail', () => {
    expect(isEmail('ban@example.com')).toBe(true);
    expect(isEmail('ban@example')).toBe(false);
  });
  it('isVietnamPhone chấp nhận khoảng trắng', () => {
    expect(isVietnamPhone('090 000 0000')).toBe(true);
    expect(isVietnamPhone('9012345678')).toBe(false);
  });
});
