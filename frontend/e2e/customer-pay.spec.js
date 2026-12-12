import { test, expect } from './fixtures.js';
import { loginAs } from './helpers.js';

// Khách tự thanh toán đơn của mình bằng QR mô phỏng (Đợt 3C). 1 cơm niêu 198.000đ mang đi -> tổng 224.532đ.
async function orderTakeaway(page) {
  await page.goto('/khach/thuc-don');
  await page.locator('[data-testid="dish-card"][data-dish-id="m-com-nieu"]').getByTestId('btn-add-to-cart').click();
  // Chờ giỏ đã lưu món rồi mới sang bước đặt (tránh chạy đua với thao tác thêm vào giỏ).
  await expect(page.locator('.toasts')).toContainText('Đã thêm');
  await page.goto('/khach/dat-mon');
  await page.getByTestId('input-customer-name').fill('Lan');
  await page.getByTestId('input-customer-phone').fill('0912345678');
  await page.getByTestId('input-pickup').selectOption({ label: '20:00' });
  await page.getByTestId('btn-place-order').click();
  await expect(page.getByTestId('order-success')).toBeVisible();
  return page.url().split('/').pop();
}

test.describe('Khách thanh toán QR', () => {
  test('[NFR-07] [PAY-14] [PAY-15] [PAY-19] @cross khách đặt món mang đi rồi tự thanh toán QR, xem và in hóa đơn', async ({ page }) => {
    await page.addInitScript(() => {
      window.__prints = 0;
      window.print = () => {
        window.__prints += 1;
      };
    });
    await loginAs(page, 'khach01');
    await orderTakeaway(page);
    await page.getByTestId('btn-customer-pay').click();
    await expect(page.getByTestId('bill-total')).toHaveText('224.532đ');
    await page.getByTestId('input-voucher').fill('NEP10');
    await page.getByTestId('btn-apply-voucher').click();
    await expect(page.getByTestId('bill-discount')).toHaveText('-19.800đ');
    await page.getByTestId('btn-create-qr').click();
    await expect(page.getByTestId('qr-image')).toHaveAttribute('data-qr-value', /DON:NEP-M-[^|]+\|TIEN:202079\|/);
    await expect(page.getByTestId('qr-amount')).toHaveText('202.079đ');
    await expect(page.getByTestId('qr-status')).toContainText('Đang chờ thanh toán');
    await page.getByTestId('btn-qr-success').click();
    await expect(page.getByTestId('invoice-summary')).toContainText('Thanh toán thành công');
    await expect(page.getByTestId('receipt-discount')).toHaveText('-19.800đ');
    await expect(page.getByTestId('receipt-total')).toHaveText('202.079đ');
    await page.getByTestId('btn-print-invoice').click();
    expect(await page.evaluate(() => window.__prints)).toBe(1);
  });

  test('[PAY-16] QR thất bại hoặc hết hạn: báo lỗi, đơn chưa thanh toán, tạo mã mới được', async ({ page }) => {
    await loginAs(page, 'khach01');
    const id = await orderTakeaway(page);
    await page.goto(`/khach/don-hang/${id}/thanh-toan`);
    await page.getByTestId('btn-create-qr').click();
    await page.getByTestId('btn-qr-fail').click();
    await expect(page.getByTestId('pay-error')).toContainText('Thanh toán thất bại');
    await page.getByTestId('btn-create-qr').click();
    await page.getByTestId('btn-qr-expire').click();
    await expect(page.getByTestId('pay-error')).toContainText('đã hết hạn');
    await expect(page.getByTestId('btn-create-qr')).toBeEnabled();
    await page.goto(`/khach/don-hang/${id}`);
    await expect(page.getByTestId('btn-customer-pay')).toBeVisible();
  });

  test('[PAY-14] khách khác mở trang thanh toán và hóa đơn của đơn này: "Không tìm thấy"', async ({ page }) => {
    await loginAs(page, 'khach01');
    const id = await orderTakeaway(page);
    // Thiết bị khác đăng nhập bằng một tài khoản khách khác (phiên mô phỏng).
    await page.evaluate(() =>
      localStorage.setItem('nep.session', JSON.stringify({ token: 't-k2', user: { id: 'u-khach02', username: 'khach02', fullName: 'Trần Bảo Ngọc', role: 'CUSTOMER', status: 'ACTIVE' }, lastActive: Date.now() })),
    );
    for (const path of [`/khach/don-hang/${id}/thanh-toan`, `/khach/don-hang/${id}/hoa-don`, `/khach/don-hang/${id}`]) {
      await page.goto(path);
      await expect(page.getByTestId('order-not-found')).toBeVisible();
    }
  });
});
