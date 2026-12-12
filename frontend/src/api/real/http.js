// NGOẠI LỆ CÓ CHỦ ĐÍCH cho quy tắc "không fetch": chỉ thư mục src/api/real được gọi mạng thật.
// Gọi backend của nhóm (Express, /api/v1). Bao gói backend: thành công { success: true, data },
// lỗi { success: false, error: { code, message, details? } } -> ApiError(status, code, message thân thiện, details).
// Xác thực:
//   auth: 'staff' -> Authorization: Bearer <accessToken>; nhận 401 thì làm mới token MỘT lần (hàng đợi chung) rồi gọi lại.
//   auth: 'table' -> Authorization: Bearer <table token> của khách quét QR (opts.tableToken).
//   auth: 'none'  -> không gửi token (thực đơn, QR, đăng nhập).
import { ApiError } from '../client.js';
import { getAccessToken, getTokens, setTokens, signalAuthExpired } from './session.js';

/** Gốc API: VITE_API_BASE_URL (vd http://localhost:5000) hoặc rỗng = cùng nguồn, đi qua proxy /api của Vite. */
export const apiBaseUrl = () => String(import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '');

// Lệnh đọc: 8 giây. Lệnh ghi: 30 giây — hủy phía trình duyệt KHÔNG dừng được backend (đơn vẫn được tạo), nên chờ đủ lâu
// cho backend xử lý xong (giao dịch đặt món có khóa bàn, trigger tính tiền, idempotency).
const TIMEOUT_MS = 8000;
const WRITE_TIMEOUT_MS = 30000;

/** Thông báo thân thiện theo mã HTTP khi backend không gửi thông điệp dùng được. */
const STATUS_MESSAGE = {
  400: 'Dữ liệu gửi lên chưa hợp lệ.',
  401: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  403: 'Bạn không có quyền thực hiện thao tác này.',
  404: 'Không tìm thấy dữ liệu yêu cầu.',
  409: 'Dữ liệu vừa được người khác thay đổi. Vui lòng tải lại rồi thử lại.',
  429: 'Thao tác quá nhiều lần. Vui lòng đợi một phút rồi thử lại.',
  500: 'Máy chủ gặp lỗi. Vui lòng thử lại sau.',
  503: 'Máy chủ tạm thời không sẵn sàng. Vui lòng thử lại sau.',
};

/** Mã lỗi backend -> thông điệp tiếng Việt dễ hiểu (backend có thông điệp riêng thì ưu tiên thông điệp đó, trừ lỗi kỹ thuật). */
const CODE_MESSAGE = {
  INTERNAL_ERROR: STATUS_MESSAGE[500],
  DB_UNAVAILABLE: STATUS_MESSAGE[503],
  CONCURRENCY_CONFLICT: 'Có người khác vừa thao tác trên cùng dữ liệu. Vui lòng thử lại.',
  DUPLICATE_DATA: 'Dữ liệu này đã tồn tại.',
  INVALID_REFERENCE: 'Dữ liệu liên quan không còn tồn tại. Vui lòng tải lại.',
  RATE_LIMITED: STATUS_MESSAGE[429],
  ROUTE_NOT_FOUND: 'Chức năng này chưa có trên backend.',
  // Cùng Idempotency-Key nhưng nội dung khác: lần gửi trước (có thể đã thành công) dùng khóa này với giỏ khác.
  IDEMPOTENCY_KEY_MISMATCH: 'Lần gửi trước của đơn này có thể đã được tạo. Vui lòng kiểm tra danh sách đơn trước khi đặt lại.',
};
const TECHNICAL = new Set(['INTERNAL_ERROR', 'DB_UNAVAILABLE', 'ROUTE_NOT_FOUND', 'IDEMPOTENCY_KEY_MISMATCH']);

export function friendlyError(status, error = {}) {
  const code = error.code ?? (status ? `HTTP_${status}` : 'BACKEND_ERROR');
  const fromCode = CODE_MESSAGE[code];
  const message = TECHNICAL.has(code) ? fromCode : error.message || fromCode || STATUS_MESSAGE[status] || `Máy chủ trả lỗi ${status}.`;
  let details = error.details;
  // VALIDATION_ERROR của backend: details = [{ path, message }] -> { fields: { path: message } } như phía FE.
  if (Array.isArray(details)) {
    details = { list: details, fields: Object.fromEntries(details.map((d) => [d.path, d.message])) };
  }
  return new ApiError(status || 500, code, message, details ?? {});
}

export const unreachable = () =>
  new ApiError(0, 'BACKEND_UNREACHABLE', 'Không kết nối được máy chủ. Kiểm tra backend đã chạy chưa, hoặc dùng dữ liệu mô phỏng.');

async function rawFetch(method, path, { body, token, headers = {} } = {}) {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), method === 'GET' ? TIMEOUT_MS : WRITE_TIMEOUT_MS) : null;
  const h = { Accept: 'application/json', ...headers };
  // FormData (tải ảnh): để trình duyệt tự đặt multipart/form-data kèm boundary; còn lại gửi JSON.
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  if (body !== undefined && !isForm) h['Content-Type'] = 'application/json';
  if (token) h.Authorization = `Bearer ${token}`;
  let res;
  try {
    res = await fetch(`${apiBaseUrl()}/api/v1${path}`, {
      method,
      headers: h,
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
      credentials: 'include', // cookie refreshToken (HttpOnly, path /api/v1/auth)
      signal: ctrl?.signal,
    });
  } catch {
    throw unreachable();
  } finally {
    if (timer) clearTimeout(timer);
  }
  let json = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  return { res, json };
}

