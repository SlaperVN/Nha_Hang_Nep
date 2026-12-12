import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import * as controller from './setting.controller.js';
import { query } from '../../database/with-tx.js';
import { h } from '../../shared/route.js';
import { isOpenNow } from '../../middlewares/require-open.js';
import { AppError } from '../../shared/app-error.js';

const router = Router();
// Công khai: các thông số FE cần để hiển thị tiền (không lộ cấu hình nhạy cảm)
router.get('/public', h(async () => {
  const { rows } = await query(`SELECT khoa_cau_hinh, gia_tri FROM cau_hinh_he_thong
    WHERE khoa_cau_hinh IN ('PHI_DICH_VU_PHAN_TRAM','VAT_PHAN_TRAM','GIA_DA_BAO_GOM_VAT','MON_SO_LUONG_TOI_DA','THOI_LUONG_GIU_BAN_PHUT','QR_HET_HAN_PHUT','DAT_BAN_SUA_HUY_TRUOC_GIO','DAT_BAN_QUA_HAN_PHUT','COC_MOI_NGUOI','THOI_GIAN_GIU_COC_PHUT','MON_MANG_DI_CHUAN_BI_PHUT','MON_MANG_DI_QUA_HAN_PHUT','CHAN_THANH_TOAN_NGOAI_GIO','CHAN_DAT_MON_NGOAI_GIO')`);
  const out = Object.fromEntries(rows.map((r) => [r.khoa_cau_hinh, Number(r.gia_tri)]));
  // ĐX-2: giờ mở/đóng cửa của chi nhánh (chuỗi HH:MM) để FE dựng khung giờ đặt bàn/lấy món.
  const { rows: [cn] } = await query(`SELECT to_char(gio_mo_cua, 'HH24:MI') AS mo, to_char(gio_dong_cua, 'HH24:MI') AS dong
    FROM chi_nhanh WHERE trang_thai = 'HOAT_DONG' ORDER BY ma_chi_nhanh LIMIT 1`);
  if (cn) { out.GIO_MO_CUA = cn.mo; out.GIO_DONG_CUA = cn.dong; }
  out.NHA_HANG_DANG_MO = (await isOpenNow()).open ? 1 : 0;
  return out;
}));
router.use(authenticate, authorize('QUAN_LY'));

// Quản lý đổi giờ mở / đóng cửa của chi nhánh (đặt bàn và đặt món mang đi dùng giờ này).
router.patch('/opening-hours', h(async (req) => {
  const re = /^([01]\d|2[0-3]):[0-5]\d$/;
  const { gio_mo_cua: mo, gio_dong_cua: dong } = req.body || {};
  if (!re.test(mo || '') || !re.test(dong || '')) throw new AppError('Giờ mở/đóng cửa phải dạng HH:MM, ví dụ 08:00 và 22:00', 400, 'HOURS_INVALID');
  if (mo >= dong) throw new AppError('Giờ mở cửa phải sớm hơn giờ đóng cửa', 400, 'HOURS_INVALID');
  const { rows } = await query(
    `UPDATE chi_nhanh SET gio_mo_cua = $1::time, gio_dong_cua = $2::time
      WHERE ma_chi_nhanh = (SELECT ma_chi_nhanh FROM chi_nhanh WHERE trang_thai = 'HOAT_DONG' ORDER BY ma_chi_nhanh LIMIT 1)
      RETURNING to_char(gio_mo_cua, 'HH24:MI') AS gio_mo_cua, to_char(gio_dong_cua, 'HH24:MI') AS gio_dong_cua`, [mo, dong]);
  if (!rows[0]) throw new AppError('Không tìm thấy chi nhánh đang hoạt động', 404, 'BRANCH_NOT_FOUND');
  return rows[0];
}));

router.get('/', controller.getSettings);
router.patch('/:khoa', controller.updateSetting);

export default router;