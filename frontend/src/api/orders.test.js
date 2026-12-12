import { beforeEach, describe, expect, it } from 'vitest';
import { getDishes, getDish, setDishStatus } from './menu.js';
import { addToCart, getCart, setQty, setNote, removeFromCart, cartSubtotal, validateQty } from './cart.js';
import { placeTakeawayOrder, getMyOrders, getOrder, itemsTotal, newIdempotencyKey } from './orders.js';
import { getKitchenBoard } from './dashboard.js';
import { isValidPickup, pickupSlots } from './clock.js';
import { ApiError } from './client.js';

const ME = 'u-khach01';
const PICKUP = '2026-10-28T20:00:00+07:00'; // mốc mẫu "bây giờ" là 28/10/2026 19:30
const A = { id: 'm-goi-cuon', name: 'Gỏi cuốn tôm vườn', price: 128000 };
const B = { id: 'm-com-nieu', name: 'Cơm niêu sườn nướng', price: 198000 };
const customer = { name: 'Lan', phone: '0912345678' };

async function errorOf(promise) {
  try {
    await promise;
  } catch (e) {
    return e;
  }
  throw new Error('Mong đợi có lỗi');
}

const cartItems = async () => (await getCart()).map((l) => ({ dishId: l.dishId, name: l.name, qty: l.qty, note: l.note }));

beforeEach(() => localStorage.clear());

describe('Chức năng MENU-01/02 · Thực đơn', () => {
  it('[MENU-03] món ẩn (ngừng bán) không xuất hiện; món hết vẫn hiện với trạng thái Hết món', async () => {
    const list = await getDishes();
    expect(list.map((d) => d.id)).not.toContain('m-canh-chua');
    expect(list.find((d) => d.id === 'm-goi-ngo-sen').status).toBe('SOLD_OUT');
    expect((await errorOf(getDish('m-canh-chua'))).status).toBe(404);
  });

  it('[MENU-04] tìm "Phở": mọi kết quả chứa từ khóa, có ít nhất một kết quả', async () => {
    const list = await getDishes({ q: 'Phở' });
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((d) => d.name.toLowerCase().includes('phở'))).toBe(true);
  });

  it('[MENU-04] từ khóa không có món nào trả về danh sách rỗng', async () => {
    expect(await getDishes({ q: 'pizza' })).toEqual([]);
  });

  it('[MENU-05] chi tiết món trả đủ tên, ảnh, mô tả, giá, trạng thái đúng dữ liệu', async () => {
    const d = await getDish('m-ca-chem');
    expect(d).toMatchObject({ name: 'Cá chẽm nướng lá chuối', price: 268000, status: 'AVAILABLE', image: '/images/ca-chem.jpg' });
    expect(d.description.length).toBeGreaterThan(10);
  });

  it('[MENU-06] lọc danh mục chỉ trả món thuộc danh mục', async () => {
    const list = await getDishes({ categoryId: 'khai-vi' });
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((d) => d.categoryId === 'khai-vi')).toBe(true);
  });

  it('lọc khoảng giá và sắp xếp theo giá', async () => {
    const cheap = await getDishes({ price: 'lt150' });
    expect(cheap.every((d) => d.price < 150000)).toBe(true);
    const asc = await getDishes({ sort: 'price-asc' });
    expect(asc.map((d) => d.price)).toEqual([...asc.map((d) => d.price)].sort((a, b) => a - b));
  });
});

describe('Chức năng ORDER-01 · Giỏ order', () => {
  it('[ORD-02] thêm A x1, B x1 -> tạm tính; tăng A lên 2; xóa B -> chỉ còn A x2', async () => {
    await addToCart(A);
    await addToCart(B);
    expect(cartSubtotal(await getCart())).toBe(128000 + 198000);
    await setQty(A.id, 2);
    expect(cartSubtotal(await getCart())).toBe(2 * 128000 + 198000);
    await removeFromCart(B.id);
    const lines = await getCart();
    expect(lines).toEqual([expect.objectContaining({ dishId: A.id, qty: 2 })]);
    expect(cartSubtotal(lines)).toBe(256000);
  });

  it.each([0, -1, 1000, 100, 1.5, 'abc'])('[ORD-07] số lượng %s bị từ chối (400)', async (q) => {
    await addToCart(A);
    const e = await errorOf(setQty(A.id, q));
    expect(e.status).toBe(400);
    expect(e.code).toBe('QTY_INVALID');
    expect((await getCart())[0].qty).toBe(1);
  });

  it('[ORD-08] biên hợp lệ 1 và 99 được chấp nhận; 100 bị từ chối', async () => {
    await addToCart(A);
    await setQty(A.id, 99);
    expect((await getCart())[0].qty).toBe(99);
    await setQty(A.id, 1);
    expect((await getCart())[0].qty).toBe(1);
    expect((await errorOf(setQty(A.id, 100))).code).toBe('QTY_INVALID');
    expect(validateQty(99)).toBe('');
    expect(validateQty(100)).not.toBe('');
  });

  it('[ORD-13] ghi chú 200 ký tự được lưu; 201 ký tự bị từ chối có thông báo', async () => {
    await addToCart(A);
    await setNote(A.id, 'a'.repeat(200));
    expect((await getCart())[0].note).toHaveLength(200);
    const e = await errorOf(setNote(A.id, 'a'.repeat(201)));
    expect(e.code).toBe('NOTE_TOO_LONG');
    expect(e.message).toMatch(/tối đa 200 ký tự/);
    expect((await getCart())[0].note).toHaveLength(200);
  });

  it('[MENU-03] không thêm được món hết vào giỏ (409)', async () => {
    const e = await errorOf(addToCart({ id: 'm-goi-ngo-sen', name: 'Gỏi ngó sen' }));
    expect(e.status).toBe(409);
  });
});

