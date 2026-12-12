import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  login,
  register,
  requestPasswordReset,
  resetPasswordWithOtp,
  changePassword,
  updateProfile,
  resetMockAccounts,
  LOCK_MINUTES,
  MAX_FAILED_ATTEMPTS,
  OTP_TTL_MINUTES,
} from './auth.js';
import { ApiError } from './client.js';

const PW = 'Abc@12345';
const otpRecord = () => JSON.parse(localStorage.getItem('nep.mock.otp'));

/** Gọi hàm async, trả về lỗi ném ra (hoặc thất bại nếu không có lỗi). */
async function errorOf(promise) {
  try {
    await promise;
  } catch (e) {
    return e;
  }
  throw new Error('Mong đợi có lỗi nhưng lệnh gọi thành công');
}

beforeEach(() => {
  resetMockAccounts();
  vi.spyOn(console, 'info').mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
});

describe('Chức năng AUTH-02 · Đăng nhập', () => {
  it.each([
    ['khach01', 'CUSTOMER'],
    ['phucvu01', 'SERVER'],
    ['daubep01', 'KITCHEN'],
    ['quanly01', 'MANAGER'],
  ])('[AUTH-05] %s đăng nhập thành công, đúng vai trò %s, có phiên', async (username, role) => {
    const res = await login({ identifier: username, password: PW });
    expect(res.user.role).toBe(role);
    expect(res.token).toBeTruthy();
    expect(res.user).not.toHaveProperty('password');
  });

  it('[AUTH-05] đăng nhập bằng email cũng được', async () => {
    const res = await login({ identifier: 'LinhAn@Example.com', password: PW });
    expect(res.user.username).toBe('khach01');
  });

  it('[AUTH-06] sai mật khẩu bị từ chối 401, không cấp phiên', async () => {
    const e = await errorOf(login({ identifier: 'khach01', password: 'Sai@00000' }));
    expect(e).toBeInstanceOf(ApiError);
    expect(e.status).toBe(401);
    expect(e.code).toBe('INVALID_CREDENTIALS');
  });

  it('[AUTH-07] tài khoản không tồn tại trả về y hệt lỗi sai mật khẩu', async () => {
    const wrongPw = await errorOf(login({ identifier: 'khach01', password: 'Sai@00000' }));
    const noUser = await errorOf(login({ identifier: 'khongco_x', password: 'Sai@00000' }));
    expect({ s: noUser.status, c: noUser.code, m: noUser.message }).toEqual({ s: wrongPw.status, c: wrongPw.code, m: wrongPw.message });
  });

  it(`[AUTH-08] sai ${MAX_FAILED_ATTEMPTS} lần liên tiếp thì khóa ${LOCK_MINUTES} phút, mật khẩu đúng vẫn bị chặn`, async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-28T19:00:00+07:00'));
    for (let i = 1; i < MAX_FAILED_ATTEMPTS; i++) {
      const e = await errorOf(login({ identifier: 'daubep01', password: 'Sai@00000' }));
      expect(e.code).toBe('INVALID_CREDENTIALS');
    }
    const fifth = await errorOf(login({ identifier: 'daubep01', password: 'Sai@00000' }));
    expect(fifth.code).toBe('ACCOUNT_TEMP_LOCKED');
    const sixth = await errorOf(login({ identifier: 'daubep01', password: PW }));
    expect(sixth.code).toBe('ACCOUNT_TEMP_LOCKED');
    expect(sixth.details.lockedUntil).toBe(new Date('2026-10-28T19:15:00+07:00').getTime());

    // Hết 15 phút thì đăng nhập lại được.
    vi.setSystemTime(new Date('2026-10-28T19:15:01+07:00'));
    const ok = await login({ identifier: 'daubep01', password: PW });
    expect(ok.user.username).toBe('daubep01');
  });

  it('[AUTH-08] đăng nhập đúng giữa chừng thì bộ đếm sai được đặt lại', async () => {
    for (let i = 0; i < MAX_FAILED_ATTEMPTS - 1; i++) await errorOf(login({ identifier: 'khach01', password: 'x' }));
    await login({ identifier: 'khach01', password: PW });
    const e = await errorOf(login({ identifier: 'khach01', password: 'x' }));
    expect(e.code).toBe('INVALID_CREDENTIALS');
  });

  it('[AUTH-09] tài khoản bị Quản lý khóa: từ chối 403 dù đúng mật khẩu', async () => {
    const e = await errorOf(login({ identifier: 'phucvu02', password: PW }));
    expect(e.status).toBe(403);
    expect(e.code).toBe('ACCOUNT_DISABLED');
  });

  it('[AUTH-22] chuỗi tấn công không đăng nhập được, không lỗi 500', async () => {
    for (const s of ["' OR '1'='1", "admin'--", '<script>alert(1)</script>']) {
      const e = await errorOf(login({ identifier: s, password: s }));
      expect(e.status).toBe(401);
    }
  });
});

