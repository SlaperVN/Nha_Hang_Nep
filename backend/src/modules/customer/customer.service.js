import { query, withTx } from '../../database/with-tx.js';
import { AppError } from '../../shared/app-error.js';

// Chỉ trả cột công khai; KHÔNG BAO GIỜ trả mat_khau_ma_hoa.
const COLS = `tk.ma_tai_khoan, tk.ho_ten, tk.ten_dang_nhap, tk.email, tk.so_dien_thoai,
              (CASE WHEN tk.trang_thai_tai_khoan = 'HOAT_DONG' AND tk.khoa_den IS NOT NULL AND tk.khoa_den > now() THEN 'BI_KHOA' ELSE tk.trang_thai_tai_khoan END) AS trang_thai_tai_khoan,
              (tk.trang_thai_tai_khoan = 'HOAT_DONG' AND tk.khoa_den IS NOT NULL AND tk.khoa_den > now()) AS khoa_tam, tk.khoa_den, tk.so_lan_dang_nhap_sai, tk.ngay_tao, tk.lan_dang_nhap_cuoi,
              (SELECT count(*)::int FROM don_hang d WHERE d.ma_tai_khoan = tk.ma_tai_khoan) AS so_don`;

// Trạng thái hiệu lực: khóa tạm do sai mật khẩu (khoa_den > now) cũng tính là BI_KHOA.
const EFF_TK = "CASE WHEN tk.trang_thai_tai_khoan = 'HOAT_DONG' AND tk.khoa_den IS NOT NULL AND tk.khoa_den > now() THEN 'BI_KHOA' ELSE tk.trang_thai_tai_khoan END";

export async function listCustomers({ q, trang_thai, page, limit } = {}) {
  const pg = Math.max(parseInt(page, 10) || 1, 1);
  const lim = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 100);
  const params = []; const cond = [`vt.ten_vai_tro = 'KHACH'`];
  if (q && String(q).trim()) {
    params.push(`%${String(q).trim()}%`);
    cond.push(`(tk.ho_ten ILIKE $${params.length} OR tk.ten_dang_nhap ILIKE $${params.length}
               OR tk.email ILIKE $${params.length} OR tk.so_dien_thoai ILIKE $${params.length})`);
  }
  if (trang_thai) {
    if (!['HOAT_DONG', 'BI_KHOA', 'NGUNG_HOAT_DONG'].includes(trang_thai)) {
      throw AppError.badRequest('trang_thai không hợp lệ', 'INVALID_FORMAT');
    }
    params.push(trang_thai);
    cond.push(`(${EFF_TK}) = $${params.length}`);
  }
  const where = `WHERE ${cond.join(' AND ')}`;
  const { rows: [c] } = await query(
    `SELECT count(*)::int AS n FROM tai_khoan tk JOIN vai_tro vt ON vt.ma_vai_tro = tk.ma_vai_tro ${where}`, params);
  const { rows } = await query(
    `SELECT ${COLS} FROM tai_khoan tk JOIN vai_tro vt ON vt.ma_vai_tro = tk.ma_vai_tro ${where}
      ORDER BY tk.ma_tai_khoan DESC LIMIT ${lim} OFFSET ${(pg - 1) * lim}`, params);
  return { data: rows, pagination: { total: c.n, page: pg, limit: lim, total_pages: Math.ceil(c.n / lim) } };
}

export async function getCustomer(id) {
  if (!Number.isInteger(id)) throw AppError.notFound('Không tìm thấy khách hàng');
  const { rows: [u] } = await query(
    `SELECT ${COLS} FROM tai_khoan tk JOIN vai_tro vt ON vt.ma_vai_tro = tk.ma_vai_tro
      WHERE tk.ma_tai_khoan = $1 AND vt.ten_vai_tro = 'KHACH'`, [id]);
  if (!u) throw AppError.notFound('Không tìm thấy khách hàng');
  return u;
}

export async function setCustomerLock(id, lock, adminId) {
  if (!Number.isInteger(id)) throw AppError.notFound('Không tìm thấy khách hàng');
  await withTx({ userId: adminId }, async (client) => {
    const { rows: [u] } = await client.query(
      `UPDATE tai_khoan tk SET trang_thai_tai_khoan = $2, so_lan_dang_nhap_sai = 0, khoa_den = NULL
         FROM vai_tro vt
        WHERE tk.ma_tai_khoan = $1 AND vt.ma_vai_tro = tk.ma_vai_tro AND vt.ten_vai_tro = 'KHACH'
        RETURNING tk.ma_tai_khoan`, [id, lock ? 'BI_KHOA' : 'HOAT_DONG']);
    if (!u) throw AppError.notFound('Không tìm thấy khách hàng');
    if (lock) {
      await client.query(
        'UPDATE phien_dang_nhap SET da_thu_hoi = true, thoi_gian_thu_hoi = now() WHERE ma_tai_khoan = $1 AND da_thu_hoi = false', [id]);
    }
    await client.query(
      `INSERT INTO nhat_ky_he_thong (ma_tai_khoan, hanh_dong, ten_doi_tuong, ma_doi_tuong, chi_tiet_nhat_ky)
       VALUES ($1, $2, 'tai_khoan', $3, $4)`,
      [adminId, lock ? 'KHOA_KHACH_HANG' : 'MO_KHOA_KHACH_HANG', id, lock ? 'Khóa tài khoản khách hàng' : 'Mở khóa tài khoản khách hàng']);
  });
  return getCustomer(id);
}
