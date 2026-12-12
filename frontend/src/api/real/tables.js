// Bàn và QR với backend thật.
import { request } from './http.js';
import { setTableSession, getTableSession } from './session.js';
import { toTable, toOrder, toTableStatus } from './adapters.js';
import { publish } from '../realtime.js';
import { ApiError } from '../client.js';
import { rememberTableNames } from './realtimeEvents.js';

/**
 * Khách quét QR: GET /public/qr/:token -> { table_token, ma_ban, ten_ban, existing_order_id }.
 * Lưu table token theo mã bàn để gọi món. Trả về bàn theo hình dạng FE (khách chỉ gọi món khi bàn đang phục vụ:
 * backend tự mở đơn theo bàn, nên coi bàn quét được là đang phục vụ).
 */
export async function getTableByQr(code = '') {
  const token = String(code).trim();
  if (!token) throw new ApiError(404, 'QR_INVALID', 'Mã QR không hợp lệ.');
  const d = await request('GET', `/public/qr/${encodeURIComponent(token)}`, { auth: 'none' });
  const id = String(d.ma_ban);
  const prev = getTableSession(id);
  // Giữ cờ "đã nhận bàn" (claim) của phiên trước trên cùng thiết bị.
  setTableSession(id, { ...(prev?.code === token ? { claimed: prev.claimed, holdMinutes: prev.holdMinutes, claimedAt: prev.claimedAt } : {}), tableToken: d.table_token, code: token, at: Date.now() });
  const claimed = prev?.code === token && prev?.claimed;
  // Backend v5 có thể trả trang_thai_ban; v4 không có -> bàn đã có đơn (hoặc khách đã nhận bàn) là Đang phục vụ, còn lại coi như Trống (cần "Nhận bàn").
  const status = d.trang_thai_ban ? toTableStatus(d.trang_thai_ban) : d.existing_order_id != null || claimed ? 'SERVING' : 'EMPTY';
  return {
    id,
    name: d.ten_ban ?? `Bàn ${id}`,
    area: '',
    floor: '',
    seats: 0,
    qr: token,
    status,
    guests: 0,
    note: '',
    reservation: null,
    existingOrderId: d.existing_order_id != null ? String(d.existing_order_id) : null,
    source: 'backend',
  };
}

/** Số bàn ngắn từ ten_ban ("Bàn 05" -> "05"); dùng cho ô "Số bàn" của form và kiểm tra trùng. */
export const tableCodeOf = (name = '') => String(name).replace(/^Bàn\s+/i, '').trim();

const shape = (t, qrByTable = new Map()) => {
  // Khu vực/tầng lấy từ DB (khu_vuc.ten_khu_vuc, khu_vuc.tang). Khu không có tầng (vd. "Ngoài trời") thì nhóm theo tên khu.
  const area = t.area || 'Chưa xếp khu vực';
  return { ...t, area, floor: t.floorNo != null ? `Tầng ${t.floorNo}` : area, code: tableCodeOf(t.name), qr: qrByTable.get(t.id) ?? t.qr ?? null };
};

export async function getTableMap() {
  // v_so_do_ban không có mã đơn hiển thị (ma_don) và mã QR: ghép từ GET /orders và GET /tables (mã QR chỉ trả cho QUAN_LY).
  // Lỗi lệnh phụ thì vẫn hiện sơ đồ (mã tạm #số, không có QR).
  const [rows, orders, list] = await Promise.all([
    request('GET', '/tables/map'),
    request('GET', '/orders').catch(() => []),
    request('GET', '/tables').catch(() => []),
  ]);
  const byId = new Map((orders ?? []).map(toOrder).map((o) => [o.id, o]));
  const qrByTable = new Map((list ?? []).filter((r) => r.ma_xac_thuc_qr).map((r) => [String(r.ma_ban), r.ma_xac_thuc_qr]));
  const tables = rows.map((r) => shape(toTable(r, byId), qrByTable));
  rememberTableNames(tables); // toast socket hiện số bàn, không hiện ma_ban
  return tables;
}

