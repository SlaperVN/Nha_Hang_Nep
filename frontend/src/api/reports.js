// Dashboard và báo cáo vận hành (ADMIN-05) — chỉ Quản lý (Phục vụ gọi: 403, TC-ADM-03).
// Dự kiến backend: GET /reports/dashboard   GET /reports?from=&to=&group=day|week|month
// Quy ước: đơn bị gộp bàn (Đã hủy kèm mergedInto) KHÔNG tính vào số đơn hủy (xem TIEN-DO.md).
import { ApiError, mockRequest } from './client.js';
import { readPlaced, kitchenTicketsFromOrders } from './orders.js';
import { invoicesNow } from './payments.js';
import { allTablesNow } from './tables.js';
import { now } from './clock.js';
import { historyInvoices } from '../mock/reportHistory.js';
import { seedOrders } from '../mock/orders.js';
import { isRealApi } from './apiMode.js';
import * as realManager from './real/manager.js';

const dayOf = (iso) => new Date(Date.parse(iso) + 7 * 3600000).toISOString().slice(0, 10);

function requireManager(actor) {
  if (actor?.role !== 'MANAGER') throw new ApiError(403, 'FORBIDDEN', 'Chỉ Quản lý xem dashboard và báo cáo.');
}

const allInvoices = () => [...historyInvoices, ...invoicesNow()];
/** Đơn thật (không tính đơn nguồn đã gộp vào đơn khác). */
const realOrders = () => [...readPlaced(), ...seedOrders].filter((o) => !o.mergedInto);

/** Chỉ số hôm nay: doanh thu, số đơn, bàn đang phục vụ, nhịp độ bếp (TC-ADM-01). */
/**
 * Khoảng ngày mặc định của trang Báo cáo (F2).
 * Mô phỏng: 01–28/10/2026 (khớp dữ liệu mẫu). Backend thật: 30 ngày gần nhất tới hôm nay, theo giờ Việt Nam.
 */
export function defaultReportRange(nowMs = Date.now()) {
  if (!isRealApi()) return { from: '2026-10-01', to: '2026-10-28', group: 'day' };
  const day = (t) => new Date(t + 7 * 3600000).toISOString().slice(0, 10);
  return { from: day(nowMs - 29 * 24 * 3600000), to: day(nowMs), group: 'day' };
}

/** Xuất Excel doanh thu (chỉ backend thật: GET /reports/revenue/export). */
export function exportRevenue(actor) {
  if (!isRealApi()) return Promise.reject(new ApiError(501, 'MOCK_NO_EXPORT', 'Chế độ mô phỏng không xuất file Excel.'));
  if (actor && actor.role !== 'MANAGER') return Promise.reject(new ApiError(403, 'FORBIDDEN', 'Chỉ Quản lý được xuất báo cáo.'));
  return realManager.exportRevenueExcel();
}

export function getDashboard(actor) {
  if (isRealApi()) return realManager.getDashboard(); /* 2B */
  return mockRequest(() => {
    requireManager(actor);
    const today = dayOf(now().toISOString());
    const inv = allInvoices().filter((i) => dayOf(i.paidAt) === today);
    const orders = readPlaced().filter((o) => dayOf(o.createdAt) === today);
    const tables = allTablesNow();
    const tickets = kitchenTicketsFromOrders();
    const waits = tickets.filter((t) => t.status !== 'READY').map((t) => (now().getTime() - Date.parse(t.enteredAt)) / 60000);
    return {
      revenue: inv.reduce((s, i) => s + i.total, 0),
      invoices: inv.length,
      orders: orders.filter((o) => !o.mergedInto).length,
      cancelled: orders.filter((o) => o.status === 'CANCELLED' && !o.mergedInto).length,
      merged: orders.filter((o) => o.mergedInto).length,
      tablesServing: tables.filter((t) => ['SERVING', 'WAITING_PAYMENT'].includes(t.status)).length,
      tablesTotal: tables.length,
      kitchen: {
        waiting: tickets.filter((t) => t.status === 'NEW').length,
        cooking: tickets.filter((t) => t.status === 'PREPARING').length,
        ready: tickets.filter((t) => t.status === 'READY').length,
        late: waits.filter((m) => m > 15).length,
        avgWait: waits.length ? Math.round(waits.reduce((s, m) => s + m, 0) / waits.length) : 0,
      },
    };
  });
}

function periodKey(day, group) {
  if (group === 'month') return day.slice(0, 7);
  if (group === 'week') {
    const d = new Date(`${day}T00:00:00Z`);
    const monday = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 86400000);
    return `Tuần từ ${monday.toISOString().slice(0, 10)}`;
  }
  return day;
}

/**
 * Báo cáo theo khoảng ngày (yyyy-MM-dd, gồm cả hai đầu): doanh thu theo ngày/tuần/tháng, món bán chạy,
 * số đơn theo trạng thái (TC-ADM-02). Không có dữ liệu: empty = true ("Không có dữ liệu").
 */
export function getReport({ from, to, group = 'day' } = {}, actor) {
  if (isRealApi()) return realManager.getReport({ from, to, group }); /* 2B */
  return mockRequest(() => {
    requireManager(actor);
    if (!from || !to || from > to) throw new ApiError(400, 'RANGE_INVALID', 'Chọn khoảng thời gian hợp lệ (từ ngày không sau đến ngày).');
    const inRange = (iso) => {
      const d = dayOf(iso);
      return d >= from && d <= to;
    };
    const inv = allInvoices().filter((i) => inRange(i.paidAt));
    const series = new Map();
    for (const i of inv) {
      const k = periodKey(dayOf(i.paidAt), group);
      const cur = series.get(k) ?? { period: k, revenue: 0, invoices: 0 };
      cur.revenue += i.total;
      cur.invoices += 1;
      series.set(k, cur);
    }
    const dishes = new Map();
    for (const i of inv) {
      for (const it of i.items) {
        const cur = dishes.get(it.name) ?? { name: it.name, qty: 0, revenue: 0 };
        cur.qty += it.qty;
        cur.revenue += it.qty * it.price;
        dishes.set(it.name, cur);
      }
    }
    // Số đơn theo trạng thái: đơn trong kho (đang mở/đã trả/đã hủy) + đơn lịch sử đã thanh toán.
    const byStatus = { NEW: 0, PREPARING: 0, READY: 0, COMPLETED: 0, PAID: 0, CANCELLED: 0 };
    for (const o of realOrders().filter((x) => inRange(x.createdAt))) byStatus[o.status] = (byStatus[o.status] ?? 0) + 1;
    byStatus.PAID += inv.filter((i) => i.history).length;
    const merged = [...readPlaced(), ...seedOrders].filter((o) => o.mergedInto && inRange(o.createdAt)).length;
    const totalOrders = Object.values(byStatus).reduce((s, n) => s + n, 0);
    return {
      from,
      to,
      group,
      revenue: inv.reduce((s, i) => s + i.total, 0),
      invoices: inv.length,
      series: [...series.values()].sort((a, b) => a.period.localeCompare(b.period)),
      topDishes: [...dishes.values()].sort((a, b) => b.qty - a.qty || b.revenue - a.revenue).slice(0, 5),
      byStatus,
      mergedExcluded: merged,
      totalOrders,
      empty: inv.length === 0 && totalOrders === 0,
    };
  });
}