/* ===== Làm mới token: hàng đợi chung — nhiều lệnh cùng nhận 401 chỉ gọi /auth/refresh một lần ===== */
let refreshing = null;

export function refreshTokens() {
  if (!refreshing) {
    refreshing = (async () => {
      const refreshToken = getTokens()?.refreshToken;
      const { res, json } = await rawFetch('POST', '/auth/refresh', { body: refreshToken ? { refreshToken } : {} });
      if (!res.ok || json?.success !== true || !json.data?.accessToken) {
        signalAuthExpired(STATUS_MESSAGE[401]);
        throw friendlyError(401, { code: 'SESSION_EXPIRED', message: STATUS_MESSAGE[401] });
      }
      setTokens({ accessToken: json.data.accessToken, refreshToken: json.data.refreshToken });
      return json.data.accessToken;
    })().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

/**
 * Gọi API. opts: { body, auth: 'staff'|'table'|'none', tableToken, headers }.
 * Trả về `data` của bao gói; lỗi -> ApiError.
 */
export async function request(method, path, opts = {}) {
  const auth = opts.auth ?? 'staff';
  const tokenFor = () => (auth === 'staff' ? getAccessToken() : auth === 'table' ? opts.tableToken : null);
  if (auth === 'staff' && !getAccessToken()) {
    throw friendlyError(401, { code: 'NOT_LOGGED_IN', message: 'Vui lòng đăng nhập bằng tài khoản backend để dùng chức năng này.' });
  }
  // POST có Idempotency-Key: lỗi mạng/hết giờ -> gửi lại MỘT lần đúng khóa đó (backend trả lại đơn đã tạo, không tạo trùng).
  const idempotent = method === 'POST' && Boolean(opts.headers?.['Idempotency-Key']);
  let res;
  let json;
  try {
    ({ res, json } = await rawFetch(method, path, { body: opts.body, token: tokenFor(), headers: opts.headers }));
  } catch (e) {
    if (!idempotent || e.code !== 'BACKEND_UNREACHABLE') throw e;
    ({ res, json } = await rawFetch(method, path, { body: opts.body, token: tokenFor(), headers: opts.headers }));
  }
  if (res.status === 401 && auth === 'staff') {
    await refreshTokens();
    ({ res, json } = await rawFetch(method, path, { body: opts.body, token: tokenFor(), headers: opts.headers }));
    if (res.status === 401) signalAuthExpired(STATUS_MESSAGE[401]);
  }
  if (!res.ok || !json || json.success !== true) throw friendlyError(res.status, json?.error ?? {});
  return json.data;
}

export const getJson = (path, opts = { auth: 'none' }) => request('GET', path, opts);

/**
 * Tải file (Excel…) có token nhân viên: trả về { blob, filename } và, nếu có trình duyệt, mở hộp lưu file.
 * Lỗi của server (JSON { success: false, error }) báo đúng thông điệp; 401 thì làm mới token một lần.
 */
export async function downloadFile(path, fallbackName = 'tai-ve') {
  if (!getAccessToken()) throw friendlyError(401, { code: 'NOT_LOGGED_IN', message: 'Vui lòng đăng nhập bằng tài khoản backend để dùng chức năng này.' });
  const get = () => fetch(`${apiBaseUrl()}/api/v1${path}`, { method: 'GET', headers: { Authorization: `Bearer ${getAccessToken()}` }, credentials: 'include' });
  let res;
  try {
    res = await get();
    if (res.status === 401) {
      await refreshTokens();
      res = await get();
    }
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw unreachable();
  }
  const type = res.headers?.get?.('Content-Type') ?? '';
  if (!res.ok || type.includes('application/json')) {
    const json = await res.json().catch(() => null);
    throw friendlyError(res.status, json?.error ?? {});
  }
  const disp = res.headers?.get?.('Content-Disposition') ?? '';
  const filename = (disp.match(/filename="?([^";]+)"?/) ?? [])[1] ?? fallbackName;
  const blob = await res.blob();
  if (typeof document !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    // Giữ tham chiếu lúc gọi: môi trường thiếu revokeObjectURL (hoặc đổi sau đó) không làm văng lỗi trong hẹn giờ.
    const revoke = typeof URL.revokeObjectURL === 'function' ? URL.revokeObjectURL.bind(URL) : null;
    const href = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = href;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    if (revoke) setTimeout(() => revoke(href), 0);
  }
  return { blob, filename };
}

/** Chức năng FE có mà backend chưa có: ở chế độ thật báo rõ, không bịa endpoint. */
export function notOnBackend(what = 'Chức năng này') {
  return new ApiError(501, 'NOT_ON_BACKEND', `${what} chưa có trên backend. Tắt chế độ backend thật (VITE_USE_REAL_API=false) để dùng dữ liệu mô phỏng.`);
}
