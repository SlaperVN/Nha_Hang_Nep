// API đơn hàng (mô phỏng, chạy trong trình duyệt). Dự kiến backend:
//   POST /orders                    header Idempotency-Key   body { type:'TAKEAWAY', customer, pickupAt, note, items }
//   POST /tables/:id/order-batches  header Idempotency-Key   body { items, note }   (tạo đơn hoặc gọi thêm vào đơn đang mở)
//   GET  /tables/:id/open-order     (khách quét QR xem đơn của bàn — BR-17)
//   GET  /me/orders?status=&q=      GET /me/orders/:id (404 nếu không phải đơn của mình)
// Thay đổi dữ liệu được phát qua kênh mô phỏng realtime.js (khóa 'orders').
import { ApiError, mockRequest, mockStore } from './client.js';
import { findDishNow, consumeStockNow } from './menu.js';
import { findTableNow, setTableStatus } from './tables.js';
import { TABLE_STATUS } from '../utils/status.js';
import { validateQty, validateNote } from './cart.js';
import { now, isValidPickup } from './clock.js';
import { seedOrders, seedOpenOrders } from '../mock/orders.js';
import { isVietnamPhone } from '../utils/validation.js';
import { isRealApi } from './apiMode.js';
import * as realOrders from './real/orders.js';

export const ORDERS_KEY = 'orders';
const IDEM_KEY = 'order-idempotency';
export const CLOSED = ['PAID', 'CANCELLED'];
const TABLE_LABEL = Object.fromEntries(Object.entries(TABLE_STATUS).map(([k, v]) => [k, v.label.toLowerCase()]));

// Kho đơn bắt đầu với các đơn tại nhà hàng đang mở (đơn mẫu) — bếp/phục vụ/khách cùng đọc một nguồn.
export const readPlaced = () => mockStore.get(ORDERS_KEY, seedOpenOrders);
export const writePlaced = (list) => mockStore.set(ORDERS_KEY, list);
const allOrders = () => [...readPlaced(), ...seedOrders];

/** Tổng tiền món = tổng (đơn giá × số lượng) của các món chưa hủy (BR-13). */
export function itemsTotal(order) {
  return order.items.filter((i) => i.status !== 'CANCELLED').reduce((s, i) => s + i.price * i.qty, 0);
}

/**
 * Trạng thái order tính từ trạng thái các món (đặc tả 3.4.2); Đã thanh toán / Đã hủy giữ nguyên.
 * Mới -> Đang chế biến (có món Đang nấu hoặc đã có món xong) -> Sẵn sàng (mọi món Sẵn sàng/Đã phục vụ) -> Hoàn tất (mọi món Đã phục vụ).
 */
/** Tổng tiền hiển thị của đơn: đơn từ backend dùng tong_tien backend tính (FE không tính lại); mô phỏng = tổng tiền món. */
export const orderTotal = (order) => (order?.source === 'backend' ? order.total : itemsTotal(order));
/**
 * Tổng tiền món, CHƯA gồm phí dịch vụ và VAT (F3).
 * Backend: tien_tam_tinh (subtotal); thiếu thì cộng từ items. Mô phỏng: cộng món chưa hủy.
 */
export const orderItemsTotal = (order) =>
  order?.source === 'backend' ? (order.subtotal != null ? Number(order.subtotal) : itemsTotal(order)) : itemsTotal(order);
/** Các dòng tiền của đơn backend (tien_phi_dich_vu, tien_vat, tong_tien); null nếu không phải đơn backend. */
export const orderMoneyLines = (order) =>
  order?.source === 'backend'
    ? { items: orderItemsTotal(order), serviceFee: order.serviceFee != null ? Number(order.serviceFee) : null, vat: order.vat != null ? Number(order.vat) : null, total: order.total }
    : null;

export function deriveOrderStatus(order) {
  if (CLOSED.includes(order.status)) return order.status;
  const active = order.items.filter((i) => i.status !== 'CANCELLED');
  if (active.length === 0) return 'CANCELLED';
  if (active.every((i) => i.status === 'SERVED')) return 'COMPLETED';
  if (active.every((i) => i.status === 'READY' || i.status === 'SERVED')) return 'READY';
  if (active.some((i) => i.status !== 'NEW')) return 'PREPARING';
  return 'NEW';
}

