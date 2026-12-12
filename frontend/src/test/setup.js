import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

// Mỗi test bắt đầu với bộ nhớ trình duyệt sạch (tài khoản mẫu, bộ đếm khóa, OTP, giỏ hàng, phiên).
afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
});
