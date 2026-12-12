import { test, expect } from './fixtures.js';
import { loginAs } from './helpers.js';

// Đặt bàn (Đợt 3D). Giờ mô phỏng 28/10/2026 19:30. Mẫu: DB024 (19:10, không đến), DB025 (A06 19:45),
// DB026 (khach01, A01 20:30 — dưới 2 giờ), DB027 (khach01, B02 29/10 19:00).
const mine = (page, code) => page.locator(`[data-testid="my-booking"][data-code="${code}"]`);
const row = (page, code) => page.locator(`[data-testid="booking-row"][data-code="${code}"]`);

async function fill(page, { date = '2026-10-29', time = '19:00', guests = '4' } = {}) {
  await page.getByTestId('input-booking-date').fill(date);
  await page.getByTestId('select-booking-time').selectOption(time);
  await page.getByTestId('input-guests').fill(guests);
}

test.describe('Khách đặt bàn', () => {
  test('[BOOK-01] [BOOK-11] @cross kiểm tra bàn trống, chọn bàn ưu tiên, xác nhận: Đã đặt, có mã', async ({ page }) => {
    await loginAs(page, 'khach01');
    await page.goto('/khach/dat-ban');
    await page.getByTestId('select-purpose').selectOption('Sinh nhật');
    await fill(page);
    await page.getByTestId('btn-check-tables').click();
    const free = page.getByTestId('free-table');
    await expect(free.first()).toBeVisible();
    const ids = await free.evaluateAll((els) => els.map((e) => e.dataset.tableId));
    expect(ids).not.toContain('B02'); // đã có DB027 cùng khung giờ
    expect(ids).not.toContain('B01'); // 2 chỗ
    await page.locator('[data-testid="free-table"][data-table-id="A04"]').click();
    await page.getByTestId('btn-confirm-booking').click();
    await expect(page.getByTestId('booking-success')).toContainText('Đặt bàn thành công · DB028');
    await expect(page.getByTestId('booking-success')).toContainText('29/10/2026 19:00 · 4 khách · Bàn A04');
    await expect(mine(page, 'DB028').getByTestId('booking-status')).toHaveText('Đã đặt');
  });

  test('[BOOK-03] [BOOK-04] thời gian đã qua và vượt sức chứa bị từ chối', async ({ page }) => {
    await loginAs(page, 'khach01');
    await page.goto('/khach/dat-ban');
    await fill(page, { date: '2026-10-28', time: '18:00' });
    await page.getByTestId('btn-confirm-booking').click();
    await expect(page.getByTestId('booking-error')).toContainText('Thời gian đặt bàn đã qua');
    await fill(page, { guests: '7' });
    await page.getByTestId('btn-confirm-booking').click();
    await expect(page.getByTestId('booking-error')).toContainText('Mỗi bàn tối đa 6 khách');
    await fill(page, { guests: '6' });
    await page.getByTestId('btn-confirm-booking').click();
    await expect(page.getByTestId('booking-success')).toBeVisible();
  });

  test('[BOOK-06] chưa đăng nhập mở đặt bàn: yêu cầu đăng nhập', async ({ page }) => {
    await page.goto('/khach/dat-ban');
    await expect(page).toHaveURL(/\/dang-nhap\?next=/);
  });

  test('[BOOK-07] [BOOK-08] [BOOK-09] hủy trước hạn được; dưới 2 giờ bị từ chối; đổi lịch sang giờ còn bàn', async ({ page }) => {
    await loginAs(page, 'khach01');
    await page.goto('/khach/dat-ban');
    await mine(page, 'DB026').getByTestId('btn-cancel-booking').click();
    await page.getByTestId('btn-confirm').click();
    await expect(mine(page, 'DB026').getByTestId('my-booking-error')).toContainText('trước giờ hẹn ít nhất 2 giờ');
    await expect(mine(page, 'DB026').getByTestId('booking-status')).toHaveText('Đã đặt');
    await mine(page, 'DB027').getByTestId('btn-edit-booking').click();
    await mine(page, 'DB027').getByTestId('edit-booking-time').selectOption('12:00');
    await mine(page, 'DB027').getByTestId('btn-save-booking').click();
    await expect(page.locator('.toasts')).toContainText('Đã đổi lịch DB027 sang 29/10/2026 12:00');
    await mine(page, 'DB027').getByTestId('btn-cancel-booking').click();
    await page.getByTestId('btn-confirm').click();
    await expect(mine(page, 'DB027').getByTestId('booking-status')).toHaveText('Đã hủy');
  });
});

