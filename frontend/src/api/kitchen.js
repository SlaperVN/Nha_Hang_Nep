// API bếp và phục vụ (mô phỏng, chạy trong trình duyệt — KHÔNG phải backend). Dự kiến backend:
//   POST /kitchen/tickets/:orderId/:batch/start        (đầu bếp nhận phiếu; 409 nếu đã có người nhận)
//   POST /orders/:id/items/:itemId/status {to}          (chuyển trạng thái món theo bảng 3.4.1)
//   POST /kitchen/tickets/:orderId/:batch/ready
//   POST /orders/:id/items/:itemId/served
//   PATCH /orders/:id/items/:itemId {qty}               POST /orders/:id/items/:itemId/cancel {reason}
//   POST /orders/:id/batches {items}                   POST /menu/dishes/:id/out-of-stock
//   POST /kitchen/print {ticketId}                     GET /notifications?role=
// Mọi kiểm tra quyền ở đây backend phải làm lại phía máy chủ (BR-06).
import { ApiError, mockRequest, mockStore } from './client.js';
import { readPlaced, writePlaced, deriveOrderStatus, CLOSED, buildItems, idempotentResult, rememberKey, kitchenTicketsFromOrders } from './orders.js';
import { findDishNow, setDishStatus } from './menu.js';
import { validateQty } from './cart.js';
import { now } from './clock.js';
import { formatTime } from '../utils/format.js';
import { logAction } from './audit.js';
import { patchTableNow, findTableNow } from './tables.js';
import { seedOrders } from '../mock/orders.js';
import { isRealApi } from './apiMode.js';
import * as realKitchen from './real/kitchen.js';
import * as realOrders from './real/orders.js';
import * as realNotifications from './real/notifications.js';
import { notOnBackend } from './real/http.js';

const NOTI_KEY = 'notifications';
const PRINTER_KEY = 'printer';
const PRINT_LOG_KEY = 'print-log';

/** Bảng chuyển trạng thái món hợp lệ (đặc tả 3.4.1): không bỏ bước, không quay ngược. */
const TRANSITIONS = {
  NEW: { COOKING: ['KITCHEN'] },
  COOKING: { READY: ['KITCHEN'] },
  READY: { SERVED: ['SERVER', 'MANAGER'] },
};

const STATUS_LABEL = { NEW: 'Mới', COOKING: 'Đang nấu', READY: 'Sẵn sàng', SERVED: 'Đã phục vụ', CANCELLED: 'Đã hủy' };

function requireRole(actor, roles, message = 'Bạn không có quyền thực hiện thao tác này.') {
  if (!actor || !roles.includes(actor.role)) throw new ApiError(403, 'FORBIDDEN', message);
}

/** Đọc - sửa - ghi một đơn; trạng thái đơn được tính lại từ trạng thái món. */
function mutateOrder(orderId, fn) {
  const placed = readPlaced();
  const order = placed.find((o) => o.id === orderId);
  if (!order) throw new ApiError(404, 'ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng.');
  const updated = fn(structuredClone(order));
  updated.status = deriveOrderStatus(updated);
  writePlaced(placed.map((o) => (o.id === orderId ? updated : o)));
  return updated;
}

const where = (o) => (o.table ? `Bàn ${o.table}` : `Mang đi${o.customer?.name ? ` · ${o.customer.name}` : ''}`);

