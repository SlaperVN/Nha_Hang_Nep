import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getTableByQr, setTableStatus } from './tables.js';
import { placeTableOrder, getTableOrder, deriveOrderStatus, kitchenTicketsFromOrders, setItemStatusNow, newIdempotencyKey } from './orders.js';
import { cartStore, qrCartKey } from './cart.js';
import { subscribe } from './realtime.js';
import { mockStore } from './client.js';

const A = { dishId: 'm-goi-cuon', name: 'Gỏi cuốn tôm vườn', qty: 1 };
const B = { dishId: 'm-com-nieu', name: 'Cơm niêu sườn nướng', qty: 2 };
const key = () => ({ idempotencyKey: newIdempotencyKey() });

async function errorOf(promise) {
  try {
    await promise;
  } catch (e) {
    return e;
  }
  throw new Error('Mong đợi có lỗi');
}

beforeEach(() => localStorage.clear());

describe('Chức năng MENU-01 / ORDER-02 · QR tại bàn', () => {
  it('[MENU-01] QR hợp lệ trả đúng bàn A05, không cần đăng nhập', async () => {
    const t = await getTableByQr('QR-BAN-05');
    expect(t).toMatchObject({ id: 'A05', name: 'Bàn A05', status: 'SERVING' });
  });

  it('[MENU-02] QR không tồn tại: 404 QR_INVALID', async () => {
    const e = await errorOf(getTableByQr('QR-KHONG-TON-TAI'));
    expect(e.status).toBe(404);
    expect(e.code).toBe('QR_INVALID');
  });

  it('[MENU-07] bàn Trống (chưa mở) không tạo được order: 409 TABLE_NOT_OPEN', async () => {
    const t = await getTableByQr('QR-BAN-01');
    expect(t.status).toBe('EMPTY');
    const e = await errorOf(placeTableOrder({ tableId: t.id, items: [A] }, key()));
    expect(e.status).toBe(409);
    expect(e.code).toBe('TABLE_NOT_OPEN');
    expect(await getTableOrder(t.id)).toBeNull();
  });

  it('[ORD-01] tạo đơn tại bàn A05: trạng thái Mới, loại Tại bàn, gắn đúng bàn, có mã đơn', async () => {
    const { order, batch } = await placeTableOrder({ tableId: 'A05', items: [{ ...A, qty: 2 }] }, key());
    expect(batch).toBe(1);
    expect(order).toMatchObject({ type: 'DINE_IN', table: 'A05', status: 'NEW' });
    expect(order.code).toMatch(/^NEP-T-261028-\d{3}$/);
    expect(order.items).toEqual([expect.objectContaining({ dishId: A.dishId, qty: 2, status: 'NEW', batch: 1 })]);
  });

  it('[ORD-05] đơn tại bàn thiếu bàn: 400 TABLE_REQUIRED', async () => {
    const e = await errorOf(placeTableOrder({ tableId: '', items: [A] }, key()));
    expect(e.status).toBe(400);
    expect(e.code).toBe('TABLE_REQUIRED');
  });

  it('[ORD-15] gọi thêm khi bàn đã có đơn mở: thêm vào đơn hiện có thành đợt 2, bàn chỉ một đơn mở, bếp phân biệt đợt', async () => {
    const first = await placeTableOrder({ tableId: 'A05', items: [A] }, key());
    const second = await placeTableOrder({ tableId: 'A05', items: [B] }, key());
    expect(second.order.id).toBe(first.order.id);
    expect(second.batch).toBe(2);
    expect(second.appended).toBe(true);
    const open = await getTableOrder('A05');
    expect(open.items.map((i) => [i.name, i.batch])).toEqual([
      ['Gỏi cuốn tôm vườn', 1],
      ['Cơm niêu sườn nướng', 2],
    ]);
    const placed = mockStore.get('orders', []).filter((o) => o.table === 'A05');
    expect(placed).toHaveLength(1);
    const tickets = kitchenTicketsFromOrders().filter((t) => t.orderId === first.order.id);
    expect(tickets.map((t) => t.code)).toEqual([`${first.order.code} · Đợt 1`, `${first.order.code} · Đợt 2`]);
    expect(tickets[1].items.map((i) => i.name)).toEqual(['Cơm niêu sườn nướng']);
  });

  it('[ORD-16] hai đơn liên tiếp ở hai bàn khác nhau: hai phiếu riêng, không trộn món', async () => {
    const o1 = await placeTableOrder({ tableId: 'A05', items: [A] }, key());
    const o2 = await placeTableOrder({ tableId: 'B02', items: [B] }, key());
    expect(o1.order.id).not.toBe(o2.order.id);
    const tickets = kitchenTicketsFromOrders();
    const t1 = tickets.find((t) => t.orderId === o1.order.id);
    const t2 = tickets.find((t) => t.orderId === o2.order.id);
    expect(t1.items.map((i) => `${i.qty}× ${i.name}`)).toEqual(['1× Gỏi cuốn tôm vườn']);
    expect(t2.items.map((i) => `${i.qty}× ${i.name}`)).toEqual(['2× Cơm niêu sườn nướng']);
    expect(t1.table).toBe('A05');
    expect(t2.table).toBe('B02');
  });

  it('[ORD-12] gửi đợt gọi món với cùng khóa 3 lần chỉ tạo một đợt', async () => {
    const k = { idempotencyKey: newIdempotencyKey() };
    const res = await Promise.all([1, 2, 3].map(() => placeTableOrder({ tableId: 'A05', items: [A] }, k)));
    expect(new Set(res.map((r) => r.order.id)).size).toBe(1);
    expect((await getTableOrder('A05')).batches).toHaveLength(1);
  });

  it('bàn đóng giữa chừng (đang dọn) thì không gọi thêm được', async () => {
    await placeTableOrder({ tableId: 'B02', items: [A] }, key());
    setTableStatus('B02', 'CLEANING');
    expect((await errorOf(placeTableOrder({ tableId: 'B02', items: [B] }, key()))).code).toBe('TABLE_NOT_OPEN');
  });
});

