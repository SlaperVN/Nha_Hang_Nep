import { query } from '../../database/with-tx.js';

// Đơn mang đi quá giờ lấy MON_MANG_DI_QUA_HAN_PHUT phút mà chưa giao cho khách / chưa xử lý xong -> qua_han = true (tính khi đọc, luôn đúng theo giờ hiện tại).
const QUA_HAN_SQL = `(d.loai_don = 'MANG_DI' AND d.thoi_gian_lay_mon IS NOT NULL
   AND d.trang_thai_don IN ('MOI_TAO','DA_XAC_NHAN','DANG_CHUAN_BI','SAN_SANG')
   AND d.thoi_gian_lay_mon + make_interval(mins => fn_cau_hinh_so('MON_MANG_DI_QUA_HAN_PHUT', 30)::int) < now())`;
// Bọc view: thêm thoi_gian_lay_mon + qua_han mà không đổi view trong DB.
const VIEW_VOI_QUA_HAN = `(SELECT v.*, d.thoi_gian_lay_mon, ${QUA_HAN_SQL} AS qua_han
     FROM v_don_hang_tong_quan v JOIN don_hang d ON d.ma_don_hang = v.ma_don_hang) t`;

// Lấy danh sách đơn
export async function getOrders(f = {}) {
  const where = []; const p = [];
  if (f.trang_thai) { p.push(f.trang_thai); where.push(`trang_thai_don = $${p.length}`); }
  else where.push(`trang_thai_don NOT IN ('DA_HUY', 'DA_GOP')`);
  if (f.loai_don) { p.push(f.loai_don); where.push(`loai_don = $${p.length}`); }
  if (f.ma_ban) { p.push(f.ma_ban); where.push(`ma_ban = $${p.length}`); }
  if (f.from) { p.push(f.from); where.push(`(ngay_tao AT TIME ZONE 'Asia/Ho_Chi_Minh')::date >= $${p.length}::date`); }
  if (f.to) { p.push(f.to); where.push(`(ngay_tao AT TIME ZONE 'Asia/Ho_Chi_Minh')::date <= $${p.length}::date`); }
  if (f.q) { p.push(`%${f.q}%`); where.push(`(ma_don ILIKE $${p.length} OR ten_ban ILIKE $${p.length})`); }
  const { rows } = await query(
    `SELECT * FROM ${VIEW_VOI_QUA_HAN} WHERE ${where.join(' AND ')} ORDER BY ngay_tao DESC LIMIT 500`, p);
  return rows;
}

// Đơn của một khách hàng đã đăng nhập
export async function getOrdersOfCustomer(userId) {
  const { rows } = await query(
    `SELECT * FROM ${VIEW_VOI_QUA_HAN} WHERE ma_tai_khoan = $1 ORDER BY ngay_tao DESC LIMIT 200`, [userId]);
  return rows;
}

export async function getOrderLines(maDonHang) {
  const { rows } = await query(
    `SELECT c.ma_chi_tiet_don_hang, c.ma_mon_an, m.ten_mon_an, c.so_luong, c.don_gia_tai_thoi_diem_dat AS don_gia,
            (c.so_luong * c.don_gia_tai_thoi_diem_dat) AS thanh_tien, c.ghi_chu, c.trang_thai_bep,
            c.ly_do_huy, c.thoi_gian_phuc_vu, m.ma_tram,
            EXISTS (SELECT 1 FROM chi_tiet_phieu_bep p WHERE p.ma_chi_tiet_don_hang = c.ma_chi_tiet_don_hang) AS da_gui_bep
       FROM chi_tiet_don_hang c JOIN mon_an m ON m.ma_mon_an = c.ma_mon_an
      WHERE c.ma_don_hang = $1 ORDER BY c.ma_chi_tiet_don_hang`, [maDonHang]);
  return rows;
}

// Lấy chi tiết 1 đơn
export async function getOrderById(maDonHang) {
  const { rows } = await query(`
    SELECT v.*, d.thoi_gian_lay_mon, ${QUA_HAN_SQL} AS qua_han, d.ghi_chu, d.ten_nguoi_nhan, d.so_dien_thoai_nhan, d.dia_chi_giao, d.ly_do_huy, d.thoi_gian_huy,
           g.ma_code_giam_gia AS ma_giam_gia_ap_dung
      FROM v_don_hang_tong_quan v
      JOIN don_hang d ON d.ma_don_hang = v.ma_don_hang
      LEFT JOIN don_hang_giam_gia dg ON dg.ma_don_hang = v.ma_don_hang
      LEFT JOIN ma_giam_gia g ON g.ma_giam_gia = dg.ma_giam_gia
     WHERE v.ma_don_hang = $1`, [maDonHang]);
  if (!rows[0]) return null;
  return { ...rows[0], items: await getOrderLines(maDonHang) };
}