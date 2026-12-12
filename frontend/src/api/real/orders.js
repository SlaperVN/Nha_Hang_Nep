// Đơn hàng với backend thật. ID đơn/món/bàn là số của backend (giữ dạng chuỗi ở FE).
import { request } from './http.js';
import { getTableSession, setTableSession, customerAccessToken } from './session.js';
import { toOrder } from './adapters.js';
import { publish } from '../realtime.js';
import { ApiError } from '../client.js';
import { isValidPickup, pickupProblem } from '../clock.js';
import { formatDateTime } from '../../utils/format.js';
import { isVietnamPhone } from '../../utils/validation.js';
import { realDishFromCache } from './menu.js';

/**
 * Tồn kho (backend v5): POST /orders trả 409 OUT_OF_STOCK | DISH_UNAVAILABLE, error.details = { ma_mon_an, con_lai }.
 * Báo "Món X chỉ còn N phần" / "Món X đã hết", làm mới thực đơn (giỏ giữ nguyên để khách sửa số lượng).
 */
export function stockError(e) {
  if (!(e instanceof ApiError) || !['OUT_OF_STOCK', 'DISH_UNAVAILABLE'].includes(e.code)) return e;
  const d = e.details ?? {};
  const id = d.ma_mon_an != null ? String(d.ma_mon_an) : null;
  // Tên món: từ thực đơn đã tải; chưa có thì lấy trong câu báo của backend v5 (fn_ton_kho_tru: 'Món "X" ...').
  const fromServer = /Món "([^"]+)"/.exec(String(e.message ?? ''))?.[1];
  const name = (id && realDishFromCache(id)?.name) || fromServer || 'Món đã chọn';
  const left = d.con_lai != null ? Number(d.con_lai) : null;
  const message = e.code === 'OUT_OF_STOCK' && left > 0 ? `Món ${name} chỉ còn ${left} phần. Vui lòng giảm số lượng trong giỏ.` : `Món ${name} đã hết. Vui lòng bỏ khỏi giỏ hoặc chọn món khác.`;
  publish('menu-dishes');
  publish('menu-status');
  return new ApiError(e.status, e.code, message, { ...d, dishId: id, remaining: left, serverMessage: e.message });
}
const postOrder = (opts) => request('POST', '/orders', opts).catch((e) => Promise.reject(stockError(e)));

const num = (v, what) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new ApiError(400, 'INVALID_ID', `${what} không hợp lệ ở chế độ backend thật.`);
  return n;
};

const toLines = (items = []) => {
  if (!items.length) throw new ApiError(400, 'EMPTY_CART', 'Giỏ hàng đang trống. Vui lòng chọn món trước khi đặt.');
  return items.map((l) => {
    const qty = Number(l.qty);
    // Backend giới hạn 20 phần mỗi dòng (FE mô phỏng 99).
    if (!Number.isInteger(qty) || qty < 1 || qty > 20) throw new ApiError(400, 'QTY_INVALID', `${l.name ?? 'Món'}: số lượng từ 1 đến 20 khi dùng backend.`);
    return { ma_mon_an: num(l.dishId, 'Mã món'), so_luong: qty, ghi_chu: (l.note ?? '').trim() || null };
  });
};

const changed = () => publish('orders');

/**
 * Đơn tại bàn. source 'QR' = khách: dùng table token của bàn (lấy khi quét QR); còn lại = nhân viên (access token).
 * Backend gộp vào đơn đang mở của bàn (get-or-create). Header Idempotency-Key chống tạo trùng.
 */
