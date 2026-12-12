// Nghiệp vụ bàn (mô phỏng). Dự kiến backend:
//   GET    /tables/board                 -> sơ đồ bàn kèm tóm tắt đơn đang mở
//   PATCH  /tables/:id/status            body { action }            (Nhân viên, Quản lý — ADMIN-04)
//   POST   /tables/:id/transfer          body { toTableId }         (SERVE-03, BR-19)
//   POST   /tables/:id/merge             body { sourceTableId }     (SERVE-03, BR-19)
//   POST   /tables  PATCH /tables/:id  DELETE /tables/:id           (chỉ Quản lý — ADMIN-09)
import { ApiError, mockRequest, mockStore } from './client.js';
import { allTablesNow, writeTables, findTableNow, patchTableNow } from './tables.js';
import { readPlaced, writePlaced, CLOSED, deriveOrderStatus, itemsTotal } from './orders.js';
import { now } from './clock.js';
import { AREAS, floorOf } from '../mock/tables.js';
import { TABLE_STATUS } from '../utils/status.js';
import { formatMoney } from '../utils/format.js';
import { isRealApi } from './apiMode.js';
import * as realTables from './real/tables.js';
import { notOnBackend } from './real/http.js';

const STAFF = ['SERVER', 'MANAGER'];
const label = (status) => TABLE_STATUS[status]?.label ?? status;

function requireRole(actor, roles, message = 'Bạn không có quyền thực hiện thao tác này.') {
  if (!actor || !roles.includes(actor.role)) throw new ApiError(403, 'FORBIDDEN', message);
}

function mustFind(id) {
  const table = findTableNow(id);
  if (!table) throw new ApiError(404, 'TABLE_NOT_FOUND', `Không tìm thấy bàn ${id ?? ''}.`.trim());
  return table;
}

/** Đơn đang mở (chưa thanh toán) của bàn — mỗi bàn tối đa một (BR-19). */
export function openOrderOfNow(tableId) {
  return readPlaced().find((o) => o.type === 'DINE_IN' && o.table === tableId && !CLOSED.includes(o.status)) ?? null;
}

const lastPaidOrderOf = (tableId) => readPlaced().find((o) => o.type === 'DINE_IN' && o.table === tableId && o.status === 'PAID') ?? null;

/**
 * Bảng chuyển trạng thái bàn thủ công (đặc tả 3.4.3, ADMIN-04).
 * Chờ thanh toán -> Đang dọn chỉ do hệ thống khi thanh toán thành công (BR-08); chuyển bàn xử lý riêng.
 */
export const TABLE_ACTIONS = {
  RESERVE: { label: 'Đặt trước', from: ['EMPTY'], to: 'RESERVED', hint: 'Giữ bàn cho khách đã hẹn.' },
  CHECK_IN: { label: 'Nhận bàn', from: ['EMPTY', 'RESERVED'], to: 'SERVING', hint: 'Khách đã đến và ngồi vào bàn.' },
  CANCEL_RESERVATION: { label: 'Hủy giữ bàn', from: ['RESERVED'], to: 'EMPTY', hint: 'Khách hủy hoặc quá giờ giữ bàn (BR-18).' },
  REQUEST_PAYMENT: { label: 'Yêu cầu thanh toán', from: ['SERVING'], to: 'WAITING_PAYMENT', hint: 'Khách muốn thanh toán đơn đang mở.' },
  LEAVE: { label: 'Khách rời đi', from: ['SERVING'], to: 'CLEANING', hint: 'Khách đã rời bàn, cần dọn trước khi đón khách mới.' },
  CLEANED: { label: 'Dọn xong', from: ['CLEANING'], to: 'EMPTY', hint: 'Bàn đã được dọn sạch, sẵn sàng đón khách.' },
};

