// Cấu hình công khai của backend v3: GET /settings/public -> { PHI_DICH_VU_PHAN_TRAM: 5, VAT_PHAN_TRAM: 8, GIA_DA_BAO_GOM_VAT: 0, ... } (số).
// Backend CHƯA trả giờ mở cửa (nằm ở bảng chi_nhanh.gio_mo_cua / gio_dong_cua, không có API công khai):
// web dùng cấu hình tạm 07:00–22:00 (theo yêu cầu nhóm), và tự dùng GIO_MO_CUA / GIO_DONG_CUA nếu backend thêm vào /settings/public.
// LƯU Ý: chi_nhanh mặc định 10:00–22:00 và backend kiểm giờ đặt bàn theo bảng này (OUTSIDE_OPENING_HOURS).
import { request } from './http.js';

export const DEFAULT_OPENING = { open: '07:00', close: '22:00' };
// Bếp ngừng nhận đơn mang đi trước giờ đóng cửa (như mô phỏng: đóng 22:00, nhận đến 21:30).
export const LAST_ORDER_BEFORE_CLOSE_MINUTES = 30;

let cache = null;
let loading = null;

const hhmm = (v) => {
  const m = String(v ?? '').match(/^(\d{1,2}):(\d{2})/);
  return m ? `${m[1].padStart(2, '0')}:${m[2]}` : null;
};

/** Tải một lần (lỗi mạng: dùng mặc định, không chặn màn hình). */
export function loadPublicSettings() {
  if (cache) return Promise.resolve(cache);
  loading ??= request('GET', '/settings/public', { auth: 'none' })
    .then((r) => (cache = r ?? {}))
    .catch(() => (cache = {}))
    .finally(() => {
      loading = null;
    });
  return loading;
}

/** Tải lại cấu hình công khai (sau khi Quản lý đổi giờ mở cửa / thời gian chuẩn bị). */
export function refreshPublicSettings() {
  cache = null;
  return loadPublicSettings();
}

export const publicSettingsNow = () => cache ?? {};

/** Giờ mở cửa hiện biết (đồng bộ): từ /settings/public nếu có khóa GIO_MO_CUA/GIO_DONG_CUA, không thì mặc định. */
export function openingHoursNow() {
  const s = publicSettingsNow();
  return { open: hhmm(s.GIO_MO_CUA) ?? DEFAULT_OPENING.open, close: hhmm(s.GIO_DONG_CUA) ?? DEFAULT_OPENING.close };
}

/** Chỉ dùng trong test. */
export function resetPublicSettingsForTest(value = null) {
  cache = value;
  loading = null;
}

/**
 * Tỷ lệ phí dịch vụ và VAT (0.05 = 5%) từ GET /settings/public (PHI_DICH_VU_PHAN_TRAM, VAT_PHAN_TRAM).
 * Thiếu khóa thì null -> giao diện ẩn dấu %, chỉ hiện số tiền.
 */
export function feeRatesNow() {
  const s = publicSettingsNow();
  const rate = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v) / 100);
  return { serviceRate: rate(s.PHI_DICH_VU_PHAN_TRAM), vatRate: rate(s.VAT_PHAN_TRAM) };
}

/** Gắn tỷ lệ phí/VAT vào hóa đơn hoặc bill (giữ tỷ lệ đã có). */
export async function withFeeRates(obj) {
  if (!obj) return obj;
  await loadPublicSettings();
  const r = feeRatesNow();
  return { ...obj, serviceRate: obj.serviceRate ?? r.serviceRate, vatRate: obj.vatRate ?? r.vatRate };
}

/** Thời gian chuẩn bị tối thiểu cho món mang đi (phút): Quản lý chỉnh được (MON_MANG_DI_CHUAN_BI_PHUT), mặc định 15. */
export function takeawayPrepMinutes() {
  const n = Number(publicSettingsNow().MON_MANG_DI_CHUAN_BI_PHUT);
  return Number.isFinite(n) && n >= 0 ? n : 15;
}
/** Quá giờ lấy món bao nhiêu phút thì đơn mang đi bị "Quá hạn" (MON_MANG_DI_QUA_HAN_PHUT), mặc định 30. */
export function takeawayOverdueMinutes() {
  const n = Number(publicSettingsNow().MON_MANG_DI_QUA_HAN_PHUT);
  return Number.isFinite(n) && n > 0 ? n : 30;
}
