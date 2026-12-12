import { beforeEach, describe, expect, it } from 'vitest';
import { getTables, findTableNow } from './tables.js';
import {
  getTableBoard,
  changeTableStatus,
  transferTable,
  mergeTables,
  createTable,
  updateTable,
  deleteTable,
  checkDeleteTable,
  openOrderOfNow,
  validateTableInput,
  actionsFor,
} from './tableOps.js';
import { placeTableOrder, newIdempotencyKey, kitchenTicketsFromOrders, getTableOrder, itemsTotal } from './orders.js';
import { getStaffOrder } from './kitchen.js';
import { payNow } from './payments.js';

const EARLY = { confirmed: true, reason: 'Khách cần về sớm' };
const payCash = (orderId) => payNow(orderId, { method: 'CASH', cashGiven: 10000000, earlyApproval: EARLY }, MANAGER);
import { TABLE_STATUS } from '../utils/status.js';

const SERVER = { id: 'u-phucvu01', fullName: 'Trần Minh Khang', role: 'SERVER' };
const MANAGER = { id: 'u-quanly01', fullName: 'Phạm Thu Hà', role: 'MANAGER' };
const COOK = { id: 'u-daubep01', fullName: 'Lê Hoàng Nam', role: 'KITCHEN' };
const CUSTOMER = { id: 'u-khach01', fullName: 'Nguyễn Linh An', role: 'CUSTOMER' };

async function errorOf(promise) {
  try {
    await promise;
  } catch (e) {
    return e;
  }
  throw new Error('Mong đợi có lỗi');
}

const staffOrder = (tableId, items) => placeTableOrder({ tableId, items, source: 'STAFF' }, { idempotencyKey: newIdempotencyKey(), userId: SERVER.id });

beforeEach(() => localStorage.clear());

