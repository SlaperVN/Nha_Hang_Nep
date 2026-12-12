// Trang chủ Quản lý / Phục vụ / Khách hàng ở chế độ backend thật: ghép từ các API đã có (không có API "trang chủ" riêng).
//   Quản lý:  GET /reports/dashboard, /tables/map (+ /orders, /tables), /orders, /invoices?from=&to= (hôm nay)
//   Phục vụ:  GET /bookings?date=, /orders, /kitchen/tickets, /invoices?from=&to=
//   Khách:    GET /orders/mine, /settings/public (giờ mở cửa)
// Lệnh phụ lỗi (ví dụ thiếu quyền) thì phần đó để trống, không làm hỏng cả trang; lệnh chính lỗi thì báo lỗi thật của server.
import { request } from './http.js';
import { toOrder, toDashboard, toBooking, toInvoice, toKitchenTickets } from './adapters.js';
import { getTableMap } from './tables.js';
import { loadPublicSettings, openingHoursNow, LAST_ORDER_BEFORE_CLOSE_MINUTES } from './settings.js';
import { orderTableNo } from '../../utils/tableCode.js';

const DAY = 24 * 3600000;
const VN = 7 * 3600000;
export const todayVN = (t = Date.now()) => new Date(t + VN).toISOString().slice(0, 10);
const dayOf = (s) => (s ? new Date(Date.parse(s) + VN).toISOString().slice(0, 10) : '');
const hourOf = (s) => new Date(Date.parse(s) + VN).getUTCHours();
const CLOSED = ['PAID', 'CANCELLED'];
const placeOf = (o) => (o.type === 'TAKEAWAY' ? 'Mang đi' : orderTableNo(o));
const linesOf = (o) => (o.items?.length ? o.items.reduce((s, i) => s + (i.status === 'CANCELLED' ? 0 : i.qty), 0) : o.lineCount ?? 0);
const newestFirst = (a, b) => String(b.createdAt).localeCompare(String(a.createdAt));
const count = (list, st) => list.filter((o) => o.status === st).length;

async function invoicesToday() {
  const t = todayVN();
  const r = await request('GET', `/invoices?from=${t}&to=${t}&limit=100`);
  return (Array.isArray(r) ? r : r?.data ?? []).map(toInvoice);
}
const orders = async () => (await request('GET', '/orders')).map(toOrder);

/** Doanh thu theo giờ (triệu đồng, 1 chữ số thập phân) từ hóa đơn trong ngày. */
export function revenueByHour(invoices = []) {
  const by = new Map();
  for (const i of invoices) {
    if (!i.paidAt) continue;
    const h = hourOf(i.paidAt);
    by.set(h, (by.get(h) ?? 0) + (i.total ?? 0));
  }
  return [...by.entries()].sort((a, b) => a[0] - b[0]).map(([h, v]) => ({ label: `${h}–${h + 1}h`, value: Math.round(v / 100000) / 10 }));
}

export async function getManagerHome() {
  const [dash, tables, list, invoices] = await Promise.all([
    request('GET', '/reports/dashboard').then(toDashboard),
    getTableMap().catch(() => []),
    orders().catch(() => []),
    invoicesToday().catch(() => []),
  ]);
  const t = todayVN();
  const today = list.filter((o) => dayOf(o.createdAt) === t);
  const open = list.filter((o) => !CLOSED.includes(o.status)).sort(newestFirst);
  const ready = open.filter((o) => o.status === 'READY');
  const tableStatus = ['SERVING', 'EMPTY', 'RESERVED', 'CLEANING', 'MAINTENANCE'].map((status) => ({ status, count: tables.filter((x) => x.status === status).length }));
  return {
    updatedAt: new Date().toISOString(),
    stats: {
      revenue: dash.revenue,
      paidOrders: dash.invoices,
      ordersToday: today.length,
      ordersCompleted: count(today, 'PAID'),
      ordersInProgress: open.length || dash.openOrders,
      tablesServing: tables.length ? tables.filter((x) => x.status === 'SERVING').length : dash.tablesServing,
      tablesTotal: tables.length,
      guestsAtTables: tables.reduce((s, x) => s + (x.guests ?? 0), 0),
      guestsToday: today.reduce((s, o) => s + (o.guests ?? 0), 0),
    },
    revenueByHour: revenueByHour(invoices),
    revenueByType: {
      dineIn: invoices.filter((i) => i.orderType !== 'TAKEAWAY').reduce((s, i) => s + i.total, 0),
      takeaway: invoices.filter((i) => i.orderType === 'TAKEAWAY').reduce((s, i) => s + i.total, 0),
    },
    tableStatus,
    tableNote: dash.kitchen.late ? `${dash.kitchen.late} phiếu bếp quá giờ cảnh báo` : '',
    recentOrders: open.slice(0, 4).map((o) => ({ id: o.id, code: o.code, table: placeOf(o), createdAt: o.createdAt, total: o.total, status: o.status })),
    recentOrdersNote: `${open.length} đơn đang xử lý: ${count(open, 'NEW')} mới · ${count(open, 'PREPARING')} đang chế biến · ${ready.length} sẵn sàng`,
    attention: [
      ...ready.slice(0, 3).map((o) => ({ id: `r-${o.id}`, time: o.updatedAt ?? o.createdAt, icon: 'checkDouble', title: `${o.type === 'TAKEAWAY' ? 'Đơn mang đi' : `Bàn ${placeOf(o)}`} đã sẵn sàng`, text: `${o.code} chờ nhân viên nhận món.` })),
      ...(dash.kitchen.late ? [{ id: 'late', time: new Date().toISOString(), icon: 'clock', title: 'Phiếu bếp chờ lâu', text: `${dash.kitchen.late} phiếu quá ngưỡng cảnh báo. Cần ưu tiên.`, tone: 'danger' }] : []),
    ],
    source: 'backend',
  };
}

