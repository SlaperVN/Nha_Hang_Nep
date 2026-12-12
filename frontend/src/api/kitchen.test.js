import { beforeEach, describe, expect, it } from 'vitest';
import {
  startTicket,
  changeItemStatus,
  markTicketReady,
  confirmServed,
  reportOutOfStock,
  restockDish,
  printTicket,
  setPrinterStatus,
  updateItemQty,
  cancelItem,
  addItemsToOrder,
  getNotifications,
  getStaffOrder,
} from './kitchen.js';
import { placeTableOrder, kitchenTicketsFromOrders, newIdempotencyKey, getTableOrder } from './orders.js';
import { getDishes } from './menu.js';
import { addToCart } from './cart.js';

const COOK1 = { id: 'u-daubep01', fullName: 'Lê Hoàng Nam', role: 'KITCHEN' };
const COOK2 = { id: 'u-daubep02', fullName: 'Đỗ Hoài Phong', role: 'KITCHEN' };
const SERVER = { id: 'u-phucvu01', fullName: 'Trần Minh Khang', role: 'SERVER' };
const MANAGER = { id: 'u-quanly01', fullName: 'Phạm Thu Hà', role: 'MANAGER' };
const CUSTOMER = { id: 'u-khach01', fullName: 'Nguyễn Linh An', role: 'CUSTOMER' };

async function errorOf(promise) {
  try {
    await promise;
  } catch (e) {
    return e;
  }
  throw new Error('Mong đợi có lỗi');
}

const ticket = (code) => kitchenTicketsFromOrders().find((t) => t.code === code);
const itemOf = async (orderId, n) => (await getStaffOrder(orderId)).items[n];

/** Đơn 2 món tại bàn A05, trạng thái Mới. */
async function freshOrder() {
  const { order } = await placeTableOrder(
    { tableId: 'A05', items: [{ dishId: 'm-goi-cuon', qty: 2, note: 'Sốt để riêng' }, { dishId: 'm-com-nieu', qty: 1 }] },
    { idempotencyKey: newIdempotencyKey() },
  );
  return order;
}

beforeEach(() => localStorage.clear());

