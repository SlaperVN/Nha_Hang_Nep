import { test, expect } from './fixtures.js';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { loginAs, loginUI, readOtp, fillOtp, signInDevice } from './helpers.js';

/**
 * Chụp ảnh toàn trang từng màn của đợt 1 ở khổ 1440px, lưu vào DOCS/anh-chup/ để so với ảnh Figma.
 * Mỗi lần chạy ghi đè ảnh cũ. Chỉ chạy trên Chrome.
 */
const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'DOCS', 'anh-chup');

// Dự án "edge" chỉ chạy test gắn @cross nên các test chụp ảnh không chạy (và không bị tính là skipped) trên Edge.
test.use({ viewport: { width: 1440, height: 900 } });

async function shot(page, name) {
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true, animations: 'disabled' });
  const width = await page.evaluate(() => document.documentElement.clientWidth);
  expect(width).toBe(1440);
}

const PUBLIC = [
  ['01-trang-chu-nha-hang', '/'],
  ['02-dang-nhap', '/dang-nhap'],
  ['05-dang-ky', '/dang-ky'],
  ['08-quen-mat-khau', '/quen-mat-khau'],
];
for (const [name, url] of PUBLIC) {
  test(`chụp ${name}`, async ({ page }) => {
    await page.goto(url);
    await shot(page, name);
  });
}

test('chụp 03-dang-nhap-khong-thanh-cong', async ({ page }) => {
  await loginUI(page, 'khach01', 'Sai@00000');
  await expect(page.getByTestId('error-message')).toBeVisible();
  await shot(page, '03-dang-nhap-khong-thanh-cong');
});

test('chụp 04-dang-nhap-tam-khoa', async ({ page }) => {
  await page.goto('/dang-nhap');
  await page.getByTestId('input-username').fill('daubep01');
  await page.getByTestId('input-password').fill('Sai@00000');
  for (let i = 0; i < 5; i++) {
    await page.getByTestId('btn-login').click();
    await expect(page.getByTestId('btn-login')).toBeEnabled();
  }
  await expect(page.getByTestId('error-message')).toContainText('tạm khóa');
  await shot(page, '04-dang-nhap-tam-khoa');
});

test('chụp 06-dang-ky-kiem-tra-thong-tin', async ({ page }) => {
  await page.goto('/dang-ky');
  await page.getByTestId('input-phone').fill('09123');
  await page.getByTestId('input-email').fill('linhan@');
  await page.getByTestId('input-password').fill('12345');
  await page.getByTestId('input-confirm-password').fill('123456');
  await page.getByTestId('btn-register').click();
  await expect(page.getByTestId('error-message')).toBeVisible();
  await shot(page, '06-dang-ky-kiem-tra-thong-tin');
});

test('chụp 07-dang-ky-thanh-cong', async ({ page }) => {
  await page.goto('/dang-ky');
  await page.getByTestId('input-fullname').fill('Nguyễn Văn A');
  await page.getByTestId('input-phone').fill('0901234567');
  await page.getByTestId('input-email').fill('a01@test.com');
  await page.getByTestId('input-password').fill('Abc@12345');
  await page.getByTestId('input-confirm-password').fill('Abc@12345');
  await page.getByTestId('btn-register').click();
  await expect(page).toHaveURL('/dang-ky/thanh-cong');
  await shot(page, '07-dang-ky-thanh-cong');
});

test('chụp 09-quen-mat-khau-da-gui và 10-dat-lai-mat-khau-otp-sai', async ({ page }) => {
  await page.goto('/quen-mat-khau');
  await page.getByTestId('input-email').fill('linhan@example.com');
  await page.getByTestId('btn-request-otp').click();
  await expect(page.getByTestId('forgot-result')).toBeVisible();
  await shot(page, '09-quen-mat-khau-da-gui');
  await page.getByTestId('btn-enter-otp').click();
  // OTP thật luôn từ 100000 trở lên nên "000000" chắc chắn sai.
  expect((await readOtp(page)).otp).toMatch(/^[1-9]\d{5}$/);
  await fillOtp(page, '000000');
  await page.getByLabel('Mật khẩu mới', { exact: true }).fill('Xyz@98765');
  await page.getByLabel('Xác nhận mật khẩu mới').fill('Xyz@98765');
  await page.getByTestId('btn-reset-password').click();
  await expect(page.getByText('Mã OTP không đúng. Kiểm tra lại hoặc gửi lại mã.')).toBeVisible();
  await shot(page, '10-dat-lai-mat-khau-otp-sai');
});

