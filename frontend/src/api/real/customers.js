// Quản lý khách hàng với backend v4 (modules/customer, chỉ QUAN_LY; không bao giờ trả mật khẩu hay hash):
//   GET  /customers?q=&trang_thai=&page=&limit=  -> { data: [...], pagination: { total, page, limit, total_pages } }
//   POST /customers/:id/lock · /customers/:id/unlock   (BI_KHOA | HOAT_DONG; khóa thì thu hồi mọi phiên của khách)
//   Tài khoản không phải khách -> 404.
import { request } from './http.js';
import { toCustomer, ACCOUNT_STATUS_TO_BACKEND } from './adapters.js';
import { ApiError } from '../client.js';

// Backend cũ (v3) không có route /customers -> báo rõ thay vì lỗi chung.
const notV4 = (e) => {
  if (e?.status === 404 && e.code === 'ROUTE_NOT_FOUND') {
    return new ApiError(501, 'CUSTOMERS_NOT_ON_BACKEND', 'Backend đang chạy chưa có API khách hàng (GET /customers, có từ backend v4). Hãy chạy backend v4.');
  }
  return e;
};

/** status: mã nội bộ ACTIVE | LOCKED | INACTIVE (hoặc 'all' / rỗng = mọi trạng thái). */
export async function listCustomers({ q = '', status = 'all', page = 1, pageSize = 10 } = {}) {
  const qs = new URLSearchParams({ page: String(Math.max(1, Number(page) || 1)), limit: String(Math.min(100, Math.max(1, Number(pageSize) || 10))) });
  if (String(q).trim()) qs.set('q', String(q).trim());
  const st = ACCOUNT_STATUS_TO_BACKEND[status];
  if (st) qs.set('trang_thai', st);
  const r = await request('GET', `/customers?${qs}`).catch((e) => {
    throw notV4(e);
  });
  const rows = Array.isArray(r) ? r : r?.data ?? [];
  const pg = r?.pagination ?? {};
  const size = Number(pg.limit ?? pageSize) || 10;
  const total = Number(pg.total ?? rows.length);
  return {
    items: rows.map(toCustomer),
    total,
    page: Number(pg.page ?? page) || 1,
    pageSize: size,
    pages: Math.max(1, Number(pg.total_pages ?? Math.ceil(total / size)) || 1),
  };
}

export async function setLocked(id, locked) {
  await request('POST', `/customers/${encodeURIComponent(String(id))}/${locked ? 'lock' : 'unlock'}`, { body: {} }).catch((e) => {
    throw notV4(e);
  });
  return { ok: true, status: locked ? 'LOCKED' : 'ACTIVE' };
}