/**
 * Thao tác thủ công backend v3 cho phép (table.admin.service.js MANUAL, PATCH /tables/:id/status { trang_thai: CON_TRONG | BAO_TRI }):
 * -> CON_TRONG từ CHO_DON_DEP, DA_DAT_TRUOC (Phục vụ, Quản lý) hoặc BAO_TRI (chỉ Quản lý); -> BAO_TRI từ CON_TRONG, CHO_DON_DEP (chỉ Quản lý).
 * "Đang phục vụ" do trigger tự đặt khi bàn có đơn — không đổi tay.
 */
export const REAL_TABLE_ACTIONS = {
  CLEANED: { label: 'Dọn xong', from: ['CLEANING'], to: 'EMPTY', backend: 'CON_TRONG', roles: ['SERVER', 'MANAGER'], hint: 'Bàn đã được dọn sạch, sẵn sàng đón khách.' },
  CANCEL_RESERVATION: { label: 'Hủy giữ bàn', from: ['RESERVED'], to: 'EMPTY', backend: 'CON_TRONG', roles: ['SERVER', 'MANAGER'], hint: 'Khách hủy hoặc quá giờ giữ bàn.' },
  MAINTENANCE_ON: { label: 'Đưa vào bảo trì', from: ['EMPTY', 'CLEANING'], to: 'MAINTENANCE', backend: 'BAO_TRI', roles: ['MANAGER'], hint: 'Tạm ngừng nhận khách ở bàn này.' },
  MAINTENANCE_OFF: { label: 'Hết bảo trì', from: ['MAINTENANCE'], to: 'EMPTY', backend: 'CON_TRONG', roles: ['MANAGER'], hint: 'Bàn nhận khách trở lại.' },
};

/** Thao tác hợp lệ cho trạng thái bàn. Mô phỏng: bảng TABLE_ACTIONS; backend thật: REAL_TABLE_ACTIONS theo vai trò. */
export const actionsFor = (status, role) => {
  if (isRealApi()) return Object.entries(REAL_TABLE_ACTIONS).filter(([, a]) => a.from.includes(status) && (!role || a.roles.includes(role))).map(([key, a]) => ({ key, ...a }));
  return Object.entries(TABLE_ACTIONS).filter(([, a]) => a.from.includes(status)).map(([key, a]) => ({ key, ...a }));
};

/** Sơ đồ bàn: bàn kèm tóm tắt đơn đang mở (dữ liệu đơn thật). */
export function getTableBoard() {
  if (isRealApi()) return realTables.getTableMap(); /* 2B */
  return mockRequest(() => {
    const orders = readPlaced();
    return allTablesNow().map((t) => {
      const o = orders.find((x) => x.type === 'DINE_IN' && x.table === t.id && !CLOSED.includes(x.status));
      if (!o) return { ...t, order: null };
      const active = o.items.filter((i) => i.status !== 'CANCELLED');
      return {
        ...t,
        order: {
          id: o.id,
          code: o.code,
          status: o.status,
          createdAt: o.createdAt,
          total: itemsTotal(o),
          portions: active.reduce((s, i) => s + i.qty, 0),
          readyPortions: active.filter((i) => i.status === 'READY').reduce((s, i) => s + i.qty, 0),
        },
      };
    });
  });
}

function unpaidError(table, order, target) {
  return new ApiError(
    409,
    'ORDER_UNPAID',
    `Bàn ${table.id} còn đơn ${order.code} chưa thanh toán (${formatMoney(itemsTotal(order))}). Không thể chuyển về ${label(target)}.`,
    { orderId: order.id },
  );
}

/**
 * Cập nhật trạng thái bàn thủ công theo bảng chuyển (ADMIN-04). Truyền { action } hoặc { to }.
 * Chặn về Trống/Đang dọn khi bàn còn đơn chưa thanh toán (TC-TBL-04). Sai bảng chuyển: 409 INVALID_TRANSITION.
 */
export function changeTableStatus(tableId, { action, to, guests } = {}, actor) {
  // v3: PATCH /tables/:id/status — chỉ các thao tác backend cho phép (REAL_TABLE_ACTIONS).
  if (isRealApi()) {
    const a = REAL_TABLE_ACTIONS[action] ?? Object.values(REAL_TABLE_ACTIONS).find((x) => x.to === to);
    if (!a) return Promise.reject(notOnBackend('Thao tác trạng thái bàn này'));
    return realTables.setTableStatus(tableId, a.backend);
  }
  return mockRequest(() => changeTableStatusNow(tableId, { action, to, guests }, actor));
}

