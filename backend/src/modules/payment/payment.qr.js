import { buildVietQr, tenNguoiNhan } from './vietqr.js';
import crypto from 'node:crypto';
import { withTx } from '../../database/with-tx.js';
import { AppError } from '../../shared/app-error.js';

const OPEN = `SELECT ma_don_hang, ma_don, ma_tai_khoan, trang_thai_don, tong_tien FROM don_hang WHERE ma_don_hang = $1`;

function present(p, ma_don) {
  return {
    ma_thanh_toan: p.ma_thanh_toan, ma_don_hang: p.ma_don_hang, ma_don, so_tien: Number(p.so_tien),
    noi_dung_chuyen_khoan: p.noi_dung_qr, ma_qr: buildVietQr({ soTien: p.so_tien, noiDung: p.noi_dung_qr }), ten_nguoi_nhan: tenNguoiNhan(), ma_giao_dich: p.ma_giao_dich, trang_thai: p.trang_thai_thanh_toan,
    het_han_luc: p.thoi_gian_het_han,
    con_lai_giay: Math.max(0, Math.round((new Date(p.thoi_gian_het_han) - Date.now()) / 1000)),
  };
}

async function loadOrder(client, id, user, lock) {
  const { rows: [o] } = await client.query(OPEN + (lock ? ' FOR UPDATE' : ''), [id]);
  // Khách chỉ thấy đơn của mình; đơn người khác trả 404 (không lộ đơn).
  if (!o || (user.role === 'KHACH' && o.ma_tai_khoan !== user.userId)) throw AppError.notFound('Không tìm thấy đơn hàng');
  return o;
}

/** Tạo mã QR chuyển khoản cho một đơn (khách đã đăng nhập: đơn của mình; nhân viên: mọi đơn). Còn hạn thì trả lại mã cũ. */
export async function createOrderQr(maDonHang, user) {
  return withTx({ userId: user.userId }, async (client) => {
    const o = await loadOrder(client, maDonHang, user, true);
    if (['DA_THANH_TOAN', 'DA_HUY', 'DA_GOP'].includes(o.trang_thai_don)) throw new AppError('Đơn đã đóng, không thể thanh toán', 409, 'ORDER_CLOSED');
    const { rows: [paid] } = await client.query(
      `SELECT COALESCE(SUM(so_tien), 0) AS da_tra FROM thanh_toan WHERE ma_don_hang = $1 AND trang_thai_thanh_toan = 'THANH_CONG'`, [o.ma_don_hang]);
    if (Number(paid.da_tra) >= Number(o.tong_tien)) throw new AppError('Đơn đã được thanh toán đủ', 409, 'ORDER_CLOSED');
    const { rows: [pend] } = await client.query(
      `SELECT * FROM thanh_toan WHERE ma_don_hang = $1 AND trang_thai_thanh_toan = 'CHO_XU_LY' ORDER BY ma_thanh_toan DESC LIMIT 1`, [o.ma_don_hang]);
    if (pend) {
      if (new Date(pend.thoi_gian_het_han) > new Date() && Number(pend.so_tien) === Number(o.tong_tien)) return present(pend, o.ma_don);
      await client.query(`UPDATE thanh_toan SET trang_thai_thanh_toan = 'THAT_BAI' WHERE ma_thanh_toan = $1`, [pend.ma_thanh_toan]);
    }
    const { rows: [p] } = await client.query(
      `INSERT INTO thanh_toan (ma_don_hang, phuong_thuc_thanh_toan, so_tien, trang_thai_thanh_toan, ma_giao_dich, noi_dung_qr, thoi_gian_het_han)
       VALUES ($1,'CHUYEN_KHOAN',$2,'CHO_XU_LY',$3,$4, now() + make_interval(mins => fn_cau_hinh_so('QR_HET_HAN_PHUT', 5)::int))
       RETURNING *`,
      [o.ma_don_hang, o.tong_tien, `QR-${o.ma_don}-${crypto.randomBytes(3).toString('hex')}`, `NEP ${o.ma_don}`]);
    return present(p, o.ma_don);
  });
}

/** Theo dõi giao dịch QR của đơn; quá hạn thì chuyển THAT_BAI. */
export async function getOrderQr(maDonHang, paymentId, user) {
  return withTx({ userId: user.userId }, async (client) => {
    const o = await loadOrder(client, maDonHang, user, false);
    const { rows: [p] } = await client.query(`SELECT * FROM thanh_toan WHERE ma_thanh_toan = $1 AND ma_don_hang = $2 FOR UPDATE`, [paymentId, o.ma_don_hang]);
    if (!p) throw AppError.notFound('Không tìm thấy giao dịch');
    if (p.trang_thai_thanh_toan === 'CHO_XU_LY' && p.thoi_gian_het_han && new Date(p.thoi_gian_het_han) <= new Date()) {
      await client.query(`UPDATE thanh_toan SET trang_thai_thanh_toan = 'THAT_BAI' WHERE ma_thanh_toan = $1`, [paymentId]);
      p.trang_thai_thanh_toan = 'THAT_BAI';
    }
    return present(p, o.ma_don);
  });
}
