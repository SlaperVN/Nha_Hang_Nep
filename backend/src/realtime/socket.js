import { Server } from 'socket.io';
import { verifyAccessToken } from '../shared/jwt.js';
import { eventBus, EVENTS } from './event-bus.js';
import { env } from '../config/env.js';

let io = null;

export function initSocket(httpServer) {
  io = new Server(httpServer, {
    cors: { origin: env.FRONTEND_URL, credentials: true },
  });

  // Xác thực JWT khi kết nối Socket
  io.use((socket, next) => {
    const token = socket.handshake.auth.token;
    if (!token) return next(new Error('Thiếu token'));
    try {
      const decoded = verifyAccessToken(token);
      socket.user = decoded;
      next();
    } catch (err) {
      next(new Error('Token không hợp lệ'));
    }
  });

  io.on('connection', (socket) => {
    // Tự động join room theo Role (VD: ROLE_DAU_BEP, ROLE_PHUC_VU)
    socket.join(`ROLE_${socket.user.role}`);
    console.log(`[Socket] Kết nối: User ${socket.user.sub} (${socket.user.role})`);
  });

  // LẮNG NGHE EVENT BUS & PHÁT XUỐNG CLIENT
  
  // Khi có phiếu bếp mới -> Báo cho màn hình Bếp
  eventBus.on(EVENTS.KITCHEN_TICKET_CREATED, (data) => {
    io.to('ROLE_DAU_BEP').emit('kitchen:newTicket', data);
  });

  // Khi bếp báo món xong -> Báo cho màn hình Phục vụ
  eventBus.on(EVENTS.ITEM_READY, (data) => {
    io.to('ROLE_PHUC_VU').emit('item:ready', data);
  });

  // Món đã phục vụ -> cập nhật màn Phục vụ/Quản lý
  eventBus.on(EVENTS.ITEM_SERVED, (data) => {
    io.to('ROLE_PHUC_VU').to('ROLE_QUAN_LY').emit('item:served', data);
  });

  // Thanh toán xong -> cập nhật đơn/hóa đơn
  eventBus.on(EVENTS.PAYMENT_COMPLETED, (data) => {
    io.to('ROLE_PHUC_VU').to('ROLE_QUAN_LY').to('ROLE_THU_NGAN').emit('payment:completed', data);
  });

  // Bàn đã được giải phóng -> cập nhật sơ đồ bàn
  eventBus.on(EVENTS.TABLE_FREED, (data) => {
    io.to('ROLE_PHUC_VU').to('ROLE_QUAN_LY').to('ROLE_THU_NGAN').emit('table:freed', data);
  });

  // Đơn mới (kể cả khách tự đặt) -> báo Phục vụ và Quản lý (ĐX-C)
  eventBus.on(EVENTS.ORDER_CREATED, (data) => {
    io.to('ROLE_PHUC_VU').to('ROLE_QUAN_LY').emit('order:created', data);
  });

  // Đơn/món đổi (khách hủy đơn, hủy/sửa/thêm món...) -> cập nhật màn đơn của Phục vụ, Quản lý, Bếp, Thu ngân
  eventBus.on(EVENTS.ORDER_UPDATED, (data) => {
    io.to('ROLE_PHUC_VU').to('ROLE_QUAN_LY').to('ROLE_DAU_BEP').to('ROLE_THU_NGAN').emit('order:updated', data);
  });

  // Bàn đổi trạng thái (mọi nguyên nhân, kể cả trigger trong DB) -> cập nhật sơ đồ bàn (ĐX-E)
  eventBus.on(EVENTS.TABLE_CHANGED, (data) => {
    io.to('ROLE_PHUC_VU').to('ROLE_QUAN_LY').emit('table:changed', data);
  });

  return io;
}

export function getIO() {
  if (!io) throw new Error('Socket chưa được khởi tạo');
  return io;
}