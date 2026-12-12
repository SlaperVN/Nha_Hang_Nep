// API xác thực (mô phỏng). Hợp đồng dự kiến với backend:
//   POST /auth/login            { identifier, password }            -> { token, user }
//   POST /auth/register         { fullName, phone, email, password } -> { user }
//   POST /auth/logout
//   POST /auth/forgot-password  { email }                           -> 200 (luôn thành công, không lộ thông tin)
//   POST /auth/reset-password   { email, otp, newPassword }         -> 200
//   POST /auth/change-password  { oldPassword, newPassword }        -> 200
//   PUT  /me                    { fullName, phone, email }          -> { user }
import { ApiError, mockRequest, mockStore } from './client.js';
import { seedUsers, ROLES } from '../mock/users.js';
import { isStrongPassword, validateRegister } from '../utils/validation.js';
import { isRealApi } from './apiMode.js';
import * as realAuth from './real/auth.js';

export const MAX_FAILED_ATTEMPTS = 5;
export const LOCK_MINUTES = 15;
export const OTP_TTL_MINUTES = 10;

// Đổi phiên bản khi sửa dữ liệu mẫu để trình duyệt nạp lại danh sách tài khoản gốc.
const USERS_KEY = 'users-v2';

function loadUsers() {
  const stored = mockStore.get(USERS_KEY, null);
  if (stored) return stored;
  mockStore.set(USERS_KEY, seedUsers);
  return seedUsers.map((u) => ({ ...u }));
}
function saveUsers(users) {
  mockStore.set(USERS_KEY, users);
}

/** Dùng nội bộ cho quản lý nhân sự (staff.js). */
export const loadUsersNow = () => loadUsers();
export const saveUsersNow = (users) => saveUsers(users);
export const USERS_STORE_KEY = USERS_KEY;

/**
 * Phiên còn hiệu lực? Tài khoản bị khóa (hoặc không còn) thì phiên đang dùng bị vô hiệu ngay (401, TC-ADM-18).
 */
export function checkSessionNow(userId) {
  const u = loadUsers().find((x) => x.id === userId);
  if (!u || u.status === 'LOCKED') throw new ApiError(401, 'SESSION_REVOKED', 'Tài khoản đã bị khóa. Phiên đăng nhập không còn hiệu lực.');
  return true;
}

/** Khôi phục dữ liệu tài khoản mẫu (xóa tài khoản đăng ký thử, mật khẩu đã đổi, bộ đếm khóa). */
export function resetMockAccounts() {
  mockStore.remove(USERS_KEY);
  mockStore.remove('attempts');
  mockStore.remove('otp');
}
const publicUser = ({ password, ...u }) => {
  void password;
  return u;
};
const findByIdentifier = (users, identifier) => {
  const key = identifier.trim().toLowerCase();
  return users.find((u) => u.username.toLowerCase() === key || u.email.toLowerCase() === key);
};

export function login({ identifier = '', password = '' }) {
  if (isRealApi()) return realAuth.login({ identifier, password }); /* 2B */
  return mockRequest(() => {
    const users = loadUsers();
    const attempts = mockStore.get('attempts', {});
    const user = findByIdentifier(users, identifier);
    const now = Date.now();

    if (user) {
      const rec = attempts[user.id] ?? { count: 0, lockedUntil: 0 };
      if (rec.lockedUntil > now) {
        throw new ApiError(423, 'ACCOUNT_TEMP_LOCKED', 'Tài khoản tạm khóa do đăng nhập sai nhiều lần.', {
          lockedUntil: rec.lockedUntil,
        });
      }
      if (user.password === password) {
        if (user.status === 'LOCKED') {
          throw new ApiError(403, 'ACCOUNT_DISABLED', 'Tài khoản đã bị khóa. Vui lòng liên hệ quản lý.');
        }
        delete attempts[user.id];
        mockStore.set('attempts', attempts);
        return { token: `mock-token-${user.id}-${now}`, user: publicUser(user) };
      }
      const count = (rec.lockedUntil && rec.lockedUntil <= now ? 0 : rec.count) + 1;
      if (count >= MAX_FAILED_ATTEMPTS) {
        attempts[user.id] = { count: 0, lockedUntil: now + LOCK_MINUTES * 60 * 1000 };
        mockStore.set('attempts', attempts);
        throw new ApiError(423, 'ACCOUNT_TEMP_LOCKED', 'Tài khoản tạm khóa do đăng nhập sai nhiều lần.', {
          lockedUntil: attempts[user.id].lockedUntil,
        });
      }
      attempts[user.id] = { count, lockedUntil: 0 };
      mockStore.set('attempts', attempts);
    }
    // Không phân biệt "sai mật khẩu" và "tài khoản không tồn tại" (TC-AUTH-07).
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email, tên đăng nhập hoặc mật khẩu chưa đúng.');
  });
}