/** Tạo khóa chống trùng cho một lần xác nhận đặt món (giữ nguyên khi người dùng bấm lại). */
export function newIdempotencyKey() {
  return `idem-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function nextCode(prefix, at) {
  const d = new Date(new Date(at).getTime() + 7 * 3600 * 1000);
  const ymd = `${String(d.getUTCFullYear()).slice(2)}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
  const sameDay = allOrders().filter((o) => o.code.startsWith(`NEP-${prefix}-${ymd}-`));
  const max = sameDay.reduce((m, o) => Math.max(m, Number(o.code.slice(-3))), 0);
  return `NEP-${prefix}-${ymd}-${String(max + 1).padStart(3, '0')}`;
}

/** Kiểm tra và chuẩn hóa danh sách món gửi lên; giá chốt theo thực đơn tại thời điểm xác nhận (BR-02). */
export function buildItems(items, { orderId, batch, startIndex = 0 }) {
  if (!items.length) throw new ApiError(400, 'EMPTY_CART', 'Giỏ hàng đang trống. Vui lòng chọn món trước khi đặt.');
  const soldOut = [];
  // Tồn kho theo số phần: cộng dồn các dòng cùng món rồi so với stock (null = không giới hạn).
  const wanted = new Map();
  for (const l of items) wanted.set(l.dishId, (wanted.get(l.dishId) ?? 0) + Number(l.qty || 0));
  const short = [];
  for (const [dishId, qty] of wanted) {
    const d = findDishNow(dishId);
    if (d && d.status === 'AVAILABLE' && d.stock != null && qty > Number(d.stock)) short.push({ dishId, name: d.name, remaining: Number(d.stock) });
  }
  if (short.length) {
    throw new ApiError(409, 'OUT_OF_STOCK', short.map((x) => (x.remaining > 0 ? `Món ${x.name} chỉ còn ${x.remaining} phần.` : `Món ${x.name} đã hết.`)).join(' '), {
      dishId: short[0].dishId,
      remaining: short[0].remaining,
      dishes: short,
    });
  }
  const built = items.map((line, idx) => {
    const qtyErr = validateQty(line.qty);
    if (qtyErr) throw new ApiError(400, 'QTY_INVALID', `${line.name ?? 'Món'}: ${qtyErr}`);
    const lineNoteErr = validateNote(line.note ?? '');
    if (lineNoteErr) throw new ApiError(400, 'NOTE_TOO_LONG', `${line.name ?? 'Món'}: ${lineNoteErr}`);
    const dish = findDishNow(line.dishId);
    if (!dish || dish.status !== 'AVAILABLE') {
      soldOut.push({ dishId: line.dishId, name: dish?.name ?? line.name });
      return null;
    }
    return {
      id: `${orderId}-${startIndex + idx + 1}`,
      dishId: dish.id,
      name: dish.name,
      price: dish.price,
      qty: Number(line.qty),
      note: (line.note ?? '').trim(),
      status: 'NEW',
      batch,
    };
  });
  if (soldOut.length) {
    throw new ApiError(409, 'DISH_SOLD_OUT', `${soldOut.map((d) => d.name).join(', ')} vừa hết món. Vui lòng bỏ khỏi giỏ hoặc chọn món khác.`, {
      dishes: soldOut,
    });
  }
  consumeStockNow(built);
  return built;
}

export function idempotentResult(idempotencyKey) {
  if (!idempotencyKey) throw new ApiError(400, 'IDEMPOTENCY_KEY_REQUIRED', 'Thiếu khóa chống trùng.');
  const idem = mockStore.get(IDEM_KEY, {});
  const hit = idem[idempotencyKey];
  if (!hit) return null;
  const order = allOrders().find((o) => o.id === hit.orderId);
  return order ? { order, batch: hit.batch, duplicate: true } : null;
}

