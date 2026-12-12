// Phục vụ mở bàn và đặt món hộ khách (ý kiến tester 7, 8).
// Thật: POST /tables/:id/open -> đơn rỗng -> POST /orders/:id/items -> POST /orders/:id/confirm (api/real/staffTables.js).
// Mô phỏng: mô phỏng không có "đơn rỗng" (đơn không món = đã hủy), nên "Mở bàn" chuyển bàn Đang phục vụ kèm số khách,
//   rồi tạo đơn ở bước chọn món (placeTableOrder, nhân viên gọi = gửi bếp ngay). Lỗi giống backend.
import { ApiError, mockRequest } from './client.js';
import { readPlaced, CLOSED, placeTableOrder, placeTakeawayOrder } from './orders.js';
import { findTableNow, patchTableNow } from './tables.js';
import { isRealApi } from './apiMode.js';
import * as realStaff from './real/staffTables.js';
import * as realOrders from './real/orders.js';

const STAFF = ['SERVER', 'MANAGER'];
const requireStaff = (actor) => {
  if (!actor || !STAFF.includes(actor.role) || String(actor.backendRole ?? '').toUpperCase() === 'THU_NGAN') {
    throw new ApiError(403, 'ROLE_NOT_ALLOWED', 'Chỉ Phục vụ hoặc Quản lý được mở bàn.');
  }
};

function checkOpenable(tableId, guests) {
  const t = findTableNow(tableId);
  if (!t) throw new ApiError(404, 'TABLE_NOT_FOUND', 'Không tìm thấy bàn.');
  const open = readPlaced().find((o) => o.type === 'DINE_IN' && o.table === tableId && !CLOSED.includes(o.status));
  if (open) throw new ApiError(409, 'TABLE_HAS_OPEN_ORDER', 'Bàn đã có đơn đang mở.', { orderId: open.id });
  if (t.status === 'RESERVED') throw new ApiError(409, 'TABLE_RESERVED', 'Bàn đã được đặt trước. Hãy nhận bàn (check-in) cho khách đã đặt ở "Quản lý đặt bàn".');
  if (t.status === 'MAINTENANCE') throw new ApiError(409, 'TABLE_UNAVAILABLE', 'Bàn đang bảo trì, không mở được.');
  if (t.status === 'CLEANING') throw new ApiError(409, 'TABLE_CLEANING', 'Bàn đang chờ dọn. Bấm "Dọn xong" trước khi mở bàn.');
  const n = Number(guests || 0);
  if (n && t.seats && n > t.seats) throw new ApiError(400, 'CAPACITY_EXCEEDED', `Bàn chỉ chứa tối đa ${t.seats} người.`);
  return t;
}

/** Mở bàn trống cho khách vào (hỏi số khách). Thật trả { orderId } của đơn rỗng; mô phỏng trả { orderId: null }. */
export function openTable(tableId, { guests } = {}, actor) {
  if (isRealApi()) return realStaff.openTable(tableId, { guests });
  return mockRequest(() => {
    requireStaff(actor);
    checkOpenable(tableId, guests);
    patchTableNow(tableId, { status: 'SERVING', guests: Number(guests || 0), openedAt: new Date().toISOString() });
    return { order: null, orderId: null };
  }, { delay: 200 });
}

/** Đặt món hộ khách: chọn bàn, chọn món, gửi bếp (dùng luồng mở bàn ở trên). */
export function orderForTable({ tableId, guests, items = [] }, actor, { idempotencyKey } = {}) {
  if (isRealApi()) return realStaff.orderForTable({ tableId, guests, items });
  return placeTableOrder({ tableId, items, source: 'STAFF' }, { idempotencyKey, userId: actor?.id ?? null });
}

/** Phục vụ đặt món mang đi hộ khách (khách gọi điện hoặc đến quầy): nhập tên, số điện thoại, giờ lấy và món. */
export function takeawayForCustomer({ customer, pickupAt, note = '', items = [] }, actor, { idempotencyKey } = {}) {
  if (isRealApi()) return realOrders.placeStaffTakeawayForCustomer({ customer, pickupAt, note, items }, { idempotencyKey });
  return placeTakeawayOrder({ customer, pickupAt, note, items }, { idempotencyKey, userId: actor?.id ?? null });
}