/** Hồ sơ của phiên hiện tại (chế độ thật: GET /auth/me). Mô phỏng: không cần (phiên lưu đủ thông tin). */
export function fetchMe() {
  if (isRealApi()) return realAuth.me();
  return Promise.resolve(null);
}

export function logout() {
  if (isRealApi()) return realAuth.logout(); /* 2B */
  return mockRequest(() => ({ ok: true }), { delay: 150 });
}

/**
 * Bước xin OTP trước khi đăng ký — chỉ có ở backend thật (POST /auth/register/otp). Mô phỏng đăng ký một bước nên không cần.
 */
export function requestRegisterOtp({ identifier = '', phone = '' } = {}) {
  if (isRealApi()) return realAuth.requestRegisterOtp({ identifier, phone });
  return Promise.resolve({ ok: true, mock: true });
}

export function register(data) {
  if (isRealApi()) return realAuth.register(data); /* v3: POST /auth/register (cần OTP ở bước requestRegisterOtp) */
  return mockRequest(() => {
    const fields = validateRegister(data);
    if (Object.keys(fields).length) throw new ApiError(400, 'VALIDATION_ERROR', 'Dữ liệu chưa hợp lệ.', { fields });
    const users = loadUsers();
    const email = data.email.trim().toLowerCase();
    if (users.some((u) => u.email.toLowerCase() === email)) {
      throw new ApiError(409, 'EMAIL_TAKEN', 'Email đã được sử dụng.', {
        fields: { email: 'Email này đã được dùng cho một tài khoản khác. Hãy đăng nhập hoặc dùng email khác.' },
      });
    }
    // Trùng số điện thoại (giống backend v6: 409, lỗi ở ô SĐT).
    const phoneNo = data.phone.replace(/\s/g, '');
    if (users.some((u) => String(u.phone ?? '').replace(/\s/g, '') === phoneNo)) {
      throw new ApiError(409, 'PHONE_TAKEN', 'Số điện thoại đã được sử dụng.', {
        fields: { phone: 'Số điện thoại này đã được dùng cho một tài khoản khác. Hãy đăng nhập hoặc dùng số khác.' },
      });
    }
    const user = {
      id: `u-${Date.now()}`,
      username: email.split('@')[0],
      email,
      phone: data.phone.replace(/\s/g, ''),
      fullName: data.fullName.trim(),
      role: ROLES.CUSTOMER,
      status: 'ACTIVE',
      password: data.password,
    };
    saveUsers([...users, user]);
    return { user: publicUser(user) };
  });
}

/** Luôn trả cùng một kết quả để không lộ email có tồn tại hay không (TC-AUTH-16). */
export function requestPasswordReset({ email = '' }) {
  if (isRealApi()) return realAuth.requestPasswordReset({ email }); /* v3 */
  return mockRequest(() => {
    const users = loadUsers();
    const user = users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
    if (user) {
      const otp = String(Math.floor(100000 + Math.random() * 900000));
      mockStore.set('otp', { email: user.email, otp, expiresAt: Date.now() + OTP_TTL_MINUTES * 60 * 1000, used: false });
      // Mô phỏng gửi email: ghi log để kiểm thử (đặc tả cho phép "hiển thị hoặc ghi log").
      console.info(`[Mô phỏng email] Mã OTP cho ${user.email}: ${otp} (hiệu lực ${OTP_TTL_MINUTES} phút)`);
    }
    return { ok: true };
  });
}