const ROLE_SCREENS = [
  ['11-trang-chu-khach-hang', 'khach01', '/khach'],
  ['12-trang-chu-phuc-vu', 'phucvu01', '/phuc-vu'],
  ['13-trang-chu-bep', 'daubep01', '/bep'],
  ['14-trang-chu-quan-ly', 'quanly01', '/quan-ly'],
  ['15-thong-tin-ca-nhan', 'khach01', '/khach/thong-tin-ca-nhan'],
  ['16-doi-mat-khau', 'quanly01', '/quan-ly/doi-mat-khau'],
  ['17-trang-tam-dot-sau', 'quanly01', '/quan-ly/ban'],
  ['18-trang-thai-dang-tai', 'quanly01', '/quan-ly?demo=dang-tai'],
  ['19-trang-thai-trong', 'daubep01', '/bep?demo=trong'],
  ['20-trang-thai-loi-tai', 'daubep01', '/bep?demo=loi'],
];
for (const [name, user, url] of ROLE_SCREENS) {
  test(`chụp ${name}`, async ({ page }) => {
    await loginAs(page, user);
    await page.goto(url);
    if (!url.includes('dang-tai')) await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
    await shot(page, name);
  });
}

test('chụp 21-menu-tai-khoan-mo-rong và 22-xac-nhan-dang-xuat', async ({ page }) => {
  await loginAs(page, 'khach01');
  await page.getByTestId('account-menu').click();
  await expect(page.getByRole('menu')).toBeVisible();
  await page.screenshot({ path: path.join(OUT, '21-menu-tai-khoan-mo-rong.png'), animations: 'disabled' });
  await page.keyboard.press('Escape');
  await page.getByTestId('sidebar-logout').click();
  await expect(page.getByTestId('confirm-dialog')).toBeVisible();
  await page.screenshot({ path: path.join(OUT, '22-xac-nhan-dang-xuat.png'), animations: 'disabled' });
});

test('chụp 23-khong-co-quyen-truy-cap', async ({ page }) => {
  await loginAs(page, 'phucvu01');
  await page.goto('/quan-ly/nhan-su');
  await expect(page.getByTestId('access-denied')).toBeVisible();
  await shot(page, '23-khong-co-quyen-truy-cap');
});

// ===== Đợt 2A-1: thực đơn, giỏ hàng, đặt mang đi, đơn hàng (khổ 1440 và 390) =====
const CART_SEED = [
  { dishId: 'm-goi-cuon', name: 'Gỏi cuốn tôm vườn', price: 128000, image: '/images/goi-cuon.jpg', qty: 2, note: 'Sốt để riêng' },
  { dishId: 'm-ca-chem', name: 'Cá chẽm nướng lá chuối', price: 268000, image: '/images/ca-chem.jpg', qty: 1, note: 'Ít cay, mắm gừng để riêng' },
  { dishId: 'm-com-nieu', name: 'Cơm niêu sườn nướng', price: 198000, image: '/images/com-nieu.jpg', qty: 1, note: '' },
];

async function seedCart(page) {
  await page.evaluate((cart) => localStorage.setItem('nep.mock.cart', JSON.stringify(cart)), CART_SEED);
}

const NEW_SCREENS = [
  ['24-thuc-don', '/khach/thuc-don', { cart: true }],
  ['25-thuc-don-tim-kiem', '/khach/thuc-don?q=Ph%E1%BB%9F', { cart: true }],
  ['26-chi-tiet-mon', '/khach/thuc-don/m-ca-chem', { cart: true }],
  ['27-gio-hang', '/khach/gio-hang', { cart: true }],
  ['28-gio-hang-trong', '/khach/gio-hang', {}],
  ['29-thong-tin-nhan-mon', '/khach/dat-mon', { cart: true }],
  ['31-don-hang', '/khach/don-hang', {}],
  ['32-chi-tiet-don', '/khach/don-hang/o-261028-046', {}],
  ['33-khong-tim-thay-don', '/khach/don-hang/o-261028-050', {}],
];