export async function placeTableOrder({ tableId, items = [], note = '', source = 'QR' } = {}, { idempotencyKey } = {}) {
  if (!tableId) throw new ApiError(400, 'TABLE_REQUIRED', 'Đơn tại bàn cần chọn bàn.');
  const body = { loai_don: 'TAI_BAN', items: toLines(items), ...(note.trim() ? { ghi_chu: note.trim() } : {}) };
  const headers = idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {};
  let data;
  if (source === 'QR') {
    const s = getTableSession(String(tableId));
    if (!s?.tableToken) throw new ApiError(401, 'TABLE_TOKEN_MISSING', 'Phiên gọi món tại bàn đã hết. Vui lòng quét lại mã QR trên bàn.');
    // ĐX-5 (backend v4): khách ĐÃ đăng nhập gửi kèm access token để đơn vào /orders/mine; chưa đăng nhập thì không gửi.
    const customerToken = customerAccessToken();
    data = await postOrder({
      auth: 'table',
      tableToken: s.tableToken,
      body,
      headers: customerToken ? { ...headers, 'X-Customer-Token': customerToken } : headers,
    });
    // Khách đã gọi món: bàn đang dùng, không cần "Nhận bàn" / giữ chỗ nữa.
    setTableSession(String(tableId), { ...s, claimed: true });
  } else {
    data = await postOrder({ body: { ...body, ma_ban: num(tableId, 'Mã bàn') }, headers });
  }
  const order = toOrder(data);
  changed();
  return { order, batch: 1, duplicate: false, appended: false };
}

export async function placeStaffTakeaway({ customer = {}, note = '', items = [] } = {}, { idempotencyKey } = {}) {
  const body = {
    loai_don: 'MANG_DI',
    ten_nguoi_nhan: customer.name ?? '',
    so_dien_thoai_nhan: customer.phone ?? '',
    ...(note.trim() ? { ghi_chu: note.trim() } : {}),
    items: toLines(items),
  };
  const data = await postOrder({ body, headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {} });
  changed();
  return { order: toOrder(data), duplicate: false };
}

export async function listOrders() {
  return (await request('GET', '/orders')).map(toOrder);
}

export async function getOrder(id) {
  return toOrder(await request('GET', `/orders/${num(id, 'Mã đơn')}`));
}

/**
 * Khách xem đơn của bàn: GET /public/table-session/order (table token).
 * Backend v3 trả { order, items } (table.service.js getTableSessionOrder); chưa có đơn: { order: null, items: [] }.
 * `order` (orderRepo.getOrderById) đã kèm items[] đúng tên trường (don_gia...); mảng `items` bên ngoài là ctdh.* (don_gia_tai_thoi_diem_dat).
 */
export async function getTableOrderForGuest(tableId) {
  const s = getTableSession(String(tableId));
  if (!s?.tableToken) return null;
  try {
    const data = await request('GET', '/public/table-session/order', { auth: 'table', tableToken: s.tableToken });
    return data?.order ? toOrder(data.order) : null;
  } catch (e) {
    if (e.status === 404) return null;
    throw e;
  }
}

/** Gửi bếp: đơn MOI_TAO -> tạo phiếu bếp (fn_gui_xuong_bep). */
export async function confirmOrder(id) {
  const r = await request('POST', `/orders/${num(id, 'Mã đơn')}/confirm`, { body: {} });
  changed();
  return { ticketNo: r?.so_phieu ?? null, orderId: String(r?.ma_don_hang ?? id) };
}

export async function serveItem(itemId) {
  await request('PATCH', `/orders/items/${num(itemId, 'Mã món')}/serve`, { body: {} });
  changed();
  return { ok: true };
}

export async function cancelOrder(id, reason) {
  await request('POST', `/orders/${num(id, 'Mã đơn')}/cancel`, { body: { ly_do: reason } });
  changed();
  publish('tables');
  return { ok: true };
}

export async function cancelItem(itemId, reason) {
  await request('POST', `/orders/items/${num(itemId, 'Mã món')}/cancel`, { body: { ly_do: reason } });
  changed();
  return { ok: true };
}

export async function applyCoupon(id, code) {
  const r = await request('POST', `/orders/${num(id, 'Mã đơn')}/coupons`, { body: { code: String(code ?? '').trim().toUpperCase() } });
  publish('payment-drafts');
  changed();
  return { discount: Number(r?.so_tien_giam ?? 0) };
}

export async function removeCoupon(id) {
  await request('DELETE', `/orders/${num(id, 'Mã đơn')}/coupons`);
  publish('payment-drafts');
  changed();
  return { ok: true };
}