// ---------- Thông báo (phục vụ, khách) ----------
export function notify(to, text, meta = {}) {
  const list = mockStore.get(NOTI_KEY, []);
  const item = { id: `n-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, to, text, at: now().toISOString(), ...meta };
  mockStore.set(NOTI_KEY, [item, ...list].slice(0, 30));
  return item;
}

export function getNotifications(to) {
  // v3: GET /notifications (thông báo của chính tài khoản đang đăng nhập) — cùng hình dạng { id, text, at } như mô phỏng.
  if (isRealApi()) return realNotifications.getNotifications().then((r) => r.items); /* v3 */
  return mockRequest(() => mockStore.get(NOTI_KEY, []).filter((n) => n.to === to), { delay: 0 });
}

// ---------- Bếp ----------
export function getKitchenTickets() {
  if (isRealApi()) return realKitchen.getTickets(); /* 2B */
  return mockRequest(() => kitchenTicketsFromOrders(), { delay: 150 });
}

/**
 * Đầu bếp nhận phiếu: mọi món Mới -> Đang nấu, lưu giờ bắt đầu và người nhận (TC-KIT-03).
 * Phiếu đã có người nhận: 409 ALREADY_STARTED — hai đầu bếp không cùng nhận một phiếu (TC-KIT-04).
 */
export function startTicket(orderId, batchNo, actor) {
  if (isRealApi()) return realKitchen.startTicket(orderId, batchNo); /* 2B */
  // Nhiều tab là nhiều tiến trình đọc localStorage riêng: nếu không khóa, hai cú bấm gần như đồng thời đều
  // thấy "chưa ai nhận". Khóa liên tab (Web Locks) cho từng phiếu: tab đến sau bị từ chối ngay (TC-KIT-04).
  // Backend thật sẽ dùng giao dịch / cập nhật có điều kiện thay cho khóa này.
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  if (!locks) return startTicketNow(orderId, batchNo, actor);
  return locks.request(`nep-ticket-${orderId}-${batchNo}`, { ifAvailable: true }, async (lock) => {
    if (!lock) {
      const code = readPlaced().find((o) => o.id === orderId)?.code ?? '';
      throw new ApiError(409, 'ALREADY_STARTED', `Phiếu ${code} đang được đầu bếp khác nhận. Vui lòng chọn phiếu khác.`);
    }
    return startTicketNow(orderId, batchNo, actor);
  });
}

function startTicketNow(orderId, batchNo, actor) {
  return mockRequest(() => {
    requireRole(actor, ['KITCHEN'], 'Chỉ đầu bếp được bắt đầu chế biến.');
    return mutateOrder(orderId, (o) => {
      const batch = o.batches.find((b) => b.no === batchNo);
      if (!batch) throw new ApiError(404, 'TICKET_NOT_FOUND', 'Không tìm thấy phiếu.');
      const items = o.items.filter((i) => (i.batch ?? 1) === batchNo && i.status !== 'CANCELLED');
      if (batch.cook || items.some((i) => i.status !== 'NEW')) {
        throw new ApiError(
          409,
          'ALREADY_STARTED',
          batch.cook ? `Phiếu ${o.code} đã được ${batch.cook.name} nhận lúc ${formatTime(batch.startedAt)}.` : `Phiếu ${o.code} đã được bắt đầu.`,
          { cook: batch.cook },
        );
      }
      const at = now().toISOString();
      batch.cook = { id: actor.id, name: actor.fullName ?? actor.name };
      batch.startedAt = at;
      o.items = o.items.map((i) => ((i.batch ?? 1) === batchNo && i.status === 'NEW' ? { ...i, status: 'COOKING', startedAt: at } : i));
      return o;
    });
  }, { delay: 250 });
}

/** Chuyển trạng thái một món theo bảng hợp lệ; bỏ bước hoặc quay ngược bị từ chối 409 (TC-KIT-06). */
export function changeItemStatus(orderId, itemId, to, actor) {
  if (isRealApi()) return realKitchen.setItemStatus(itemId, to); /* 2B */
  return mockRequest(() => applyItemStatus(orderId, itemId, to, actor), { delay: 150 });
}

function applyItemStatus(orderId, itemId, to, actor) {
  let notice = null;
  const updated = mutateOrder(orderId, (o) => {
    if (CLOSED.includes(o.status)) throw new ApiError(409, 'ORDER_CLOSED', 'Đơn đã đóng, không thể đổi trạng thái món.');
    const item = o.items.find((i) => i.id === itemId);
    if (!item) throw new ApiError(404, 'ITEM_NOT_FOUND', 'Không tìm thấy món.');
    const allowed = TRANSITIONS[item.status]?.[to];
    if (!allowed) {
      const msg =
        item.status === 'NEW' && to === 'READY'
          ? 'Món chưa bắt đầu chế biến, không thể chuyển thẳng sang Sẵn sàng.'
          : item.status === 'COOKING' && to === 'SERVED'
            ? 'Món chưa sẵn sàng, chưa thể xác nhận đã phục vụ.'
            : `Không thể chuyển món từ "${STATUS_LABEL[item.status]}" sang "${STATUS_LABEL[to] ?? to}".`;
      throw new ApiError(409, item.status === 'COOKING' && to === 'SERVED' ? 'NOT_READY' : 'INVALID_TRANSITION', msg);
    }
    requireRole(actor, allowed);
    const at = now().toISOString();
    item.status = to;
    if (to === 'COOKING') {
      item.startedAt = at;
      // Nhận từng món: món đầu tiên của đợt ghi người nhận + giờ bắt đầu cho cả phiếu (giống backend: phiếu sang "Đang chế biến").
      const batch = o.batches?.find((b) => b.no === (item.batch ?? 1));
      if (batch && !batch.cook && actor) {
        batch.cook = { id: actor.id, name: actor.fullName ?? actor.name };
        batch.startedAt = at;
      }
    }
    if (to === 'READY') item.readyAt = at;
    if (to === 'SERVED') {
      item.servedAt = at;
      item.servedBy = { id: actor.id, name: actor.fullName ?? actor.name };
    }
    // Khi mọi món của đợt đều sẵn sàng: báo phục vụ (TC-KIT-05).
    const batchItems = o.items.filter((i) => (i.batch ?? 1) === (item.batch ?? 1) && i.status !== 'CANCELLED');
    if (to === 'READY' && batchItems.every((i) => i.status === 'READY' || i.status === 'SERVED')) {
      notice = `${o.code} · ${where(o)} đã sẵn sàng ra món.`;
    } else if (to === 'READY') {
      // Đơn nhiều món: mỗi món xong là báo phục vụ mang món đó ra ngay.
      notice = `${o.code} · ${where(o)}: món ${item.name} đã xong, mang ra cho khách.`;
    }
    return o;
  });
  if (notice) notify('SERVER', notice, { orderId });
  return updated;
}

/** Đánh dấu cả phiếu sẵn sàng: mọi món Đang nấu -> Sẵn sàng. Còn món Mới thì từ chối (phải bắt đầu chế biến trước). */
export function markTicketReady(orderId, batchNo, actor) {
  if (isRealApi()) return realKitchen.markTicketReady(orderId, batchNo); /* 2B */
  return mockRequest(() => {
    requireRole(actor, ['KITCHEN'], 'Chỉ đầu bếp được đánh dấu sẵn sàng.');
    const order = readPlaced().find((o) => o.id === orderId);
    if (!order) throw new ApiError(404, 'ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng.');
    const items = order.items.filter((i) => (i.batch ?? 1) === batchNo && i.status !== 'CANCELLED');
    if (items.some((i) => i.status === 'NEW')) {
      throw new ApiError(409, 'INVALID_TRANSITION', 'Phiếu chưa bắt đầu chế biến, không thể chuyển thẳng sang Sẵn sàng.');
    }
    let last = order;
    for (const i of items.filter((x) => x.status === 'COOKING')) last = applyItemStatus(orderId, i.id, 'READY', actor);
    return last;
  }, { delay: 250 });
}

/** Phục vụ xác nhận đã mang món ra: chỉ khi món Sẵn sàng (TC-KIT-07); món chưa sẵn sàng bị từ chối 409 (TC-KIT-08). */
export function confirmServed(orderId, itemId, actor) {
  if (isRealApi()) return realOrders.serveItem(itemId); /* 2B */
  return mockRequest(() => {
    requireRole(actor, ['SERVER', 'MANAGER'], 'Chỉ nhân viên phục vụ hoặc quản lý được xác nhận đã phục vụ.');
    const order = readPlaced().find((o) => o.id === orderId);
    const item = order?.items.find((i) => i.id === itemId);
    if (item && item.status !== 'READY') {
      throw new ApiError(409, 'NOT_READY', item.status === 'SERVED' ? 'Món đã được phục vụ.' : `Món đang ở trạng thái "${STATUS_LABEL[item.status]}", chưa thể xác nhận đã phục vụ.`);
    }
    return applyItemStatus(orderId, itemId, 'SERVED', actor);
  }, { delay: 200 });
}

/** Báo hết nguyên liệu: món chuyển Hết món trên thực đơn (dùng chung với khách), báo cho phục vụ (TC-KIT-11). */
export function reportOutOfStock(dishId, actor) {
  if (isRealApi()) return realKitchen.setDishStatus(dishId, 'SOLD_OUT'); /* 2B */
  return mockRequest(() => {
    requireRole(actor, ['KITCHEN', 'MANAGER'], 'Chỉ đầu bếp hoặc quản lý được báo hết món.');
    const dish = findDishNow(dishId);
    if (!dish) throw new ApiError(404, 'DISH_NOT_FOUND', 'Không tìm thấy món.');
    setDishStatus(dishId, 'SOLD_OUT');
    notify('SERVER', `Bếp báo hết món: ${dish.name}. Món đã chuyển "Hết món" trên thực đơn.`, { dishId });
    return { ...dish, status: 'SOLD_OUT' };
  }, { delay: 200 });
}

export function restockDish(dishId, actor) {
  if (isRealApi()) return realKitchen.setDishStatus(dishId, 'AVAILABLE'); /* 2B */
  return mockRequest(() => {
    requireRole(actor, ['KITCHEN', 'MANAGER'], 'Chỉ đầu bếp hoặc quản lý được mở bán lại.');
    const dish = findDishNow(dishId);
    if (!dish) throw new ApiError(404, 'DISH_NOT_FOUND', 'Không tìm thấy món.');
    setDishStatus(dishId, 'AVAILABLE');
    notify('SERVER', `Bếp mở bán lại: ${dish.name}.`, { dishId });
    return { ...dish, status: 'AVAILABLE' };
  }, { delay: 200 });
}

// ---------- Máy in phiếu bếp (mô phỏng) ----------
export function getPrinter() {
  return mockStore.get(PRINTER_KEY, { status: 'READY', reason: '' });
}

/** Chỉ dùng cho mô phỏng / kiểm thử: đặt trạng thái máy in. */
export function setPrinterStatus(status, reason = '') {
  mockStore.set(PRINTER_KEY, { status, reason });
}

/** In phiếu bếp. Máy in lỗi: 503 PRINTER_ERROR, phiếu vẫn giữ nguyên trên bảng để in lại (TC-KIT-10). */
export function printTicket(ticketId, actor) {
  return mockRequest(() => {
    requireRole(actor, ['KITCHEN', 'MANAGER'], 'Chỉ đầu bếp hoặc quản lý được in phiếu bếp.');
    const printer = getPrinter();
    if (printer.status !== 'READY') {
      throw new ApiError(503, 'PRINTER_ERROR', `Máy in lỗi: ${printer.reason || 'không phản hồi'}. Kiểm tra máy in rồi bấm "In lại".`);
    }
    const entry = { ticketId, at: now().toISOString(), by: actor.fullName ?? actor.name };
    mockStore.set(PRINT_LOG_KEY, [entry, ...mockStore.get(PRINT_LOG_KEY, [])].slice(0, 50));
    return entry;
  }, { delay: 300 });
}

// ---------- Phục vụ: cập nhật đơn tại chỗ ----------
/**
 * Đổi số lượng món: món Mới đổi tự do (1–99); món đã bắt đầu nấu chỉ Quản lý được đổi (TC-MGMT-08, BR-12).
 */
export function updateItemQty(orderId, itemId, qty, actor) {
  if (isRealApi()) return Promise.reject(notOnBackend('Sửa số lượng món')); /* 2B */
  return mockRequest(() => {
    requireRole(actor, ['SERVER', 'MANAGER']);
    const err = validateQty(qty);
    if (err) throw new ApiError(400, 'QTY_INVALID', err);
    return mutateOrder(orderId, (o) => {
      if (CLOSED.includes(o.status)) throw new ApiError(409, 'ORDER_CLOSED', 'Đơn đã thanh toán hoặc đã hủy, chỉ được xem.');
      const item = o.items.find((i) => i.id === itemId);
      if (!item) throw new ApiError(404, 'ITEM_NOT_FOUND', 'Không tìm thấy món.');
      if (item.status === 'SERVED' || item.status === 'CANCELLED') throw new ApiError(409, 'ITEM_CLOSED', 'Món đã phục vụ hoặc đã hủy, không đổi số lượng.');
      if (item.status !== 'NEW' && actor.role !== 'MANAGER') {
        throw new ApiError(403, 'ITEM_IN_PROGRESS', `Món "${item.name}" đang ${STATUS_LABEL[item.status].toLowerCase()}: chỉ Quản lý được thay đổi số lượng.`);
      }
      item.qty = Number(qty);
      return o;
    });
  }, { delay: 200 });
}

/**
 * Hủy món (bắt buộc lý do). Món Mới: phục vụ hoặc quản lý; món Đang nấu / Sẵn sàng: chỉ Quản lý (BR-12).
 * Bếp nhận cảnh báo hủy trên phiếu (TC-KIT-12).
 */
export function cancelItem(orderId, itemId, reason, actor) {
  if (isRealApi()) return realOrders.cancelItem(itemId, reason); /* 2B */
  return mockRequest(() => {
    requireRole(actor, ['SERVER', 'MANAGER']);
    if (!reason?.trim()) throw new ApiError(400, 'REASON_REQUIRED', 'Vui lòng nhập lý do hủy.');
    return mutateOrder(orderId, (o) => {
      if (CLOSED.includes(o.status)) throw new ApiError(409, 'ORDER_CLOSED', 'Đơn đã thanh toán hoặc đã hủy.');
      const item = o.items.find((i) => i.id === itemId);
      if (!item) throw new ApiError(404, 'ITEM_NOT_FOUND', 'Không tìm thấy món.');
      if (item.status === 'SERVED' || item.status === 'CANCELLED') throw new ApiError(409, 'ITEM_CLOSED', 'Món đã phục vụ hoặc đã hủy.');
      if (item.status !== 'NEW' && actor.role !== 'MANAGER') throw new ApiError(403, 'FORBIDDEN', 'Món đã bắt đầu nấu: chỉ Quản lý được hủy.');
      // Hủy món đã bắt đầu nấu/sẵn sàng (chỉ Quản lý): ghi nhận hao hụt (TC-MGMT-11). Tổng tiền tự tính lại vì món hủy không tính (BR-13).
      const waste = item.status !== 'NEW';
      item.status = 'CANCELLED';
      item.cancelReason = reason.trim();
      item.cancelledBy = { id: actor.id, name: actor.fullName ?? actor.name, role: actor.role };
      item.cancelledAt = now().toISOString();
      if (waste) item.waste = { qty: item.qty, value: item.qty * item.price };
      logAction(actor, 'CANCEL', `Hủy ${item.qty} ${item.name} · đơn ${o.code} · Lý do: ${item.cancelReason}${waste ? ' · ghi hao hụt' : ''}`);
      return o;
    });
  }, { delay: 200 });
}

/**
 * Hủy toàn bộ đơn (chỉ Quản lý, bắt buộc lý do — BR-12, TC-MGMT-12): mọi món chưa phục vụ chuyển Đã hủy (món đang nấu/sẵn sàng ghi hao hụt),
 * đơn Đã hủy; bếp thấy cảnh báo hủy trên phiếu và dừng chế biến; bàn chuyển Đang dọn.
 * Không hủy đơn đã thanh toán, hoặc đơn có món đã phục vụ.
 */
export function cancelOrder(orderId, reason, actor) {
  if (isRealApi()) return realKitchen.cancelWholeOrder(orderId, reason, actor); /* 2B */
  return mockRequest(() => {
    requireRole(actor, ['MANAGER'], 'Chỉ Quản lý được hủy toàn bộ đơn.');
    if (!reason?.trim()) throw new ApiError(400, 'REASON_REQUIRED', 'Vui lòng nhập lý do hủy.');
    const placed = readPlaced();
    const o = placed.find((x) => x.id === orderId);
    if (!o) throw new ApiError(404, 'ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng.');
    if (CLOSED.includes(o.status)) throw new ApiError(409, 'ORDER_CLOSED', 'Đơn đã thanh toán hoặc đã hủy.');
    if (o.items.some((i) => i.status === 'SERVED')) throw new ApiError(409, 'HAS_SERVED', 'Đơn có món đã phục vụ: không hủy toàn bộ được, chỉ hủy từng món chưa phục vụ.');
    const at = now().toISOString();
    const by = { id: actor.id, name: actor.fullName ?? actor.name, role: actor.role };
    const updated = {
      ...o,
      status: 'CANCELLED',
      cancelledWhole: true,
      cancelReason: reason.trim(),
      cancelledBy: by,
      cancelledAt: at,
      items: o.items.map((i) =>
        i.status === 'CANCELLED'
          ? i
          : { ...i, status: 'CANCELLED', cancelledWithOrder: true, cancelReason: reason.trim(), cancelledBy: by, cancelledAt: at, ...(i.status !== 'NEW' ? { waste: { qty: i.qty, value: i.qty * i.price } } : {}) },
      ),
    };
    writePlaced(placed.map((x) => (x.id === orderId ? updated : x)));
    if (o.type === 'DINE_IN' && o.table && ['SERVING', 'WAITING_PAYMENT'].includes(findTableNow(o.table)?.status)) patchTableNow(o.table, { status: 'CLEANING', guests: 0 });
    notify('SERVER', `Quản lý đã hủy toàn bộ đơn ${o.code} · Lý do: ${reason.trim()}`, { orderId });
    logAction(actor, 'CANCEL', `Hủy toàn bộ đơn ${o.code} · Lý do: ${reason.trim()}`);
    return updated;
  }, { delay: 200 });
}

/** Danh sách mọi đơn tại nhà hàng cho Quản lý: lọc trạng thái, tìm mã đơn hoặc số bàn (TC-MGMT-01). Không gồm đơn nguồn đã gộp. */
export function getAllOrders({ status = 'all', q = '' } = {}, actor) {
  if (isRealApi()) return realKitchen.filterOrders({ status, q }); /* 2B */
  return mockRequest(() => {
    requireRole(actor, ['SERVER', 'MANAGER']);
    const k = q.trim().toLowerCase();
    return readPlaced()
      .filter((o) => !o.mergedInto)
      .filter((o) => status === 'all' || o.status === status)
      .filter((o) => !k || o.code.toLowerCase().includes(k) || (o.table ?? '').toLowerCase().includes(k) || `bàn ${o.table ?? ''}`.toLowerCase().includes(k))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  });
}

/** Nhân viên thêm món vào một đơn có sẵn (đợt gọi mới). Đơn đã thanh toán/đã hủy: 409 ORDER_CLOSED (TC-MGMT-05, MGMT-14). */
export function addItemsToOrder(orderId, items, actor, { idempotencyKey } = {}) {
  if (isRealApi()) return realKitchen.addItems(orderId, items, { idempotencyKey }); /* 2B */
  return mockRequest(() => {
    requireRole(actor, ['SERVER', 'MANAGER']);
    const dup = idempotentResult(idempotencyKey);
    if (dup) return dup;
    const order = readPlaced().find((o) => o.id === orderId);
    if (!order) throw new ApiError(404, 'ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng.');
    if (CLOSED.includes(order.status)) {
      throw new ApiError(409, 'ORDER_CLOSED', order.status === 'PAID' ? 'Đơn đã thanh toán, không thể thêm món.' : 'Đơn đã hủy, không thể thêm món.');
    }
    const batch = Math.max(...order.batches.map((b) => b.no)) + 1;
    const added = buildItems(items, { orderId, batch, startIndex: order.items.length });
    const updated = mutateOrder(orderId, (o) => {
      o.batches.push({ no: batch, at: now().toISOString(), source: 'STAFF', note: '' });
      o.items.push(...added);
      return o;
    });
    rememberKey(idempotencyKey, orderId, batch);
    return { order: updated, batch, duplicate: false, appended: true };
  }, { delay: 300 });
}

/** Đơn đang mở tại nhà hàng (cho phục vụ/quản lý). */
export function getOpenOrders() {
  if (isRealApi()) return realKitchen.openOrders(); /* 2B */
  return mockRequest(() => readPlaced().filter((o) => !CLOSED.includes(o.status)), { delay: 150 });
}

/** Một đơn bất kỳ trong kho đơn (cho phục vụ/quản lý — không giới hạn chủ đơn như khách). */
export function getStaffOrder(orderId) {
  if (isRealApi()) return realOrders.getOrder(orderId); /* 2B */
  return mockRequest(() => {
    const o = readPlaced().find((x) => x.id === orderId);
    if (!o) throw new ApiError(404, 'ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng.');
    return o;
  }, { delay: 150 });
}

/**
 * Gửi bếp: chỉ có ở backend thật (POST /orders/:id/confirm — đơn MOI_TAO chưa vào bếp cho tới bước này).
 * Mô phỏng: đơn vào bếp ngay khi tạo nên không cần làm gì.
 */
export function sendToKitchen(orderId) {
  if (isRealApi()) return realKitchen.sendToKitchen(orderId); /* 2B */
  return mockRequest(() => ({ ok: true, orderId }), { delay: 100 });
}

/* ===== Chuông thông báo (v3): chỉ có ở backend thật; mô phỏng giữ chuông trang trí như cũ ===== */
export function getBellNotifications() {
  if (isRealApi()) return realNotifications.getNotifications();
  return Promise.resolve({ unread: 0, items: [] });
}
export const markNotificationRead = (id) => realNotifications.markRead(id);
export const markAllNotificationsRead = () => realNotifications.markAllRead();

/* ===== Lịch sử chế biến (màn "Lịch sử chế biến" của bếp) =====
 * Mô phỏng: các đợt gọi món đã nấu xong (mọi món còn hiệu lực ở Sẵn sàng/Đã phục vụ), mới nhất trước.
 * Backend thật: GET /kitchen/history (đề xuất ĐX-A) — chưa có thì báo HISTORY_NOT_ON_BACKEND.
 */
export function getKitchenHistory({ from, to, limit = 50 } = {}) {
  if (isRealApi()) return realKitchen.getHistory({ from, to, limit });
  return mockRequest(() => {
    const list = [];
    for (const o of [...readPlaced(), ...seedOrders]) {
      for (const b of o.batches ?? [{ no: 1, at: o.createdAt }]) {
        const items = o.items.filter((i) => (i.batch ?? 1) === b.no);
        const active = items.filter((i) => i.status !== 'CANCELLED');
        if (!active.length || !active.every((i) => i.status === 'READY' || i.status === 'SERVED')) continue;
        const doneAt = active.map((i) => i.readyAt).filter(Boolean).sort().at(-1) ?? o.paidAt ?? b.at ?? o.createdAt;
        const day = String(doneAt).slice(0, 10);
        if ((from && day < from) || (to && day > to)) continue;
        list.push({
          id: `h-${o.id}-${b.no}`,
          orderId: o.id,
          code: (o.batches?.length ?? 1) > 1 ? `${o.code} · Đợt ${b.no}` : o.code,
          orderType: o.type,
          tableName: o.table ? `Bàn ${o.table}` : null,
          station: null,
          cook: b.cook?.name ?? null,
          enteredAt: b.at ?? o.createdAt,
          startedAt: b.startedAt ?? null,
          doneAt,
          minutes: b.at && doneAt ? Math.max(0, Math.round((Date.parse(doneAt) - Date.parse(b.at)) / 60000)) : null,
          items: items.map((i) => ({ id: i.id, name: i.name, qty: i.qty, status: i.status, note: i.note })),
        });
      }
    }
    return list.sort((a, c) => String(c.doneAt).localeCompare(String(a.doneAt))).slice(0, limit);
  });
}