export function changeTableStatusNow(tableId, { action, to, guests } = {}, actor) {
  requireRole(actor, STAFF, 'Chỉ Nhân viên phục vụ hoặc Quản lý được cập nhật trạng thái bàn.');
  const table = mustFind(tableId);
  const key = action ?? Object.keys(TABLE_ACTIONS).find((k) => TABLE_ACTIONS[k].to === to && TABLE_ACTIONS[k].from.includes(table.status));
  const target = key ? TABLE_ACTIONS[key]?.to : to;
  const open = openOrderOfNow(tableId);
  if (open && ['EMPTY', 'CLEANING'].includes(target)) throw unpaidError(table, open, target);
  const def = TABLE_ACTIONS[key];
  if (!def || !def.from.includes(table.status)) {
    throw new ApiError(409, 'INVALID_TRANSITION', `Không thể chuyển bàn ${table.id} từ ${label(table.status)} sang ${label(target)}.`);
  }
  if (key === 'REQUEST_PAYMENT' && !open) throw new ApiError(409, 'NO_OPEN_ORDER', `Bàn ${table.id} chưa có đơn để thanh toán.`);
  const patch = { status: def.to };
  if (key === 'CHECK_IN') {
    patch.reservation = null;
    patch.guests = Number(guests) > 0 ? Number(guests) : table.reservation?.guests ?? table.guests;
  }
  if (key === 'CANCEL_RESERVATION') patch.reservation = null;
  if (key === 'LEAVE' || key === 'CLEANED') patch.guests = 0;
  patchTableNow(tableId, patch);
  return { ...table, ...patch };
}

/**
 * Chuyển bàn (SERVE-03): đơn sang bàn đích đang Trống; bàn cũ Đang dọn, bàn đích Đang phục vụ (TC-TBL-05).
 * Bàn đích không Trống: 409 TABLE_BUSY (TC-TBL-06, BR-19).
 */
export function transferTable(fromId, toId, actor) {
  if (isRealApi()) return realTables.transferTable(fromId, toId); /* 2B */
  return mockRequest(() => {
    requireRole(actor, STAFF, 'Chỉ Nhân viên phục vụ hoặc Quản lý được chuyển bàn.');
    const from = mustFind(fromId);
    if (!toId) throw new ApiError(400, 'TARGET_REQUIRED', 'Vui lòng chọn bàn cần chuyển đến.');
    const to = mustFind(toId);
    if (from.id === to.id) throw new ApiError(400, 'SAME_TABLE', 'Bàn đích phải khác bàn hiện tại.');
    const order = openOrderOfNow(from.id);
    if (!order) throw new ApiError(409, 'NO_OPEN_ORDER', `Bàn ${from.id} không có đơn đang mở để chuyển.`);
    if (to.status !== 'EMPTY' || openOrderOfNow(to.id)) {
      throw new ApiError(409, 'TABLE_BUSY', `Bàn ${to.id} đang ${label(to.status)}. Chỉ chuyển sang bàn Trống (BR-19).`);
    }
    const at = now().toISOString();
    const moved = { ...order, table: to.id, moves: [...(order.moves ?? []), { from: from.id, to: to.id, at, by: actor.fullName ?? actor.id }] };
    writePlaced(readPlaced().map((o) => (o.id === order.id ? moved : o)));
    writeTables(
      allTablesNow().map((t) => {
        if (t.id === from.id) return { ...t, status: 'CLEANING', guests: 0 };
        if (t.id === to.id) return { ...t, status: from.status === 'WAITING_PAYMENT' ? 'WAITING_PAYMENT' : 'SERVING', guests: from.guests, reservation: null };
        return t;
      }),
    );
    return { order: moved, from: findTableNow(from.id), to: findTableNow(to.id) };
  });
}

