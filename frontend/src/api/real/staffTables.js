// Phục vụ mở bàn và gọi món hộ khách (backend v6, ý kiến tester 7, 8). Hợp đồng: API-BO-SUNG-V6.md mục 5.
//   POST /tables/:id/open { so_khach?, ghi_chu? } -> đơn TAI_BAN rỗng (201); POST /orders/:id/items; POST /orders/:id/confirm.
import { request } from './http.js';
import { toOrder } from './adapters.js';
import { confirmOrder } from './orders.js';
import { addItems } from './guestOrders.js';
import { publish } from '../realtime.js';
import { ApiError } from '../client.js';

export const OPEN_TABLE_MESSAGE = {
  TABLE_HAS_OPEN_ORDER: 'Bàn đã có đơn đang mở.',
  TABLE_RESERVED: 'Bàn đã được đặt trước. Hãy nhận bàn (check-in) cho khách đã đặt ở "Quản lý đặt bàn".',
  TABLE_UNAVAILABLE: 'Bàn đang bảo trì, không mở được.',
  TABLE_CLEANING: 'Bàn đang chờ dọn. Bấm "Dọn xong" trước khi mở bàn.',
  CAPACITY_EXCEEDED: null, // giữ câu của backend ("Bàn chỉ chứa tối đa N người")
};

const num = (v, what) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new ApiError(400, 'INVALID_ID', `${what} không hợp lệ ở chế độ backend thật.`);
  return n;
};

function openError(e) {
  if (!(e instanceof ApiError) || !(e.code in OPEN_TABLE_MESSAGE)) return e;
  const orderId = e.details?.ma_don_hang != null ? String(e.details.ma_don_hang) : null;
  return new ApiError(e.status, e.code, OPEN_TABLE_MESSAGE[e.code] ?? e.message, { ...(e.details ?? {}), orderId, serverMessage: e.message });
}

export async function openTable(tableId, { guests, note } = {}) {
  const body = {};
  if (guests) body.so_khach = Number(guests);
  if (note?.trim()) body.ghi_chu = note.trim();
  let r;
  try {
    r = await request('POST', `/tables/${num(tableId, 'Mã bàn')}/open`, { body });
  } catch (e) {
    throw openError(e);
  }
  publish('tables');
  publish('orders');
  return { order: toOrder(r), orderId: String(r?.ma_don_hang ?? '') };
}

/** Đặt món hộ khách: mở bàn (hoặc dùng đơn đang mở của bàn) -> thêm món -> gửi bếp. */
export async function orderForTable({ tableId, guests, items = [] }) {
  if (!items.length) throw new ApiError(400, 'EMPTY_CART', 'Chọn ít nhất một món.');
  let orderId;
  let appended = false;
  try {
    orderId = (await openTable(tableId, { guests })).orderId;
  } catch (e) {
    if (e.code !== 'TABLE_HAS_OPEN_ORDER' || !e.details?.orderId) throw e;
    orderId = e.details.orderId;
    appended = true;
  }
  const order = await addItems({ orderId, items });
  let sent;
  try {
    sent = await confirmOrder(orderId);
  } catch (e) {
    throw new ApiError(e.status ?? 500, 'KITCHEN_SEND_FAILED', `Đã thêm món vào đơn nhưng chưa gửi được xuống bếp: ${e.message} Mở đơn và bấm "Gửi bếp" để thử lại.`, { added: true, orderId: String(orderId), cause: e.code });
  }
  return { order: { ...order, id: String(orderId) }, batch: null, ticketNo: sent.ticketNo, sentToKitchen: true, duplicate: false, appended };
}
