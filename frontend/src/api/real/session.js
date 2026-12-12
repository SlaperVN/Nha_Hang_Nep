// Phiên đăng nhập ở chế độ backend thật: accessToken + refreshToken (sessionStorage: mất khi đóng tab, không dùng localStorage),
// và table token của khách quét QR (theo từng mã QR). Không ghi token vào log.
const STAFF_KEY = 'nep.real.session';
const TABLE_KEY = 'nep.real.table';

const read = (key) => {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
};
const write = (key, value) => {
  try {
    if (value == null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* trình duyệt chặn lưu trữ: phiên chỉ còn trong bộ nhớ */
  }
};

let memory = read(STAFF_KEY);

export const getTokens = () => memory;
export const getAccessToken = () => memory?.accessToken ?? null;

export function setTokens({ accessToken, refreshToken } = {}) {
  memory = { accessToken: accessToken ?? null, refreshToken: refreshToken ?? memory?.refreshToken ?? null };
  write(STAFF_KEY, memory);
  tokenListeners.forEach((fn) => fn(memory));
}

export function clearTokens() {
  memory = null;
  write(STAFF_KEY, null);
  tokenListeners.forEach((fn) => fn(null));
}

const tokenListeners = new Set();
/** Nghe khi token đổi (socket kết nối lại bằng token mới). */
export function onTokens(fn) {
  tokenListeners.add(fn);
  return () => tokenListeners.delete(fn);
}

/** Phiên hết hạn hẳn (refresh thất bại): báo cho AuthProvider đưa người dùng về trang đăng nhập. */
export const AUTH_EXPIRED_EVENT = 'nep:real-auth-expired';
export function signalAuthExpired(message) {
  clearTokens();
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT, { detail: { message } }));
}

/** Vai trò ghi trong access token (chỉ ĐỌC phần payload để biết vai trò; không kiểm chữ ký, không ghi log). */
export function tokenRole(token) {
  try {
    const part = String(token ?? '').split('.')[1];
    if (!part) return null;
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=');
    return JSON.parse(atob(b64))?.role ?? null;
  } catch {
    return null;
  }
}

/** Access token của KHÁCH đang đăng nhập (null nếu chưa đăng nhập hoặc là nhân viên). Dùng cho header X-Customer-Token (ĐX-5). */
export function customerAccessToken() {
  const t = getAccessToken();
  return t && tokenRole(t) === 'KHACH' ? t : null;
}

/* ===== Khách tại bàn (QR) ===== */
export function getTableSession(code) {
  const all = read(TABLE_KEY) ?? {};
  return code ? all[code] ?? null : null;
}
export function setTableSession(code, s) {
  const all = read(TABLE_KEY) ?? {};
  if (s) all[code] = s;
  else delete all[code];
  write(TABLE_KEY, all);
}
/** Table token của bàn đang mở trên tab này (QR gần nhất). */
export function currentTableToken() {
  const all = read(TABLE_KEY) ?? {};
  const list = Object.values(all).sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
  return list[0]?.tableToken ?? null;
}

/** Chỉ dùng trong test. */
export function resetRealSessionForTest() {
  memory = null;
  write(STAFF_KEY, null);
  write(TABLE_KEY, null);
}
