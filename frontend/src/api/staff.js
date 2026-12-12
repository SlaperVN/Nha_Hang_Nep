// Quản lý nhân sự và cấu hình nhà hàng (ADMIN-07, ADMIN-08) — chỉ Quản lý.
// Dự kiến backend: GET/POST /staff  PATCH /staff/:id  POST /staff/:id/lock|unlock   GET/PUT /config/restaurant
import { ApiError, mockRequest, mockStore } from './client.js';
import { loadUsersNow, saveUsersNow } from './auth.js';
import { logAction } from './audit.js';
import { isVietnamPhone, isStrongPassword } from '../utils/validation.js';
import { isRealApi } from './apiMode.js';
import * as realManager from './real/manager.js';
import { notOnBackend } from './real/http.js';

const STAFF_ROLES = ['SERVER', 'KITCHEN', 'MANAGER'];
export const ROLE_LABEL = { SERVER: 'Nhân viên phục vụ', KITCHEN: 'Đầu bếp', MANAGER: 'Quản lý', CUSTOMER: 'Khách hàng' };

function requireManager(actor) {
  if (actor?.role !== 'MANAGER') throw new ApiError(403, 'FORBIDDEN', 'Chỉ Quản lý được quản lý nhân sự và cấu hình.');
}
const publicUser = ({ password, ...u }) => {
  void password;
  return u;
};

export function getStaff(actor) {
  if (isRealApi()) return realManager.getEmployees(); /* 2B */
  return mockRequest(() => {
    requireManager(actor);
    return loadUsersNow().filter((u) => STAFF_ROLES.includes(u.role)).map(publicUser);
  });
}