describe('Chức năng AUTH-01 · Đăng ký', () => {
  const data = { fullName: 'Nguyễn Văn A', phone: '0901234567', email: 'a01@test.com', password: PW, confirmPassword: PW };

  it('[AUTH-01] đăng ký hợp lệ tạo tài khoản Khách hàng, không trả mật khẩu, đăng nhập được', async () => {
    const { user } = await register(data);
    expect(user.role).toBe('CUSTOMER');
    expect(user.status).toBe('ACTIVE');
    expect(user).not.toHaveProperty('password');
    const res = await login({ identifier: 'a01@test.com', password: PW });
    expect(res.user.id).toBe(user.id);
  });

  it('[AUTH-02] thiếu trường bắt buộc: lỗi 400 kèm lỗi từng trường, không tạo tài khoản', async () => {
    const e = await errorOf(register({ fullName: 'A', phone: '', email: '', password: '', confirmPassword: '' }));
    expect(e.status).toBe(400);
    expect(Object.keys(e.details.fields)).toEqual(expect.arrayContaining(['phone', 'email', 'password', 'confirmPassword']));
  });

  it('[AUTH-03] email đã tồn tại: lỗi 409, không tạo tài khoản mới (thiết kế không có trường tên đăng nhập)', async () => {
    await register(data);
    const e = await errorOf(register({ ...data, phone: '0901234568' }));
    expect(e.status).toBe(409);
    expect(e.code).toBe('EMAIL_TAKEN');
    expect(e.details.fields.email).toBeTruthy();
  });

  it('[AUTH-04] mật khẩu yếu: lỗi 400 tại trường mật khẩu', async () => {
    const e = await errorOf(register({ ...data, password: '123', confirmPassword: '123' }));
    expect(e.status).toBe(400);
    expect(e.details.fields.password).toMatch(/8 ký tự/);
  });
});

