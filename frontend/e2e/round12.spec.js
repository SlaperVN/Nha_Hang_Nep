import { test, expect } from './fixtures.js';
import { loginAs } from './helpers.js';

test.describe('Đợt sửa 6 ý kiến tester (28/11)', () => {
  test('[KIT-14] trang chủ bếp là tổng quan ca, khác "Đơn vào bếp" (bảng phiếu)', async ({ page }) => {
    await loginAs(page, 'daubep01');
    await expect(page.getByTestId('kitchen-overview')).toBeVisible();
    await expect(page.getByTestId('overview-shortcuts')).toBeVisible();
    await expect(page.getByTestId('kitchen-ticket')).toHaveCount(0);
    await page.getByTestId('overview-shortcuts').getByRole('link', { name: /Đơn vào bếp/ }).click();
    await expect(page).toHaveURL('/bep/don-vao-bep');
    await expect(page.getByTestId('kitchen-ticket').first()).toBeVisible();
    await expect(page.getByTestId('kitchen-overview')).toHaveCount(0);
  });

  test('[ORD-17] phục vụ đặt món hộ: món có ảnh, tìm không dấu, lọc theo danh mục', async ({ page }) => {
    await loginAs(page, 'phucvu01');
    await page.goto('/phuc-vu/don-mon/tao');
    const dishes = page.getByTestId('picker-dish');
    await expect(dishes.first()).toBeVisible();
    const total = await dishes.count();
    await expect(page.getByTestId('picker-thumb')).toHaveCount(total);
    await page.getByTestId('picker-search').fill('goi cuon');
    await expect(dishes.first()).toContainText('Gỏi cuốn');
    await page.getByTestId('picker-search').fill('zzzz');
    await expect(page.getByTestId('picker-empty')).toBeVisible();
    await page.getByTestId('picker-search').fill('');
    await page.getByRole('group', { name: 'Lọc theo danh mục' }).getByRole('button').nth(1).click();
    expect(await dishes.count()).toBeLessThan(total);
  });
});