for (const [width, suffix] of [[1440, ''], [390, '-390']]) {
  test.describe(`khổ ${width}px`, () => {
    test.use({ viewport: { width, height: width === 1440 ? 900 : 844 } });

    async function shotW(page, name) {
      // Ảnh món dùng loading="lazy": nạp hết trước khi chụp toàn trang.
      await page.evaluate(() => document.querySelectorAll('img[loading="lazy"]').forEach((i) => (i.loading = 'eager')));
      await page.waitForFunction(() => [...document.images].every((i) => i.complete));
      await page.waitForLoadState('networkidle');
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(OUT, `${name}${suffix}.png`), fullPage: true, animations: 'disabled' });
      expect(await page.evaluate(() => document.documentElement.clientWidth)).toBe(width);
      // Không cuộn ngang ở khổ điện thoại.
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }

    for (const [name, url, opt] of NEW_SCREENS) {
      test(`chụp ${name}${suffix}`, async ({ page }) => {
        await loginAs(page, 'khach01');
        if (opt.cart) await seedCart(page);
        await page.goto(url);
        await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
        await shotW(page, name);
      });
    }

    test(`chụp 30-dat-mon-loi-va-thanh-cong${suffix}`, async ({ page }) => {
      await loginAs(page, 'khach01');
      await seedCart(page);
      await page.goto('/khach/dat-mon');
      await page.getByTestId('input-customer-phone').fill('');
      await page.getByTestId('btn-place-order').click();
      await expect(page.getByTestId('error-message')).toBeVisible();
      await shotW(page, '30a-dat-mon-thieu-sdt');
      await page.getByTestId('input-customer-phone').fill('0912345678');
      await page.getByTestId('btn-place-order').click();
      await expect(page.getByTestId('order-success')).toBeVisible();
      await shotW(page, '30b-dat-mon-thanh-cong');
    });
  });
}
// ===== Đợt 2A-2: gọi món tại bàn qua QR (khổ 1440 và 390) =====
for (const [width, suffix] of [[1440, ''], [390, '-390']]) {
  test.describe(`QR khổ ${width}px`, () => {
    test.use({ viewport: { width, height: width === 1440 ? 900 : 844 } });

    async function shotQ(page, name) {
      // Ẩn thông báo nổi (toast) để không che nội dung trong ảnh chụp.
      await page.addStyleTag({ content: '.toasts{display:none!important}' });
      await page.evaluate(() => document.querySelectorAll('img[loading="lazy"]').forEach((i) => (i.loading = 'eager')));
      await page.waitForFunction(() => [...document.images].every((i) => i.complete));
      await page.waitForLoadState('networkidle');
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(OUT, `${name}${suffix}.png`), fullPage: true, animations: 'disabled' });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }

    test(`chụp 40–44 trang QR${suffix}`, async ({ page }) => {
      await page.goto('/qr/QR-BAN-05');
      await expect(page.getByTestId('qr-menu')).toBeVisible();
      await page.locator('[data-dish-id="m-goi-cuon"]').getByTestId('btn-add-to-cart').click();
      await page.locator('[data-dish-id="m-ca-chem"]').getByTestId('btn-add-to-cart').click();
      await expect(page.getByTestId('qr-cart-bar')).toContainText('Giỏ (2)');
      await shotQ(page, '40-qr-thuc-don');
      await page.getByTestId('qr-cart-bar').click();
      await shotQ(page, '41-qr-gio');
      await page.getByTestId('btn-place-order').click();
      await expect(page.getByTestId('order-success')).toBeVisible();
      await page.getByTestId('btn-order-more').click();
      await page.locator('[data-dish-id="m-com-nieu"]').getByTestId('btn-add-to-cart').click();
      await page.getByTestId('qr-cart-bar').click();
      await page.getByTestId('btn-place-order').click();
      await expect(page.getByTestId('order-batch')).toHaveCount(2);
      await shotQ(page, '42-qr-don-cua-ban');
      await page.goto('/qr/QR-KHONG-TON-TAI');
      await expect(page.getByTestId('qr-invalid')).toBeVisible();
      await shotQ(page, '43-qr-khong-hop-le');
      await page.goto('/qr/QR-BAN-01');
      await expect(page.getByTestId('qr-table-closed')).toBeVisible();
      await shotQ(page, '44-qr-ban-chua-mo');
    });
  });
}
// ===== Đợt 2B: bếp và phục vụ (khổ 1440 và 390) =====
for (const [width, suffix] of [[1440, ''], [390, '-390']]) {
  test.describe(`Bếp/phục vụ khổ ${width}px`, () => {
    test.use({ viewport: { width, height: width === 1440 ? 900 : 844 } });

    async function shotS(page, name, { full = true } = {}) {
      await page.addStyleTag({ content: '.toasts{display:none!important}' });
      await page.waitForLoadState('networkidle');
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(OUT, `${name}${suffix}.png`), fullPage: full, animations: 'disabled' });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }

    test(`chụp 50–53 màn bếp${suffix}`, async ({ page }) => {
      await loginAs(page, 'daubep01');
      await page.goto('/bep/don-vao-bep');
      await expect(page.getByTestId('kitchen-ticket').first()).toBeVisible();
      await shotS(page, '50-bep-bang-phieu');
      await page.locator('[data-testid="kitchen-ticket"][data-order-code="#047"]').getByTestId('btn-print-ticket').click();
      await expect(page.getByTestId('print-preview')).toBeVisible();
      await shotS(page, '51-bep-in-phieu-80mm', { full: false });
      await page.evaluate(() => localStorage.setItem('nep.mock.printer', JSON.stringify({ status: 'ERROR', reason: 'Hết giấy' })));
      await page.getByTestId('btn-print').click();
      await expect(page.getByTestId('print-error')).toBeVisible();
      await shotS(page, '52-bep-loi-may-in', { full: false });
      await page.goto('/bep/tinh-trang-mon');
      await expect(page.getByTestId('stock-row').first()).toBeVisible();
      await shotS(page, '53-bep-tinh-trang-mon');
    });

    test(`chụp 54–57 màn phục vụ${suffix}`, async ({ page }) => {
      await loginAs(page, 'phucvu01');
      await page.goto('/phuc-vu/tien-do-bep');
      await expect(page.getByTestId('progress-ticket').first()).toBeVisible();
      await shotS(page, '54-phuc-vu-tien-do-bep');
      await page.goto('/phuc-vu/don-mon');
      await expect(page.getByTestId('staff-order-row').first()).toBeVisible();
      await shotS(page, '55-phuc-vu-don-mon');
      await page.getByTestId('btn-create-order').click();
      await page.locator('[data-testid="picker-dish"][data-dish-id="m-com-nieu"]').getByTestId('btn-pick').click();
      await page.getByTestId('btn-place-order').click();
      await expect(page.getByTestId('error-message')).toBeVisible();
      await shotS(page, '56-phuc-vu-tao-don-thieu-ban');
      await page.goto('/phuc-vu/don-mon/o-k043');
      await expect(page.getByTestId('qty-locked')).toBeVisible();
      await shotS(page, '57-phuc-vu-cap-nhat-don');
    });
  });
}
// ===== Đợt 3A: sơ đồ bàn, quản lý bàn (khổ 1440 và 390) =====
for (const [width, suffix] of [[1440, ''], [390, '-390']]) {
  test.describe(`Bàn khổ ${width}px`, () => {
    test.use({ viewport: { width, height: width === 1440 ? 900 : 844 } });

    async function shotT(page, name, { full = true } = {}) {
      await page.addStyleTag({ content: '.toasts{display:none!important}' });
      await page.waitForLoadState('networkidle');
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(OUT, `${name}${suffix}.png`), fullPage: full, animations: 'disabled' });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
    const card = (page, id) => page.locator(`[data-testid="table-card"][data-table-id="${id}"]`);

    test(`chụp 60–64 sơ đồ, chi tiết, trạng thái, chuyển, gộp${suffix}`, async ({ page }) => {
      await loginAs(page, 'quanly01');
      await page.goto('/quan-ly/ban');
      await expect(card(page, 'A02')).toBeVisible();
      await shotT(page, '60-quan-ly-ban');
      await card(page, 'A02').getByTestId('btn-table-detail').click();
      await expect(page.getByTestId('table-drawer')).toBeVisible();
      await shotT(page, '61-chi-tiet-ban-a02', { full: false });
      await page.getByTestId('btn-close-drawer').click();
      await card(page, 'B03').getByTestId('btn-table-detail').click();
      await page.getByTestId('btn-update-status').click();
      await expect(page.getByTestId('status-dialog')).toBeVisible();
      await shotT(page, '62-xac-nhan-ban-san-sang', { full: false });
      await page.keyboard.press('Escape');
      await page.getByTestId('btn-close-drawer').click();
      await card(page, 'B04').getByTestId('btn-table-detail').click();
      await page.getByTestId('btn-transfer').click();
      await page.getByTestId('select-target-table').selectOption('B06');
      await page.getByTestId('btn-confirm-transfer').click();
      await expect(page.getByTestId('dialog-error')).toBeVisible();
      await shotT(page, '63-chuyen-ban-dang-ban', { full: false });
      await page.keyboard.press('Escape');
      await page.getByTestId('btn-merge').click();
      await page.getByTestId('select-source-table').selectOption('B06');
      await expect(page.getByTestId('merge-preview')).toBeVisible();
      await shotT(page, '64-gop-ban', { full: false });
    });

    test(`chụp 65–69 tạo, xóa, không có kết quả${suffix}`, async ({ page }) => {
      await loginAs(page, 'quanly01');
      await page.goto('/quan-ly/ban');
      await page.getByTestId('btn-create-table').click();
      await expect(page.getByTestId('table-form')).toBeVisible();
      await shotT(page, '65-tao-ban-moi', { full: false });
      await page.getByTestId('input-table-id').fill('A02');
      await page.getByTestId('input-table-seats').fill('0');
      await page.getByTestId('btn-save-table').click();
      await expect(page.getByTestId('form-errors')).toBeVisible();
      await shotT(page, '66-tao-ban-khong-hop-le', { full: false });
      await page.keyboard.press('Escape');
      await card(page, 'A02').getByTestId('btn-table-detail').click();
      await page.getByTestId('btn-delete-table').click();
      await expect(page.getByTestId('delete-block')).toBeVisible();
      await shotT(page, '67-khong-the-xoa-ban-a02', { full: false });
      await page.keyboard.press('Escape');
      await page.getByTestId('btn-close-drawer').click();
      await card(page, 'B05').getByTestId('btn-table-detail').click();
      await page.getByTestId('btn-delete-table').click();
      await expect(page.getByTestId('btn-confirm-delete')).toBeVisible();
      await shotT(page, '68-xac-nhan-xoa-ban-b05', { full: false });
      await page.keyboard.press('Escape');
      await page.getByTestId('btn-close-drawer').click();
      await page.getByTestId('filter-search').fill('C01');
      await page.getByTestId('filter-status').selectOption('EMPTY');
      await page.getByTestId('filter-area').selectOption('Khu B');
      await page.getByTestId('filter-seats').selectOption('6');
      await expect(page.getByTestId('tables-no-result')).toBeVisible();
      await shotT(page, '69-khong-co-ket-qua');
    });

    test(`chụp 70–71 chưa có bàn, sơ đồ của phục vụ${suffix}`, async ({ page }) => {
      await loginAs(page, 'quanly01');
      await page.evaluate(() => localStorage.setItem('nep.mock.tables', '[]'));
      await page.goto('/quan-ly/ban');
      await expect(page.getByTestId('tables-empty-first')).toBeVisible();
      await shotT(page, '70-tao-ban-dau-tien');
      await page.evaluate(() => localStorage.removeItem('nep.mock.tables'));
      await signInDevice(page, 'phucvu01', '/phuc-vu/so-do-ban');
      await expect(card(page, 'A03')).toBeVisible();
      await shotT(page, '71-phuc-vu-so-do-ban');
    });
  });
}