export function rememberKey(idempotencyKey, orderId, batch) {
  mockStore.set(IDEM_KEY, { ...mockStore.get(IDEM_KEY, {}), [idempotencyKey]: { orderId, batch } });
}

/**
 * Đặt món mang đi.
 * Lỗi: 400 EMPTY_CART | 400 VALIDATION_ERROR (details.fields) | 400 QTY_INVALID | 409 DISH_SOLD_OUT (details.dishes)
 * Cùng idempotencyKey gửi nhiều lần chỉ tạo một đơn (BR-03).
 */
export function placeTakeawayOrder({ customer = {}, pickupAt, note = '', items = [] } = {}, { idempotencyKey, userId } = {}) {
  if (isRealApi()) return realOrders.placeCustomerTakeaway({ customer, pickupAt, note, items }, { idempotencyKey }); /* v3 */
  return mockRequest(() => {
    const dup = idempotentResult(idempotencyKey);
    if (dup) return dup;
    if (!items.length) throw new ApiError(400, 'EMPTY_CART', 'Giỏ hàng đang trống. Vui lòng chọn món trước khi đặt.');

    const fields = {};
    if (!customer.name?.trim()) fields.name = 'Vui lòng nhập tên người nhận.';
    if (!customer.phone?.trim()) fields.phone = 'Vui lòng nhập số điện thoại để Nếp liên hệ khi món sẵn sàng.';
    else if (!isVietnamPhone(customer.phone)) fields.phone = 'Nhập số điện thoại gồm 10 chữ số, bắt đầu bằng 0.';
    if (!pickupAt) fields.pickupAt = 'Vui lòng chọn giờ lấy món.';
    else if (!isValidPickup(pickupAt)) fields.pickupAt = 'Giờ lấy không hợp lệ: phải sau hiện tại ít nhất 15 phút và trong giờ bếp nhận đơn.';
    const noteErr = validateNote(note);
    if (noteErr) fields.note = noteErr;
    if (Object.keys(fields).length) throw new ApiError(400, 'VALIDATION_ERROR', 'Thông tin nhận món chưa hợp lệ.', { fields });

    const id = `o-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const createdAt = now().toISOString();
    const order = {
      id,
      code: nextCode('M', createdAt),
      ownerId: userId,
      type: 'TAKEAWAY',
      table: null,
      customer: { name: customer.name.trim(), phone: customer.phone.replace(/\s/g, '') },
      pickupAt,
      createdAt,
      status: 'NEW',
      paymentStatus: 'UNPAID',
      note: note.trim(),
      batches: [{ no: 1, at: createdAt, source: 'ONLINE' }],
      items: buildItems(items, { orderId: id, batch: 1 }),
    };
    writePlaced([order, ...readPlaced()]);
    rememberKey(idempotencyKey, order.id, 1);
    return { order, batch: 1, duplicate: false };
  }, { delay: 400 });
}

/**
 * Gọi món tại bàn (qua QR hoặc nhân viên).
 * - Thiếu bàn: 400 TABLE_REQUIRED (TC-ORD-05). Bàn chưa mở (không Đang phục vụ): 409 TABLE_NOT_OPEN (TC-MENU-07, BR-04).
 * - Bàn đã có đơn mở: thêm món vào đơn đó thành đợt gọi món mới; mỗi bàn chỉ một đơn mở (BR-19, TC-ORD-15).
 * - Cùng idempotencyKey chỉ tạo một đợt (BR-03).
 */
export function placeTableOrder({ tableId, items = [], note = '', source = 'QR' } = {}, { idempotencyKey, userId = null } = {}) {
  if (isRealApi()) return realOrders.placeTableOrder({ tableId, items, note, source }, { idempotencyKey }); /* 2B */
  return mockRequest(() => {
    const dup = idempotentResult(idempotencyKey);
    if (dup) return dup;
    if (!tableId) throw new ApiError(400, 'TABLE_REQUIRED', 'Đơn tại bàn cần chọn bàn.');
    const table = findTableNow(tableId);
    if (!table) throw new ApiError(404, 'TABLE_NOT_FOUND', 'Không tìm thấy bàn.');
    // Nhân viên tạo đơn cho bàn Trống/Đã đặt trước = nhận bàn: bàn chuyển Đang phục vụ (mục 3.4.3, TC-TBL-02).
    const staffOpens = source !== 'QR' && ['EMPTY', 'RESERVED'].includes(table.status);
    if (table.status !== 'SERVING' && !staffOpens) {
      if (source === 'QR') {
        throw new ApiError(409, 'TABLE_NOT_OPEN', `${table.name} chưa được mở. Vui lòng gọi nhân viên để mở bàn trước khi gọi món.`);
      }
      throw new ApiError(409, 'TABLE_NOT_AVAILABLE', `${table.name} đang ${TABLE_LABEL[table.status]}, chưa nhận đơn mới.`);
    }
    const noteErr = validateNote(note);
    if (noteErr) throw new ApiError(400, 'NOTE_TOO_LONG', noteErr);

    const at = now().toISOString();
    const placed = readPlaced();
    const open = placed.find((o) => o.type === 'DINE_IN' && o.table === tableId && !CLOSED.includes(o.status));
    if (open) {
      const batch = Math.max(...open.batches.map((b) => b.no)) + 1;
      const added = buildItems(items, { orderId: open.id, batch, startIndex: open.items.length });
      const updated = {
        ...open,
        batches: [...open.batches, { no: batch, at, source, note: note.trim() }],
        items: [...open.items, ...added],
      };
      updated.status = deriveOrderStatus(updated);
      writePlaced(placed.map((o) => (o.id === open.id ? updated : o)));
      rememberKey(idempotencyKey, updated.id, batch);
      if (table.status !== 'SERVING') setTableStatus(tableId, 'SERVING');
      return { order: updated, batch, duplicate: false, appended: true };
    }

    const id = `o-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const order = {
      id,
      code: nextCode('T', at),
      ownerId: userId,
      type: 'DINE_IN',
      table: tableId,
      customer: null,
      pickupAt: null,
      createdAt: at,
      status: 'NEW',
      paymentStatus: 'UNPAID',
      note: '',
      batches: [{ no: 1, at, source, note: note.trim() }],
      items: buildItems(items, { orderId: id, batch: 1 }),
    };
    writePlaced([order, ...placed]);
    rememberKey(idempotencyKey, order.id, 1);
    if (table.status !== 'SERVING') setTableStatus(tableId, 'SERVING');
    return { order, batch: 1, duplicate: false, appended: false };
  }, { delay: 400 });
}

