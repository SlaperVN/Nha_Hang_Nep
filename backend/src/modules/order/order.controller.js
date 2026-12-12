import * as orderService from './order.service.js';
import { AppError } from '../../shared/app-error.js';
import { sendSuccess } from '../../shared/response.js';
import { verifyAccessToken } from '../../shared/jwt.js';
import { query } from '../../database/with-tx.js';

// ĐX-5: khách đã đăng nhập đặt tại bàn bằng Table Token có thể gửi thêm access token của mình
// ở header X-Customer-Token để đơn gắn vào tài khoản (xuất hiện trong /orders/mine).
// Token sai hoặc không phải khách thì bỏ qua và đơn vẫn tạo như khách ẩn danh.
async function customerIdFromHeader(req) {
  const raw = req.headers['x-customer-token'];
  if (!raw) return null;
  try {
    const p = verifyAccessToken(String(raw).replace(/^Bearer\s+/i, ''));
    if (p.role !== 'KHACH') return null;
    const { rows } = await query('SELECT da_thu_hoi FROM phien_dang_nhap WHERE ma_phien = $1', [p.sid]);
    return rows[0] && !rows[0].da_thu_hoi ? p.sub : null;
  } catch { return null; }
}

export async function createOrder(req, res, next) {
  try {
    // Lấy Idempotency-Key từ Header (nếu client gửi)
    const idempotencyKey = req.headers['idempotency-key'];
    
    // Context: Nếu là khách (table token) thì userId = null, ngược lại là nhân viên
    const ctx = {
      userId: req.user ? req.user.userId : null,
      guest: !!req.table, // khách ngồi bàn (Table Token), dùng để báo phục vụ khi gọi thêm món
    };

    // Nếu là khách, ghi đè ma_ban từ Table Token (không tin body)
    if (req.table) {
      const cid = await customerIdFromHeader(req);
      if (cid) ctx.userId = cid;
      req.body.ma_ban = req.table.maBan;
      req.body.loai_don = 'TAI_BAN'; // Khách chỉ được đặt tại bàn
    }

    // Khách đã đăng nhập chỉ được đặt mang đi/giao hàng; đặt tại bàn phải quét QR (Table Token).
    if (req.user?.role === 'KHACH' && req.body.loai_don === 'TAI_BAN') {
      throw AppError.forbidden('Khách đặt tại bàn bằng cách quét mã QR trên bàn', 'USE_TABLE_QR');
    }
    const result = await orderService.createOrder(req.body, ctx, idempotencyKey);
    sendSuccess(res, result, 201);
  } catch (err) {
    next(err);
  }
}

export async function getOrders(req, res, next) {
  try {
    sendSuccess(res, await orderService.getOrders(req.query));
  } catch (err) {
    next(err);
  }
}

export async function getMyOrders(req, res, next) {
  try {
    sendSuccess(res, await orderService.getMyOrders(req.user.userId));
  } catch (err) { next(err); }
}

export async function getOrderById(req, res, next) {
  try {
    sendSuccess(res, await orderService.getOrderById(parseInt(req.params.id), req.user));
  } catch (err) {
    next(err);
  }
}

export async function confirmOrder(req, res, next) {
  try {
    const result = await orderService.confirmOrder(parseInt(req.params.id), req.user.userId);
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
}

// Phục vụ xác nhận món đã ra bàn
export async function serveItem(req, res, next) {
  try {
    const itemId = parseInt(req.params.itemId);
    const result = await orderService.serveItem(itemId, req.user.userId);
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
}

export async function cancelOrder(req, res, next) {
  try {
    sendSuccess(res, await orderService.cancelOrder(parseInt(req.params.id), req.body?.ly_do, req.actor));
  } catch (err) { next(err); }
}

export async function cancelItem(req, res, next) {
  try {
    sendSuccess(res, await orderService.cancelItem(parseInt(req.params.itemId), req.body?.ly_do, req.actor));
  } catch (err) { next(err); }
}

export async function updateItemQuantity(req, res, next) {
  try {
    sendSuccess(res, await orderService.updateItemQuantity(parseInt(req.params.itemId), req.body.so_luong, req.actor));
  } catch (err) { next(err); }
}

export async function addItems(req, res, next) {
  try {
    sendSuccess(res, await orderService.addItems(parseInt(req.params.id), req.body.items, req.actor), 201);
  } catch (err) { next(err); }
}

export async function applyCoupon(req, res, next) {
  try {
    const result = await orderService.applyCoupon(parseInt(req.params.id), req.body.code, req.user.userId);
    sendSuccess(res, result);
  } catch (err) { next(err); }
}

export async function removeCoupon(req, res, next) {
  try {
    const result = await orderService.removeCoupon(parseInt(req.params.id), req.user.userId);
    sendSuccess(res, result);
  } catch (err) { next(err); }
}