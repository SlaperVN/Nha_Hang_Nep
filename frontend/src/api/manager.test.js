import { beforeEach, describe, expect, it } from 'vitest';
import { getDashboard, getReport } from './reports.js';
import { createStaff, setStaffLocked, updateStaff, updateRestaurantConfig } from './staff.js';
import { login, checkSessionNow } from './auth.js';
import { cancelItem, cancelOrder, getAllOrders, startTicket, getStaffOrder } from './kitchen.js';
import { placeTableOrder, newIdempotencyKey, kitchenTicketsFromOrders, itemsTotal } from './orders.js';
import { mergeTables } from './tableOps.js';
import { getAuditLog } from './audit.js';
import { findTableNow } from './tables.js';

const MANAGER = { id: 'u-quanly01', fullName: 'Phạm Thu Hà', role: 'MANAGER' };
const SERVER = { id: 'u-phucvu01', fullName: 'Trần Minh Khang', role: 'SERVER' };
const COOK = { id: 'u-daubep01', fullName: 'Lê Hoàng Nam', role: 'KITCHEN' };

async function errorOf(p) {
  try {
    await p;
  } catch (e) {
    return e;
  }
  throw new Error('Mong đợi có lỗi');
}

beforeEach(() => localStorage.clear());

describe('ADMIN-05 · Dashboard và báo cáo', () => {
  it('[ADM-01] dashboard có doanh thu, tổng số đơn, số bàn đang phục vụ, nhịp độ bếp', async () => {
    const d = await getDashboard(MANAGER);
    expect(d).toMatchObject({ revenue: expect.any(Number), orders: expect.any(Number), tablesServing: 8, tablesTotal: 12 });
    expect(d.kitchen).toMatchObject({ waiting: expect.any(Number), cooking: expect.any(Number), late: 1 });
  });

  it('[ADM-02] báo cáo tháng 10: doanh thu, món bán chạy khớp dữ liệu; khoảng không có dữ liệu', async () => {
    const r = await getReport({ from: '2026-10-01', to: '2026-10-27', group: 'week' }, MANAGER);
    expect(r.invoices).toBe(54);
    expect(r.series.reduce((s, x) => s + x.revenue, 0)).toBe(r.revenue);
    expect(r.topDishes[0].qty).toBeGreaterThanOrEqual(r.topDishes[1].qty);
    const month = await getReport({ from: '2026-10-01', to: '2026-10-31', group: 'month' }, MANAGER);
    expect(month.series.map((x) => x.period)).toEqual(['2026-10']);
    const empty = await getReport({ from: '2026-09-01', to: '2026-09-30' }, MANAGER);
    expect(empty).toMatchObject({ empty: true, revenue: 0, invoices: 0 });
  });

  it('[ADM-03] phục vụ gọi dashboard và báo cáo: 403', async () => {
    expect((await errorOf(getDashboard(SERVER))).status).toBe(403);
    expect((await errorOf(getReport({ from: '2026-10-01', to: '2026-10-28' }, SERVER))).status).toBe(403);
  });

  it('đơn gộp bàn (Đã hủy kèm mergedInto) không tính vào số đơn hủy', async () => {
    await mergeTables('B06', 'B01', SERVER);
    const d = await getDashboard(MANAGER);
    expect(d).toMatchObject({ cancelled: 0, merged: 1 });
    const r = await getReport({ from: '2026-10-28', to: '2026-10-28' }, MANAGER);
    expect(r.byStatus.CANCELLED).toBe(0);
    expect(r.mergedExcluded).toBe(1);
  });
});

describe('ADMIN-07/08 · Nhân sự, cấu hình', () => {
  const chef = { fullName: 'Ngô Bảo Châu', username: 'daubep03', email: 'daubep03@nep.example', phone: '0911222333', role: 'KITCHEN', password: 'Abc@12345' };

  it('[ADM-17] tạo tài khoản Đầu bếp rồi đăng nhập đúng vai trò', async () => {
    await createStaff(chef, MANAGER);
    const { user } = await login({ identifier: 'daubep03', password: 'Abc@12345' });
    expect(user).toMatchObject({ role: 'KITCHEN', fullName: 'Ngô Bảo Châu' });
    expect((await errorOf(createStaff(chef, MANAGER))).details.fields.username).toBe('Tên đăng nhập daubep03 đã tồn tại.');
    expect((await errorOf(createStaff(chef, SERVER))).status).toBe(403);
  });

  it('[ADM-18] khóa tài khoản: phiên đang dùng bị vô hiệu (401), không đăng nhập lại được', async () => {
    expect(checkSessionNow('u-phucvu01')).toBe(true);
    await setStaffLocked('u-phucvu01', true, MANAGER);
    expect(() => checkSessionNow('u-phucvu01')).toThrow(expect.objectContaining({ status: 401 }));
    expect((await errorOf(login({ identifier: 'phucvu01', password: 'Abc@12345' }))).code).toBe('ACCOUNT_DISABLED');
  });

  it('[ADM-19] không khóa hoặc hạ vai trò Quản lý cuối cùng', async () => {
    expect((await errorOf(setStaffLocked('u-quanly01', true, MANAGER))).code).toBe('LAST_MANAGER');
    expect((await errorOf(updateStaff('u-quanly01', { role: 'SERVER' }, MANAGER))).code).toBe('LAST_MANAGER');
  });

  it('[ADM-16] cấu hình nhà hàng lưu được; giờ đóng trước giờ mở bị từ chối', async () => {
    const ok = await updateRestaurantConfig({ name: 'Nếp', address: '28 Vườn Gạo', open: '10:00', close: '22:30', prepMinutes: 20, waitAlertMinutes: 15 }, MANAGER);
    expect(ok).toMatchObject({ open: '10:00', prepMinutes: 20 });
    const e = await errorOf(updateRestaurantConfig({ name: 'Nếp', address: 'x', open: '22:00', close: '10:00', prepMinutes: 20, waitAlertMinutes: 15 }, MANAGER));
    expect(e.details.fields.time).toBe('Giờ đóng cửa phải sau giờ mở cửa.');
  });
});