describe('Trạng thái order tính từ trạng thái món (đặc tả 3.4.2)', () => {
  const o = (...statuses) => ({ status: 'NEW', items: statuses.map((s) => ({ status: s })) });
  it.each([
    [['NEW', 'NEW'], 'NEW'],
    [['COOKING', 'NEW'], 'PREPARING'],
    [['READY', 'NEW'], 'PREPARING'],
    [['READY', 'READY'], 'READY'],
    [['READY', 'SERVED'], 'READY'],
    [['SERVED', 'SERVED', 'CANCELLED'], 'COMPLETED'],
    [['CANCELLED'], 'CANCELLED'],
  ])('món %j -> order %s', (statuses, expected) => {
    expect(deriveOrderStatus(o(...statuses))).toBe(expected);
  });
  it('Đã thanh toán và Đã hủy giữ nguyên', () => {
    expect(deriveOrderStatus({ status: 'PAID', items: [{ status: 'NEW' }] })).toBe('PAID');
  });
});

describe('Kênh thời gian thực mô phỏng', () => {
  it('[ORD-14] đổi trạng thái món phát sự kiện "orders" cho người đang theo dõi', async () => {
    const { order } = await placeTableOrder({ tableId: 'A05', items: [A] }, key());
    const cb = vi.fn();
    const off = subscribe(['orders'], cb);
    const updated = setItemStatusNow(order.id, order.items[0].id, 'COOKING');
    expect(cb).toHaveBeenCalledWith('orders');
    expect(updated.items[0].status).toBe('COOKING');
    expect(updated.status).toBe('PREPARING');
    off();
    setItemStatusNow(order.id, order.items[0].id, 'READY');
    expect(cb).toHaveBeenCalledTimes(1);
  });

  it('sự kiện storage từ tab khác cũng được nhận', () => {
    const cb = vi.fn();
    const off = subscribe(['orders'], cb);
    window.dispatchEvent(new StorageEvent('storage', { key: 'nep.mock.orders' }));
    window.dispatchEvent(new StorageEvent('storage', { key: 'nep.mock.cart' }));
    expect(cb).toHaveBeenCalledTimes(1);
    off();
  });
});

describe('Giỏ tách theo bàn', () => {
  it('giỏ QR của mỗi bàn độc lập với giỏ khách đăng nhập', async () => {
    const a05 = cartStore(qrCartKey('QR-BAN-05'));
    const b02 = cartStore(qrCartKey('qr-ban-08'));
    await a05.addToCart({ id: 'm-goi-cuon' });
    expect(await b02.getCart()).toEqual([]);
    expect(await cartStore().getCart()).toEqual([]);
    expect((await a05.getCart())[0].dishId).toBe('m-goi-cuon');
  });
});
