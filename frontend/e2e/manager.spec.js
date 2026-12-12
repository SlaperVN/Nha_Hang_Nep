import { test, expect } from './fixtures.js';
import { loginAs, loginUI, signInDevice } from './helpers.js';

// Dashboard, báo cáo, nhân sự, cấu hình, nhật ký (Đợt 4B) và thao tác quản lý đơn (Đợt 4C).
test.describe('Dashboard và báo cáo', () => {
  test('[ADM-01] [ADM-02] dashboard đủ chỉ số; báo cáo theo khoảng thời gian; khoảng trống báo "Không có dữ liệu"', async ({ page }) => {
    await loginAs(page, 'quanly01');
    await page.goto('/quan-ly/bao-cao');
    for (const id of ['kpi-revenue', 'kpi-orders', 'kpi-tables', 'kpi-kitchen']) await expect(page.getByTestId(id)).toBeVisible();
    await expect(page.getByTestId('kpi-tables')).toContainText('8 / 12');
    await page.getByTestId('report-group').selectOption('month');
    await expect(page.getByTestId('report-row')).toHaveCount(1);
    await expect(page.getByTestId('report-row')).toContainText('Tháng 10/2026');
    await expect(page.getByTestId('top-dish')).toHaveCount(5);
    await page.getByTestId('report-from').fill('2026-09-01');
    await page.getByTestId('report-to').fill('2026-09-30');
    await expect(page.getByTestId('report-empty')).toHaveText('Không có dữ liệu trong khoảng thời gian này.');
  });

  test('[ADM-03] phục vụ mở báo cáo bị chuyển về trang của mình', async ({ page }) => {
    await loginAs(page, 'phucvu01');
    await page.goto('/quan-ly/bao-cao');
    await expect(page).toHaveURL('/phuc-vu');
  });
});

test.describe('Nhân sự và cấu hình', () => {
  test('[ADM-17] tạo tài khoản Đầu bếp rồi đăng nhập bằng tài khoản đó đúng vai trò', async ({ page }) => {
    await loginAs(page, 'quanly01');
    await page.goto('/quan-ly/nhan-su');
    await page.getByTestId('btn-new-staff').click();
    await page.getByTestId('input-staff-name').fill('Ngô Bảo Châu');
    await page.getByTestId('input-staff-username').fill('daubep03');
    await page.getByTestId('input-staff-email').fill('daubep03@nep.example');
    await page.getByTestId('input-staff-phone').fill('0911222333');
    await page.getByTestId('select-staff-role').selectOption('KITCHEN');
    await page.getByTestId('input-staff-password').fill('Abc@12345');
    await page.getByTestId('btn-save-staff').click();
    await expect(page.locator('[data-testid="staff-row"][data-username="daubep03"]')).toContainText('Đầu bếp');
    await page.evaluate(() => localStorage.removeItem('nep.session'));
    await loginUI(page, 'daubep03');
    await expect(page).toHaveURL('/bep');
  });

  test('[ADM-18] [ADM-19] khóa tài khoản: phiên đang dùng ở trang khác bị đăng xuất; không khóa Quản lý cuối cùng', async ({ page, context }) => {
    await loginAs(page, 'quanly01');
    // Trang Quản lý mở trước; thiết bị thứ hai (phục vụ) đăng nhập sau — trang Quản lý không tải lại nữa.
    await page.goto('/quan-ly/nhan-su');
    await expect(page.locator('[data-testid="staff-row"][data-username="phucvu01"]')).toBeVisible();
    const staffPage = await context.newPage();
    await signInDevice(staffPage, 'phucvu01', '/phuc-vu');
    await expect(staffPage.getByTestId('server-home')).toBeVisible();
    await page.locator('[data-testid="staff-row"][data-username="phucvu01"]').getByTestId('btn-lock-staff').click();
    await expect(page.locator('[data-testid="staff-row"][data-username="phucvu01"]')).toHaveAttribute('data-status', 'LOCKED');
    await expect(staffPage).toHaveURL(/\/dang-nhap/, { timeout: 3000 });
    await page.locator('[data-testid="staff-row"][data-username="quanly01"]').getByTestId('btn-lock-staff').click();
    await expect(page.getByTestId('staff-error')).toContainText('Không thể khóa Quản lý cuối cùng');
  });

  test('[ADM-16] cấu hình nhà hàng: lưu được; giờ đóng trước giờ mở bị từ chối', async ({ page }) => {
    await loginAs(page, 'quanly01');
    await page.goto('/quan-ly/cau-hinh');
    await page.getByTestId('input-prep').fill('20');
    await page.getByTestId('btn-save-config').click();
    await expect(page.locator('.toasts')).toContainText('Đã lưu cấu hình nhà hàng');
    await page.getByTestId('input-open').fill('22:00');
    await page.getByTestId('input-close').fill('10:00');
    await page.getByTestId('btn-save-config').click();
    await expect(page.getByTestId('config-page')).toContainText('Giờ đóng cửa phải sau giờ mở cửa.');
  });
});