export function validateStaff(s, { users = loadUsersNow(), currentId = null } = {}) {
  const f = {};
  if (!String(s.fullName ?? '').trim()) f.fullName = 'Vui lòng nhập họ tên.';
  const un = String(s.username ?? '').trim().toLowerCase();
  if (!/^[a-z0-9_.]{4,20}$/.test(un)) f.username = 'Tên đăng nhập 4–20 ký tự: chữ thường, số, dấu chấm, gạch dưới.';
  else if (users.some((u) => u.id !== currentId && u.username.toLowerCase() === un)) f.username = `Tên đăng nhập ${un} đã tồn tại.`;
  const em = String(s.email ?? '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) f.email = 'Email không hợp lệ.';
  else if (users.some((u) => u.id !== currentId && u.email.toLowerCase() === em)) f.email = 'Email đã được dùng.';
  if (!isVietnamPhone(String(s.phone ?? ''))) f.phone = 'Số điện thoại gồm 10 chữ số, bắt đầu bằng 0.';
  if (!STAFF_ROLES.includes(s.role)) f.role = 'Chọn vai trò.';
  if (!currentId && !isStrongPassword(String(s.password ?? ''))) f.password = 'Mật khẩu tối thiểu 8 ký tự, có chữ hoa, chữ thường, số và ký tự đặc biệt.';
  return f;
}

/** Tạo tài khoản nhân viên (TC-ADM-17): đăng nhập được ngay đúng vai trò. */
export function createStaff(s, actor) {
  if (isRealApi()) return realManager.createEmployee(s); /* 2B */
  return mockRequest(() => {
    requireManager(actor);
    const users = loadUsersNow();
    const f = validateStaff(s, { users });
    if (Object.keys(f).length) throw new ApiError(400, 'VALIDATION', `Chưa tạo được tài khoản · Có ${Object.keys(f).length} lỗi cần sửa.`, { fields: f });
    const user = {
      id: `u-${String(s.username).trim().toLowerCase()}`,
      username: String(s.username).trim().toLowerCase(),
      email: String(s.email).trim().toLowerCase(),
      phone: String(s.phone).replace(/\s/g, ''),
      fullName: String(s.fullName).trim(),
      role: s.role,
      status: 'ACTIVE',
      password: s.password,
    };
    saveUsersNow([...users, user]);
    logAction(actor, 'STAFF', `Tạo tài khoản ${user.username} (${ROLE_LABEL[user.role]})`);
    return publicUser(user);
  });
}

export function updateStaff(id, s, actor) {
  if (isRealApi()) {
    if (actor && actor.role !== 'MANAGER') return Promise.reject(new ApiError(403, 'FORBIDDEN', 'Chỉ Quản lý được sửa thông tin nhân viên.'));
    return realManager.updateEmployee(id, s);
  }
  return mockRequest(() => {
    requireManager(actor);
    const users = loadUsersNow();
    const prev = users.find((u) => u.id === id && STAFF_ROLES.includes(u.role));
    if (!prev) throw new ApiError(404, 'USER_NOT_FOUND', 'Không tìm thấy nhân viên.');
    const merged = { ...prev, ...s, username: prev.username };
    const f = validateStaff(merged, { users, currentId: id });
    if (Object.keys(f).length) throw new ApiError(400, 'VALIDATION', `Chưa lưu được · Có ${Object.keys(f).length} lỗi cần sửa.`, { fields: f });
    if (prev.role === 'MANAGER' && merged.role !== 'MANAGER' && activeManagers(users).length <= 1) {
      throw new ApiError(409, 'LAST_MANAGER', 'Không thể đổi vai trò của Quản lý cuối cùng.');
    }
    saveUsersNow(users.map((u) => (u.id === id ? { ...merged, fullName: merged.fullName.trim() } : u)));
    logAction(actor, 'STAFF', `Sửa tài khoản ${prev.username}`);
    return publicUser(merged);
  });
}

const activeManagers = (users) => users.filter((u) => u.role === 'MANAGER' && u.status !== 'LOCKED');

/**
 * Khóa / mở khóa tài khoản. Khóa thì phiên đang dùng bị vô hiệu ngay (TC-ADM-18).
 * Không khóa Quản lý cuối cùng còn hoạt động (TC-ADM-19).
 */
export function setStaffLocked(id, locked, actor) {
  if (isRealApi()) {
    if (actor && actor.role !== 'MANAGER') return Promise.reject(new ApiError(403, 'FORBIDDEN', 'Chỉ Quản lý được khóa / mở khóa nhân viên.'));
    return realManager.setEmployeeLocked(id, locked);
  }
  return mockRequest(() => {
    requireManager(actor);
    const users = loadUsersNow();
    const u = users.find((x) => x.id === id && STAFF_ROLES.includes(x.role));
    if (!u) throw new ApiError(404, 'USER_NOT_FOUND', 'Không tìm thấy nhân viên.');
    if (locked && u.role === 'MANAGER' && activeManagers(users).length <= 1) {
      throw new ApiError(409, 'LAST_MANAGER', 'Không thể khóa Quản lý cuối cùng. Hãy tạo hoặc mở khóa một Quản lý khác trước.');
    }
    saveUsersNow(users.map((x) => (x.id === id ? { ...x, status: locked ? 'LOCKED' : 'ACTIVE' } : x)));
    logAction(actor, 'STAFF', `${locked ? 'Khóa' : 'Mở khóa'} tài khoản ${u.username}`);
    return { ...publicUser(u), status: locked ? 'LOCKED' : 'ACTIVE' };
  });
}

/* ===== Cấu hình nhà hàng, chi nhánh, thời gian bếp (TC-ADM-16) ===== */
const RESTAURANT_KEY = 'restaurant-config';
export const DEFAULT_RESTAURANT = { name: 'Nếp · Bếp Việt đương đại', branch: 'Chi nhánh Vườn Gạo', address: '28 Đường Vườn Gạo, TP. Hồ Chí Minh', open: '11:00', close: '22:00', prepMinutes: 15, waitAlertMinutes: 15 };
export const restaurantConfigNow = () => ({ ...DEFAULT_RESTAURANT, ...mockStore.get(RESTAURANT_KEY, {}) });

export function getRestaurantConfig() {
  if (isRealApi()) return Promise.reject(notOnBackend('Thông tin nhà hàng dạng biểu mẫu (dùng màn "Cấu hình nhà hàng" của backend)')); /* 2B */
  return mockRequest(() => restaurantConfigNow());
}

export function updateRestaurantConfig(c, actor) {
  if (isRealApi()) return Promise.reject(notOnBackend('Thông tin nhà hàng dạng biểu mẫu (dùng màn "Cấu hình nhà hàng" của backend)')); /* 2B */
  return mockRequest(() => {
    requireManager(actor);
    const f = {};
    if (!String(c.name ?? '').trim()) f.name = 'Vui lòng nhập tên nhà hàng.';
    if (!String(c.address ?? '').trim()) f.address = 'Vui lòng nhập địa chỉ.';
    const hm = /^([01]\d|2[0-3]):[0-5]\d$/;
    if (!hm.test(c.open ?? '') || !hm.test(c.close ?? '')) f.time = 'Giờ theo dạng HH:mm.';
    else if (c.close <= c.open) f.time = 'Giờ đóng cửa phải sau giờ mở cửa.';
    for (const k of ['prepMinutes', 'waitAlertMinutes']) {
      const n = Number(c[k]);
      if (!Number.isInteger(n) || n <= 0 || n > 180) f[k] = 'Số phút từ 1 đến 180.';
    }
    if (Object.keys(f).length) throw new ApiError(400, 'VALIDATION', `Chưa lưu được cấu hình · Có ${Object.keys(f).length} lỗi cần sửa.`, { fields: f });
    const next = { ...restaurantConfigNow(), ...c, prepMinutes: Number(c.prepMinutes), waitAlertMinutes: Number(c.waitAlertMinutes) };
    mockStore.set(RESTAURANT_KEY, next);
    logAction(actor, 'CONFIG', `Sửa cấu hình nhà hàng (giờ ${next.open}–${next.close}, chuẩn bị ${next.prepMinutes} phút)`);
    return next;
  });
}