// ===== Đợt 3B: thanh toán, hóa đơn, voucher (khổ 1440 và 390) =====
for (const [width, suffix] of [[1440, ''], [390, '-390']]) {
  test.describe(`Thanh toán khổ ${width}px`, () => {
    test.use({ viewport: { width, height: width === 1440 ? 900 : 844 } });

    async function shotP(page, name, { full = true } = {}) {
      await page.addStyleTag({ content: '.toasts{display:none!important}' });
      await page.waitForLoadState('networkidle');
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(OUT, `${name}${suffix}.png`), fullPage: full, animations: 'disabled' });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
    async function serve039(page) {
      await page.goto('/phuc-vu/tien-do-bep');
      await page.locator('[data-testid="progress-ticket"][data-order-code="#039"]').getByTestId('btn-serve-item').first().click();
      await expect(page.locator('.toasts')).toContainText('Đã phục vụ');
    }

    test(`chụp 72–77 danh sách, thanh toán tiền mặt, hóa đơn${suffix}`, async ({ page }) => {
      await loginAs(page, 'phucvu01');
      await serve039(page);
      await page.goto('/phuc-vu/thanh-toan');
      await expect(page.getByTestId('pay-row').first()).toBeVisible();
      await shotP(page, '72-thanh-toan-danh-sach');
      await page.goto('/phuc-vu/thanh-toan/o-k039');
      await page.getByTestId('input-voucher').fill('NEP10');
      await page.getByTestId('btn-apply-voucher').click();
      await expect(page.getByTestId('voucher-applied')).toBeVisible();
      await page.getByTestId('input-cash').fill('700000');
      await expect(page.getByTestId('cash-change')).not.toHaveText('—');
      await shotP(page, '73-thanh-toan-tien-mat-voucher');
      await page.getByTestId('input-cash').fill('500000');
      await expect(page.getByTestId('cash-short')).toBeVisible();
      await shotP(page, '74-tien-mat-dua-thieu', { full: false });
      await page.getByTestId('input-cash').fill('700000');
      await page.getByTestId('btn-confirm-cash').click();
      await page.getByTestId('check-counted').check();
      await shotP(page, '75-xac-nhan-da-thu-tien', { full: false });
      await page.getByTestId('btn-confirm-pay').click();
      await expect(page.getByTestId('invoice-page')).toBeVisible();
      await shotP(page, '76-hoa-don-da-thu-tien');
      await page.goto('/phuc-vu/thanh-toan?tab=hoa-don');
      await expect(page.getByTestId('invoice-row')).toHaveCount(2);
      await shotP(page, '77-lich-su-hoa-don');
    });

    test(`chụp 78–82 QR, cảnh báo món chưa phục vụ, mã khuyến mãi, QR bàn${suffix}`, async ({ page }) => {
      await loginAs(page, 'phucvu01');
      await page.goto('/phuc-vu/thanh-toan/o-k044');
      await page.locator('[data-testid="method-option"][data-method="QR"]').click();
      await expect(page.getByTestId('unserved-warning')).toBeVisible();
      await shotP(page, '78-canh-bao-mon-chua-phuc-vu');
      await serve039(page);
      await page.goto('/phuc-vu/thanh-toan/o-k039');
      await page.locator('[data-testid="method-option"][data-method="QR"]').click();
      await page.getByTestId('btn-create-qr').click();
      await expect(page.getByTestId('qr-image')).toBeVisible();
      await shotP(page, '79-qr-dang-cho');
      await page.getByTestId('btn-qr-fail').click();
      await expect(page.getByTestId('pay-error')).toBeVisible();
      await shotP(page, '80-qr-that-bai');
      await page.goto('/phuc-vu/thanh-toan?tab=voucher');
      await expect(page.getByTestId('voucher-row').first()).toBeVisible();
      await shotP(page, '81-ma-khuyen-mai');
      await signInDevice(page, 'quanly01', '/quan-ly/ban');
      await page.locator('[data-testid="table-card"][data-table-id="A02"]').getByTestId('btn-table-detail').click();
      await expect(page.getByTestId('table-qr-image')).toBeVisible();
      await page.getByTestId('table-qr-card').scrollIntoViewIfNeeded();
      await shotP(page, '82-ma-qr-ban', { full: false });
    });
  });
}

