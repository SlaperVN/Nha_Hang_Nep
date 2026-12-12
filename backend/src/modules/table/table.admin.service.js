import crypto from 'node:crypto';
import { buildVietQr, tenNguoiNhan } from '../payment/vietqr.js';
import { withTx, query } from '../../database/with-tx.js';
import { AppError } from '../../shared/app-error.js';
import { buildUpdate } from '../../shared/route.js';

const newQr = () => crypto.randomBytes(16).toString('hex');

export async function listAreas() {
  const { rows } = await query(`SELECT ma_khu_vuc, ten_khu_vuc, tang, mo_ta, trang_thai FROM khu_vuc ORDER BY ma_khu_vuc`);
  return rows;
}

export async function listTables({ ma_khu_vuc, trang_thai, q }, role) {
  const where = []; const p = [];
  if (ma_khu_vuc) { p.push(ma_khu_vuc); where.push(`b.ma_khu_vuc = $${p.length}`); }
  if (trang_thai) { p.push(trang_thai); where.push(`b.trang_thai_ban = $${p.length}`); }
  if (q) { p.push(`%${q}%`); where.push(`b.ten_ban ILIKE $${p.length}`); }
  const { rows } = await query(
    `SELECT b.ma_ban, b.ten_ban, b.suc_chua, b.trang_thai_ban, b.vi_tri, b.ma_khu_vuc, kv.ten_khu_vuc, kv.tang,
            ${['QUAN_LY', 'PHUC_VU'].includes(role) ? 'q.ma_xac_thuc_qr' : 'NULL::text AS ma_xac_thuc_qr'}
       FROM ban_an b
       LEFT JOIN khu_vuc kv ON kv.ma_khu_vuc = b.ma_khu_vuc
       LEFT JOIN ma_qr_ban q ON q.ma_ban = b.ma_ban AND q.trang_thai_qr = 'HIEU_LUC'
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY kv.ma_khu_vuc NULLS LAST, b.ten_ban`, p);
  return rows;
}

export async function getTable(id, role) {
  const rows = await listTables({}, role);
  const t = rows.find((x) => x.ma_ban === id);
  if (!t) throw AppError.notFound('Không tìm thấy bàn');
  return t;
}

export async function createTable(dto, userId) {
  const id = await withTx({ userId }, async (client) => {
    const { rows: [b] } = await client.query(
      `INSERT INTO ban_an (ten_ban, suc_chua, vi_tri, ma_khu_vuc) VALUES ($1,$2,$3,$4) RETURNING ma_ban`,
      [dto.ten_ban, dto.suc_chua, dto.vi_tri || null, dto.ma_khu_vuc || null]);
    await client.query('INSERT INTO ma_qr_ban (ma_ban, ma_xac_thuc_qr) VALUES ($1,$2)', [b.ma_ban, newQr()]);
    return b.ma_ban;
  });
  return getTable(id, 'QUAN_LY');
}

export async function updateTable(id, dto, userId) {
  await withTx({ userId }, async (client) => {
    const upd = buildUpdate('ban_an', 'ma_ban', id, dto, ['ten_ban', 'suc_chua', 'vi_tri', 'ma_khu_vuc']);
    if (!upd) throw AppError.badRequest('Không có trường nào để cập nhật');
    const { rows } = await client.query(upd.sql, upd.vals);
    if (!rows[0]) throw AppError.notFound('Không tìm thấy bàn');
  });
  return getTable(id, 'QUAN_LY');
}

/** Xóa bàn: chỉ khi bàn chưa từng phát sinh đơn/đặt bàn. Ngược lại hướng dẫn chuyển sang bảo trì. */
export async function deleteTable(id, userId) {
  return withTx({ userId }, async (client) => {
    const { rows: [t] } = await client.query('SELECT ma_ban FROM ban_an WHERE ma_ban = $1 FOR UPDATE', [id]);
    if (!t) throw AppError.notFound('Không tìm thấy bàn');
    const { rows: [u] } = await client.query(
      `SELECT (SELECT count(*) FROM don_hang WHERE ma_ban = $1)::int
            + (SELECT count(*) FROM dat_ban WHERE ma_ban = $1)::int
            + (SELECT count(*) FROM lich_su_chuyen_ban WHERE ma_ban_nguon = $1 OR ma_ban_dich = $1)::int AS n`, [id]);
    if (u.n > 0) throw new AppError('Bàn đã có lịch sử đơn/đặt bàn, không thể xóa. Hãy chuyển sang trạng thái Bảo trì.', 409, 'TABLE_HAS_HISTORY');
    await client.query('DELETE FROM ma_qr_ban WHERE ma_ban = $1', [id]);
    await client.query('DELETE FROM ban_an WHERE ma_ban = $1', [id]);
    return { ok: true };
  });
}