/** Đơn đang mở của bàn (khách quét QR chỉ xem đơn của bàn đó — BR-17). Không có thì trả null. */
export function getTableOrder(tableId) {
  if (isRealApi()) return realOrders.getTableOrderForGuest(tableId); /* 2B */
  return mockRequest(() => readPlaced().find((o) => o.type === 'DINE_IN' && o.table === tableId && !CLOSED.includes(o.status)) ?? null, { delay: 150 });
}

/** Danh sách đơn của chính người dùng (mới nhất trước). */
export function getMyOrders(userId, { status = 'all', q = '' } = {}, opts = {}) {
  if (isRealApi()) return realOrders.listMyOrders({ status, q }); /* v3: GET /orders/mine */
  return mockRequest(() => {
    const keyword = q.trim().toLowerCase();
    return allOrders()
      .filter((o) => o.ownerId === userId)
      .filter((o) => status === 'all' || o.status === status)
      .filter((o) => !keyword || o.code.toLowerCase().includes(keyword) || o.items.some((i) => i.name.toLowerCase().includes(keyword)))
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }, opts);
}

/** Chi tiết đơn: chỉ chủ đơn xem được; đơn của người khác trả 404 để không lộ đơn có tồn tại (TC-MGMT-04). */
export function getOrder(id, userId) {
  if (isRealApi()) return realOrders.getMyOrder(id); /* v3: GET /orders/:id */
  return mockRequest(() => {
    const order = allOrders().find((o) => o.id === id);
    if (!order || order.ownerId !== userId) throw new ApiError(404, 'ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng.');
    return order;
  });
}