// ===== FE hoàn tất: 3C, 3D, 4A, 4B, 4C (khổ 1440 và 390) =====
for (const [width, suffix] of [[1440, ''], [390, '-390']]) {
  test.describe(`FE cuối khổ ${width}px`, () => {
    test.use({ viewport: { width, height: width === 1440 ? 900 : 844 } });

    async function shotF(page, name, { full = true } = {}) {
      await page.addStyleTag({ content: '.toasts{display:none!important}' });
      await page.waitForLoadState('networkidle');
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(OUT, `${name}${suffix}.png`), fullPage: full, animations: 'disabled' });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }

    test(`chụp 83–85 khách: thanh toán QR, hóa đơn, đặt bàn${suffix}`, async ({ page }) => {
      await loginAs(page, 'khach01');
      await page.goto('/khach/thuc-don');
      await page.locator('[data-testid="dish-card"][data-dish-id="m-com-nieu"]').getByTestId('btn-add-to-cart').click();
      await expect(page.locator('.toasts')).toContainText('Đã thêm');
      await page.goto('/khach/dat-mon');
      await page.getByTestId('input-customer-name').fill('Lan');
      await page.getByTestId('input-customer-phone').fill('0912345678');
      await page.getByTestId('input-pickup').selectOption({ label: '20:00' });
      await page.getByTestId('btn-place-order').click();
      await expect(page.getByTestId('order-success')).toBeVisible();
      await page.getByTestId('btn-customer-pay').click();
      await page.getByTestId('btn-create-qr').click();
      await expect(page.getByTestId('qr-image')).toBeVisible();
      await shotF(page, '83-khach-thanh-toan-qr');
      await page.getByTestId('btn-qr-success').click();
      await expect(page.getByTestId('customer-invoice')).toBeVisible();
      await shotF(page, '84-khach-hoa-don');
      await page.goto('/khach/dat-ban');
      await page.getByTestId('btn-check-tables').click();
      await expect(page.getByTestId('free-tables')).toBeVisible();
      await shotF(page, '85-khach-dat-ban');
    });

    test(`chụp 86–88 đặt bàn của nhân viên, quản lý${suffix}`, async ({ page }) => {
      await loginAs(page, 'phucvu01');
      await page.goto('/phuc-vu/dat-ban');
      await expect(page.getByTestId('booking-row').first()).toBeVisible();
      await shotF(page, '86-phuc-vu-dat-ban');
      await page.getByTestId('btn-new-booking').click();
      await page.getByTestId('nb-name').fill('Khách gọi điện');
      await page.getByTestId('nb-phone').fill('0933333333');
      await page.getByTestId('nb-load-free').click();
      await shotF(page, '87-phuc-vu-tao-dat-ban', { full: false });
      await signInDevice(page, 'quanly01', '/quan-ly/dat-ban');
      await expect(page.getByTestId('booking-row').first()).toBeVisible();
      await shotF(page, '88-quan-ly-dat-ban');
    });

    test(`chụp 89–95 màn quản trị${suffix}`, async ({ page }) => {
      await loginAs(page, 'quanly01');
      await page.goto('/quan-ly/thuc-don');
      await expect(page.getByTestId('admin-dish-row').first()).toBeVisible();
      await shotF(page, '89-quan-ly-thuc-don');
      await page.goto('/quan-ly/voucher');
      await expect(page.getByTestId('admin-voucher-row').first()).toBeVisible();
      await shotF(page, '90-quan-ly-voucher');
      await page.goto('/quan-ly/bao-cao');
      await expect(page.getByTestId('report-total')).toBeVisible();
      await shotF(page, '91-quan-ly-bao-cao');
      await page.goto('/quan-ly/nhan-su');
      await expect(page.getByTestId('staff-row').first()).toBeVisible();
      await shotF(page, '92-quan-ly-nhan-su');
      await page.goto('/quan-ly/cau-hinh');
      await page.getByTestId('btn-save-config').click();
      await shotF(page, '93-quan-ly-cau-hinh');
      await page.goto('/quan-ly/don-hang');
      await expect(page.getByTestId('staff-order-row').first()).toBeVisible();
      await shotF(page, '94-quan-ly-don-hang');
      await page.goto('/quan-ly/nhat-ky');
      await expect(page.getByTestId('audit-row').first()).toBeVisible();
      await shotF(page, '95-quan-ly-nhat-ky');
    });
  });
}
