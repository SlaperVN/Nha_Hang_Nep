import { withTx, query } from '../../database/with-tx.js';
import { AppError } from '../../shared/app-error.js';

const BASE = `
  SELECT h.ma_hoa_don, h.so_hoa_don, h.ma_don_hang, d.ma_don, d.loai_don, h.tong_tien_hoa_don, h.ngay_phat_hanh,
         h.trang_thai_hoa_don, h.da_in, h.so_lan_in, h.ten_khach_hang, b.ten_ban,
         t.phuong_thuc_thanh_toan, t.ma_thanh_toan, d.tien_tam_tinh, d.tien_giam_gia, d.tien_phi_dich_vu, d.tien_vat
    FROM hoa_don h
    JOIN don_hang d ON d.ma_don_hang = h.ma_don_hang
    LEFT JOIN ban_an b ON b.ma_ban = d.ma_ban
    LEFT JOIN thanh_toan t ON t.ma_thanh_toan = h.ma_thanh_toan`;

export async function listInvoices({ from, to, q, phuong_thuc, page = 1, limit = 20 }) {
  const where = []; const p = [];
  if (from) { p.push(from); where.push(`(h.ngay_phat_hanh AT TIME ZONE 'Asia/Ho_Chi_Minh')::date >= $${p.length}::date`); }
  if (to) { p.push(to); where.push(`(h.ngay_phat_hanh AT TIME ZONE 'Asia/Ho_Chi_Minh')::date <= $${p.length}::date`); }
  if (phuong_thuc) { p.push(phuong_thuc); where.push(`t.phuong_thuc_thanh_toan = $${p.length}`); }
  if (q) { p.push(`%${q}%`); where.push(`(h.so_hoa_don ILIKE $${p.length} OR d.ma_don ILIKE $${p.length} OR b.ten_ban ILIKE $${p.length})`); }
  const W = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const lim = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
  const off = (Math.max(parseInt(page, 10) || 1, 1) - 1) * lim;
  const { rows: [{ n }] } = await query(
    `SELECT count(*) AS n FROM hoa_don h JOIN don_hang d ON d.ma_don_hang = h.ma_don_hang
       LEFT JOIN ban_an b ON b.ma_ban = d.ma_ban LEFT JOIN thanh_toan t ON t.ma_thanh_toan = h.ma_thanh_toan ${W}`, p);
  const { rows } = await query(`${BASE} ${W} ORDER BY h.ngay_phat_hanh DESC, h.ma_hoa_don DESC LIMIT ${lim} OFFSET ${off}`, p);
  return { data: rows, pagination: { total: n, page: Math.floor(off / lim) + 1, limit: lim, total_pages: Math.ceil(n / lim) } };
}

export async function getInvoice(id) {
  const { rows: [inv] } = await query(`${BASE} WHERE h.ma_hoa_don = $1`, [id]);
  if (!inv) throw AppError.notFound('Không tìm thấy hóa đơn');
  const { rows: items } = await query(
    `SELECT m.ten_mon_an, c.so_luong, c.don_gia_tai_thoi_diem_dat AS don_gia, (c.so_luong * c.don_gia_tai_thoi_diem_dat) AS thanh_tien, c.ghi_chu
       FROM chi_tiet_don_hang c JOIN mon_an m USING (ma_mon_an)
      WHERE c.ma_don_hang = $1 AND c.trang_thai_bep <> 'DA_HUY' ORDER BY c.ma_chi_tiet_don_hang`, [inv.ma_don_hang]);
  const { rows: [pay] } = await query(
    `SELECT phuong_thuc_thanh_toan, so_tien, tien_khach_dua, tien_thua, thoi_gian_thanh_toan, ma_giao_dich
       FROM thanh_toan WHERE ma_thanh_toan = $1`, [inv.ma_thanh_toan]);
  const { rows: [km] } = await query(
    `SELECT g.ma_code_giam_gia, dg.so_tien_giam_thuc_te FROM don_hang_giam_gia dg JOIN ma_giam_gia g USING (ma_giam_gia) WHERE dg.ma_don_hang = $1`, [inv.ma_don_hang]);
  const { rows: [cn] } = await query(
    `SELECT n.ten_nha_hang, c.ten_chi_nhanh, c.dia_chi, c.hotline, c.ma_so_thue
       FROM chi_nhanh c LEFT JOIN nha_hang n USING (ma_nha_hang) ORDER BY c.ma_chi_nhanh LIMIT 1`);
  return { ...inv, items, thanh_toan: pay || null, khuyen_mai: km || null, nha_hang: cn || null };
}

export async function printInvoice(id, userId) {
  await withTx({ userId }, async (client) => {
    const { rows: [r] } = await client.query(
      'UPDATE hoa_don SET da_in = true, so_lan_in = so_lan_in + 1 WHERE ma_hoa_don = $1 AND trang_thai_hoa_don = \'DA_PHAT_HANH\' RETURNING 1', [id]);
    if (!r) throw AppError.notFound('Không tìm thấy hóa đơn hợp lệ để in');
  });
  return getInvoice(id);
}
