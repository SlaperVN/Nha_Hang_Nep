import process from 'node:process';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  // Bước 2A: khi VITE_API_BASE_URL để trống, trình duyệt gọi cùng nguồn (/api, /uploads) và Vite chuyển tiếp
  // sang backend của nhóm (tránh CORS). Không dùng khi chạy chế độ mô phỏng.
  const target = env.VITE_API_PROXY_TARGET || 'http://localhost:5000';
  const proxy = {
    '/api': { target, changeOrigin: true },
    '/uploads': { target, changeOrigin: true },
    // Bước 2B: socket.io (thời gian thực) cùng nguồn, chỉ có kết nối khi bật chế độ backend thật.
    '/socket.io': { target, changeOrigin: true, ws: true },
  };
  return {
    plugins: [react()],
    server: { proxy },
    preview: {
      port: 4173,
      strictPort: true,
      proxy,
    },
    test: {
      // Vitest: test logic và thành phần (jsdom). Test luồng (Playwright) nằm ở e2e/, không chạy ở đây.
      environment: 'jsdom',
      globals: true,
      setupFiles: ['./src/test/setup.js'],
      include: ['src/**/*.test.{js,jsx}'],
      restoreMocks: true,
      // Ép múi giờ máy chạy test khác GMT+7 để chắc định dạng ngày không phụ thuộc máy.
      env: { TZ: 'UTC' },
    },
  };
});
