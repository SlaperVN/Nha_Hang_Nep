import { defineConfig } from '@playwright/test';

/**
 * Test luồng (e2e) chạy trên BẢN BUILD (vite preview, cổng 4173) — giống bản phát hành, không dùng trang chỉ có ở dev.
 * Trình duyệt: Chrome và Edge đã cài trên máy (channel), không cần tải trình duyệt của Playwright.
 *  - chrome: chạy toàn bộ.
 *  - edge: chạy các test gắn @cross (NFR-07: hiển thị và hoạt động giống nhau trên Chrome và Edge).
 * Không retry: test chập chờn phải được sửa, không được che đi.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  workers: 4,
  retries: 0,
  forbidOnly: true,
  timeout: 30_000,
  expect: { timeout: 5_000 },
  reporter: [['list'], ['json', { outputFile: 'test-results/e2e-results.json' }]],
  outputDir: 'test-results/e2e-artifacts',
  use: {
    baseURL: 'http://localhost:4173',
    viewport: { width: 1440, height: 900 },
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chrome', use: { channel: 'chrome' } },
    { name: 'edge', use: { channel: 'msedge' }, grep: /@cross/ },
  ],
  webServer: {
    command: 'npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
