// API bàn (mô phỏng) — phần đọc/ghi danh sách bàn. Thao tác nghiệp vụ (đổi trạng thái, chuyển, gộp, thêm/sửa/xóa) ở tableOps.js.
// Dự kiến backend:
//   GET /qr/:code          -> bàn theo mã QR (404 nếu mã không hợp lệ) — không cần đăng nhập (BR-17)
//   GET /tables            -> danh sách bàn
import { ApiError, mockRequest, mockStore } from './client.js';
import { seedTables } from '../mock/tables.js';
import { isRealApi } from './apiMode.js';
import * as realTables from './real/tables.js';

export const TABLES_KEY = 'tables';

/** Danh sách bàn hiện tại. Kho lưu cả danh sách (để thêm/xóa bàn); bản cũ dạng { id: ghi đè } vẫn đọc được. */
export function allTablesNow() {
  const stored = mockStore.get(TABLES_KEY, null);
  if (Array.isArray(stored)) return stored;
  if (stored && typeof stored === 'object') return seedTables.map((t) => (stored[t.id] ? { ...t, ...stored[t.id] } : t));
  return seedTables;
}

export function writeTables(list) {
  mockStore.set(TABLES_KEY, list);
}

export function findTableNow(id) {
  return allTablesNow().find((t) => t.id === id) ?? null;
}

/** Ghi đè một số trường của bàn. */
export function patchTableNow(id, patch) {
  writeTables(allTablesNow().map((t) => (t.id === id ? { ...t, ...patch } : t)));
}

/** Bàn theo mã QR. Mã không tồn tại: 404 QR_INVALID (TC-MENU-02). */
export function getTableByQr(code = '') {
  if (isRealApi()) return realTables.getTableByQr(code); /* 2B */
  return mockRequest(() => {
    const table = allTablesNow().find((t) => t.qr.toUpperCase() === code.trim().toUpperCase());
    if (!table) throw new ApiError(404, 'QR_INVALID', 'Mã QR không hợp lệ hoặc đã hết hiệu lực.');
    return table;
  });
}

/** Giữ chỗ khi khách tự nhận bàn mà chưa gọi món (mô phỏng; backend thật trả giu_cho_phut). */
export const CLAIM_HOLD_MINUTES = 10; // = QR_NHAN_CHO_PHUT mặc định của backend v5
const CLAIM_BLOCK = {
  SERVING: [409, 'TABLE_OCCUPIED', 'Bàn đã có người.'],
  WAITING_PAYMENT: [409, 'TABLE_OCCUPIED', 'Bàn đã có người.'],
  RESERVED: [409, 'TABLE_RESERVED', 'Bàn đã được đặt trước.'],
  CLEANING: [409, 'TABLE_CLEANING', 'Bàn đang dọn.'],
  MAINTENANCE: [403, 'TABLE_UNAVAILABLE', 'Bàn đang tạm ngưng phục vụ.'],
};

/** Khách vãng lai tự nhận bàn trống bằng QR (không cần nhân viên). Thành công: bàn Đang phục vụ, giữ chỗ N phút nếu chưa gọi món. */
export function claimTable(tableId) {
  if (isRealApi()) return realTables.claimTable(tableId);
  return mockRequest(() => {
    const table = findTableNow(tableId);
    if (!table) throw new ApiError(404, 'QR_INVALID', 'Mã QR không hợp lệ hoặc đã hết hiệu lực.');
    const block = CLAIM_BLOCK[table.status];
    if (block) throw new ApiError(block[0], block[1], block[2]);
    const claimedAt = new Date().toISOString();
    patchTableNow(tableId, { status: 'SERVING', claimedAt, holdMinutes: CLAIM_HOLD_MINUTES, guests: table.guests || 0 });
    return { claimed: true, holdMinutes: CLAIM_HOLD_MINUTES, claimedAt, tableName: table.name };
  });
}

export function getTables() {
  if (isRealApi()) return realTables.getTableMap(); /* 2B */
  return mockRequest(() => allTablesNow());
}

/** Dùng nội bộ (hệ thống tự cập nhật khi tạo đơn, thanh toán…) và trong test. */
export function setTableStatus(id, status) {
  patchTableNow(id, { status });
}
