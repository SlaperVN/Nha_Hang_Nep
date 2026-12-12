import * as repo from './table.repository.js';
import { AppError } from '../../shared/app-error.js';
import { withTx, query } from '../../database/with-tx.js';
import { signTableToken } from '../../shared/table-jwt.js';
import * as orderRepo from '../order/order.repository.js';

export async function getTableMap(role) {
  return await repo.getTableMap(role);
}

export async function processGuestQr(token) {
  // 1. Tìm bàn từ mã QR
  const table = await repo.findQrToken(token);
  if (!table) throw AppError.notFound('Mã QR không hợp lệ hoặc đã hết hạn');
  
  if (table.trang_thai_ban === 'BAO_TRI') {
    throw AppError.forbidden('Bàn đang bảo trì', 'TABLE_UNAVAILABLE');
  }

  // 2. Kiểm tra xem bàn có đơn đang mở không
  const existingOrderId = await repo.getOpenOrder(table.ma_ban);

  // 3. Sinh Table Token
  const tableToken = signTableToken(table.ma_ban);

  return {
    table_token: tableToken,
    ma_ban: table.ma_ban,
    ten_ban: table.ten_ban,
    existing_order_id: existingOrderId
  };
}

// Khách (table token) xem đơn đang mở của chính bàn mình. Chỉ đọc.
export async function getTableSessionOrder(maBan) {
  const maDonHang = await repo.getOpenOrder(maBan);
  if (!maDonHang) return { order: null, items: [] };
  const order = await orderRepo.getOrderById(maDonHang);
  const items = await repo.getOrderLines(maDonHang);
  return { order, items };
}

export async function callStaff(maBan, userId) {
  await withTx({ userId }, async (client) => {
    await repo.callStaff(maBan, client);
  });
  return { ok: true };
}

export async function transferOrder(maDonHang, maBanDich, userId) {
  return await withTx({ userId }, async (client) => {
    await client.query('SELECT fn_chuyen_ban($1, $2, $3)', [maDonHang, maBanDich, userId]);
    return { ok: true };
  });
}

export async function mergeOrders(maDonNguon, maDonDich, userId) {
  return await withTx({ userId }, async (client) => {
    await client.query('SELECT fn_gop_ban($1, $2, $3)', [maDonNguon, maDonDich, userId]);
    return { ok: true };
  });
}

/**
 * Khách quét QR bàn và bấm "Nhận bàn": bàn CON_TRONG -> DANG_PHUC_VU ngay cả khi chưa có nhân viên.
 * UPDATE có điều kiện (nguyên tử): hai người quét cùng lúc chỉ một người nhận được.
 * Không đặt món sau QR_NHAN_CHO_PHUT phút thì bàn tự nhả (xem fn_nha_ban_nhan_cho_qua_han).
 */
export async function claimTable(maBan) {
  return await withTx({}, async (client) => {
    const { rows: [cf] } = await client.query(`SELECT fn_cau_hinh_so('PHUC_VU_GOI_MON_DAU', 0)::int AS v`);
    if (cf.v === 1) {
      const { rows: [t] } = await client.query('SELECT trang_thai_ban FROM ban_an WHERE ma_ban = $1', [maBan]);
      if (t?.trang_thai_ban === 'CON_TRONG') throw new AppError('Bàn chưa có khách: vui lòng gọi nhân viên phục vụ dẫn vào bàn và gọi món lần đầu.', 409, 'WAITER_FIRST_ORDER');
    }
    const { rows } = await client.query(
      `UPDATE ban_an SET trang_thai_ban = 'DANG_PHUC_VU', thoi_gian_nhan_cho = now()
        WHERE ma_ban = $1 AND trang_thai_ban = 'CON_TRONG'
          AND NOT EXISTS (SELECT 1 FROM don_hang d WHERE d.ma_ban = ban_an.ma_ban
                           AND d.trang_thai_don NOT IN ('DA_THANH_TOAN','DA_HUY','DA_GOP'))
        RETURNING ma_ban, ten_ban, thoi_gian_nhan_cho`, [maBan]);
    if (rows[0]) {
      const { rows: [c] } = await client.query(`SELECT fn_cau_hinh_so('QR_NHAN_CHO_PHUT', 10)::int AS phut`);
      return { ...rows[0], da_nhan: true, giu_cho_phut: c.phut };
    }
    const { rows: [b] } = await client.query('SELECT ten_ban, trang_thai_ban, thoi_gian_nhan_cho FROM ban_an WHERE ma_ban = $1', [maBan]);
    if (!b) throw AppError.notFound('Không tìm thấy bàn');
    if (b.trang_thai_ban === 'DA_DAT_TRUOC') throw new AppError('Bàn đã được đặt trước', 409, 'TABLE_RESERVED');
    if (b.trang_thai_ban === 'BAO_TRI') throw new AppError('Bàn đang bảo trì', 403, 'TABLE_UNAVAILABLE');
    if (b.trang_thai_ban === 'CHO_DON_DEP') throw new AppError('Bàn đang được dọn, vui lòng chờ giây lát', 409, 'TABLE_CLEANING');
    throw new AppError('Bàn đã có người', 409, 'TABLE_OCCUPIED');
  });
}

/** Gọi định kỳ từ server.js: nhả bàn chỉ-nhận-chỗ quá hạn. */
export async function releaseStaleClaims() {
  const { rows: [r] } = await query('SELECT fn_nha_ban_nhan_cho_qua_han() AS n');
  return r.n;
}