/* ===== Quản lý bàn (QUAN_LY): POST /tables, PATCH /tables/:id, DELETE /tables/:id, POST /tables/:id/qr ===== */
// tableSchema của backend: { ten_ban (1–50), suc_chua (1–100), vi_tri? (≤100), ma_khu_vuc? }.
const TABLE_FIELD = { ten_ban: 'id', suc_chua: 'seats', vi_tri: 'note', ma_khu_vuc: 'area' };
const withTableFields = (e) => {
  if (e?.details?.fields) e.details.fields = Object.fromEntries(Object.entries(e.details.fields).map(([k, v]) => [TABLE_FIELD[k] ?? k, v]));
  return e;
};
function tableBody(input) {
  const code = String(input.id ?? '').trim().toUpperCase();
  const body = { ten_ban: `Bàn ${code}`, suc_chua: Number(input.seats) };
  const note = String(input.note ?? '').trim();
  if (note) body.vi_tri = note.slice(0, 100);
  if (input.areaId != null && input.areaId !== '') body.ma_khu_vuc = Number(input.areaId);
  return body;
}
const fromAdmin = (r) => shape(toTable(r ?? {}), new Map(r?.ma_xac_thuc_qr ? [[String(r.ma_ban), r.ma_xac_thuc_qr]] : []));

export async function createTable(input) {
  const r = await request('POST', '/tables', { body: tableBody(input) }).catch((e) => Promise.reject(withTableFields(e)));
  publish('tables');
  return fromAdmin(r);
}

export async function updateTable(tableId, input) {
  const r = await request('PATCH', `/tables/${Number(tableId)}`, { body: tableBody(input) }).catch((e) => Promise.reject(withTableFields(e)));
  publish('tables');
  return fromAdmin(r);
}

/** Xóa bàn. Backend chặn bàn đã có lịch sử đơn/đặt bàn: 409 TABLE_HAS_HISTORY (gợi ý chuyển Bảo trì). */
export async function deleteTable(tableId) {
  await request('DELETE', `/tables/${Number(tableId)}`);
  publish('tables');
  return { id: String(tableId) };
}

/** Đổi mã QR: mã cũ hết hiệu lực, sinh mã mới (khách phải quét mã mới). */
export async function regenerateQr(tableId) {
  const r = await request('POST', `/tables/${Number(tableId)}/qr`, { body: {} });
  publish('tables');
  return fromAdmin(r);
}

/** Chuyển bàn theo ĐƠN: POST /transfer-order { ma_don_hang, ma_ban_dich }. */
export async function transferOrder(orderId, toTableId) {
  await request('POST', '/transfer-order', { body: { ma_don_hang: Number(orderId), ma_ban_dich: Number(toTableId) } });
  publish('tables');
  publish('orders');
  return { ok: true };
}

/** Gộp bàn theo ĐƠN: đơn nguồn -> DA_GOP. */
export async function mergeOrders(sourceOrderId, targetOrderId) {
  await request('POST', '/merge-orders', { body: { ma_don_nguon: Number(sourceOrderId), ma_don_dich: Number(targetOrderId) } });
  publish('tables');
  publish('orders');
  return { ok: true };
}

/* Màn bàn của FE thao tác theo BÀN; backend theo ĐƠN: tra đơn đang mở của bàn trên sơ đồ. */
async function openOrderOfTable(tableId) {
  const t = (await getTableMap()).find((x) => x.id === String(tableId));
  if (!t) throw new ApiError(404, 'TABLE_NOT_FOUND', 'Không tìm thấy bàn.');
  if (!t.order) throw new ApiError(409, 'NO_OPEN_ORDER', `${t.name} chưa có đơn đang mở.`);
  return t.order.id;
}