/** Chỉ dùng ở chế độ phát triển: đọc mã OTP mô phỏng để hiển thị trong khung "Hộp thư mô phỏng". */
export function peekDemoOtp(email = '') {
  if (isRealApi()) return realAuth.peekDemoOtp(email); // v3: otp_demo backend trả ở môi trường dev
  const rec = mockStore.get('otp', null);
  if (!rec || rec.email.toLowerCase() !== email.trim().toLowerCase() || rec.used) return null;
  return rec;
}

export function resetPasswordWithOtp({ email = '', otp = '', newPassword = '' }) {
  if (isRealApi()) return realAuth.resetPasswordWithOtp({ email, otp, newPassword }); /* v3 */
  return mockRequest(() => {
    const rec = mockStore.get('otp', null);
    const sameEmail = rec && rec.email.toLowerCase() === email.trim().toLowerCase();
    if (!sameEmail || rec.otp !== otp) throw new ApiError(400, 'OTP_INVALID', 'Mã OTP không đúng.');
    if (rec.used) throw new ApiError(400, 'OTP_USED', 'Mã OTP đã được sử dụng.');
    if (rec.expiresAt < Date.now()) throw new ApiError(400, 'OTP_EXPIRED', 'Mã OTP đã hết hạn.');
    if (!isStrongPassword(newPassword)) throw new ApiError(400, 'WEAK_PASSWORD', 'Mật khẩu chưa đủ mạnh.');
    const users = loadUsers().map((u) => (u.email === rec.email ? { ...u, password: newPassword } : u));
    saveUsers(users);
    mockStore.set('otp', { ...rec, used: true });
    // Các phiên cũ bị hủy: backend sẽ thu hồi token; ở bản mẫu, xóa phiên đang lưu.
    mockStore.remove('attempts');
    return { ok: true };
  });
}

export function changePassword(userId, { oldPassword, newPassword }) {
  if (isRealApi()) return realAuth.changePassword({ oldPassword, newPassword }); /* 2B */
  return mockRequest(() => {
    const users = loadUsers();
    const user = users.find((u) => u.id === userId);
    if (!user) throw new ApiError(401, 'UNAUTHORIZED', 'Phiên đăng nhập đã hết hạn.');
    if (user.password !== oldPassword) {
      throw new ApiError(400, 'OLD_PASSWORD_WRONG', 'Mật khẩu hiện tại không đúng.', {
        fields: { oldPassword: 'Mật khẩu hiện tại không đúng.' },
      });
    }
    if (oldPassword === newPassword) {
      throw new ApiError(400, 'SAME_AS_OLD', 'Mật khẩu mới phải khác mật khẩu hiện tại.', {
        fields: { newPassword: 'Mật khẩu mới phải khác mật khẩu hiện tại.' },
      });
    }
    saveUsers(users.map((u) => (u.id === userId ? { ...u, password: newPassword } : u)));
    return { ok: true };
  });
}

export function updateProfile(userId, { fullName, phone, email }) {
  if (isRealApi()) return realAuth.updateProfile({ fullName, phone, email });
  return mockRequest(() => {
    const users = loadUsers();
    const fields = {};
    if (!fullName?.trim()) fields.fullName = 'Vui lòng nhập họ và tên.';
    if (!/^0\d{9}$/.test((phone ?? '').replace(/\s/g, ''))) fields.phone = 'Nhập số điện thoại gồm 10 chữ số, bắt đầu bằng 0.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email ?? '')) fields.email = 'Email chưa đúng định dạng. Ví dụ: ban@example.com.';
    else if (users.some((u) => u.id !== userId && u.email.toLowerCase() === email.toLowerCase()))
      fields.email = 'Email này đã được dùng cho một tài khoản khác.';
    if (Object.keys(fields).length) throw new ApiError(400, 'VALIDATION_ERROR', 'Dữ liệu chưa hợp lệ.', { fields });
    const next = users.map((u) =>
      u.id === userId ? { ...u, fullName: fullName.trim(), phone: phone.replace(/\s/g, ''), email: email.trim() } : u,
    );
    saveUsers(next);
    return { user: publicUser(next.find((u) => u.id === userId)) };
  });
}

/** Chỉ dùng cho trang /__dev-login khi chạy dev (chụp màn hình, kiểm thử nhanh). */
export function devFindUser(username) {
  const user = loadUsers().find((u) => u.username === username);
  return user ? publicUser(user) : null;
}
