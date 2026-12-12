// Quản lý tài khoản KHÁCH HÀNG (màn Quản lý · Khách hàng).
// Mô phỏng: localStorage. Chế độ thật: backend v4 GET /customers, POST /customers/:id/lock|unlock (api/real/customers.js).
import { ApiError, mockRequest } from './client.js';
import { loadUsersNow, saveUsersNow, USERS_STORE_KEY } from './auth.js';
import { publish } from './realtime.js';
import * as realCustomers from './real/customers.js';
import { readPlaced } from './orders.js';
import { seedOrders } from '../mock/orders.js';
import { logAction } from './audit.js';
import { isRealApi } from './apiMode.js';

export const CUSTOMERS_PAGE_SIZE = 10;
const norm = (s) => String(s ?? '').toLowerCase().normalize('NFC').trim();

function requireManager(actor) {
  if (actor?.role !== 'MANAGER') throw new ApiError(403, 'FORBIDDEN', 'Chỉ Quản lý được quản lý tài khoản khách hàng.');
}

const publicCustomer = ({ password, ...u }, orders) => {
  void password;
  return { ...u, orderCount: orders.filter((o) => o.ownerId === u.id).length };
};

/** Danh sách khách hàng có tìm kiếm (tên, tên đăng nhập, email, SĐT), lọc trạng thái (ACTIVE | LOCKED | INACTIVE | all) và phân trang. */
export function getCustomers({ q = '', status = 'all', page = 1, pageSize = CUSTOMERS_PAGE_SIZE } = {}, actor) {
  if (isRealApi()) {
    if (actor && actor.role !== 'MANAGER') return Promise.reject(new ApiError(403, 'FORBIDDEN', 'Chỉ Quản lý được quản lý tài khoản khách hàng.'));
    return realCustomers.listCustomers({ q, status, page, pageSize });
  }
  return mockRequest(() => {
    requireManager(actor);
    const k = norm(q);
    const orders = [...readPlaced(), ...seedOrders];
    const all = loadUsersNow()
      .filter((u) => u.role === 'CUSTOMER')
      .filter((u) => !status || status === 'all' || (u.status ?? 'ACTIVE') === status)
      .filter((u) => !k || [u.fullName, u.username, u.email, u.phone].some((v) => norm(v).includes(k)))
      .map((u) => publicCustomer(u, orders));
    const size = Math.max(1, Number(pageSize) || CUSTOMERS_PAGE_SIZE);
    const pages = Math.max(1, Math.ceil(all.length / size));
    const p = Math.min(Math.max(1, Number(page) || 1), pages);
    return { items: all.slice((p - 1) * size, p * size), total: all.length, page: p, pageSize: size, pages };
  });
}

/** Khóa / mở khóa tài khoản khách: khóa thì phiên đang dùng của khách bị vô hiệu ngay (như nhân viên, TC-ADM-18). */
export function setCustomerLocked(id, locked, actor) {
  if (isRealApi()) {
    if (actor && actor.role !== 'MANAGER') return Promise.reject(new ApiError(403, 'FORBIDDEN', 'Chỉ Quản lý được quản lý tài khoản khách hàng.'));
    return realCustomers.setLocked(id, locked).then((r) => {
      publish(USERS_STORE_KEY);
      return r;
    });
  }
  return mockRequest(() => {
    requireManager(actor);
    const users = loadUsersNow();
    const u = users.find((x) => x.id === id && x.role === 'CUSTOMER');
    if (!u) throw new ApiError(404, 'CUSTOMER_NOT_FOUND', 'Không tìm thấy khách hàng.');
    saveUsersNow(users.map((x) => (x.id === id ? { ...x, status: locked ? 'LOCKED' : 'ACTIVE' } : x)));
    logAction(actor, 'STAFF', `${locked ? 'Khóa' : 'Mở khóa'} tài khoản khách ${u.username}`);
    return { ok: true, status: locked ? 'LOCKED' : 'ACTIVE' };
  });
}
