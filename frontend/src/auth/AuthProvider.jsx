import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AuthContext } from './authContext.js';
import * as authApi from '../api/auth.js';
import { subscribe } from '../api/realtime.js';
import { isRealApi } from '../api/apiMode.js';
import { AUTH_EXPIRED_EVENT } from '../api/real/session.js';

const SESSION_KEY = 'nep.session';
const IDLE_TIMEOUT_MINUTES = 30;
const IDLE_MS = IDLE_TIMEOUT_MINUTES * 60 * 1000;

function readSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (!s?.token || !s?.user) return null;
    if (Date.now() - (s.lastActive ?? 0) > IDLE_MS) {
      localStorage.removeItem(SESSION_KEY);
      return { expired: true };
    }
    return s;
  } catch {
    return null;
  }
}

function writeSession(s) {
  try {
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    /* bỏ qua */
  }
}

/**
 * Phiên đăng nhập giả: lưu token + người dùng trong localStorage.
 * - Hết hạn sau 30 phút không thao tác (TC-AUTH-23).
 * - Đăng xuất xóa phiên; quay lại bằng nút Back sẽ bị chuyển về trang đăng nhập (TC-AUTH-11).
 */
export default function AuthProvider({ children }) {
  const initial = useRef(readSession());
  const [session, setSession] = useState(initial.current?.token ? initial.current : null);
  const [sessionMessage, setSessionMessage] = useState(
    initial.current?.expired ? 'Phiên làm việc đã hết hạn sau 30 phút không hoạt động. Vui lòng đăng nhập lại.' : '',
  );

  const expire = useCallback(() => {
    writeSession(null);
    setSession(null);
    setSessionMessage('Phiên làm việc đã hết hạn sau 30 phút không hoạt động. Vui lòng đăng nhập lại.');
  }, []);

  // Ghi nhận hoạt động của người dùng và kiểm tra hết hạn mỗi 30 giây.
  useEffect(() => {
    if (!session) return undefined;
    let last = Date.now();
    const touch = () => {
      const now = Date.now();
      if (now - last < 15000) return;
      last = now;
      const s = readSession();
      if (!s || s.expired) {
        expire();
        return;
      }
      writeSession({ ...s, lastActive: now });
    };
    const check = () => {
      const s = readSession();
      if (!s || s.expired) expire();
    };
    const events = ['pointerdown', 'keydown', 'scroll'];
    events.forEach((e) => window.addEventListener(e, touch, { passive: true }));
    const timer = setInterval(check, 30000);
    // Đồng bộ giữa các tab: đăng xuất ở tab khác thì tab này cũng thoát.
    const onStorage = (e) => {
      if (e.key === SESSION_KEY && !e.newValue) {
        // Chỉ thoát khi phiên bị xóa là của chính người dùng ở tab này (cùng người đăng xuất ở tab khác).
        let old = null;
        try {
          old = JSON.parse(e.oldValue ?? 'null');
        } catch {
          old = null;
        }
        if (!old?.user || old.user.id === session.user?.id) setSession(null);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => {
      events.forEach((e) => window.removeEventListener(e, touch));
      clearInterval(timer);
      window.removeEventListener('storage', onStorage);
    };
  }, [session, expire]);

  // Quản lý khóa tài khoản: phiên đang dùng của tài khoản đó bị vô hiệu ngay ở mọi tab (TC-ADM-18).
  // Chế độ backend thật: làm mới token thất bại -> về trang đăng nhập với thông báo.
  useEffect(() => {
    const onExpired = (e) => {
      writeSession(null);
      setSession(null);
      setSessionMessage(e.detail?.message ?? 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
    };
    window.addEventListener(AUTH_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, onExpired);
  }, []);

  // F14: phiên thật khôi phục khi tải lại trang mà thiếu SĐT/email (phiên lưu trước backend v6.2) -> bổ sung bằng GET /auth/me (một lần).
  const meFetched = useRef(false);
  useEffect(() => {
    const u = session?.user;
    if (!isRealApi() || !u || u.source !== 'backend' || (u.phone && u.email) || meFetched.current) return undefined;
    meFetched.current = true;
    let alive = true;
    authApi
      .fetchMe()
      .then((me) => {
        if (!alive || !me) return;
        setSession((s) => {
          if (!s?.user || s.user.id !== u.id) return s;
          const next = { ...s, user: { ...s.user, phone: s.user.phone || me.phone || '', email: s.user.email || me.email || '', fullName: s.user.fullName || me.fullName || '' } };
          writeSession(next);
          return next;
        });
      })
      .catch(() => {
        /* không có mạng / hết phiên: các màn vẫn dùng được, chỉ không điền sẵn SĐT */
      });
    return () => {
      alive = false;
    };
  }, [session?.user]);

  useEffect(() => {
    // Tài khoản backend không nằm trong kho mô phỏng: không kiểm khóa theo kho mô phỏng.
    if (!session?.user?.id || session.user.source === 'backend' || isRealApi()) return undefined;
    return subscribe([authApi.USERS_STORE_KEY], () => {
      try {
        authApi.checkSessionNow(session.user.id);
      } catch {
        // Chỉ xóa phiên đã lưu nếu đó là phiên của chính tài khoản bị khóa — không đăng xuất tab của tài khoản khác.
        if (readSession()?.user?.id === session.user.id) writeSession(null);
        setSession(null);
        setSessionMessage('Tài khoản của bạn đã bị khóa. Vui lòng liên hệ Quản lý.');
      }
    });
  }, [session?.user?.id, session?.user?.source]);

  const login = useCallback(async (identifier, password) => {
    const { token, user } = await authApi.login({ identifier, password });
    const s = { token, user, lastActive: Date.now() };
    writeSession(s);
    setSession(s);
    setSessionMessage('');
    return user;
  }, []);

  /** Chỉ dùng ở chế độ phát triển (trang /__dev-login). */
  const devLogin = useCallback((user) => {
    const s = { token: `dev-token-${user.id}`, user, lastActive: Date.now() };
    writeSession(s);
    setSession(s);
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      writeSession(null);
      setSession(null);
    }
  }, []);

  const updateUser = useCallback((user) => {
    setSession((s) => {
      if (!s) return s;
      const next = { ...s, user };
      writeSession(next);
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({
      user: session?.user ?? null,
      isAuthenticated: Boolean(session),
      login,
      devLogin,
      logout,
      updateUser,
      sessionMessage,
      clearSessionMessage: () => setSessionMessage(''),
    }),
    [session, login, devLogin, logout, updateUser, sessionMessage],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