/* ===== Khách hàng đã đăng nhập (vai trò KHACH, backend v3) ===== */
/** Backend chưa có cột giờ lấy món: ghi vào ghi_chu để bếp/phục vụ thấy (đề xuất BE thêm cột, xem báo cáo). */
export const pickupNote = (pickupAt) => (pickupAt ? `Giờ lấy: ${formatDateTime(pickupAt)}` : ''); // dd/MM/yyyy HH:mm giờ VN

/**
 * Khách đặt mang đi: POST /orders { loai_don: 'MANG_DI', ten_nguoi_nhan, so_dien_thoai_nhan, ghi_chu, items } bằng access token của khách.
 * Backend v3 gắn đơn vào tài khoản (ma_tai_khoan) nên đơn có trong GET /orders/mine.
 */
export async function placeCustomerTakeaway({ customer = {}, pickupAt, note = '', items = [] } = {}, { idempotencyKey } = {}) {
  // Kiểm tra trước khi gửi (cùng dạng lỗi details.fields như mô phỏng). Backend bắt buộc số điện thoại cho đơn mang đi.
  const fields = {};
  if (!String(customer.name ?? '').trim()) fields.name = 'Vui lòng nhập tên người nhận.';
  if (!isVietnamPhone(customer.phone ?? '')) fields.phone = 'Nhập số điện thoại gồm 10 chữ số, bắt đầu bằng 0.';
  if (!pickupAt) fields.pickupAt = 'Vui lòng chọn giờ đến lấy.';
  else if (!isValidPickup(pickupAt)) fields.pickupAt = pickupProblem(pickupAt) ?? 'Giờ lấy không hợp lệ.';
  if (Object.keys(fields).length) throw new ApiError(400, 'VALIDATION_ERROR', 'Dữ liệu chưa hợp lệ.', { fields });
  const ghiChu = [note.trim(), pickupNote(pickupAt)].filter(Boolean).join(' · ');
  const body = {
    loai_don: 'MANG_DI',
    ten_nguoi_nhan: (customer.name ?? '').trim(),
    so_dien_thoai_nhan: (customer.phone ?? '').replace(/\s/g, ''),
    gio_lay_mon: new Date(pickupAt).toISOString(), // backend v6.6: lưu giờ lấy thành cột riêng (kiểm tối thiểu N phút, tính "Quá hạn")
    ...(ghiChu ? { ghi_chu: ghiChu } : {}),
    items: toLines(items),
  };
  const data = await postOrder({ body, headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {} });
  changed();
  return { order: toOrder(data), duplicate: false };
}

/** Phục vụ đặt món mang đi hộ khách (khách gọi điện / đến quầy): tạo đơn MANG_DI rồi gửi bếp. */
export async function placeStaffTakeawayForCustomer(args, opts = {}) {
  const { order } = await placeCustomerTakeaway(args, opts);
  try {
    await confirmOrder(order.id);
  } catch (e) {
    throw new ApiError(e.status ?? 500, 'KITCHEN_SEND_FAILED', `Đã tạo đơn ${order.code} nhưng chưa gửi được xuống bếp: ${e.message} Mở đơn và bấm "Gửi bếp" để thử lại.`, { orderId: order.id });
  }
  changed();
  return { order, sentToKitchen: true, duplicate: false };
}

/** Lịch sử đơn của khách: GET /orders/mine (vai trò KHACH). Dòng của v_don_hang_tong_quan: không kèm danh sách món. */
export async function listMyOrders({ status = 'all', q = '' } = {}) {
  const k = q.trim().toLowerCase();
  return (await request('GET', '/orders/mine'))
    .map(toOrder)
    .filter((o) => status === 'all' || o.status === status)
    .filter((o) => !k || o.code.toLowerCase().includes(k) || o.items.some((i) => i.name.toLowerCase().includes(k)));
}

/** Chi tiết đơn của khách: GET /orders/:id (backend trả 404 nếu không phải đơn của khách). */
export async function getMyOrder(id) {
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) throw new ApiError(404, 'ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng.');
  return toOrder(await request('GET', `/orders/${n}`));
}
