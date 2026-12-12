// Kiểm tra THỰC TẾ một lần (không thuộc bộ test tự động): mở /khach/thuc-don khi web chạy với VITE_USE_REAL_API=true
// và backend của nhóm đang chạy; đếm món, ghi ảnh 1440px và 390px. Chỉ có request GET tới /api/v1/*; không đăng nhập backend
// (đăng nhập ở đây là tài khoản MÔ PHỎNG của FE: khach01).
// Dùng: node scripts/with-tmp.mjs node scripts/kiem-tra-thuc-don-that.mjs [http://localhost:5173] [số ảnh]
import { chromium } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const base = process.argv[2] ?? 'http://localhost:5173';
const no = process.argv[3] ?? '96';
const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'DOCS', 'anh-chup');

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const result = { requests: [], sizes: {} };
for (const [width, suffix] of [[1440, ''], [390, '-390']]) {
  const page = await browser.newPage({ viewport: { width, height: width === 1440 ? 900 : 844 } });
  page.on('request', (r) => {
    if (r.url().includes('/api/v1/')) result.requests.push(`${r.method()} ${new URL(r.url()).pathname}`);
  });
  // An toàn cho database dùng chung: chặn mọi lệnh khác GET tới backend.
  await page.route('**/api/v1/**', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort()));
  await page.route('**/socket.io/**', (r) => r.abort());
  // Bước 2B: ở chế độ thật màn đăng nhập gọi backend -> đăng nhập khách bằng dữ liệu mô phỏng trước, rồi mới bật chế độ thật.
  await page.goto(`${base}/dang-nhap`);
  await page.evaluate(() => localStorage.setItem('nep.apiMode', 'mock'));
  await page.reload();
  await page.getByTestId('input-username').fill('khach01');
  await page.getByTestId('input-password').fill('Abc@12345');
  await page.getByTestId('btn-login').click();
  await page.waitForURL('**/khach');
  await page.evaluate(() => localStorage.setItem('nep.apiMode', 'real'));
  await page.goto(`${base}/khach/thuc-don`);
  await page.getByTestId('dish-card').first().waitFor({ timeout: 15000 });
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready);
  const cards = await page.getByTestId('dish-card').evaluateAll((els) => els.map((e) => ({ id: e.dataset.dishId, text: e.innerText.split('\n').slice(0, 3).join(' | ') })));
  const chips = await page.locator('.chips .chip').allInnerTexts();
  result.sizes[width] = { soMon: cards.length, ids: cards.map((c) => c.id).join(','), viDu: cards.slice(0, 3).map((c) => c.text), danhMuc: chips, cuonNgang: (await page.evaluate(() => document.documentElement.scrollWidth)) > width };
  await page.screenshot({ path: path.join(out, `${no}-thuc-don-backend-that${suffix}.png`), fullPage: true });
  await page.close();
}
await browser.close();
result.requests = [...new Set(result.requests)];
console.log(JSON.stringify(result, null, 2));
