// API trang chủ theo vai trò (mô phỏng). Dự kiến backend:
//   GET /dashboard/manager   GET /dashboard/server   GET /kitchen/tickets   GET /me/home
import { mockRequest } from './client.js';
import { kitchenTicketsFromOrders } from './orders.js';
import {
  managerHome,
  serverHome,
  kitchenHome,
  customerHome,
  shift,
  MOCK_NOW,
} from '../mock/dashboards.js';
import { isRealApi } from './apiMode.js';
import * as realKitchen from './real/kitchen.js';
import * as realHome from './real/home.js';

export function getShift() {
  return mockRequest(() => shift, { delay: 0 });
}

export function getManagerHome(opts = {}) {
  if (isRealApi()) return realHome.getManagerHome();
  return mockRequest(
    () =>
      opts.forceEmpty
        ? { ...managerHome, stats: { ...managerHome.stats, revenue: 0, paidOrders: 0, ordersToday: 0 }, recentOrders: [], attention: [] }
        : managerHome,
    opts,
  );
}

export function getServerHome(opts = {}) {
  if (isRealApi()) return realHome.getServerHome();
  return mockRequest(() => (opts.forceEmpty ? { ...serverHome, orders: [], bookings: [] } : serverHome), opts);
}

export function getKitchenBoard(opts = {}) {
  // Backend thật: phiếu từ GET /kitchen/tickets, giờ hiện tại là giờ thật (thời gian chờ tính theo giờ backend ghi).
  if (isRealApi()) return realKitchen.getTickets().then((tickets) => ({ ...kitchenHome, now: new Date().toISOString(), tickets })); /* 2B */
  return mockRequest(
    () => ({
      ...kitchenHome,
      now: MOCK_NOW,
      // Phiếu bếp lấy từ kho đơn (đơn mẫu đang mở + đơn khách/nhân viên vừa đặt) — không còn dữ liệu tĩnh.
      tickets: opts.forceEmpty ? [] : kitchenTicketsFromOrders(),
    }),
    opts,
  );
}

/** Đầu bếp chuyển trạng thái phiếu: NEW -> PREPARING -> READY (không bỏ bước, không quay ngược). */
export function updateTicketStatus(ticket, nextStatus) {
  const flow = { NEW: 'PREPARING', PREPARING: 'READY' };
  return mockRequest(() => {
    if (flow[ticket.status] !== nextStatus) {
      throw new Error('Không thể chuyển trạng thái này.');
    }
    const itemStatus = nextStatus === 'PREPARING' ? 'COOKING' : 'READY';
    return {
      ...ticket,
      status: nextStatus,
      readyAt: nextStatus === 'READY' ? MOCK_NOW : ticket.readyAt,
      items: ticket.items.map((i) => (i.status === 'CANCELLED' ? i : { ...i, status: itemStatus })),
    };
  }, { delay: 250 });
}

export function getCustomerHome(opts = {}) {
  if (isRealApi()) return realHome.getCustomerHome();
  return mockRequest(() => (opts.forceEmpty ? { ...customerHome, activeOrder: null } : customerHome), opts);
}