export async function transferTable(fromId, toId) {
  const orderId = await openOrderOfTable(fromId);
  await transferOrder(orderId, toId);
  // Hình dạng giống mock { order, from, to } để màn Chuyển bàn đọc res.order.code / res.to.
  const map = await getTableMap();
  const to = map.find((x) => x.id === String(toId)) ?? null;
  const from = map.find((x) => x.id === String(fromId)) ?? null;
  return { order: to?.order ?? { id: String(orderId), code: String(orderId) }, from, to: to ?? { id: String(toId) } };
}

/** Gộp bàn nguồn vào bàn đích: đơn của bàn nguồn gộp vào đơn của bàn đích. */
export async function mergeTables(targetId, sourceId) {
  const [target, source] = await Promise.all([openOrderOfTable(targetId), openOrderOfTable(sourceId)]);
  await mergeOrders(source, target);
  // Hình dạng giống mock { order, total, source } để màn Gộp bàn đọc res.order.code / res.total.
  const map = await getTableMap();
  const t = map.find((x) => x.id === String(targetId));
  const order = t?.order ?? { id: String(target), code: String(target), total: 0 };
  return { order, total: order.total ?? 0, source: map.find((x) => x.id === String(sourceId)) ?? null };
}

/**
 * Đổi trạng thái bàn thủ công: PATCH /tables/:id/status { trang_thai: CON_TRONG | BAO_TRI } (table.routes.js statusSchema).
 * Backend trả lại bàn (getTable) -> hình dạng bàn FE; báo các màn tải lại sơ đồ.
 */
export async function setTableStatus(tableId, trangThai) {
  const r = await request('PATCH', `/tables/${Number(tableId)}/status`, { body: { trang_thai: trangThai } });
  publish('tables');
  return shape(toTable(r ?? {}));
}

/* ===== Khách tự nhận bàn bằng QR (backend v5): POST /public/table-session/claim (table token) =====
 * 200: { ma_ban, ten_ban, thoi_gian_nhan_cho, da_nhan: true, giu_cho_phut }
 * 409: TABLE_OCCUPIED | TABLE_RESERVED | TABLE_CLEANING; 403: TABLE_UNAVAILABLE.
 * Backend v4 chưa có route (404 ROUTE_NOT_FOUND): v4 tự mở bàn khi khách gọi món -> coi như đã nhận, không có thời gian giữ chỗ.
 */
export const CLAIM_MESSAGE = {
  TABLE_OCCUPIED: 'Bàn đã có người.',
  TABLE_RESERVED: 'Bàn đã được đặt trước.',
  TABLE_CLEANING: 'Bàn đang dọn.',
  TABLE_UNAVAILABLE: 'Bàn đang tạm ngưng phục vụ.',
};
export async function claimTable(tableId) {
  const s = getTableSession(String(tableId));
  if (!s?.tableToken) throw new ApiError(401, 'TABLE_TOKEN_MISSING', 'Phiên tại bàn đã hết. Vui lòng quét lại mã QR trên bàn.');
  let r;
  try {
    r = await request('POST', '/public/table-session/claim', { auth: 'table', tableToken: s.tableToken, body: {} });
  } catch (e) {
    if (e.status === 404 && e.code === 'ROUTE_NOT_FOUND') {
      setTableSession(String(tableId), { ...s, claimed: true, holdMinutes: null, claimedAt: new Date().toISOString() });
      publish('tables');
      return { claimed: true, holdMinutes: null, claimedAt: null, legacy: true };
    }
    if (CLAIM_MESSAGE[e.code]) throw new ApiError(e.status, e.code, CLAIM_MESSAGE[e.code], e.details);
    throw e;
  }
  const holdMinutes = r?.giu_cho_phut != null ? Number(r.giu_cho_phut) : null;
  setTableSession(String(tableId), { ...s, claimed: true, holdMinutes, claimedAt: r?.thoi_gian_nhan_cho ?? new Date().toISOString() });
  publish('tables');
  return { claimed: Boolean(r?.da_nhan ?? true), holdMinutes, claimedAt: r?.thoi_gian_nhan_cho ?? null, tableName: r?.ten_ban ?? null };
}
