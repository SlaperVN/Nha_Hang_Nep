// Giỏ order (mô phỏng, lưu ở trình duyệt). Giỏ chỉ là bản nháp phía khách; khi xác nhận mới gọi API đơn hàng (orders.js).
// Mọi giới hạn ở đây backend cũng phải kiểm tra lại.
// Có nhiều giỏ tách biệt theo khóa: 'cart' (khách đăng nhập, mang đi) và 'qr-cart-<mã QR>' (khách tại bàn).
import { ApiError, mockRequest, mockStore } from './client.js';
import { findDishNow } from './menu.js';

export const MIN_QTY = 1;
export const MAX_QTY = 99;
export const NOTE_MAX = 200;
export const DEFAULT_CART = 'cart';

/** Số lượng hợp lệ: số nguyên từ 1 đến 99. */
export function validateQty(qty) {
  const n = Number(qty);
  if (!Number.isInteger(n) || n < MIN_QTY || n > MAX_QTY) {
    return `Số lượng phải là số nguyên từ ${MIN_QTY} đến ${MAX_QTY}.`;
  }
  return '';
}

export function validateNote(note = '') {
  return note.length > NOTE_MAX ? `Ghi chú tối đa ${NOTE_MAX} ký tự (hiện có ${note.length}).` : '';
}

export function qrCartKey(code) {
  return `qr-cart-${String(code).toUpperCase()}`;
}

/** Tạo bộ hàm thao tác cho một giỏ theo khóa lưu trữ. */
export function cartStore(key = DEFAULT_CART) {
  const read = () => mockStore.get(key, []);
  const write = (lines) => mockStore.set(key, lines);

  return {
    key,
    getCart() {
      return mockRequest(() => read(), { delay: 0 });
    },
    addToCart(dish, qty = 1, note = '') {
      return mockRequest(() => {
        const current = findDishNow(dish.id) ?? dish;
        if (current.status === 'SOLD_OUT') throw new ApiError(409, 'DISH_SOLD_OUT', `${current.name} đã hết món.`);
        if (current.status === 'HIDDEN') throw new ApiError(404, 'DISH_NOT_FOUND', 'Món này không còn phục vụ.');
        const qtyError = validateQty(qty);
        if (qtyError) throw new ApiError(400, 'QTY_INVALID', qtyError);
        const noteError = validateNote(note);
        if (noteError) throw new ApiError(400, 'NOTE_TOO_LONG', noteError);
        const cart = read();
        const line = cart.find((l) => l.dishId === current.id);
        const nextQty = (line?.qty ?? 0) + Number(qty);
        if (nextQty > MAX_QTY) throw new ApiError(400, 'QTY_LIMIT', `Mỗi món tối đa ${MAX_QTY} phần.`);
        // Khi backend có số phần còn lại (so_luong_ton — hiện chưa có): không cho vượt quá. Món mô phỏng không có stock.
        if (current.stock != null && nextQty > current.stock) throw new ApiError(409, 'NOT_ENOUGH_STOCK', `${current.name} chỉ còn ${current.stock} phần.`);
        const next = line
          ? cart.map((l) => (l.dishId === current.id ? { ...l, qty: nextQty, note: note || l.note } : l))
          : [...cart, { dishId: current.id, name: current.name, price: current.price, image: current.image, qty: Number(qty), note }];
        write(next);
        return next;
      }, { delay: 150 });
    },
    setQty(dishId, qty) {
      return mockRequest(() => {
        const qtyError = validateQty(qty);
        if (qtyError) throw new ApiError(400, 'QTY_INVALID', qtyError);
        const next = read().map((l) => (l.dishId === dishId ? { ...l, qty: Number(qty) } : l));
        write(next);
        return next;
      }, { delay: 0 });
    },
    setNote(dishId, note) {
      return mockRequest(() => {
        const noteError = validateNote(note);
        if (noteError) throw new ApiError(400, 'NOTE_TOO_LONG', noteError);
        const next = read().map((l) => (l.dishId === dishId ? { ...l, note: note.trim() } : l));
        write(next);
        return next;
      }, { delay: 0 });
    },
    removeFromCart(dishId) {
      return mockRequest(() => {
        const next = read().filter((l) => l.dishId !== dishId);
        write(next);
        return next;
      }, { delay: 0 });
    },
    clearCart() {
      return mockRequest(() => {
        write([]);
        return [];
      }, { delay: 0 });
    },
  };
}

// Giỏ mặc định (khách đăng nhập) — giữ tên hàm cũ.
const defaultCart = cartStore(DEFAULT_CART);
export const getCart = (...a) => defaultCart.getCart(...a);
export const addToCart = (...a) => defaultCart.addToCart(...a);
export const setQty = (...a) => defaultCart.setQty(...a);
export const setNote = (...a) => defaultCart.setNote(...a);
export const removeFromCart = (...a) => defaultCart.removeFromCart(...a);
export const clearCart = (...a) => defaultCart.clearCart(...a);

/** Tạm tính = tổng (đơn giá × số lượng). */
export function cartSubtotal(lines) {
  return lines.reduce((s, l) => s + l.price * l.qty, 0);
}

export function cartCount(lines) {
  return lines.reduce((s, l) => s + l.qty, 0);
}
