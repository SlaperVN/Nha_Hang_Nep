import { test, expect } from './fixtures.js';
import { loginAs } from './helpers.js';

// Trang QR dành cho điện thoại: chạy ở khổ 360x740.
test.use({ viewport: { width: 360, height: 740 } });

const A = 'm-goi-cuon'; // Gỏi cuốn tôm vườn 128.000đ
const B = 'm-com-nieu'; // Cơm niêu sườn nướng 198.000đ
const dish = (page, id) => page.locator(`[data-testid="dish-card"][data-dish-id="${id}"]`);

async function noHorizontalScroll(page) {
  const { sw, cw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  expect(sw).toBeLessThanOrEqual(cw);
}

/** Mở QR, thêm món (mỗi phần tử là một lần bấm "+"), gửi xuống bếp; trả về mã đơn. */
async function orderViaQr(page, code, dishIds) {
  await page.goto(`/qr/${code}`);
  await expect(page.getByTestId('qr-menu')).toBeVisible();
  for (const [i, id] of dishIds.entries()) {
    await dish(page, id).getByTestId('btn-add-to-cart').click();
    await expect(page.getByTestId('qr-cart-bar')).toContainText(`Giỏ (${i + 1})`);
  }
  await page.getByTestId('qr-cart-bar').click();
  await expect(page).toHaveURL(`/qr/${code}/gio-hang`);
  await page.getByTestId('btn-place-order').click();
  await expect(page).toHaveURL(`/qr/${code}/don`);
  await expect(page.getByTestId('order-success')).toBeVisible();
  return (await page.getByTestId('order-code').innerText()).trim();
}

test.describe('Vào trang qua QR', () => {
  test('[MENU-01] @cross QR hợp lệ: hiện thực đơn và đúng bàn A05, không cần đăng nhập', async ({ page }) => {
    await page.goto('/qr/QR-BAN-05');
    await expect(page).toHaveURL('/qr/QR-BAN-05');
    await expect(page.getByTestId('qr-table-name')).toHaveText(/Bàn A05 · Khu A/);
    await expect(page.getByTestId('dish-card').first()).toBeVisible();
    expect(await page.getByTestId('dish-card').count()).toBeGreaterThan(3);
    await expect(page.getByTestId('input-username')).toHaveCount(0);
    await noHorizontalScroll(page);
  });

  test('[MENU-02] QR không tồn tại: báo mã QR không hợp lệ, không hiện thực đơn', async ({ page }) => {
    await page.goto('/qr/QR-KHONG-TON-TAI');
    await expect(page.getByTestId('qr-invalid')).toContainText('Mã QR không hợp lệ');
    await expect(page.getByTestId('dish-card')).toHaveCount(0);
    await expect(page.getByTestId('btn-place-order')).toHaveCount(0);
    await noHorizontalScroll(page);
  });

  test('[MENU-07] bàn chưa mở (Trống): báo gọi nhân viên, không cho tạo order', async ({ page }) => {
    await page.goto('/qr/QR-BAN-01');
    await expect(page.getByTestId('qr-table-closed')).toContainText('Bàn A01 chưa được mở');
    await expect(page.getByTestId('qr-table-closed')).toContainText('gọi nhân viên');
    await expect(page.getByTestId('dish-card')).toHaveCount(0);
    await page.goto('/qr/QR-BAN-01/gio-hang');
    await expect(page.getByTestId('btn-place-order')).toHaveCount(0);
    await noHorizontalScroll(page);
  });

  test('[MENU-03] trên trang QR: món hết có nhãn "Hết món", nút thêm bị khóa; món ẩn không hiện', async ({ page }) => {
    await page.goto('/qr/QR-BAN-05');
    await expect(dish(page, 'm-goi-ngo-sen').getByTestId('sold-out-label')).toHaveText('Hết món');
    await expect(dish(page, 'm-goi-ngo-sen').getByTestId('btn-add-to-cart')).toBeDisabled();
    await expect(dish(page, 'm-canh-chua')).toHaveCount(0);
  });
});

test.describe('Gọi món tại bàn', () => {
  test('[ORD-01] @cross bàn A05 thêm Món A x2: giỏ đúng món và số lượng; xác nhận tạo order Mới, Tại bàn, gắn bàn A05, có mã đơn', async ({ page }) => {
    await page.goto('/qr/QR-BAN-05');
    await dish(page, A).getByTestId('btn-add-to-cart').click();
    await dish(page, A).getByTestId('btn-add-to-cart').click();
    await expect(page.getByTestId('qr-cart-bar')).toContainText('Giỏ (2)');
    await page.getByTestId('qr-cart-bar').click();
    await expect(page.getByTestId('cart-line')).toHaveCount(1);
    await expect(page.getByTestId('cart-line').getByTestId('qty-input')).toHaveValue('2');
    await expect(page.getByTestId('cart-subtotal')).toHaveText('256.000đ');
    await noHorizontalScroll(page);
    await page.getByTestId('btn-place-order').click();
    await expect(page.getByTestId('order-success')).toContainText('Đã gửi món xuống bếp');
    await expect(page.getByTestId('order-code')).toHaveText(/^NEP-T-261028-\d{3}$/);
    await expect(page.getByTestId('order-status')).toHaveText('Mới');
    await expect(page.getByText('Đơn tại Bàn A05')).toBeVisible();
    const items = page.getByTestId('order-item');
    await expect(items).toHaveCount(1);
    await expect(items.first()).toContainText('2×');
    await expect(items.first()).toContainText('Gỏi cuốn tôm vườn');
    await expect(items.first().getByTestId('item-status')).toHaveText('Mới');
    await noHorizontalScroll(page);
  });

  test('[ORD-15] gọi thêm món B khi bàn đã có đơn mở: vào đơn hiện có thành đợt 2, bếp thấy phân biệt', async ({ page, context }) => {
    const code1 = await orderViaQr(page, 'QR-BAN-05', [A]);
    await page.getByTestId('btn-order-more').click();
    await dish(page, B).getByTestId('btn-add-to-cart').click();
    await page.getByTestId('qr-cart-bar').click();
    await expect(page.getByTestId('btn-place-order')).toHaveText('Gọi thêm món');
    await page.getByTestId('btn-place-order').click();
    await expect(page.getByTestId('order-success')).toContainText('Đã gọi thêm đợt 2');
    await expect(page.getByTestId('order-code')).toHaveText(code1);
    await expect(page.getByTestId('order-batch')).toHaveCount(2);
    await expect(page.locator('[data-testid="order-batch"][data-batch="1"]')).toContainText('Gỏi cuốn tôm vườn');
    await expect(page.locator('[data-testid="order-batch"][data-batch="2"]')).toContainText('Cơm niêu sườn nướng');
    await expect(page.locator('[data-testid="order-batch"][data-batch="2"]')).not.toContainText('Gỏi cuốn tôm vườn');

    const kitchen = await context.newPage();
    await kitchen.setViewportSize({ width: 1440, height: 900 });
    await loginAs(kitchen, 'daubep01');
    await kitchen.goto('/bep/don-vao-bep');
    await expect(kitchen.locator(`[data-testid="kitchen-ticket"][data-order-code="${code1} · Đợt 1"]`)).toContainText('Gỏi cuốn tôm vườn');
    await expect(kitchen.locator(`[data-testid="kitchen-ticket"][data-order-code="${code1} · Đợt 2"]`)).toContainText('Cơm niêu sườn nướng');
  });

  test('[ORD-16] hai order liên tiếp ở hai bàn: bếp nhận hai phiếu riêng, không trộn món', async ({ page, context }) => {
    const c1 = await orderViaQr(page, 'QR-BAN-05', [A]);
    const page2 = await context.newPage();
    await page2.setViewportSize({ width: 360, height: 740 });
    const c2 = await orderViaQr(page2, 'QR-BAN-08', [B, B]);
    expect(c1).not.toBe(c2);

    const kitchen = await context.newPage();
    await kitchen.setViewportSize({ width: 1440, height: 900 });
    await loginAs(kitchen, 'daubep01');
    await kitchen.goto('/bep/don-vao-bep');
    const t1 = kitchen.locator(`[data-testid="kitchen-ticket"][data-order-code="${c1}"]`);
    const t2 = kitchen.locator(`[data-testid="kitchen-ticket"][data-order-code="${c2}"]`);
    await expect(t1).toContainText('Bàn A05');
    await expect(t1).toContainText('1×');
    await expect(t1).toContainText('Gỏi cuốn tôm vườn');
    await expect(t1).not.toContainText('Cơm niêu sườn nướng');
    await expect(t2).toContainText('Bàn B02');
    await expect(t2).toContainText('2×');
    await expect(t2).toContainText('Cơm niêu sườn nướng');
    await expect(t2).not.toContainText('Gỏi cuốn tôm vườn');
  });

  test('[ORD-14] @cross trạng thái món tự cập nhật trên trang khách (≤3 giây, không tải lại) khi nơi khác đổi trạng thái', async ({ page, context }) => {
    await orderViaQr(page, 'QR-BAN-05', [A]);
    // Đánh dấu trang để biết trang không bị tải lại.
    await page.evaluate(() => {
      window.__khongTaiLai = true;
    });
    const status = page.getByTestId('order-item').first().getByTestId('item-status');
    await expect(status).toHaveText('Mới');

    // Trang thứ hai (cùng trình duyệt) đổi trạng thái món trong dữ liệu mô phỏng — giống máy chủ đẩy cập nhật.
    const other = await context.newPage();
    await other.goto('/dang-nhap');
    const setStatus = (s) =>
      other.evaluate((st) => {
        const orders = JSON.parse(localStorage.getItem('nep.mock.orders'));
        orders[0].items[0].status = st;
        localStorage.setItem('nep.mock.orders', JSON.stringify(orders));
      }, s);

    await setStatus('COOKING');
    await expect(status).toHaveText('Đang nấu', { timeout: 3000 });
    await setStatus('READY');
    await expect(status).toHaveText('Sẵn sàng', { timeout: 3000 });
    expect(await page.evaluate(() => window.__khongTaiLai)).toBe(true);
  });

  test('[ORD-09] trên trang QR: giỏ trống không gửi được', async ({ page }) => {
    await page.goto('/qr/QR-BAN-05/gio-hang');
    await expect(page.getByTestId('btn-place-order')).toBeDisabled();
    await expect(page.getByTestId('empty-cart-message')).toBeVisible();
  });
});

test.describe('[NFR-05] trang QR không cuộn ngang ở 360px', () => {
  for (const path of ['/qr/QR-BAN-05', '/qr/QR-BAN-05/gio-hang', '/qr/QR-BAN-05/don', '/qr/QR-KHONG-TON-TAI', '/qr/QR-BAN-01']) {
    test(`[NFR-05] ${path}`, async ({ page }) => {
      await page.goto('/qr/QR-BAN-05');
      await dish(page, A).getByTestId('btn-add-to-cart').click();
      await expect(page.getByTestId('qr-cart-bar')).toBeVisible();
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      await noHorizontalScroll(page);
    });
  }
});
