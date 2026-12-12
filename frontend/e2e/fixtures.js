import { test as base, expect } from '@playwright/test';
import { rm, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Mỗi test chạy trong một hồ sơ trình duyệt RIÊNG, đặt trong D:\nha-hang\tools\tmp\chrome-profile
 * (thay cho thư mục tạm mặc định trên ổ C), và được xóa ngay sau test.
 * Hồ sơ mới cho mỗi test nên localStorage luôn sạch, giống context mặc định của Playwright.
 */
const PROFILE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'tools', 'tmp', 'chrome-profile');

export const test = base.extend({
  context: async ({ playwright, browserName, channel, viewport, locale, timezoneId, baseURL }, use, testInfo) => {
    const dir = path.join(PROFILE_ROOT, `${testInfo.project.name}-w${testInfo.workerIndex}-${testInfo.testId}`);
    // Tên hồ sơ ổn định giữa các lần chạy: nếu lần trước bị ngắt (thiếu RAM, tắt ngang) thì hồ sơ cũ còn localStorage
    // (vd. đơn của bàn từ lần trước) -> xóa trước khi mở để mỗi test luôn bắt đầu sạch.
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    await mkdir(dir, { recursive: true });
    const context = await playwright[browserName].launchPersistentContext(dir, {
      channel,
      headless: true,
      viewport,
      locale,
      timezoneId,
      baseURL,
    });
    await use(context);
    await context.close();
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  },
  page: async ({ context }, use) => {
    // Hồ sơ persistent luôn mở sẵn một tab; dùng tab đó.
    const page = context.pages()[0] ?? (await context.newPage());
    await use(page);
  },
});

export { expect };
