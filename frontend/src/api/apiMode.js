// Công tắc nguồn dữ liệu (Bước 2A): "mock" = dữ liệu mô phỏng (mặc định), "real" = backend thật của nhóm.
// Thứ tự ưu tiên: lựa chọn lưu trong trình duyệt (nút "Dùng dữ liệu mô phỏng" khi backend lỗi) > biến VITE_USE_REAL_API.
// Hiện chỉ phần thực đơn của khách đi theo công tắc này; mọi thứ khác luôn là mô phỏng.
export const API_MODE_KEY = 'nep.apiMode';

export function envWantsRealApi() {
  return String(import.meta.env.VITE_USE_REAL_API ?? '').toLowerCase() === 'true';
}

export function isRealApi() {
  try {
    const chosen = localStorage.getItem(API_MODE_KEY);
    if (chosen === 'mock') return false;
    if (chosen === 'real') return true;
  } catch {
    /* localStorage không dùng được: theo biến môi trường */
  }
  return envWantsRealApi();
}

/** Chọn nguồn dữ liệu cho trình duyệt này (null = theo biến môi trường). */
export function setApiMode(mode) {
  try {
    if (mode) localStorage.setItem(API_MODE_KEY, mode);
    else localStorage.removeItem(API_MODE_KEY);
  } catch {
    /* bỏ qua */
  }
}