test.describe('Quản lý đơn, hủy, nhật ký', () => {
  test('[MGMT-01] [MGMT-03] lọc đơn theo trạng thái, tìm mã đơn hoặc số bàn; chi tiết đơn đủ thông tin', async ({ page }) => {
    await loginAs(page, 'quanly01');
    await page.goto('/quan-ly/don-hang');
    await page.getByRole('button', { name: /^Đã thanh toán/ }).click();
    await expect(page.getByTestId('staff-order-row')).toHaveCount(1);
    await expect(page.getByTestId('staff-order-row')).toContainText('#037');
    await page.getByRole('button', { name: /^Tất cả/ }).click();
    await page.getByTestId('orders-search').fill('A03');
    await expect(page.getByTestId('staff-order-row')).toHaveCount(1);
    await page.getByTestId('btn-open-order').click();
    await expect(page.getByTestId('editor-item')).toHaveCount(3);
    await expect(page.getByTestId('order-editor')).toContainText('Cá chẽm nướng lá chuối');
    await expect(page.getByTestId('order-editor')).toContainText('268.000đ');
  });

  test('[MGMT-12] [ADM-20] Quản lý hủy toàn bộ đơn: bếp thấy cảnh báo ≤3 giây; nhật ký ghi người, thời điểm, lý do', async ({ page, context }) => {
    await loginAs(page, 'quanly01');
    await page.goto('/quan-ly/don-hang/o-k043');
    await expect(page.getByTestId('btn-cancel-order')).toBeVisible();
    const kitchen = await context.newPage();
    await signInDevice(kitchen, 'daubep01', '/bep/don-vao-bep');
    const ticket = kitchen.locator('[data-testid="kitchen-ticket"][data-order-code="#043"]');
    await expect(ticket).toBeVisible();
    await page.getByTestId('btn-cancel-order').click();
    await page.getByTestId('input-cancel-reason').fill('Khách bỏ về');
    await page.getByTestId('btn-confirm').click();
    await expect(page.getByTestId('order-status')).toHaveText('Đã hủy');
    await expect(ticket.getByTestId('cancel-alert')).toContainText('đã hủy toàn bộ đơn · Lý do: Khách bỏ về', { timeout: 3000 });
    await expect(ticket.getByTestId('btn-ticket-ready')).toHaveCount(0);
    await signInDevice(page, 'quanly01', '/quan-ly/nhat-ky');
    await expect(page.getByTestId('audit-row').first()).toContainText('Hủy toàn bộ đơn #043 · Lý do: Khách bỏ về');
    await expect(page.getByTestId('audit-row').first()).toContainText('Phạm Thu Hà');
    await expect(page.getByTestId('audit-row').first()).toContainText('28/10/2026 19:30');
  });
});