/** Đổi trạng thái một món của đơn đã đặt (dùng cho bếp/phục vụ ở đợt 2B và trong test). */
export function setItemStatusNow(orderId, itemId, status) {
  const placed = readPlaced();
  const next = placed.map((o) => {
    if (o.id !== orderId) return o;
    const updated = { ...o, items: o.items.map((i) => (i.id === itemId ? { ...i, status } : i)) };
    updated.status = deriveOrderStatus(updated);
    return updated;
  });
  writePlaced(next);
  return next.find((o) => o.id === orderId);
}

/**
 * Phiếu bếp từ các đơn đã đặt: mỗi đợt gọi món là một phiếu riêng (bếp phân biệt đợt gọi thêm — TC-ORD-15),
 * mỗi đơn là phiếu riêng, không gộp món giữa các đơn (TC-ORD-16). Phiếu đã phục vụ hết thì không hiện.
 */
export function kitchenTicketsFromOrders() {
  const tickets = [];
  for (const o of readPlaced()) {
    // Đơn vừa bị Quản lý hủy toàn bộ: giữ phiếu 30 phút để bếp thấy cảnh báo và dừng chế biến (TC-MGMT-12).
    const cancelledWhole = o.status === 'CANCELLED' && o.cancelledWhole && now().getTime() - Date.parse(o.cancelledAt) < 30 * 60000;
    if (CLOSED.includes(o.status) && !cancelledWhole) continue;
    const multi = o.batches.length > 1;
    for (const b of o.batches) {
      const items = o.items.filter((i) => (i.batch ?? 1) === b.no);
      const active = items.filter((i) => i.status !== 'CANCELLED');
      if (cancelledWhole) {
        if (!items.some((i) => i.cancelledWithOrder)) continue;
      } else if (!active.length || active.every((i) => i.status === 'SERVED')) continue;
      const status = cancelledWhole ? 'PREPARING' : active.every((i) => i.status === 'READY' || i.status === 'SERVED')
        ? 'READY'
        : active.some((i) => i.status !== 'NEW')
          ? 'PREPARING'
          : 'NEW';
      const note = [b.note, o.note, ...items.filter((i) => i.note).map((i) => `${i.name}: ${i.note}`)].filter(Boolean).join(' · ') || undefined;
      const cancelled = items.filter((i) => i.status === 'CANCELLED');
      const roleLabel = { MANAGER: 'Quản lý', SERVER: 'Phục vụ' };
      const readyTimes = active.map((i) => i.readyAt).filter(Boolean).sort();
      tickets.push({
        id: `k-${o.id}-${b.no}`,
        orderId: o.id,
        batch: b.no,
        code: multi ? `${o.code} · Đợt ${b.no}` : o.code,
        orderType: o.type,
        table: o.table,
        customer: o.customer?.name,
        pickupAt: o.pickupAt,
        enteredAt: b.at,
        startedAt: b.startedAt,
        cook: b.cook,
        readyAt: status === 'READY' ? readyTimes[readyTimes.length - 1] : undefined,
        status,
        items: items.map((i) => ({ id: i.id, qty: i.qty, name: i.name, status: i.status, note: i.note })),
        note,
        // Ghi chú dị ứng được tô nổi bật trên phiếu.
        allergy: Boolean(note && /dị ứng|không dùng|không ăn được/i.test(note)),
        // Cảnh báo món bị hủy khi phiếu đang làm (TC-KIT-12).
        cancelledWhole,
        alert: cancelledWhole
          ? `Quản lý ${o.cancelledBy?.name ?? ''} đã hủy toàn bộ đơn · Lý do: ${o.cancelReason} — dừng chế biến`
          : cancelled.length
          ? cancelled.map((i) => `${roleLabel[i.cancelledBy?.role] ?? 'Nhân viên'} đã hủy ${i.qty} ${i.name}${i.cancelReason ? ` · Lý do: ${i.cancelReason}` : ''}`).join(' · ')
          : undefined,
      });
    }
  }
  return tickets;
}
