// Backend v6 — khách (đăng nhập hoặc ngồi bàn bằng Table Token) hủy / sửa / gọi thêm món còn chờ bếp. Hợp đồng: API-BO-SUNG-V6.md mục 2.
import { request } from './http.js';
import { getTableSession } from './session.js';
import { toOrder } from './adapters.js';
import { stockError } from './orders.js';
import { publish } from '../realtime.js';
import { ApiError } from '../client.js';

const CALL_STAFF = 'Vui lòng gọi nhân viên để được hỗ trợ.';
const MESSAGE = {
  ITEM_NOT_PENDING: `Món đã được bếp nhận nấu nên không sửa hoặc hủy được. ${CALL_STAFF}`,
  ORDER_NOT_PENDING: `Đơn đã có món được bếp xử lý nên không hủy cả đơn được. ${CALL_STAFF}`,
  ORDER_ENDED: 'Đơn đã kết thúc, không thay đổi được.',
};

const num = (v, what) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new ApiError(400, 'INVALID_ID', `${what} không hợp lệ ở chế độ backend thật.`);
  return n;
};

/** Khách ngồi bàn: Bearer = Table Token; khách đăng nhập: token của mình (mặc định của request). */
function authOf(tableId) {
  if (!tableId) return {};
  const s = getTableSession(String(tableId));
  if (!s?.tableToken) throw new ApiError(401, 'TABLE_TOKEN_MISSING', 'Phiên tại bàn đã hết. Vui lòng quét lại mã QR trên bàn.');
  return { auth: 'table', tableToken: s.tableToken };
}

function friendly(e) {
  const err = stockError(e);
  if (err instanceof ApiError && MESSAGE[err.code]) return new ApiError(err.status, err.code, MESSAGE[err.code], { ...(err.details ?? {}), serverMessage: err.message });
  return err;
}
const call = (method, path, tableId, body) => request(method, path, { ...authOf(tableId), body }).catch((e) => Promise.reject(friendly(e)));
const changed = () => {
  publish('orders');
  publish('tables');
};

export async function cancelItem({ itemId, tableId, reason = '' }) {
  const r = await call('POST', `/orders/items/${num(itemId, 'Mã món')}/cancel`, tableId, reason.trim() ? { ly_do: reason.trim() } : {});
  changed();
  return r?.don_hang ? toOrder(r.don_hang) : { ok: true };
}

export async function cancelOrder({ orderId, tableId, reason = '' }) {
  await call('POST', `/orders/${num(orderId, 'Mã đơn')}/cancel`, tableId, reason.trim() ? { ly_do: reason.trim() } : {});
  changed();
  return { ok: true, orderId: String(orderId) };
}

export async function updateQty({ itemId, qty, tableId }) {
  const n = Number(qty);
  if (!Number.isInteger(n) || n < 1 || n > 20) throw new ApiError(400, 'QTY_INVALID', 'Số lượng mỗi món từ 1 đến 20.');
  const r = await call('PATCH', `/orders/items/${num(itemId, 'Mã món')}`, tableId, { so_luong: n });
  changed();
  return r?.don_hang ? toOrder(r.don_hang) : { ok: true };
}

export async function addItems({ orderId, items = [], tableId }) {
  if (!items.length) throw new ApiError(400, 'EMPTY_CART', 'Chọn ít nhất một món để gọi thêm.');
  const body = {
    items: items.map((l) => ({ ma_mon_an: num(l.dishId, 'Mã món'), so_luong: Number(l.qty), ...(l.note?.trim() ? { ghi_chu: l.note.trim() } : {}) })),
  };
  const r = await call('POST', `/orders/${num(orderId, 'Mã đơn')}/items`, tableId, body);
  changed();
  return r ? toOrder(r) : { ok: true };
}
