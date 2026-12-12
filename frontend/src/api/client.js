// Lớp gọi dữ liệu. Đợt 1 trả về dữ liệu mẫu; khi có backend chỉ cần thay phần thân các hàm trong src/api/*.js
// bằng fetch tới API thật (giữ nguyên tên hàm, tham số và hình dạng dữ liệu trả về), giao diện không phải sửa.

// Độ trễ mô phỏng mạng; khi chạy Vitest (MODE "test") bỏ trễ để test logic nhanh và ổn định.
import { publish } from './realtime.js';

export const API_DELAY_MS = import.meta.env.MODE === 'test' ? 0 : 350;

/** Lỗi trả về từ API (mô phỏng mã HTTP như backend thật). */
export class ApiError extends Error {
  constructor(status, code, message, details = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const clone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

/**
 * Mô phỏng một lệnh gọi mạng: trễ một chút, trả bản sao dữ liệu (tránh sửa nhầm dữ liệu mẫu).
 * opts.forceError: ép lỗi mạng (dùng cho trạng thái "Lỗi tải").
 */
export function mockRequest(producer, opts = {}) {
  const delay = import.meta.env.MODE === 'test' ? 0 : (opts.delay ?? API_DELAY_MS);
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      if (opts.forceError) {
        reject(new ApiError(503, 'NETWORK_ERROR', 'Kết nối tạm thời gián đoạn. Vui lòng thử lại.'));
        return;
      }
      try {
        resolve(clone(producer()));
      } catch (err) {
        reject(err);
      }
    }, delay);
  });
}

/** Kho lưu nhỏ trong localStorage để dữ liệu mẫu (tài khoản mới đăng ký, mật khẩu đã đổi…) còn sau khi tải lại trang. */
export const mockStore = {
  get(key, fallback) {
    try {
      const raw = localStorage.getItem(`nep.mock.${key}`);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(`nep.mock.${key}`, JSON.stringify(value));
    } catch {
      /* bỏ qua khi trình duyệt chặn lưu trữ */
    }
    publish(key);
  },
  remove(key) {
    try {
      localStorage.removeItem(`nep.mock.${key}`);
    } catch {
      /* bỏ qua */
    }
  },
};