describe('ADMIN-02/10 · Đơn và hủy', () => {
  const order = async (table = 'A05') =>
    (await placeTableOrder({ tableId: table, items: [{ dishId: 'm-com-nieu', qty: 2 }, { dishId: 'm-che-sen', qty: 1 }] }, { idempotencyKey: newIdempotencyKey() })).order;

  it('[MGMT-01] lọc đơn theo trạng thái; tìm theo mã đơn hoặc số bàn', async () => {
    const all = await getAllOrders({}, MANAGER);
    for (const st of ['NEW', 'PREPARING', 'READY', 'PAID']) {
      const list = await getAllOrders({ status: st }, MANAGER);
      expect(list.length).toBeGreaterThan(0);
      expect(list.every((o) => o.status === st)).toBe(true);
    }
    expect((await getAllOrders({ q: '#041' }, MANAGER)).map((o) => o.code)).toEqual(['#041']);
    expect((await getAllOrders({ q: 'A03' }, MANAGER)).map((o) => o.code)).toEqual(['#041']);
    expect(all.length).toBeGreaterThan(5);
  });

  it('[MGMT-03] chi tiết đơn: bàn, món, số lượng, giá, trạng thái từng món', async () => {
    const o = await getStaffOrder('o-k041');
    expect(o.table).toBe('A03');
    expect(o.items.map((i) => [i.name, i.qty, i.price, i.status])).toEqual([
      ['Gỏi cuốn tôm vườn', 2, 128000, 'READY'],
      ['Cá chẽm nướng lá chuối', 1, 268000, 'COOKING'],
      ['Cơm niêu sườn nướng', 1, 198000, 'COOKING'],
    ]);
  });

  it('[MGMT-10] hủy món chưa chế biến (Mới) có lý do: Đã hủy, tổng tiền tính lại', async () => {
    const o = await order();
    const before = itemsTotal(o);
    const after = await cancelItem(o.id, o.items[1].id, 'Khách đổi ý', SERVER);
    expect(after.items[1]).toMatchObject({ status: 'CANCELLED', cancelReason: 'Khách đổi ý' });
    expect(itemsTotal(after)).toBe(before - 68000);
  });

  it('[MGMT-11] hủy món đã nấu: phục vụ bị chặn (403); Quản lý được, món Đã hủy, ghi hao hụt', async () => {
    const o = await order();
    await startTicket(o.id, 1, COOK);
    expect((await errorOf(cancelItem(o.id, o.items[0].id, 'Món lỗi', SERVER))).status).toBe(403);
    const after = await cancelItem(o.id, o.items[0].id, 'Món lỗi', MANAGER);
    expect(after.items[0]).toMatchObject({ status: 'CANCELLED', waste: { qty: 2, value: 396000 } });
    const log = await getAuditLog({ type: 'CANCEL' }, MANAGER);
    expect(log[0].text).toContain('Hủy 2 Cơm niêu sườn nướng');
    expect(log[0].text).toContain('ghi hao hụt');
  });

  it('[MGMT-12] Quản lý hủy toàn bộ đơn có lý do: đơn và mọi món Đã hủy; bếp thấy cảnh báo, dừng chế biến', async () => {
    expect((await errorOf(cancelOrder('o-k041', 'Khách bỏ về', SERVER))).status).toBe(403);
    expect((await errorOf(cancelOrder('o-k041', ' ', MANAGER))).code).toBe('REASON_REQUIRED');
    const o = await cancelOrder('o-k043', 'Khách bỏ về', MANAGER);
    expect(o.status).toBe('CANCELLED');
    expect(o.items.every((i) => i.status === 'CANCELLED')).toBe(true);
    const t = kitchenTicketsFromOrders().find((x) => x.orderId === 'o-k043');
    expect(t).toMatchObject({ cancelledWhole: true });
    expect(t.alert).toContain('đã hủy toàn bộ đơn · Lý do: Khách bỏ về');
    expect(findTableNow('A04').status).toBe('CLEANING');
  });
});