test.describe('Nhân viên quản lý đặt bàn', () => {
  test('[BOOK-12] lịch trong ngày: khách không đến quá 15 phút thành Quá hạn; khách đến thì nhận bàn; hủy phải có lý do', async ({ page }) => {
    await loginAs(page, 'phucvu01');
    await page.goto('/phuc-vu/dat-ban');
    await expect(row(page, 'DB024')).toHaveAttribute('data-status', 'EXPIRED');
    await expect(row(page, 'DB024')).toContainText('Quá hạn');
    await row(page, 'DB025').getByTestId('btn-check-in').click();
    await expect(row(page, 'DB025')).toHaveAttribute('data-status', 'CHECKED_IN');
    await page.goto('/phuc-vu/so-do-ban');
    await expect(page.locator('[data-testid="table-card"][data-table-id="A06"]')).toHaveAttribute('data-status', 'SERVING');
    await page.goto('/phuc-vu/dat-ban');
    await row(page, 'DB026').getByTestId('btn-staff-cancel').click();
    await page.getByTestId('btn-confirm').click();
    await expect(page.getByText('Vui lòng nhập lý do trước khi xác nhận.')).toBeVisible();
    await page.getByTestId('input-cancel-reason').fill('Khách gọi hủy');
    await page.getByTestId('btn-confirm').click();
    await expect(row(page, 'DB026')).toHaveAttribute('data-status', 'CANCELLED');
  });

  test('[BOOK-01] nhân viên tạo đặt bàn hộ khách: chọn bàn trống, đặt bàn xuất hiện trong lịch', async ({ page }) => {
    await loginAs(page, 'phucvu01');
    await page.goto('/phuc-vu/dat-ban');
    await page.getByTestId('btn-new-booking').click();
    await page.getByTestId('nb-name').fill('Khách gọi điện');
    await page.getByTestId('nb-phone').fill('0933333333');
    await page.getByTestId('nb-date').fill('2026-10-29');
    await page.getByTestId('nb-time').selectOption('20:00');
    await page.getByTestId('nb-guests').fill('4');
    await page.getByTestId('nb-load-free').click();
    await expect(page.getByTestId('nb-table').locator('option[value="A04"]')).toHaveCount(1);
    await expect(page.getByTestId('nb-table').locator('option[value="B01"]')).toHaveCount(0);
    await page.getByTestId('nb-table').selectOption('A04');
    await page.getByTestId('btn-save-booking-staff').click();
    await expect(page.locator('.toasts')).toContainText('Đã tạo đặt bàn DB028 · Bàn A04');
    await expect(row(page, 'DB028')).toContainText('Khách gọi điện');
    await expect(row(page, 'DB028')).toHaveAttribute('data-status', 'BOOKED');
  });

  test('[BOOK-03] [BOOK-04] đặt hộ: thời gian đã qua, vượt sức chứa bị từ chối trong hộp thoại', async ({ page }) => {
    await loginAs(page, 'quanly01');
    await page.goto('/quan-ly/dat-ban');
    await page.getByTestId('btn-new-booking').click();
    await page.getByTestId('nb-name').fill('Đoàn khách');
    await page.getByTestId('nb-phone').fill('0955555555');
    await page.getByTestId('nb-date').fill('2026-10-28');
    await page.getByTestId('nb-time').selectOption('18:00');
    await page.getByTestId('btn-save-booking-staff').click();
    await expect(page.getByTestId('create-booking-error')).toContainText('Thời gian đặt bàn đã qua');
    await page.getByTestId('nb-date').fill('2026-10-29');
    await page.getByTestId('nb-guests').fill('7');
    await page.getByTestId('btn-save-booking-staff').click();
    await expect(page.getByTestId('create-booking-error')).toContainText('Mỗi bàn tối đa 6 khách');
  });

  test('[BOOK-11] nhân viên kiểm tra bàn trống theo ngày giờ và số khách', async ({ page }) => {
    await loginAs(page, 'phucvu01');
    await page.goto('/phuc-vu/dat-ban');
    await page.getByTestId('check-date').fill('2026-10-29');
    await page.getByTestId('check-time').selectOption('19:00');
    await page.getByTestId('check-guests').fill('6');
    await page.getByTestId('btn-run-check').click();
    await expect(page.getByTestId('free-result')).toHaveText('Còn 4 bàn: A03 (6 chỗ), A05 (6 chỗ), B05 (6 chỗ), B06 (6 chỗ)');
  });
});