describe('Chức năng AUTH-05 · Quên mật khẩu và OTP', () => {
  it('[AUTH-15] email đã đăng ký: tạo OTP 6 số hiệu lực 10 phút, chưa dùng', async () => {
    const before = Date.now();
    await requestPasswordReset({ email: 'linhan@example.com' });
    const rec = otpRecord();
    expect(rec.otp).toMatch(/^\d{6}$/);
    expect(rec.used).toBe(false);
    expect(rec.expiresAt - before).toBeGreaterThanOrEqual(OTP_TTL_MINUTES * 60 * 1000 - 50);
    expect(rec.expiresAt - before).toBeLessThanOrEqual(OTP_TTL_MINUTES * 60 * 1000 + 1000);
  });

  it('[AUTH-16] email không tồn tại: trả kết quả y hệt, không tạo OTP', async () => {
    const a = await requestPasswordReset({ email: 'khongco@test.com' });
    const b = await requestPasswordReset({ email: 'linhan@example.com' });
    expect(a).toEqual(b);
    localStorage.removeItem('nep.mock.otp');
    await requestPasswordReset({ email: 'khongco@test.com' });
    expect(otpRecord()).toBeNull();
  });

  it('[AUTH-17] OTP đúng đặt lại mật khẩu; mật khẩu mới đăng nhập được; OTP dùng lại bị từ chối', async () => {
    await requestPasswordReset({ email: 'linhan@example.com' });
    const { otp } = otpRecord();
    await resetPasswordWithOtp({ email: 'linhan@example.com', otp, newPassword: 'Xyz@98765' });
    expect((await login({ identifier: 'khach01', password: 'Xyz@98765' })).user.username).toBe('khach01');
    expect((await errorOf(login({ identifier: 'khach01', password: PW }))).code).toBe('INVALID_CREDENTIALS');
    const reuse = await errorOf(resetPasswordWithOtp({ email: 'linhan@example.com', otp, newPassword: 'Def@45678' }));
    expect(reuse.code).toBe('OTP_USED');
  });

  it('[AUTH-18] OTP sai bị từ chối', async () => {
    await requestPasswordReset({ email: 'linhan@example.com' });
    const e = await errorOf(resetPasswordWithOtp({ email: 'linhan@example.com', otp: '000000', newPassword: 'Xyz@98765' }));
    // OTP luôn trong khoảng 100000–999999 nên "000000" chắc chắn sai.
    expect(e.code).toBe('OTP_INVALID');
    expect(otpRecord().used).toBe(false);
  });

  it('[AUTH-18] OTP đúng nhưng sau 10 phút bị từ chối vì hết hạn', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-28T19:00:00+07:00'));
    await requestPasswordReset({ email: 'linhan@example.com' });
    const { otp } = otpRecord();
    vi.setSystemTime(new Date('2026-10-28T19:10:01+07:00'));
    const e = await errorOf(resetPasswordWithOtp({ email: 'linhan@example.com', otp, newPassword: 'Xyz@98765' }));
    expect(e.code).toBe('OTP_EXPIRED');
  });
});

describe('Chức năng AUTH-04 · Đổi mật khẩu', () => {
  it('[AUTH-12] đổi thành công: mật khẩu cũ bị từ chối, mật khẩu mới đăng nhập được', async () => {
    await changePassword('u-khach01', { oldPassword: PW, newPassword: 'Xyz@98765' });
    expect((await errorOf(login({ identifier: 'khach01', password: PW }))).code).toBe('INVALID_CREDENTIALS');
    expect((await login({ identifier: 'khach01', password: 'Xyz@98765' })).user.username).toBe('khach01');
  });

  it('[AUTH-13] mật khẩu cũ sai: báo lỗi, dữ liệu không đổi', async () => {
    const e = await errorOf(changePassword('u-khach01', { oldPassword: 'Sai@00000', newPassword: 'Xyz@98765' }));
    expect(e.code).toBe('OLD_PASSWORD_WRONG');
    expect((await login({ identifier: 'khach01', password: PW })).user.username).toBe('khach01');
  });

  it('[AUTH-14] mật khẩu mới trùng mật khẩu cũ: báo lỗi cụ thể', async () => {
    const e = await errorOf(changePassword('u-khach01', { oldPassword: PW, newPassword: PW }));
    expect(e.code).toBe('SAME_AS_OLD');
  });
});

describe('Cập nhật thông tin cá nhân', () => {
  it('lưu thay đổi hợp lệ', async () => {
    const { user } = await updateProfile('u-khach01', { fullName: 'Nguyễn Linh An B', phone: '0911111111', email: 'linhan@example.com' });
    expect(user.fullName).toBe('Nguyễn Linh An B');
  });
  it('email trùng tài khoản khác bị từ chối', async () => {
    const e = await errorOf(updateProfile('u-khach01', { fullName: 'A', phone: '0911111111', email: 'ha.pham@example.com' }));
    expect(e.details.fields.email).toMatch(/đã được dùng/);
  });
});
