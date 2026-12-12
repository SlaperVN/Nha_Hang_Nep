import ExcelJS from 'exceljs';
import { query } from '../../database/with-tx.js';
import { AppError } from '../../shared/app-error.js';

export async function getDashboard() {
  const { rows } = await query('SELECT * FROM v_dashboard_van_hanh');
  return rows[0];
}

export async function getRevenueByDay() {
  const { rows } = await query('SELECT * FROM v_doanh_thu_ngay');
  return rows;
}

/** Doanh thu gộp theo ngày/tuần/tháng trong khoảng [from, to]. */
export async function getRevenue({ group = 'day', from, to }) {
  if (!['day', 'week', 'month'].includes(group)) throw new AppError('group phải là day, week hoặc month', 400, 'BAD_REQUEST');
  const p = []; const where = [];
  if (from) { p.push(from); where.push(`ngay >= $${p.length}::date`); }
  if (to) { p.push(to); where.push(`ngay <= $${p.length}::date`); }
  const { rows } = await query(
    `SELECT date_trunc('${group}', ngay::timestamp)::date AS ky,
            sum(so_hoa_don)::int AS so_hoa_don, COALESCE(sum(tong_thu),0) AS tong_thu,
            COALESCE(sum(thu_tien_mat),0) AS thu_tien_mat, COALESCE(sum(thu_chuyen_khoan),0) AS thu_chuyen_khoan,
            COALESCE(sum(thu_the),0) AS thu_the, COALESCE(sum(thu_vi_dien_tu),0) AS thu_vi_dien_tu,
            COALESCE(sum(tong_giam_gia),0) AS tong_giam_gia, COALESCE(sum(tong_vat),0) AS tong_vat
       FROM v_doanh_thu_ngay ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      GROUP BY 1 ORDER BY 1`, p);
  return rows;
}

/** Tổng hợp đơn trong kỳ. Đơn đã gộp (DA_GOP) KHÔNG tính là đơn hủy. */
export async function getSummary({ from, to }) {
  const p = []; const where = [];
  if (from) { p.push(from); where.push(`(ngay_tao AT TIME ZONE 'Asia/Ho_Chi_Minh')::date >= $${p.length}::date`); }
  if (to) { p.push(to); where.push(`(ngay_tao AT TIME ZONE 'Asia/Ho_Chi_Minh')::date <= $${p.length}::date`); }
  const W = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const { rows: [r] } = await query(
    `SELECT count(*)::int AS tong_don,
            count(*) FILTER (WHERE trang_thai_don = 'DA_THANH_TOAN')::int AS don_hoan_tat,
            count(*) FILTER (WHERE trang_thai_don = 'DA_HUY')::int AS don_huy,
            count(*) FILTER (WHERE trang_thai_don = 'DA_GOP')::int AS don_da_gop,
            count(*) FILTER (WHERE trang_thai_don NOT IN ('DA_THANH_TOAN','DA_HUY','DA_GOP'))::int AS don_dang_mo,
            COALESCE(sum(tong_tien) FILTER (WHERE trang_thai_don = 'DA_THANH_TOAN'), 0) AS doanh_thu,
            COALESCE(round(avg(tong_tien) FILTER (WHERE trang_thai_don = 'DA_THANH_TOAN')), 0) AS gia_tri_trung_binh
       FROM don_hang ${W}`, p);
  return r;
}

export async function getBestSellingItems() {
  const { rows } = await query('SELECT * FROM v_mon_ban_chay WHERE so_luong_ban > 0 LIMIT 10');
  return rows;
}

export async function getKitchenPerformance() {
  const { rows } = await query('SELECT * FROM v_hieu_suat_bep');
  return rows;
}

export async function generateRevenueExcel() {
  // 1. Lấy dữ liệu
  const { rows } = await query('SELECT * FROM v_doanh_thu_ngay');
  
  // 2. Tạo workbook
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Doanh Thu');

  // 3. Cấu hình cột
  worksheet.columns = [
    { header: 'Ngày', key: 'ngay', width: 15 },
    { header: 'Số Hóa Đơn', key: 'so_hoa_don', width: 15 },
    { header: 'Tổng Thu (VNĐ)', key: 'tong_thu', width: 20, style: { numFmt: '#,##0' } },
    { header: 'Tiền Mặt', key: 'thu_tien_mat', width: 15, style: { numFmt: '#,##0' } },
    { header: 'Chuyển Khoản', key: 'thu_chuyen_khoan', width: 15, style: { numFmt: '#,##0' } },
  ];

  // Style cho header
  worksheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  worksheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0000FF' } };

  // 4. Đổ dữ liệu
  rows.forEach(row => {
    worksheet.addRow({
      ngay: row.ngay,
      so_hoa_don: row.so_hoa_don,
      tong_thu: Number(row.tong_thu),
      thu_tien_mat: Number(row.thu_tien_mat || 0),
      thu_chuyen_khoan: Number(row.thu_chuyen_khoan || 0)
    });
  });

  // 5. Trả về buffer
  return await workbook.xlsx.writeBuffer();
}