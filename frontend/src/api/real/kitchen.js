// Bếp với backend thật: GET /kitchen/tickets, PATCH /kitchen/items/:itemId/status (DANG_NAU | DA_XONG).
import { request } from './http.js';
import { toKitchenTickets, ITEM_STATUS_TO_BACKEND, toKitchenHistory } from './adapters.js';
import { publish } from '../realtime.js';
import { ApiError } from '../client.js';
import * as orders from './orders.js';
import * as guest from './guestOrders.js';

export async function getTickets() {
  return toKitchenTickets(await request('GET', '/kitchen/tickets'));
}

/**
 * PATCH /kitchen/items/:itemId/status — itemId là ma_chi_tiet_don_hang (KHÔNG phải mã phiếu).
 * Backend v4 đọc req.body.status; gửi kèm trang_thai cùng giá trị để khớp mọi bản tài liệu. Không tự publish.
 */
async function patchItem(itemId, to) {
  const status = ITEM_STATUS_TO_BACKEND[to];
  if (!['DANG_NAU', 'DA_XONG'].includes(status)) {
    throw new ApiError(400, 'INVALID_TRANSITION', 'Bếp chỉ đổi món sang Đang nấu hoặc Đã xong.');
  }
  return request('PATCH', `/kitchen/items/${Number(itemId)}/status`, { body: { status, trang_thai: status } });
}

/** to: trạng thái FE COOKING | READY. Một món ("Đã xong" từng món). */
export async function setItemStatus(itemId, to) {
  const r = await patchItem(itemId, to);
  publish('orders');
  return r;
}

/** Chạy song song cho mọi món; luôn tải lại phiếu một lần; có món lỗi thì báo đúng lỗi của server (không nuốt). */
async function forAll(items, fn) {
  const res = await Promise.allSettled(items.map(fn));
  publish('orders');
  const failed = res.filter((r) => r.status === 'rejected');
  if (failed.length) {
    const e = failed[0].reason;
    if (failed.length < res.length && e && typeof e === 'object') e.message = `${e.message} (${res.length - failed.length}/${res.length} món đã cập nhật)`;
    throw e;
  }
  return { ok: true, count: res.length };
}

/* ===== Thao tác theo phiếu: backend chỉ đổi từng món, nên FE đổi lần lượt các món của phiếu ===== */
async function ticketOf(orderId, batch) {
  const list = (await getTickets()).filter((x) => x.orderId === String(orderId) && (batch == null || x.batch === batch));
  const t = list.length ? { ...list[0], items: list.flatMap((x) => x.items) } : null;
  if (!t) throw new ApiError(404, 'TICKET_NOT_FOUND', 'Phiếu bếp không còn trên màn hình bếp. Vui lòng tải lại.');
  return t;
}

/**
 * "Tiếp nhận" phiếu: backend KHÔNG có API nhận cả phiếu -> gửi DANG_NAU cho TỪNG món chưa nấu (song song).
 * Trigger trong DB tự chuyển phiếu CHO_TIEP_NHAN -> DANG_CHE_BIEN và ghi người tiếp nhận.
 */
export async function startTicket(orderId, batch) {
  const t = await ticketOf(orderId, batch);
  const todo = t.items.filter((x) => x.status === 'NEW');
  if (!todo.length) throw new ApiError(409, 'TICKET_ALREADY_STARTED', 'Phiếu đã được tiếp nhận. Vui lòng tải lại.');
  return forAll(todo, (i) => patchItem(i.id, 'COOKING'));
}

/** "Báo xong cả phiếu": món Chờ nấu đi qua Đang nấu rồi Đã xong (không bỏ bước). */
export async function markTicketReady(orderId, batch) {
  const t = await ticketOf(orderId, batch);
  // Mỗi món tuần tự NEW -> COOKING -> READY; các món chạy song song. Phiếu xong thì rời /kitchen/tickets, vào /kitchen/history.
  return forAll(t.items.filter((x) => ['NEW', 'COOKING'].includes(x.status)), async (i) => {
    if (i.status === 'NEW') await patchItem(i.id, 'COOKING');
    return patchItem(i.id, 'READY');
  });
}