/**
 * Gộp bàn (SERVE-03): món của bàn nguồn gộp vào đơn của bàn đích thành một đơn duy nhất, tổng tiền tính lại;
 * đơn nguồn đóng (trạng thái quy ước Đã hủy, lý do "Gộp vào đơn …", giữ mergedInto), bàn nguồn Đang dọn; bàn đích chỉ còn một đơn mở (TC-TBL-07, BR-19).
 * Một trong hai đơn đã thanh toán: 409 ORDER_PAID (TC-TBL-08).
 */
export function mergeTables(targetId, sourceId, actor) {
  if (isRealApi()) return realTables.mergeTables(targetId, sourceId); /* 2B */
  return mockRequest(() => {
    requireRole(actor, STAFF, 'Chỉ Nhân viên phục vụ hoặc Quản lý được gộp bàn.');
    const target = mustFind(targetId);
    if (!sourceId) throw new ApiError(400, 'SOURCE_REQUIRED', 'Vui lòng chọn bàn cần gộp.');
    const source = mustFind(sourceId);
    if (target.id === source.id) throw new ApiError(400, 'SAME_TABLE', 'Không thể gộp một bàn với chính nó.');
    const pick = (table) => {
      const open = openOrderOfNow(table.id);
      if (open) return open;
      const paid = lastPaidOrderOf(table.id);
      if (paid) throw new ApiError(409, 'ORDER_PAID', `Đơn ${paid.code} của bàn ${table.id} đã thanh toán, không thể gộp bàn (BR-19).`);
      throw new ApiError(409, 'NO_OPEN_ORDER', `Bàn ${table.id} không có đơn đang mở để gộp.`);
    };
    const into = pick(target);
    const from = pick(source);
    const offset = Math.max(...into.batches.map((b) => b.no));
    const at = now().toISOString();
    const merged = {
      ...into,
      batches: [...into.batches, ...from.batches.map((b) => ({ ...b, no: b.no + offset, mergedFrom: `${from.code} · Bàn ${source.id}` }))],
      items: [...into.items, ...from.items.map((i) => ({ ...i, batch: (i.batch ?? 1) + offset }))],
      merges: [...(into.merges ?? []), { from: from.code, table: source.id, at, by: actor.fullName ?? actor.id }],
    };
    merged.status = deriveOrderStatus(merged);
    const closed = { ...from, status: 'CANCELLED', cancelReason: `Gộp vào đơn ${into.code} (bàn ${target.id})`, mergedInto: into.code, mergedAt: at };
    writePlaced(readPlaced().map((o) => (o.id === into.id ? merged : o.id === from.id ? closed : o)));
    writeTables(
      allTablesNow().map((t) => {
        if (t.id === source.id) return { ...t, status: 'CLEANING', guests: 0 };
        if (t.id === target.id) return { ...t, guests: (t.guests ?? 0) + (source.guests ?? 0) };
        return t;
      }),
    );
    return { order: merged, total: itemsTotal(merged), source: closed };
  });
}

/* ===== Quản lý bàn (chỉ Quản lý — ADMIN-09) ===== */

export const TABLE_ID_PATTERN = /^[A-Z0-9]{2,6}$/;
export const MAX_SEATS = 20;