describe('Chức năng ORDER-03 · Đặt món mang đi', () => {
  it('[ORD-03] đơn mang đi hợp lệ: loại Mang đi, không gắn bàn, trạng thái Mới, bếp nhận được', async () => {
    await addToCart(A);
    const { order } = await placeTakeawayOrder({ customer, pickupAt: PICKUP, items: await cartItems() }, { idempotencyKey: newIdempotencyKey(), userId: ME });
    expect(order).toMatchObject({ type: 'TAKEAWAY', table: null, status: 'NEW', ownerId: ME, customer: { name: 'Lan', phone: '0912345678' } });
    expect(order.code).toMatch(/^NEP-M-261028-\d{3}$/);
    expect(order.items.every((i) => i.status === 'NEW')).toBe(true);
    const board = await getKitchenBoard();
    const ticket = board.tickets.find((t) => t.code === order.code);
    expect(ticket).toMatchObject({ status: 'NEW', orderType: 'TAKEAWAY', customer: 'Lan' });
  });

  it('[ORD-04] thiếu số điện thoại: 400, báo thiếu SĐT, không tạo đơn', async () => {
    await addToCart(A);
    const e = await errorOf(placeTakeawayOrder({ customer: { name: 'Lan', phone: '' }, pickupAt: PICKUP, items: await cartItems() }, { idempotencyKey: newIdempotencyKey(), userId: ME }));
    expect(e.status).toBe(400);
    expect(e.details.fields.phone).toMatch(/số điện thoại/);
    expect((await getMyOrders(ME)).filter((o) => o.status === 'NEW')).toHaveLength(0);
  });

  it('[ORD-03] giờ lấy không hợp lệ (quá khứ, quá sát giờ, ngoài giờ nhận đơn) bị từ chối', async () => {
    for (const bad of ['2026-10-28T19:00:00+07:00', '2026-10-28T19:40:00+07:00', '2026-10-28T22:00:00+07:00', '2026-10-29T12:00:00+07:00']) {
      expect(isValidPickup(bad)).toBe(false);
    }
    expect(isValidPickup(PICKUP)).toBe(true);
    const slots = pickupSlots();
    expect(slots.length).toBeGreaterThan(0);
    expect(slots.every((s) => isValidPickup(s))).toBe(true);
  });

  it('[ORD-06] món X hết trong lúc xác nhận: 409, không tạo đơn, nêu tên món', async () => {
    await addToCart(A);
    await addToCart(B);
    setDishStatus(B.id, 'SOLD_OUT');
    const e = await errorOf(placeTakeawayOrder({ customer, pickupAt: PICKUP, items: await cartItems() }, { idempotencyKey: newIdempotencyKey(), userId: ME }));
    expect(e.status).toBe(409);
    expect(e.code).toBe('DISH_SOLD_OUT');
    expect(e.details.dishes.map((d) => d.dishId)).toEqual([B.id]);
    expect((await getMyOrders(ME)).filter((o) => o.status === 'NEW')).toHaveLength(0);
  });

  it.each([0, -1, 1000])('[ORD-07] gửi đơn với số lượng %s bị từ chối (400)', async (q) => {
    const e = await errorOf(placeTakeawayOrder({ customer, pickupAt: PICKUP, items: [{ dishId: A.id, name: A.name, qty: q }] }, { idempotencyKey: newIdempotencyKey(), userId: ME }));
    expect(e.status).toBe(400);
    expect(e.code).toBe('QTY_INVALID');
  });

  it('[ORD-08] gửi đơn số lượng 1 và 99 được; 100 bị từ chối', async () => {
    for (const q of [1, 99]) {
      const { order } = await placeTakeawayOrder({ customer, pickupAt: PICKUP, items: [{ dishId: A.id, name: A.name, qty: q }] }, { idempotencyKey: newIdempotencyKey(), userId: ME });
      expect(order.items[0].qty).toBe(q);
    }
    const e = await errorOf(placeTakeawayOrder({ customer, pickupAt: PICKUP, items: [{ dishId: A.id, name: A.name, qty: 100 }] }, { idempotencyKey: newIdempotencyKey(), userId: ME }));
    expect(e.code).toBe('QTY_INVALID');
  });

  it('[ORD-09] giỏ trống: không tạo đơn, yêu cầu chọn món', async () => {
    const e = await errorOf(placeTakeawayOrder({ customer, pickupAt: PICKUP, items: [] }, { idempotencyKey: newIdempotencyKey(), userId: ME }));
    expect(e.status).toBe(400);
    expect(e.code).toBe('EMPTY_CART');
  });

  it('[ORD-11] tổng tiền món = tổng (số lượng × đơn giá): A x2 + B x1', async () => {
    const { order } = await placeTakeawayOrder(
      { customer, pickupAt: PICKUP, items: [{ dishId: A.id, qty: 2 }, { dishId: B.id, qty: 1 }] },
      { idempotencyKey: newIdempotencyKey(), userId: ME },
    );
    expect(itemsTotal(order)).toBe(2 * 128000 + 198000);
  });

  it('[ORD-12] 3 yêu cầu cùng lúc với cùng khóa chỉ tạo một đơn', async () => {
    const key = newIdempotencyKey();
    const payload = { customer, pickupAt: PICKUP, items: [{ dishId: A.id, name: A.name, qty: 1 }] };
    const results = await Promise.all([1, 2, 3].map(() => placeTakeawayOrder(payload, { idempotencyKey: key, userId: ME })));
    const ids = new Set(results.map((r) => r.order.id));
    expect(ids.size).toBe(1);
    expect(results.filter((r) => !r.duplicate)).toHaveLength(1);
    const mine = (await getMyOrders(ME)).filter((o) => o.status === 'NEW');
    expect(mine).toHaveLength(1);
  });

  it('[ORD-12] khóa khác nhau tạo đơn khác nhau; thiếu khóa bị từ chối', async () => {
    const payload = { customer, pickupAt: PICKUP, items: [{ dishId: A.id, qty: 1 }] };
    const a = await placeTakeawayOrder(payload, { idempotencyKey: newIdempotencyKey(), userId: ME });
    const b = await placeTakeawayOrder(payload, { idempotencyKey: newIdempotencyKey(), userId: ME });
    expect(a.order.id).not.toBe(b.order.id);
    expect(a.order.code).not.toBe(b.order.code);
    expect((await errorOf(placeTakeawayOrder(payload, { userId: ME }))).code).toBe('IDEMPOTENCY_KEY_REQUIRED');
  });

  it('[ORD-13] ghi chú món 201 ký tự trong đơn bị từ chối', async () => {
    const e = await errorOf(placeTakeawayOrder({ customer, pickupAt: PICKUP, items: [{ dishId: A.id, name: A.name, qty: 1, note: 'x'.repeat(201) }] }, { idempotencyKey: newIdempotencyKey(), userId: ME }));
    expect(e.code).toBe('NOTE_TOO_LONG');
  });

  it('giá chốt tại thời điểm đặt (BR-02): đơn lưu giá thực đơn, không lấy giá gửi lên', async () => {
    const { order } = await placeTakeawayOrder({ customer, pickupAt: PICKUP, items: [{ dishId: A.id, qty: 1, price: 1 }] }, { idempotencyKey: newIdempotencyKey(), userId: ME });
    expect(order.items[0].price).toBe(128000);
  });
});

describe('Đơn hàng của khách', () => {
  it('[MGMT-04] khách không xem được đơn của người khác (404), danh sách không chứa đơn đó', async () => {
    const e = await errorOf(getOrder('o-261028-050', ME));
    expect(e).toBeInstanceOf(ApiError);
    expect(e.status).toBe(404);
    const mine = await getMyOrders(ME);
    expect(mine.map((o) => o.id)).not.toContain('o-261028-050');
    expect(mine.every((o) => o.ownerId === ME)).toBe(true);
  });

  it('đơn cũ có món đã ngừng bán vẫn xem được đầy đủ (BR-11)', async () => {
    const o = await getOrder('o-261015-003', ME);
    expect(o.items.map((i) => i.name)).toContain('Canh chua cá lóc');
  });

  it('lọc đơn theo trạng thái và từ khóa', async () => {
    expect((await getMyOrders(ME, { status: 'CANCELLED' })).map((o) => o.code)).toEqual(['NEP-M-261021-009']);
    expect((await getMyOrders(ME, { q: 'canh chua' })).map((o) => o.code)).toEqual(['NEP-M-261015-003']);
  });
});
