// Khách tự hủy / sửa / gọi thêm món trong đơn của mình khi món còn chờ bếp (ý kiến tester 2, 4, 5; backend v6).
// Thật: POST /orders/items/:itemId/cancel, POST /orders/:id/cancel, PATCH /orders/items/:itemId {so_luong}, POST /orders/:id/items.
//   Khách ngồi bàn dùng Table Token (ctx.tableId), khách đăng nhập dùng token của mình.
// Mô phỏng: cùng luật — chỉ đơn của mình, chỉ món "Mới" (= CHO_NAU), lỗi ITEM_NOT_PENDING / ORDER_NOT_PENDING / OUT_OF_STOCK.
import { ApiError, mockRequest } from './client.js';
import { readPlaced, writePlaced, deriveOrderStatus, CLOSED, buildItems } from './orders.js';
import { findDishNow, consumeStockNow } from './menu.js';
import { validateQty } from './cart.js';
import { patchTableNow, findTableNow } from './tables.js';
import { now } from './clock.js';
import { isRealApi } from './apiMode.js';
import * as realGuest from './real/guestOrders.js';

export const CALL_STAFF_HINT = 'Vui lòng gọi nhân viên để được hỗ trợ.';
export const NOT_PENDING_ITEM = `Món đã được bếp nhận nấu nên không sửa hoặc hủy được. ${CALL_STAFF_HINT}`;
export const NOT_PENDING_ORDER = `Đơn đã có món được bếp xử lý nên không hủy cả đơn được. ${CALL_STAFF_HINT}`;

/** Món khách còn tự thao tác được: chờ bếp (CHO_NAU = "Mới"). */
export const isPendingItem = (i) => i?.status === 'NEW';
/** Khách hủy được cả đơn: đơn chưa kết thúc và mọi món chưa hủy đều còn chờ bếp. */
export const canGuestCancelOrder = (o) => Boolean(o) && !CLOSED.includes(o.status) && o.items.some((i) => i.status !== 'CANCELLED') && o.items.every((i) => i.status === 'CANCELLED' || isPendingItem(i));

function ownOrder(orderId, { tableId, actor }) {
  const o = readPlaced().find((x) => x.id === orderId);
  const mine = o && (tableId ? o.type === 'DINE_IN' && o.table === tableId : actor?.id && o.ownerId === actor.id);
  if (!mine) throw new ApiError(404, 'ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng.');
  if (CLOSED.includes(o.status)) throw new ApiError(409, 'ORDER_ENDED', 'Đơn đã kết thúc, không thay đổi được.');
  return o;
}
function save(updated) {
  updated.status = deriveOrderStatus(updated);
  writePlaced(readPlaced().map((x) => (x.id === updated.id ? updated : x)));
  return updated;
}
function pendingItem(o, itemId) {
  const item = o.items.find((i) => i.id === itemId);
  if (!item) throw new ApiError(404, 'ITEM_NOT_FOUND', 'Không tìm thấy món.');
  if (!isPendingItem(item)) throw new ApiError(409, 'ITEM_NOT_PENDING', NOT_PENDING_ITEM);
  return item;
}

export function guestCancelItem({ orderId, itemId, tableId = null, reason = '' }, actor) {
  if (isRealApi()) return realGuest.cancelItem({ itemId, tableId, reason });
  return mockRequest(() => {
    const o = structuredClone(ownOrder(orderId, { tableId, actor }));
    const item = pendingItem(o, itemId);
    item.status = 'CANCELLED';
    item.cancelReason = reason.trim() || 'Khách hủy món';
    item.cancelledBy = { role: 'CUSTOMER', name: 'Khách' };
    item.cancelledAt = now().toISOString();
    if (o.items.every((i) => i.status === 'CANCELLED')) {
      o.cancelledWhole = true;
      o.cancelReason = 'Khách hủy món';
    }
    const saved = save(o);
    if (saved.status === 'CANCELLED' && saved.table && findTableNow(saved.table)?.status === 'SERVING') patchTableNow(saved.table, { status: 'EMPTY', guests: 0 });
    return saved;
  }, { delay: 200 });
}

export function guestCancelOrder({ orderId, tableId = null, reason = '' }, actor) {
  if (isRealApi()) return realGuest.cancelOrder({ orderId, tableId, reason });
  return mockRequest(() => {
    const o = structuredClone(ownOrder(orderId, { tableId, actor }));
    if (!canGuestCancelOrder(o)) throw new ApiError(409, 'ORDER_NOT_PENDING', NOT_PENDING_ORDER);
    const at = now().toISOString();
    const why = reason.trim() || 'Khách hủy đơn';
    o.items = o.items.map((i) => (i.status === 'CANCELLED' ? i : { ...i, status: 'CANCELLED', cancelReason: why, cancelledBy: { role: 'CUSTOMER', name: 'Khách' }, cancelledAt: at }));
    Object.assign(o, { cancelledWhole: true, cancelReason: why, cancelledAt: at });
    const saved = save(o);
    // Khách hủy trước khi bếp làm: bàn trống lại (không phải dọn).
    if (saved.table && findTableNow(saved.table)?.status === 'SERVING') patchTableNow(saved.table, { status: 'EMPTY', guests: 0 });
    return saved;
  }, { delay: 200 });
}

export function guestUpdateQty({ orderId, itemId, qty, tableId = null }, actor) {
  if (isRealApi()) return realGuest.updateQty({ itemId, qty, tableId });
  return mockRequest(() => {
    const err = validateQty(qty);
    if (err) throw new ApiError(400, 'QTY_INVALID', err);
    const o = structuredClone(ownOrder(orderId, { tableId, actor }));
    const item = pendingItem(o, itemId);
    const delta = Number(qty) - item.qty;
    if (delta > 0) {
      const dish = findDishNow(item.dishId);
      if (dish?.status === 'SOLD_OUT') throw new ApiError(409, 'DISH_UNAVAILABLE', `Món ${item.name} đã hết.`, { dishId: item.dishId, remaining: 0 });
      if (dish?.stock != null && dish.stock < delta) throw new ApiError(409, 'OUT_OF_STOCK', `Món ${item.name} chỉ còn ${dish.stock} phần.`, { dishId: item.dishId, remaining: dish.stock });
      consumeStockNow([{ dishId: item.dishId, qty: delta }]);
    }
    item.qty = Number(qty);
    return save(o);
  }, { delay: 200 });
}

export function guestAddItems({ orderId, items = [], tableId = null }, actor) {
  if (isRealApi()) return realGuest.addItems({ orderId, items, tableId });
  return mockRequest(() => {
    const o = structuredClone(ownOrder(orderId, { tableId, actor }));
    const batch = Math.max(0, ...o.batches.map((b) => b.no)) + 1;
    const added = buildItems(items, { orderId, batch, startIndex: o.items.length });
    o.batches.push({ no: batch, at: now().toISOString(), source: tableId ? 'QR' : 'CUSTOMER', note: '' });
    o.items.push(...added);
    return save(o);
  }, { delay: 300 });
}
