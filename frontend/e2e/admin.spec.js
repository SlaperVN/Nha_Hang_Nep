import { test, expect } from './fixtures.js';
import { loginAs, signInDevice } from './helpers.js';

// Quản lý thực đơn, combo, voucher, phí (Đợt 4A).
const dishRow = (page, id) => page.locator(`[data-testid="admin-dish-row"][data-dish-id="${id}"]`);

test.describe('Quản lý thực đơn', () => {
  test('[ADM-04] [ADM-10] thêm món hợp lệ hiện trên thực đơn khách; thiếu tên, giá âm bị từ chối', async ({ page }) => {
    await loginAs(page, 'quanly01');
    await page.goto('/quan-ly/thuc-don');
    await page.getByTestId('btn-new-dish').click();
    await page.getByTestId('input-dish-price').fill('-1');
    await page.getByTestId('btn-save-dish').click();
    await expect(page.getByTestId('dish-form')).toContainText('Vui lòng nhập tên món.');
    await expect(page.getByTestId('dish-form')).toContainText('Giá phải là số nguyên lớn hơn 0.');
    await page.getByTestId('input-dish-name').fill('Món thử');
    await page.getByTestId('input-dish-price').fill('30000');
    await page.getByTestId('select-dish-category').selectOption('khai-vi');
    await page.getByTestId('btn-save-dish').click();
    await expect(page.locator('.toasts')).toContainText('Đã thêm Món thử');
    await signInDevice(page, 'khach01', '/khach/thuc-don?q=Món thử');
    await expect(page.getByTestId('dish-card').filter({ hasText: 'Món thử' })).toContainText('30.000đ');
  });

  test('[ADM-05] [ADM-11] [ADM-12] sửa giá, Hết món, ngừng bán: thực đơn khách cập nhật', async ({ page }) => {
    await loginAs(page, 'quanly01');
    await page.goto('/quan-ly/thuc-don');
    await dishRow(page, 'm-pho-bo').getByTestId('btn-edit-dish').click();
    await page.getByTestId('input-dish-price').fill('110000');
    await page.getByTestId('btn-save-dish').click();
    await expect(dishRow(page, 'm-pho-bo').getByTestId('admin-dish-price')).toHaveText('110.000đ');
    await dishRow(page, 'm-dau-hu').getByTestId('btn-dish-sold-out').click();
    await expect(dishRow(page, 'm-dau-hu')).toHaveAttribute('data-status', 'SOLD_OUT');
    await dishRow(page, 'm-che-sen').getByTestId('btn-hide-dish').click();
    await page.getByTestId('btn-confirm').click();
    await expect(dishRow(page, 'm-che-sen')).toHaveAttribute('data-status', 'HIDDEN');
    await signInDevice(page, 'khach01', '/khach/thuc-don');
    await expect(page.locator('[data-testid="dish-card"][data-dish-id="m-pho-bo"]')).toContainText('110.000đ');
    await expect(page.locator('[data-testid="dish-card"][data-dish-id="m-dau-hu"]').getByTestId('btn-add-to-cart')).toBeDisabled();
    await expect(page.locator('[data-testid="dish-card"][data-dish-id="m-che-sen"]')).toHaveCount(0);
  });

  test('[MENU-08] [MENU-09] khách xem combo theo mục đích; combo có món hết không đặt được, có lý do', async ({ page }) => {
    await loginAs(page, 'khach01');
    await page.goto('/khach/thuc-don');
    const sn = page.locator('[data-testid="combo-card"][data-combo-id="set-sinh-nhat"]');
    await expect(sn).toContainText('Sinh nhật');
    await expect(sn).toContainText('4 người · 2 Gỏi cuốn tôm vườn, 1 Cá chẽm nướng lá chuối, 2 Cơm niêu sườn nướng, 4 Chè sen nhãn lồng');
    await expect(sn).toContainText('1.180.000đ');
    const mam = page.locator('[data-testid="combo-card"][data-combo-id="set-mam-com"]');
    await expect(mam.getByTestId('combo-reason')).toContainText('Gỏi ngó sen');
    await expect(mam.getByTestId('btn-add-combo')).toBeDisabled();
    await sn.getByTestId('btn-add-combo').click();
    await expect(page.locator('.toasts')).toContainText('Đã thêm Combo · Tiệc sinh nhật');
  });
});

test.describe('Voucher và phí', () => {
  test('[ADM-14] tạo voucher; mã trùng bị từ chối; vô hiệu voucher', async ({ page }) => {
    await loginAs(page, 'quanly01');
    await page.goto('/quan-ly/voucher');
    for (const code of ['MOI15', 'NEP10']) {
      await page.getByTestId('btn-new-voucher').click();
      await page.getByTestId('input-voucher-code').fill(code);
      await page.getByTestId('input-voucher-name').fill('Khai trương');
      await page.getByTestId('input-voucher-value').fill('15');
      await page.getByTestId('btn-save-voucher').click();
    }
    await expect(page.getByTestId('voucher-form')).toContainText('Mã NEP10 đã tồn tại.');
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-testid="admin-voucher-row"][data-code="MOI15"]')).toContainText('Giảm 15%');
    await page.locator('[data-testid="admin-voucher-row"][data-code="GIAM20K"]').getByTestId('btn-toggle-voucher').click();
    await expect(page.locator('[data-testid="admin-voucher-row"][data-code="GIAM20K"]')).toHaveAttribute('data-state', 'DISABLED');
  });

  test('[ADM-15] đổi phí dịch vụ và VAT: hóa đơn mới tính theo tỷ lệ mới', async ({ page }) => {
    await loginAs(page, 'quanly01');
    await page.goto('/quan-ly/voucher');
    await page.getByTestId('input-service-rate').fill('10');
    await page.getByTestId('input-vat-rate').fill('10');
    await page.getByTestId('btn-save-rates').click();
    await expect(page.locator('.toasts')).toContainText('phí dịch vụ 10%, VAT 10%');
    await page.goto('/quan-ly/thanh-toan/o-k039');
    // 594.000đ + 10% (59.400đ) + VAT 10% của 653.400đ (65.340đ) = 718.740đ
    await expect(page.getByTestId('bill-service')).toHaveText('59.400đ');
    await expect(page.getByTestId('bill-total')).toHaveText('718.740đ');
  });
});
