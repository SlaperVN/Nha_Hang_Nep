// Xác thực với backend thật: /auth/login, /auth/logout, /auth/me, /auth/change-password (làm mới token: http.js).
import { request } from './http.js';
import { setTokens, clearTokens, getAccessToken } from './session.js';
import { toUser } from './adapters.js';
import { ApiError } from '../client.js';

export async function login({ identifier = '', password = '' } = {}) {
  const data = await request('POST', '/auth/login', { auth: 'none', body: { identifier: identifier.trim(), mat_khau: password } });
  const user = toUser({ ...data.user, stations: data.stations });
  if (!user.role) {
    throw new ApiError(403, 'ROLE_NOT_SUPPORTED', `Vai trò ${user.backendRole || '(trống)'} chưa có màn hình trên web.`);
  }
  setTokens({ accessToken: data.accessToken, refreshToken: data.refreshToken });
  // Token chỉ nằm ở lớp real (sessionStorage); phiên FE lưu một dấu hiệu, không lưu token thật.
  return { token: 'backend-session', user };
}

export async function logout() {
  try {
    if (getAccessToken()) await request('POST', '/auth/logout', { body: {} });
  } catch {
    /* đã hết phiên thì coi như đã đăng xuất */
  } finally {
    clearTokens();
  }
  return { ok: true };
}

export async function me() {
  return toUser(await request('GET', '/auth/me'));
}

export async function changePassword({ oldPassword, newPassword }) {
  await request('POST', '/auth/change-password', { body: { mat_khau_cu: oldPassword, mat_khau_moi: newPassword } });
  return { ok: true };
}

/* ===== Đăng ký khách và quên mật khẩu bằng OTP (backend v3: auth.account.service.js) ===== */
// Backend CHƯA có cổng gửi email/SMS: ở NODE_ENV != production trả otp_demo. Web chỉ giữ mã này trong sessionStorage
// để hộp thư mô phỏng (DemoMailbox, chỉ hiện khi chạy dev) cho người thử xem — không ghi log, không gửi đi đâu.
const OTP_KEY = 'nep.real.otpDemo';
const readOtp = () => {
  try {
    return JSON.parse(sessionStorage.getItem(OTP_KEY) ?? '{}');
  } catch {
    return {};
  }
};
function rememberOtp(identifier, r) {
  if (!r?.otp_demo) return;
  const all = readOtp();
  all[identifier.trim().toLowerCase()] = { email: identifier.trim(), otp: r.otp_demo, expiresAt: new Date(Date.now() + Number(r.het_han_sau_giay ?? 300) * 1000).toISOString() };
  try {
    sessionStorage.setItem(OTP_KEY, JSON.stringify(all));
  } catch {
    /* bỏ qua */
  }
}

/** Mã OTP demo backend vừa trả cho email/SĐT này (null nếu không có). */
export function peekDemoOtp(identifier = '') {
  return readOtp()[String(identifier).trim().toLowerCase()] ?? null;
}

/** SĐT gửi kèm khi đăng ký bằng email (backend v6 chặn trùng SĐT ngay ở bước xin mã và bước tạo tài khoản). */
const phoneBody = (identifier, phone) => {
  const p = String(phone ?? '').replace(/\s/g, '');
  return p && p !== String(identifier).trim() ? { so_dien_thoai: p } : {};
};

/** Lỗi 409 DUPLICATE_DATA của v6 có details.field ("email" | "so_dien_thoai") -> lỗi dưới đúng ô của màn đăng ký. */
const DUP_TEXT = {
  email: 'Email này đã được dùng cho một tài khoản khác. Hãy đăng nhập hoặc dùng email khác.',
  phone: 'Số điện thoại này đã được dùng cho một tài khoản khác. Hãy đăng nhập hoặc dùng số khác.',
};
function withDupField(e) {
  if (e?.code !== 'DUPLICATE_DATA' || !e.details?.field) return e;
  const field = FIELD[e.details.field] ?? e.details.field;
  e.details = { ...e.details, fields: { [field]: DUP_TEXT[field] ?? e.message } };
  return e;
}