// Chuyển trạng thái bàn thủ công. DANG_PHUC_VU / DA_DAT_TRUOC do hệ thống tự đặt.
const MANUAL = {
  CON_TRONG: { from: ['CHO_DON_DEP', 'BAO_TRI', 'DA_DAT_TRUOC'], roles: ['PHUC_VU', 'QUAN_LY'] },
  CHO_DON_DEP: { from: [], roles: [] },
  BAO_TRI: { from: ['CON_TRONG', 'CHO_DON_DEP'], roles: ['QUAN_LY'] },
};
export async function setTableStatus(id, trangThai, user) {
  const rule = MANUAL[trangThai];
  if (!rule || !rule.roles.includes(user.role)) throw AppError.forbidden('Không được đổi sang trạng thái này', 'STATUS_NOT_ALLOWED');
  await withTx({ userId: user.userId }, async (client) => {
    const { rows: [t] } = await client.query('SELECT trang_thai_ban FROM ban_an WHERE ma_ban = $1 FOR UPDATE', [id]);
    if (!t) throw AppError.notFound('Không tìm thấy bàn');
    if (!rule.from.includes(t.trang_thai_ban)) {
      throw new AppError(`Không thể chuyển bàn từ "${t.trang_thai_ban}" sang "${trangThai}"`, 409, 'INVALID_TABLE_TRANSITION');
    }
    if (t.trang_thai_ban === 'BAO_TRI' && user.role !== 'QUAN_LY') throw AppError.forbidden('Chỉ Quản lý được đưa bàn ra khỏi bảo trì', 'STATUS_NOT_ALLOWED');
    if (trangThai === 'BAO_TRI') {
      const { rows } = await client.query(`SELECT 1 FROM don_hang WHERE ma_ban = $1 AND trang_thai_don NOT IN ('DA_THANH_TOAN','DA_HUY','DA_GOP') LIMIT 1`, [id]);
      if (rows.length) throw new AppError('Bàn đang có đơn mở', 409, 'TABLE_HAS_OPEN_ORDER');
    }
    await client.query('UPDATE ban_an SET trang_thai_ban = $2 WHERE ma_ban = $1', [id, trangThai]);
  });
  return getTable(id, user.role);
}

export async function regenerateQr(id, userId) {
  await withTx({ userId }, async (client) => {
    const { rows: [t] } = await client.query('SELECT ma_ban FROM ban_an WHERE ma_ban = $1 FOR UPDATE', [id]);
    if (!t) throw AppError.notFound('Không tìm thấy bàn');
    await client.query(`UPDATE ma_qr_ban SET trang_thai_qr = 'HET_HIEU_LUC' WHERE ma_ban = $1 AND trang_thai_qr = 'HIEU_LUC'`, [id]);
    await client.query('INSERT INTO ma_qr_ban (ma_ban, ma_xac_thuc_qr) VALUES ($1,$2)', [id, newQr()]);
  });
  return getTable(id, 'QUAN_LY');
}

// ─── Khách ngồi tại bàn (Table Token) ───
const SESSION_ORDER = `SELECT ma_don_hang, ma_don, trang_thai_don, tong_tien, tien_tam_tinh, tien_phi_dich_vu, tien_vat, tien_giam_gia
                         FROM don_hang WHERE ma_ban = $1 AND trang_thai_don NOT IN ('DA_THANH_TOAN','DA_HUY','DA_GOP') LIMIT 1`;

export async function requestPayment(maBan) {
  return withTx({}, async (client) => {
    const { rows: [o] } = await client.query(SESSION_ORDER, [maBan]);
    if (!o) throw new AppError('Bàn chưa có đơn đang mở', 400, 'NO_OPEN_ORDER');
    const { rows: [b] } = await client.query('SELECT ten_ban FROM ban_an WHERE ma_ban = $1', [maBan]);
    await client.query(
      `SELECT fn_tao_thong_bao_vai_tro('PHUC_VU', 'YEU_CAU_THANH_TOAN', 'Khách yêu cầu thanh toán', $1, $2)`,
      [`${b.ten_ban} yêu cầu thanh toán đơn ${o.ma_don}`, o.ma_don_hang]);
    return { ok: true };
  });
}

/** Khách tạo mã QR chuyển khoản cho đơn của bàn mình. Hết hạn sau QR_HET_HAN_PHUT (mặc định 5 phút). */
export async function createQrPayment(maBan) {
  return withTx({}, async (client) => {
    const { rows: [o] } = await client.query(SESSION_ORDER.replace('LIMIT 1', 'LIMIT 1 FOR UPDATE'), [maBan]);
    if (!o) throw new AppError('Bàn chưa có đơn đang mở', 400, 'NO_OPEN_ORDER');
    const { rows: [pend] } = await client.query(
      `SELECT * FROM thanh_toan WHERE ma_don_hang = $1 AND trang_thai_thanh_toan = 'CHO_XU_LY' ORDER BY ma_thanh_toan DESC LIMIT 1`, [o.ma_don_hang]);
    if (pend) {
      if (new Date(pend.thoi_gian_het_han) > new Date()) return presentQr(pend, o);
      await client.query(`UPDATE thanh_toan SET trang_thai_thanh_toan = 'THAT_BAI' WHERE ma_thanh_toan = $1`, [pend.ma_thanh_toan]);
    }
    const noiDung = `NEP ${o.ma_don}`;
    const { rows: [p] } = await client.query(
      `INSERT INTO thanh_toan (ma_don_hang, phuong_thuc_thanh_toan, so_tien, trang_thai_thanh_toan, ma_giao_dich, noi_dung_qr, thoi_gian_het_han)
       VALUES ($1,'CHUYEN_KHOAN',$2,'CHO_XU_LY',$3,$4, now() + make_interval(mins => fn_cau_hinh_so('QR_HET_HAN_PHUT', 5)::int))
       RETURNING *`,
      [o.ma_don_hang, o.tong_tien, `QR-${o.ma_don}-${crypto.randomBytes(3).toString('hex')}`, noiDung]);
    return presentQr(p, o);
  });
}