export async function getServerHome() {
  const t = todayVN();
  const [list, bookings, tickets, invoices] = await Promise.all([
    orders(),
    request('GET', `/bookings?date=${t}`).then((r) => (r ?? []).map(toBooking)).catch(() => []),
    request('GET', '/kitchen/tickets').then(toKitchenTickets).catch(() => []),
    invoicesToday().catch(() => []),
  ]);
  const open = list.filter((o) => !CLOSED.includes(o.status)).sort(newestFirst);
  const unpaid = open.filter((o) => o.status !== 'CANCELLED');
  const ready = open.filter((o) => o.status === 'READY');
  const bk = [...bookings].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const upcoming = bk.filter((b) => b.status === 'BOOKED' && Date.parse(b.at) >= Date.now() - DAY / 48);
  const highlight = ready[0] ?? open.find((o) => o.status === 'COMPLETED') ?? null;
  return {
    updatedAt: new Date().toISOString(),
    area: 'Toàn bộ khu vực',
    stats: {
      bookingsToday: bk.length,
      bookingsNote: `${count(bk, 'CHECKED_IN')} đã nhận bàn · ${upcoming.length} sắp đến · ${count(bk, 'CANCELLED')} hủy`,
      ordersNew: count(open, 'NEW'),
      ordersNewNote: `${open.filter((o) => o.status === 'NEW').reduce((s, o) => s + linesOf(o), 0)} món chờ gửi bếp / bắt đầu`,
      ordersPreparing: count(open, 'PREPARING'),
      ordersPreparingNote: `${count(open, 'PREPARING')} đơn trong bếp`,
      ordersReady: ready.length,
      ordersReadyNote: `${count(open, 'COMPLETED')} đơn đã phục vụ, chờ thanh toán`,
      unpaid: unpaid.length,
      unpaidAmount: unpaid.reduce((s, o) => s + (o.total ?? 0), 0),
    },
    readyNotice: ready[0] ? { orderCode: ready[0].code, table: placeOf(ready[0]), portions: ready[0].readyLines ?? linesOf(ready[0]) } : null,
    bookings: bk.slice(0, 5).map((b) => ({ id: b.code, customer: b.customer.name, at: b.at, table: b.tableName || orderTableNo(b), guests: b.guests, status: b.status })),
    bookingsFooter: `${Math.min(5, bk.length)} / ${bk.length} đặt bàn · ${upcoming.length} lịch hẹn sắp đến`,
    orders: open.slice(0, 6).map((o) => ({
      id: o.id,
      code: o.code,
      table: placeOf(o),
      items: o.items?.length ? o.items.filter((i) => i.status !== 'CANCELLED').map((i) => `${i.qty}× ${i.name}`) : [`${o.lineCount ?? 0} món`],
      at: o.createdAt,
      status: o.status,
    })),
    ordersFooter: `${open.length} đơn đang mở · ${count(open, 'NEW')} mới · ${count(open, 'PREPARING')} đang chế biến · ${ready.length} sẵn sàng`,
    kitchenPulse: tickets.slice(0, 3).map((k) => ({
      id: k.id,
      time: k.enteredAt,
      title: `${k.code} · ${k.orderType === 'TAKEAWAY' ? 'Mang đi' : k.tableName ?? ''}`,
      text: `${k.items.filter((i) => i.status !== 'CANCELLED').length} món · ${k.station ?? 'Bếp'}${k.waitMinutes != null ? ` · chờ ${k.waitMinutes} phút` : ''}`,
      tone: k.alertLevel === 'LATE' ? 'danger' : undefined,
    })),
    payment: {
      unpaidCount: unpaid.length,
      unpaidAmount: unpaid.reduce((s, o) => s + (o.total ?? 0), 0),
      highlight: highlight ? { code: highlight.code, table: highlight.type === 'TAKEAWAY' ? '' : placeOf(highlight), amount: highlight.total, note: highlight.status === 'READY' ? 'Sẵn sàng · Chờ phục vụ' : 'Đã phục vụ · Chờ thanh toán' } : null,
      paidCount: invoices.length,
      paidAmount: invoices.reduce((s, i) => s + i.total, 0),
    },
    source: 'backend',
  };
}

const minus = (hhmm, m) => {
  const [h, mm] = hhmm.split(':').map(Number);
  const t = h * 60 + mm - m;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};

export async function getCustomerHome() {
  const [mine] = await Promise.all([request('GET', '/orders/mine'), loadPublicSettings()]);
  const list = (mine ?? []).map(toOrder).sort(newestFirst);
  const active = list.find((o) => !CLOSED.includes(o.status)) ?? null;
  const { open, close } = openingHoursNow();
  return {
    activeOrder: active
      ? { id: active.id, code: active.code, orderType: active.type, createdAt: active.createdAt, pickupAt: active.pickupAt ?? null, portions: linesOf(active), total: active.total, paymentStatus: active.paymentStatus ?? 'UNPAID', status: active.status }
      : null,
    openingHours: `Mở cửa ${open}–${close}`,
    lastOrderTime: minus(close, LAST_ORDER_BEFORE_CLOSE_MINUTES),
    source: 'backend',
  };
}