/** Kiểm tra dữ liệu bàn; trả về { field: thông báo }. Dùng chung cho giao diện và API mô phỏng. */
export function validateTableInput({ id = '', area = '', seats = '', note = '' } = {}, { tables = allTablesNow(), currentId = null, guests = 0, areas = AREAS } = {}) {
  const errors = {};
  const code = String(id).trim().toUpperCase();
  if (!code) errors.id = 'Vui lòng nhập số bàn.';
  // Ví dụ khớp dữ liệu mẫu: backend thật "Bàn 01" … (nhập 05 -> lưu "Bàn 05"); mô phỏng A01 … B06.
  else if (!TABLE_ID_PATTERN.test(code)) errors.id = `Số bàn gồm 2–6 chữ cái hoặc chữ số, ví dụ ${isRealApi() ? '05' : 'A07'}.`;
  // Bàn của backend thật có code (số bàn ngắn từ ten_ban); bàn mô phỏng dùng id.
  else if (code !== currentId && tables.some((t) => (t.code ?? t.id).toUpperCase() === code)) errors.id = `Số bàn ${code} đã tồn tại. Vui lòng nhập số bàn khác.`;
  if (!areas.some((a) => a.id === area)) errors.area = 'Vui lòng chọn khu vực.';
  const n = Number(String(seats).trim());
  if (String(seats).trim() === '' || !Number.isInteger(n) || n <= 0) errors.seats = 'Nhập số nguyên lớn hơn 0.';
  else if (n > MAX_SEATS) errors.seats = `Sức chứa tối đa ${MAX_SEATS} chỗ.`;
  else if (n < guests) errors.seats = `Tối thiểu ${guests} chỗ vì bàn đang có ${guests} khách.`;
  if (String(note).length > 200) errors.note = 'Ghi chú tối đa 200 ký tự.';
  return errors;
}

function validationError(errors, verb) {
  const n = Object.keys(errors).length;
  return new ApiError(400, 'VALIDATION', `Chưa thể ${verb} · Có ${n} lỗi cần sửa.`, { fields: errors });
}

const QR_SEQ_KEY = 'table-qr-seq';

/** Thêm bàn: số chỗ, khu vực, sinh mã QR riêng (TC-TBL-10). Phục vụ gọi: 403 (TC-TBL-12). */
export function createTable(input, actor) {
  if (isRealApi()) {
    if (actor?.role !== 'MANAGER') return Promise.reject(new ApiError(403, 'FORBIDDEN', 'Chỉ Quản lý được thêm bàn.'));
    return realTables.createTable(input);
  }
  return mockRequest(() => {
    requireRole(actor, ['MANAGER'], 'Chỉ Quản lý được thêm bàn.');
    const errors = validateTableInput(input);
    if (Object.keys(errors).length) throw validationError(errors, 'tạo bàn');
    const tables = allTablesNow();
    const seq = Math.max(mockStore.get(QR_SEQ_KEY, 0), ...tables.map((t) => Number(t.qr.replace(/\D/g, '')) || 0)) + 1;
    mockStore.set(QR_SEQ_KEY, seq);
    const id = input.id.trim().toUpperCase();
    const table = {
      id,
      name: `Bàn ${id}`,
      area: input.area,
      floor: floorOf(input.area),
      seats: Number(input.seats),
      qr: `QR-BAN-${String(seq).padStart(2, '0')}`,
      status: input.status === 'CLEANING' ? 'CLEANING' : 'EMPTY',
      guests: 0,
      note: (input.note ?? '').trim(),
      reservation: null,
    };
    writeTables([...tables, table]);
    return table;
  });
}

/** Sửa số chỗ, số bàn, khu vực, ghi chú; không đổi đơn đang mở (TC-TBL-13). */
export function updateTable(tableId, input, actor) {
  if (isRealApi()) {
    if (actor?.role !== 'MANAGER') return Promise.reject(new ApiError(403, 'FORBIDDEN', 'Chỉ Quản lý được sửa thông tin bàn.'));
    return realTables.updateTable(tableId, input);
  }
  return mockRequest(() => {
    requireRole(actor, ['MANAGER'], 'Chỉ Quản lý được sửa thông tin bàn.');
    const table = mustFind(tableId);
    const errors = validateTableInput(input, { currentId: table.id, guests: table.guests ?? 0 });
    if (Object.keys(errors).length) throw validationError(errors, 'lưu thay đổi');
    const id = input.id.trim().toUpperCase();
    if (id !== table.id && (openOrderOfNow(table.id) || table.status !== 'EMPTY')) {
      throw new ApiError(409, 'TABLE_IN_USE', `Chỉ đổi số bàn khi bàn ${table.id} đang Trống và không có đơn mở.`);
    }
    const updated = { ...table, id, name: `Bàn ${id}`, area: input.area, floor: floorOf(input.area), seats: Number(input.seats), note: (input.note ?? '').trim() };
    writeTables(allTablesNow().map((t) => (t.id === table.id ? updated : t)));
    return updated;
  });
}