/** Hết món / bán lại: PATCH /menu/items/:id/status (QUAN_LY, DAU_BEP). */
export async function setDishStatus(dishId, status) {
  const map = { AVAILABLE: 'CON_BAN', SOLD_OUT: 'HET_MON', HIDDEN: 'AN' };
  await request('PATCH', `/menu/items/${Number(dishId)}/status`, { body: { status: map[status] } });
  publish('menu-status');
  publish('menu-dishes');
  return { ok: true };
}

/* ===== Đơn phía nhân viên ===== */

/** Hủy cả đơn: BR-12 chỉ Quản lý (backend cho cả Phục vụ, FE chặn thêm). */
export async function cancelWholeOrder(orderId, reason, actor) {
  // v6.2: backend ép BR-12 (Phục vụ chỉ hủy đơn khi mọi món còn chờ bếp, ngược lại 403 BR12_MANAGER_ONLY). Thu ngân, bếp: không hủy đơn.
  if (!['MANAGER', 'SERVER'].includes(actor?.role) || String(actor?.backendRole ?? '').toUpperCase() === 'THU_NGAN') {
    throw new ApiError(403, 'FORBIDDEN', 'Chỉ Phục vụ hoặc Quản lý được hủy đơn (BR-12).');
  }
  if (!String(reason ?? '').trim()) throw new ApiError(400, 'REASON_REQUIRED', 'Vui lòng nhập lý do hủy đơn.');
  return orders.cancelOrder(orderId, reason.trim());
}

const CLOSED = ['PAID', 'CANCELLED'];

export async function openOrders() {
  return (await orders.listOrders()).filter((o) => !CLOSED.includes(o.status));
}

/** Danh sách đơn có lọc/tìm ở FE (backend GET /orders không nhận tham số). */
export async function filterOrders({ status = 'all', q = '' } = {}) {
  const k = q.trim().toLowerCase();
  return (await orders.listOrders())
    .filter((o) => status === 'all' || o.status === status)
    .filter((o) => !k || `${o.code} ${o.tableName ?? ''} ${o.customer?.name ?? ''}`.toLowerCase().includes(k))
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

/** Gọi thêm món: đơn tại bàn -> POST /orders cùng bàn (backend gộp vào đơn đang mở). Đơn mang đi: backend chưa có. */
/**
 * Gọi thêm món vào đơn đang mở: POST /orders/:id/items rồi POST /orders/:id/confirm (v6.1 gọi được nhiều lần) để món mới có phiếu bếp (F12).
 * Gửi bếp lỗi: món đã thêm nhưng CHƯA có phiếu -> báo lỗi thật, nhân viên bấm "Gửi bếp" để thử lại.
 */
export async function addItems(orderId, items) {
  const order = await guest.addItems({ orderId, items });
  let sent;
  try {
    sent = await orders.confirmOrder(orderId);
  } catch (e) {
    throw new ApiError(e.status ?? 500, 'KITCHEN_SEND_FAILED', `Đã thêm món vào đơn nhưng chưa gửi được xuống bếp: ${e.message} Bấm "Gửi bếp" để thử lại.`, { added: true, cause: e.code });
  }
  return { order, batch: null, ticketNo: sent.ticketNo, sentToKitchen: true, duplicate: false, appended: true };
}

/** Gửi bếp (POST /orders/:id/confirm): bước backend có mà FE mô phỏng không cần. */
export const sendToKitchen = (orderId) => orders.confirmOrder(orderId);

/* ===== Lịch sử chế biến (ĐX-A): GET /kitchen/history?from&to&limit — có từ backend v4 (view v_lich_su_che_bien). Backend v3 không có route -> báo "chờ backend". ===== */

export async function getHistory({ from, to, limit = 50 } = {}) {
  const qs = new URLSearchParams({ limit: String(limit) });
  if (from) qs.set('from', from);
  if (to) qs.set('to', to);
  try {
    return toKitchenHistory(await request('GET', `/kitchen/history?${qs}`));
  } catch (e) {
    // Backend chưa có route: báo rõ "chờ backend" thay vì trang trống.
    if (e.status === 404 && e.code === 'ROUTE_NOT_FOUND') {
      throw new ApiError(501, 'HISTORY_NOT_ON_BACKEND', 'Chờ backend: chưa có API lịch sử chế biến (GET /kitchen/history — đề xuất ĐX-A).');
    }
    throw e;
  }
}