describe('Chức năng ADMIN-01/04 · Sơ đồ và trạng thái bàn', () => {
  it('[TBL-01] sơ đồ có bàn ở nhiều tầng, khu vực và đủ 5 trạng thái', async () => {
    const board = await getTableBoard();
    expect(new Set(board.map((t) => t.floor))).toEqual(new Set(['Tầng 1', 'Tầng 2']));
    expect(board.filter((t) => t.area === 'Khu A').every((t) => t.floor === 'Tầng 1')).toBe(true);
    expect(board.filter((t) => t.area === 'Khu B').every((t) => t.floor === 'Tầng 2')).toBe(true);
    // 5 trạng thái của đặc tả (MAINTENANCE chỉ có ở backend thật, dữ liệu mô phỏng không có).
    expect(new Set(board.map((t) => t.status))).toEqual(new Set(Object.keys(TABLE_STATUS).filter((s) => s !== 'MAINTENANCE')));
    expect(new Set(board.map((t) => t.status)).size).toBe(5);
    const a03 = board.find((t) => t.id === 'A03');
    expect(a03.order).toMatchObject({ code: '#041' });
    expect(board.find((t) => t.id === 'A01').order).toBeNull();
  });

  it('[TBL-02] tạo order cho bàn Trống thì bàn chuyển Đang phục vụ', async () => {
    expect(findTableNow('A01').status).toBe('EMPTY');
    const { order } = await staffOrder('A01', [{ dishId: 'm-com-nieu', qty: 1 }]);
    expect(findTableNow('A01').status).toBe('SERVING');
    expect((await getTableBoard()).find((t) => t.id === 'A01').order.code).toBe(order.code);
  });

  it('[TBL-02] bàn Đã đặt trước: nhân viên tạo order là nhận bàn; QR vẫn bị chặn khi bàn chưa mở', async () => {
    const qr = await errorOf(placeTableOrder({ tableId: 'A06', items: [{ dishId: 'm-com-nieu', qty: 1 }] }, { idempotencyKey: newIdempotencyKey() }));
    expect(qr.code).toBe('TABLE_NOT_OPEN');
    await staffOrder('A06', [{ dishId: 'm-com-nieu', qty: 1 }]);
    expect(findTableNow('A06').status).toBe('SERVING');
  });

  it('[TBL-03] chuỗi thủ công: Trống -> Đặt trước -> Nhận bàn (Đang phục vụ) -> Khách rời đi (Đang dọn)', async () => {
    expect((await changeTableStatus('B05', { action: 'RESERVE' }, SERVER)).status).toBe('RESERVED');
    expect((await changeTableStatus('B05', { action: 'CHECK_IN', guests: 3 }, SERVER)).status).toBe('SERVING');
    expect(findTableNow('B05').guests).toBe(3);
    expect((await changeTableStatus('B05', { action: 'LEAVE' }, MANAGER)).status).toBe('CLEANING');
    expect(actionsFor('CLEANING').map((a) => a.key)).toEqual(['CLEANED']);
  });

  it('[TBL-03] sai bảng chuyển trạng thái bị từ chối (Đang dọn -> Đặt trước)', async () => {
    const e = await errorOf(changeTableStatus('B03', { to: 'RESERVED' }, SERVER));
    expect(e.status).toBe(409);
    expect(e.code).toBe('INVALID_TRANSITION');
    expect(findTableNow('B03').status).toBe('CLEANING');
  });

  it('[TBL-04] bàn còn order chưa thanh toán: đặt về Trống hoặc Khách rời đi bị từ chối (409)', async () => {
    for (const req of [{ to: 'EMPTY' }, { action: 'LEAVE' }]) {
      const e = await errorOf(changeTableStatus('A03', req, SERVER));
      expect(e.status).toBe(409);
      expect(e.code).toBe('ORDER_UNPAID');
      expect(e.message).toMatch(/#041 chưa thanh toán/);
    }
    expect(findTableNow('A03').status).toBe('SERVING');
  });

  it('[TBL-04] đầu bếp, khách không được đổi trạng thái bàn (403)', async () => {
    for (const actor of [COOK, CUSTOMER, null]) {
      expect((await errorOf(changeTableStatus('B05', { action: 'RESERVE' }, actor))).status).toBe(403);
    }
  });

  it('[TBL-09] bàn Đang dọn về Trống sau khi nhân viên xác nhận dọn xong, nhận được khách mới', async () => {
    expect((await changeTableStatus('B03', { action: 'CLEANED' }, SERVER)).status).toBe('EMPTY');
    await staffOrder('B03', [{ dishId: 'm-com-nieu', qty: 1 }]);
    expect(findTableNow('B03').status).toBe('SERVING');
  });

  it('BR-08: thanh toán thành công thì bàn Đang dọn; dọn xong mới về Trống', async () => {
    await changeTableStatus('A03', { action: 'REQUEST_PAYMENT' }, SERVER);
    expect(findTableNow('A03').status).toBe('WAITING_PAYMENT');
    payCash('o-k041');
    expect(findTableNow('A03').status).toBe('CLEANING');
    expect(openOrderOfNow('A03')).toBeNull();
    expect((await changeTableStatus('A03', { action: 'CLEANED' }, SERVER)).status).toBe('EMPTY');
  });
});

describe('Chức năng SERVE-03 · Chuyển bàn, gộp bàn', () => {
  it('[TBL-05] chuyển bàn: order gắn bàn đích, bàn đích Đang phục vụ, bàn cũ Đang dọn; bếp thấy bàn mới', async () => {
    const res = await transferTable('B04', 'B05', SERVER);
    expect(res.order.table).toBe('B05');
    expect(findTableNow('B05').status).toBe('SERVING');
    expect(findTableNow('B04').status).toBe('CLEANING');
    expect((await getTableOrder('B05')).code).toBe('#047');
    expect(await getTableOrder('B04')).toBeNull();
    expect(kitchenTicketsFromOrders().find((t) => t.code === '#047').table).toBe('B05');
  });

  it('[TBL-06] chuyển sang bàn đang bận bị từ chối (409), dữ liệu giữ nguyên', async () => {
    for (const busy of ['B06', 'A06', 'B03']) {
      const e = await errorOf(transferTable('B04', busy, SERVER));
      expect(e.status).toBe(409);
      expect(e.code).toBe('TABLE_BUSY');
    }
    expect((await getTableOrder('B04')).code).toBe('#047');
    expect(findTableNow('B04').status).toBe('SERVING');
  });

  it('[TBL-07] gộp bàn: một order duy nhất gồm món của hai bàn, tổng tiền tính lại, bàn chỉ còn một order mở', async () => {
    const { order: a } = await staffOrder('A01', [{ dishId: 'm-pho-bo', qty: 1 }]);
    const { order: b } = await staffOrder('B05', [{ dishId: 'm-che-sen', qty: 2 }]);
    const expected = itemsTotal(a) + itemsTotal(b);
    const res = await mergeTables('A01', 'B05', SERVER);
    expect(res.total).toBe(expected);
    expect(res.source).toMatchObject({ status: 'CANCELLED', mergedInto: a.code });
    expect(res.source.cancelReason).toBe(`Gộp vào đơn ${a.code} (bàn A01)`);
    const merged = await getStaffOrder(a.id);
    expect(merged.items.map((i) => [i.dishId, i.qty])).toEqual([
      ['m-pho-bo', 1],
      ['m-che-sen', 2],
    ]);
    expect(itemsTotal(merged)).toBe(expected);
    expect((await getTableOrder('A01')).id).toBe(a.id);
    expect(await getTableOrder('B05')).toBeNull();
    expect(findTableNow('B05').status).toBe('CLEANING');
    expect(kitchenTicketsFromOrders().filter((t) => t.orderId === a.id)).toHaveLength(2);
  });

  it('[TBL-08] gộp bàn khi một order đã thanh toán bị từ chối (BR-19)', async () => {
    const e = await errorOf(mergeTables('A03', 'B05', SERVER));
    expect(e.status).toBe(409);
    expect(e.code).toBe('ORDER_PAID');
    expect(e.message).toMatch(/#037/);
    payCash('o-k043');
    const e2 = await errorOf(mergeTables('A04', 'A03', SERVER));
    expect(e2.code).toBe('ORDER_PAID');
    expect((await getTableOrder('A03')).code).toBe('#041');
  });
});

describe('Chức năng ADMIN-09 · Quản lý bàn', () => {
  it('[TBL-10] Quản lý thêm bàn 4 chỗ, chọn khu vực: có mã QR riêng, xuất hiện trên sơ đồ', async () => {
    const t = await createTable({ id: 'b07', area: 'Khu B', seats: '4', note: 'Gần quầy bar' }, MANAGER);
    expect(t).toMatchObject({ id: 'B07', seats: 4, area: 'Khu B', floor: 'Tầng 2', status: 'EMPTY' });
    const qrs = (await getTables()).map((x) => x.qr);
    expect(new Set(qrs).size).toBe(qrs.length);
    expect(t.qr).toBe('QR-BAN-13');
    expect((await getTableBoard()).some((x) => x.id === 'B07')).toBe(true);
    const t2 = await createTable({ id: 'A07', area: 'Khu A', seats: 2 }, MANAGER);
    expect(t2.qr).toBe('QR-BAN-14');
  });

  it('[TBL-10] dữ liệu không hợp lệ bị từ chối: số bàn trùng, chưa chọn khu vực, sức chứa 0', async () => {
    const e = await errorOf(createTable({ id: 'A02', area: '', seats: '0' }, MANAGER));
    expect(e.status).toBe(400);
    expect(e.message).toBe('Chưa thể tạo bàn · Có 3 lỗi cần sửa.');
    expect(e.details.fields).toEqual({
      id: 'Số bàn A02 đã tồn tại. Vui lòng nhập số bàn khác.',
      area: 'Vui lòng chọn khu vực.',
      seats: 'Nhập số nguyên lớn hơn 0.',
    });
    expect(validateTableInput({ id: 'A 9', area: 'Khu A', seats: '2.5' })).toEqual({
      id: 'Số bàn gồm 2–6 chữ cái hoặc chữ số, ví dụ A07.',
      seats: 'Nhập số nguyên lớn hơn 0.',
    });
    expect(validateTableInput({ id: 'C01', area: 'Khu A', seats: 21 }).seats).toBe('Sức chứa tối đa 20 chỗ.');
    expect((await getTables()).length).toBe(12);
  });

  it('[TBL-11] không xóa được bàn đang có order mở (409); bàn trống thì xóa được', async () => {
    const e = await errorOf(deleteTable('A03', MANAGER));
    expect(e.status).toBe(409);
    expect(e.code).toBe('TABLE_HAS_ORDER');
    expect(e.message).toMatch(/#041 chưa thanh toán/);
    expect((await checkDeleteTable('A06')).block.code).toBe('TABLE_RESERVED');
    expect((await checkDeleteTable('B05')).block).toBeNull();
    await deleteTable('B05', MANAGER);
    expect(findTableNow('B05')).toBeNull();
    expect(findTableNow('A03')).not.toBeNull();
  });

  it('[TBL-12] Phục vụ gọi chức năng thêm, sửa, xóa bàn: 403', async () => {
    const add = await errorOf(createTable({ id: 'A08', area: 'Khu A', seats: 4 }, SERVER));
    expect(add.status).toBe(403);
    expect(add.message).toBe('Chỉ Quản lý được thêm bàn.');
    expect((await errorOf(updateTable('A01', { id: 'A01', area: 'Khu A', seats: 6 }, SERVER))).status).toBe(403);
    expect((await errorOf(deleteTable('B05', SERVER))).status).toBe(403);
    expect(findTableNow('A08')).toBeNull();
  });

  it('[TBL-13] sửa số chỗ 4 -> 6, khu vực: thông tin cập nhật, order đang mở giữ nguyên', async () => {
    const before = await getTableOrder('A04');
    const t = await updateTable('A04', { id: 'A04', area: 'Khu B', seats: '6', note: 'Bàn góc' }, MANAGER);
    expect(t).toMatchObject({ id: 'A04', seats: 6, area: 'Khu B', floor: 'Tầng 2', status: 'SERVING', note: 'Bàn góc' });
    expect(await getTableOrder('A04')).toEqual(before);
  });

  it('[TBL-13] không giảm sức chứa dưới số khách đang ngồi; đổi số bàn chỉ khi bàn Trống', async () => {
    const e = await errorOf(updateTable('A02', { id: 'A02', area: 'Khu A', seats: 2 }, MANAGER));
    expect(e.details.fields.seats).toBe('Tối thiểu 3 chỗ vì bàn đang có 3 khách.');
    expect((await errorOf(updateTable('A03', { id: 'A33', area: 'Khu A', seats: 6 }, MANAGER))).code).toBe('TABLE_IN_USE');
    const renamed = await updateTable('A01', { id: 'A10', area: 'Khu A', seats: 4 }, MANAGER);
    expect(renamed).toMatchObject({ id: 'A10', name: 'Bàn A10', qr: 'QR-BAN-01' });
  });
});