function presentQr(p, o) {
  return {
    ma_thanh_toan: p.ma_thanh_toan, ma_don_hang: p.ma_don_hang, ma_don: o.ma_don, so_tien: Number(p.so_tien),
    noi_dung_chuyen_khoan: p.noi_dung_qr, ma_qr: buildVietQr({ soTien: p.so_tien, noiDung: p.noi_dung_qr }), ten_nguoi_nhan: tenNguoiNhan(), ma_giao_dich: p.ma_giao_dich, trang_thai: p.trang_thai_thanh_toan,
    het_han_luc: p.thoi_gian_het_han,
    con_lai_giay: Math.max(0, Math.round((new Date(p.thoi_gian_het_han) - Date.now()) / 1000)),
  };
}

export async function getQrPayment(maBan, paymentId) {
  return withTx({}, async (client) => {
    const { rows: [p] } = await client.query(
      `SELECT t.*, d.ma_don FROM thanh_toan t JOIN don_hang d USING (ma_don_hang) WHERE t.ma_thanh_toan = $1 AND d.ma_ban = $2 FOR UPDATE OF t`,
      [paymentId, maBan]);
    if (!p) throw AppError.notFound('Không tìm thấy giao dịch');
    if (p.trang_thai_thanh_toan === 'CHO_XU_LY' && p.thoi_gian_het_han && new Date(p.thoi_gian_het_han) <= new Date()) {
      await client.query(`UPDATE thanh_toan SET trang_thai_thanh_toan = 'THAT_BAI' WHERE ma_thanh_toan = $1`, [paymentId]);
      p.trang_thai_thanh_toan = 'THAT_BAI';
    }
    return presentQr(p, p);
  });
}

/**
 * Phục vụ/Quản lý MỞ BÀN cho khách vào ngồi (khách đến quầy hoặc không dùng QR): tạo đơn TAI_BAN rỗng, bàn chuyển DANG_PHUC_VU.
 * Sau đó thêm món bằng POST /orders/:id/items rồi gửi bếp. Chỉ mở được bàn CON_TRONG, hoặc bàn đang được khách QR nhận chỗ nhưng chưa có đơn.
 */
export async function openTable(id, { so_khach, ghi_chu }, userId) {
  return withTx({ userId }, async (client) => {
    const { rows: [t] } = await client.query('SELECT ma_ban, trang_thai_ban, suc_chua FROM ban_an WHERE ma_ban = $1 FOR UPDATE', [id]);
    if (!t) throw AppError.notFound('Không tìm thấy bàn');
    await client.query('SELECT pg_advisory_xact_lock($1)', [id]);
    const { rows: open } = await client.query(
      `SELECT ma_don_hang FROM don_hang WHERE ma_ban = $1 AND trang_thai_don NOT IN ('DA_THANH_TOAN','DA_HUY','DA_GOP')`, [id]);
    if (open.length) throw new AppError('Bàn đã có đơn đang mở', 409, 'TABLE_HAS_OPEN_ORDER', { ma_don_hang: open[0].ma_don_hang });
    if (t.trang_thai_ban === 'DA_DAT_TRUOC') throw new AppError('Bàn đã được đặt trước, hãy check-in đặt bàn', 409, 'TABLE_RESERVED');
    if (t.trang_thai_ban === 'BAO_TRI') throw new AppError('Bàn đang bảo trì', 409, 'TABLE_UNAVAILABLE');
    if (t.trang_thai_ban === 'CHO_DON_DEP') throw new AppError('Bàn đang chờ dọn', 409, 'TABLE_CLEANING');
    if (so_khach && t.suc_chua && so_khach > t.suc_chua) throw new AppError(`Bàn chỉ chứa tối đa ${t.suc_chua} người`, 400, 'CAPACITY_EXCEEDED');
    const { rows: [o] } = await client.query(
      `INSERT INTO don_hang (loai_don, ma_ban, ma_tai_khoan, so_khach, ghi_chu) VALUES ('TAI_BAN', $1, $2, $3, $4) RETURNING ma_don_hang`,
      [id, userId, so_khach || null, ghi_chu || null]);
    const { rows: [full] } = await client.query('SELECT * FROM v_don_hang_tong_quan WHERE ma_don_hang = $1', [o.ma_don_hang]);
    return full;
  });
}
