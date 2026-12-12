import { query } from '../database/with-tx.js';
import { AppError } from '../shared/app-error.js';

/** Nhà hàng đang trong giờ mở cửa (giờ Việt Nam) theo chi nhánh hoạt động đầu tiên. Không có chi nhánh: coi là đang mở. */
export async function isOpenNow() {
  const { rows: [r] } = await query(
    `SELECT (((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::time) >= gio_mo_cua
         AND ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::time) <  gio_dong_cua) AS mo,
            to_char(gio_mo_cua, 'HH24:MI') AS tu, to_char(gio_dong_cua, 'HH24:MI') AS den
       FROM chi_nhanh WHERE trang_thai = 'HOAT_DONG' ORDER BY ma_chi_nhanh LIMIT 1`);
  return r ? { open: r.mo, from: r.tu, to: r.den } : { open: true };
}

function guard(settingKey, doing) {
  return async function requireOpen(_req, _res, next) {
    try {
      const { rows: [c] } = await query(`SELECT fn_cau_hinh_so($1, 1) AS v`, [settingKey]);
      if (Number(c.v) === 0) return next();
      const s = await isOpenNow();
      if (s.open) return next();
      return next(new AppError(`Nhà hàng đã đóng cửa, chưa ${doing} được. Giờ mở cửa: ${s.from} – ${s.to}.`, 409, 'RESTAURANT_CLOSED'));
    } catch (e) {
      return next(e);
    }
  };
}

/**
 * Chặn thanh toán ngoài giờ mở cửa (409 RESTAURANT_CLOSED). Quản lý tắt được bằng cài đặt
 * CHAN_THANH_TOAN_NGOAI_GIO = 0 (vd khi còn khách ngồi lại sau giờ đóng cửa).
 */
export const requireOpenForPayment = guard('CHAN_THANH_TOAN_NGOAI_GIO', 'thanh toán');

/**
 * Chặn đặt món ngoài giờ mở cửa (tạo đơn, mở bàn, gọi thêm món): 409 RESTAURANT_CLOSED.
 * Tắt bằng cài đặt CHAN_DAT_MON_NGOAI_GIO = 0.
 */
export const requireOpenForOrdering = guard('CHAN_DAT_MON_NGOAI_GIO', 'đặt món');