describe('Chức năng KITCHEN · Bếp', () => {
  it('[KIT-01] order mới qua QR xuất hiện ngay trong danh sách phiếu bếp, trạng thái Mới', async () => {
    const o = await freshOrder();
    expect(ticket(o.code)).toMatchObject({ status: 'NEW', table: 'A05', orderType: 'DINE_IN' });
  });

  it('[KIT-02] phiếu bếp khớp order: tên món, số lượng, bàn, ghi chú', async () => {
    const o = await freshOrder();
    const t = ticket(o.code);
    expect(t.items.map((i) => `${i.qty}× ${i.name}`)).toEqual(['2× Gỏi cuốn tôm vườn', '1× Cơm niêu sườn nướng']);
    expect(t.table).toBe('A05');
    expect(t.note).toContain('Gỏi cuốn tôm vườn: Sốt để riêng');
  });

  it('[KIT-03] Bắt đầu chế biến: món Đang nấu, lưu thời điểm bắt đầu và người thực hiện', async () => {
    const o = await freshOrder();
    const updated = await startTicket(o.id, 1, COOK1);
    expect(updated.items.every((i) => i.status === 'COOKING')).toBe(true);
    expect(updated.items[0].startedAt).toBe('2026-10-28T12:30:00.000Z');
    expect(updated.batches[0]).toMatchObject({ cook: { id: 'u-daubep01', name: 'Lê Hoàng Nam' }, startedAt: '2026-10-28T12:30:00.000Z' });
    expect(updated.status).toBe('PREPARING');
    expect(ticket(o.code)).toMatchObject({ status: 'PREPARING', cook: { name: 'Lê Hoàng Nam' } });
  });

  it('[KIT-04] hai đầu bếp cùng bấm nhận một phiếu: chỉ một người thành công', async () => {
    const o = await freshOrder();
    const results = await Promise.allSettled([startTicket(o.id, 1, COOK1), startTicket(o.id, 1, COOK2)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((r) => r.status === 'rejected').reason;
    expect(rejected.status).toBe(409);
    expect(rejected.code).toBe('ALREADY_STARTED');
    expect(rejected.message).toMatch(/đã được Lê Hoàng Nam nhận lúc 19:30/);
    expect((await getStaffOrder(o.id)).batches[0].cook.id).toBe('u-daubep01');
  });

  it('[KIT-05] Đánh dấu sẵn sàng: món Sẵn sàng, phục vụ được thông báo', async () => {
    const o = await freshOrder();
    await startTicket(o.id, 1, COOK1);
    const updated = await markTicketReady(o.id, 1, COOK1);
    expect(updated.items.every((i) => i.status === 'READY' && i.readyAt)).toBe(true);
    expect(updated.status).toBe('READY');
    const notes = await getNotifications('SERVER');
    expect(notes[0].text).toBe(`${o.code} · Bàn A05 đã sẵn sàng ra món.`);
  });

  it('[KIT-06] không bỏ bước (Mới -> Sẵn sàng) và không quay ngược (Sẵn sàng -> Đang nấu)', async () => {
    const o = await freshOrder();
    const skip = await errorOf(changeItemStatus(o.id, o.items[0].id, 'READY', COOK1));
    expect(skip.code).toBe('INVALID_TRANSITION');
    expect((await errorOf(markTicketReady(o.id, 1, COOK1))).code).toBe('INVALID_TRANSITION');
    await startTicket(o.id, 1, COOK1);
    await changeItemStatus(o.id, o.items[0].id, 'READY', COOK1);
    const back = await errorOf(changeItemStatus(o.id, o.items[0].id, 'COOKING', COOK1));
    expect(back.status).toBe(409);
    expect(back.code).toBe('INVALID_TRANSITION');
    expect((await itemOf(o.id, 0)).status).toBe('READY');
  });

  it('[KIT-09] in phiếu bếp khi máy in sẵn sàng: ghi nhận lần in', async () => {
    const o = await freshOrder();
    const t = ticket(o.code);
    const res = await printTicket(t.id, COOK1);
    expect(res).toMatchObject({ ticketId: t.id, by: 'Lê Hoàng Nam' });
  });

  it('[KIT-10] máy in lỗi: báo lỗi, cho in lại; không mất order', async () => {
    const o = await freshOrder();
    const t = ticket(o.code);
    setPrinterStatus('ERROR', 'Hết giấy');
    const e = await errorOf(printTicket(t.id, COOK1));
    expect(e.status).toBe(503);
    expect(e.message).toContain('Hết giấy');
    expect(ticket(o.code)).toBeTruthy();
    setPrinterStatus('READY');
    expect((await printTicket(t.id, COOK1)).ticketId).toBe(t.id);
  });

  it('[KIT-11] báo hết món A: thực đơn hiện Hết món, phục vụ được thông báo, khách không đặt được', async () => {
    await reportOutOfStock('m-goi-cuon', COOK1);
    expect((await getDishes()).find((d) => d.id === 'm-goi-cuon').status).toBe('SOLD_OUT');
    expect((await getNotifications('SERVER'))[0].text).toContain('Bếp báo hết món: Gỏi cuốn tôm vườn');
    expect((await errorOf(addToCart({ id: 'm-goi-cuon' }))).code).toBe('DISH_SOLD_OUT');
    const e = await errorOf(placeTableOrder({ tableId: 'A05', items: [{ dishId: 'm-goi-cuon', qty: 1 }] }, { idempotencyKey: newIdempotencyKey() }));
    expect(e.code).toBe('DISH_SOLD_OUT');
    await restockDish('m-goi-cuon', COOK1);
    expect((await getDishes()).find((d) => d.id === 'm-goi-cuon').status).toBe('AVAILABLE');
  });

  it('[KIT-12] quản lý hủy món đang nấu: phiếu bếp có cảnh báo hủy, món Đã hủy', async () => {
    const o = await freshOrder();
    await startTicket(o.id, 1, COOK1);
    await cancelItem(o.id, o.items[1].id, 'Món lỗi', MANAGER);
    const t = ticket(o.code);
    expect(t.alert).toBe('Quản lý đã hủy 1 Cơm niêu sườn nướng · Lý do: Món lỗi');
    expect(t.items.find((i) => i.id === o.items[1].id).status).toBe('CANCELLED');
  });

  it('[KIT-13] phiếu mẫu #041 chờ 25 phút (quá 15 phút) vẫn đang chế biến', () => {
    const t = ticket('#041');
    expect(t.status).toBe('PREPARING');
    expect((new Date('2026-10-28T19:30:00+07:00') - new Date(t.enteredAt)) / 60000).toBe(25);
  });

  it('[KIT-14] khách gọi chức năng bắt đầu chế biến: 403', async () => {
    const o = await freshOrder();
    const e = await errorOf(startTicket(o.id, 1, CUSTOMER));
    expect(e.status).toBe(403);
    expect((await errorOf(changeItemStatus(o.id, o.items[0].id, 'COOKING', SERVER))).status).toBe(403);
  });

  it('[KIT-15] order 2 món: xong món 1 -> order vẫn Đang chế biến; xong món 2 -> Sẵn sàng', async () => {
    const o = await freshOrder();
    await startTicket(o.id, 1, COOK1);
    const afterOne = await changeItemStatus(o.id, o.items[0].id, 'READY', COOK1);
    expect(afterOne.status).toBe('PREPARING');
    expect(ticket(o.code).status).toBe('PREPARING');
    const afterTwo = await changeItemStatus(o.id, o.items[1].id, 'READY', COOK1);
    expect(afterTwo.status).toBe('READY');
    expect(ticket(o.code).status).toBe('READY');
  });
});

describe('Chức năng SERVE · Phục vụ', () => {
  it('[KIT-07] phục vụ xác nhận món Sẵn sàng: Đã phục vụ, lưu thời điểm và người', async () => {
    const o = await freshOrder();
    await startTicket(o.id, 1, COOK1);
    await markTicketReady(o.id, 1, COOK1);
    const updated = await confirmServed(o.id, o.items[0].id, SERVER);
    expect(updated.items[0]).toMatchObject({ status: 'SERVED', servedAt: '2026-10-28T12:30:00.000Z', servedBy: { name: 'Trần Minh Khang' } });
  });

  it('[KIT-08] xác nhận phục vụ món đang nấu bị từ chối (409)', async () => {
    const o = await freshOrder();
    await startTicket(o.id, 1, COOK1);
    const e = await errorOf(confirmServed(o.id, o.items[0].id, SERVER));
    expect(e.status).toBe(409);
    expect(e.code).toBe('NOT_READY');
    expect((await itemOf(o.id, 0)).status).toBe('COOKING');
  });

  it('[MGMT-05] nhân viên thêm món vào order đang phục vụ: có thêm món, bếp nhận phiếu đợt mới', async () => {
    const o = await freshOrder();
    const res = await addItemsToOrder(o.id, [{ dishId: 'm-che-sen', qty: 2 }], SERVER, { idempotencyKey: newIdempotencyKey() });
    expect(res.batch).toBe(2);
    expect(res.order.items.map((i) => i.name)).toContain('Chè sen nhãn lồng');
    expect(ticket(`${o.code} · Đợt 2`).items.map((i) => i.name)).toEqual(['Chè sen nhãn lồng']);
  });

  it('[MGMT-08] phục vụ không giảm số lượng món đang nấu (3 -> 1); Quản lý thì được', async () => {
    const { order: o } = await placeTableOrder({ tableId: 'A05', items: [{ dishId: 'm-com-nieu', qty: 3 }] }, { idempotencyKey: newIdempotencyKey() });
    await startTicket(o.id, 1, COOK1);
    const e = await errorOf(updateItemQty(o.id, o.items[0].id, 1, SERVER));
    expect(e.status).toBe(403);
    expect(e.code).toBe('ITEM_IN_PROGRESS');
    expect((await itemOf(o.id, 0)).qty).toBe(3);
    await updateItemQty(o.id, o.items[0].id, 1, MANAGER);
    expect((await itemOf(o.id, 0)).qty).toBe(1);
  });

  it('món Mới: phục vụ đổi số lượng và hủy được (có lý do)', async () => {
    const o = await freshOrder();
    await updateItemQty(o.id, o.items[0].id, 4, SERVER);
    expect((await itemOf(o.id, 0)).qty).toBe(4);
    await cancelItem(o.id, o.items[1].id, 'Khách đổi ý', SERVER);
    expect((await itemOf(o.id, 1)).status).toBe('CANCELLED');
  });

  it('[MGMT-13] hủy món không có lý do bị từ chối; phục vụ không hủy được món đã nấu', async () => {
    const o = await freshOrder();
    expect((await errorOf(cancelItem(o.id, o.items[0].id, '  ', MANAGER))).code).toBe('REASON_REQUIRED');
    await startTicket(o.id, 1, COOK1);
    expect((await errorOf(cancelItem(o.id, o.items[0].id, 'Khách đổi ý', SERVER))).status).toBe(403);
  });

  it('[MGMT-14] thêm món vào order đã thanh toán bị từ chối (409)', async () => {
    const e = await errorOf(addItemsToOrder('o-k037', [{ dishId: 'm-che-sen', qty: 1 }], SERVER, { idempotencyKey: newIdempotencyKey() }));
    expect(e.status).toBe(409);
    expect(e.code).toBe('ORDER_CLOSED');
  });

  it('[ORD-05] nhân viên tạo đơn tại bàn khi chưa chọn bàn: 400, báo cần chọn bàn', async () => {
    const e = await errorOf(placeTableOrder({ tableId: '', items: [{ dishId: 'm-com-nieu', qty: 1 }], source: 'STAFF' }, { idempotencyKey: newIdempotencyKey() }));
    expect(e.status).toBe(400);
    expect(e.code).toBe('TABLE_REQUIRED');
    expect(await getTableOrder('')).toBeNull();
  });
});