/** Lý do không được xóa bàn (null nếu xóa được): còn đơn mở, đang giữ cho đặt bàn, đang có khách. */
export function deleteBlockNow(tableId) {
  const table = mustFind(tableId);
  const order = openOrderOfNow(tableId);
  if (order) {
    return {
      code: 'TABLE_HAS_ORDER',
      order,
      message: `Bàn ${table.id} đang ${label(table.status)} và có đơn ${order.code} chưa thanh toán (${formatMoney(itemsTotal(order))}). Hoàn tất phục vụ và thanh toán trước khi xóa.`,
    };
  }
  if (table.status === 'RESERVED') {
    return { code: 'TABLE_RESERVED', message: `Bàn ${table.id} đang được giữ${table.reservation ? ` cho đặt bàn ${table.reservation.code}` : ''}. Hủy hoặc chuyển đặt bàn trước khi xóa.` };
  }
  if (['SERVING', 'WAITING_PAYMENT'].includes(table.status)) {
    return { code: 'TABLE_IN_USE', message: `Bàn ${table.id} đang có khách. Chờ khách rời đi trước khi xóa.` };
  }
  return null;
}

/** Backend thật: lý do chặn xóa tính từ sơ đồ (đơn đang mở, đang giữ, đang có khách); bàn có lịch sử thì backend trả 409 TABLE_HAS_HISTORY khi xóa. */
function realDeleteBlock(table) {
  const name = table.name || `Bàn ${table.id}`;
  if (table.order) return { code: 'TABLE_HAS_ORDER', order: table.order, message: `${name} có đơn ${table.order.code} chưa thanh toán (${formatMoney(table.order.total ?? 0)}). Hoàn tất phục vụ và thanh toán trước khi xóa.` };
  if (table.status === 'RESERVED') return { code: 'TABLE_RESERVED', message: `${name} đang được giữ cho đặt bàn. Hủy hoặc chuyển đặt bàn trước khi xóa.` };
  if (table.status === 'SERVING') return { code: 'TABLE_IN_USE', message: `${name} đang có khách. Chờ khách rời đi trước khi xóa.` };
  return null;
}

export function checkDeleteTable(tableId) {
  if (isRealApi()) {
    return realTables.getTableMap().then((list) => {
      const table = list.find((t) => t.id === String(tableId));
      if (!table) throw new ApiError(404, 'TABLE_NOT_FOUND', 'Không tìm thấy bàn.');
      return { table, block: realDeleteBlock(table) };
    });
  }
  return mockRequest(() => ({ table: mustFind(tableId), block: deleteBlockNow(tableId) }));
}

/** Xóa bàn: chặn khi còn đơn mở (409 — TC-TBL-11) hoặc đặt bàn còn hiệu lực. */
/** Đổi mã QR của bàn (chỉ backend thật; mô phỏng giữ mã cố định QR-BAN-NN). */
export function regenerateTableQr(tableId, actor) {
  if (!isRealApi()) return Promise.reject(new ApiError(501, 'MOCK_ONLY_FIXED_QR', 'Chế độ mô phỏng dùng mã QR cố định.'));
  if (actor?.role !== 'MANAGER') return Promise.reject(new ApiError(403, 'FORBIDDEN', 'Chỉ Quản lý được đổi mã QR.'));
  return realTables.regenerateQr(tableId);
}

export function deleteTable(tableId, actor) {
  if (isRealApi()) {
    if (actor?.role !== 'MANAGER') return Promise.reject(new ApiError(403, 'FORBIDDEN', 'Chỉ Quản lý được xóa bàn.'));
    return realTables.deleteTable(tableId);
  }
  return mockRequest(() => {
    requireRole(actor, ['MANAGER'], 'Chỉ Quản lý được xóa bàn.');
    const block = deleteBlockNow(tableId);
    if (block) throw new ApiError(409, block.code, block.message);
    writeTables(allTablesNow().filter((t) => t.id !== tableId));
    return { id: tableId };
  });
}