/** Bước 1 đăng ký: POST /auth/register/otp { identifier, so_dien_thoai? }. Trùng email/SĐT: 409 DUPLICATE_DATA (details.field). */
export async function requestRegisterOtp({ identifier, phone = '' }) {
  let r;
  try {
    r = await request('POST', '/auth/register/otp', { auth: 'none', body: { identifier: identifier.trim(), ...phoneBody(identifier, phone) } });
  } catch (e) {
    throw withDupField(withFeFields(e));
  }
  rememberOtp(identifier, r);
  return { ok: true, channel: r?.kenh ?? null, expiresInSeconds: r?.het_han_sau_giay ?? null };
}

// Tên trường backend -> tên ô của màn đăng ký/đặt lại mật khẩu (để hiện lỗi đúng chỗ).
const FIELD = { ho_ten: 'fullName', identifier: 'email', mat_khau: 'password', mat_khau_moi: 'newPassword', otp: 'otp', so_dien_thoai: 'phone', email: 'email' };
function withFeFields(e) {
  const f = e.details?.fields;
  if (f) e.details.fields = Object.fromEntries(Object.entries(f).map(([k, v]) => [FIELD[k] ?? k, v]));
  return e;
}

/**
 * Bước 2 đăng ký: POST /auth/register { ho_ten, identifier, mat_khau, otp, so_dien_thoai? } -> backend tạo tài khoản KHACH (v6 lưu luôn SĐT)
 * và trả phiên đăng nhập. Trùng email/SĐT: 409 DUPLICATE_DATA, lỗi hiện dưới đúng ô. Sau đó thu hồi phiên
 * (POST /auth/logout) để người dùng đăng nhập lại như luồng mô phỏng (màn "Đăng ký thành công").
 */
export async function register({ fullName = '', email = '', phone = '', password = '', otp = '' } = {}) {
  const identifier = (email || phone).trim();
  let data;
  try {
    data = await request('POST', '/auth/register', { auth: 'none', body: { ho_ten: fullName.trim(), identifier, mat_khau: password, otp, ...phoneBody(identifier, phone) } });
  } catch (e) {
    throw withDupField(withFeFields(e));
  }
  setTokens({ accessToken: data.accessToken, refreshToken: data.refreshToken });
  const profileSaved = true; // v6: SĐT lưu ngay khi tạo tài khoản, không còn PATCH /auth/me sau đó
  const user = toUser({ ...data.user, email: data.user?.email ?? email, so_dien_thoai: phone });
  await logout();
  return { user, profileSaved };
}

/** Quên mật khẩu: POST /auth/forgot-password/otp { identifier } — luôn trả ok (không lộ tài khoản). */
export async function requestPasswordReset({ email = '' } = {}) {
  const r = await request('POST', '/auth/forgot-password/otp', { auth: 'none', body: { identifier: email.trim() } });
  rememberOtp(email, r);
  return { ok: true };
}

/** Đặt lại mật khẩu: POST /auth/reset-password { identifier, otp, mat_khau_moi } (backend thu hồi mọi phiên). */
export async function resetPasswordWithOtp({ email = '', otp = '', newPassword = '' } = {}) {
  try {
    await request('POST', '/auth/reset-password', { auth: 'none', body: { identifier: email.trim(), otp, mat_khau_moi: newPassword } });
  } catch (e) {
    throw withFeFields(e);
  }
  return { ok: true };
}

/** Sửa hồ sơ của chính mình: PATCH /auth/me { ho_ten?, email?, so_dien_thoai? } rồi đọc lại GET /auth/me. */
export async function updateProfile({ fullName, phone, email } = {}) {
  const body = {};
  if (String(fullName ?? '').trim()) body.ho_ten = String(fullName).trim();
  if (String(email ?? '').trim()) body.email = String(email).trim();
  if (String(phone ?? '').trim()) body.so_dien_thoai = String(phone).split(' ').join('');
  try {
    await request('PATCH', '/auth/me', { body });
  } catch (e) {
    throw withFeFields(e);
  }
  return { user: await me() };
}
