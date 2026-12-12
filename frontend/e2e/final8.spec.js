import { test, expect } from './fixtures.js';
import { loginAs, logoutUI } from './helpers.js';

// final8 — 8 ý kiến tester (chế độ mô phỏng; chế độ thật kiểm bằng unit test src/api/real/round9.test.jsx).
// Giờ mô phỏng 28/10/2026 19:30. Mẫu: A01, B05 Trống; A03 Đang phục vụ; DB027 (khach01, B02, 29/10 19:00).
const B = 'm-com-nieu'; // Cơm niêu sườn nướng
const C = 'm-che-sen';
const qrDish = (page, id) => page.locator(`[data-testid="dish-card"][data-dish-id="${id}"]`);
const tableCard = (page, id) => page.locator(`[data-testid="table-card"][data-table-id="${id}"]`);
const PASSWORD = 'Abc@12345';

test.describe('final8 — ý kiến tester', () => {
  test('[F8-01] đăng ký trùng số điện thoại: báo lỗi ngay dưới ô số điện thoại, không tạo tài khoản', async ({ page }) => {
    await page.goto('/dang-ky');
    await page.getByTestId('input-fullname').fill('Người Thử');
    await page.getByTestId('input-phone').fill('0900000000'); // số của khach01
    await page.getByTestId('input-email').fill('nguoithu.moi@example.com');
    await page.getByTestId('input-password').fill(PASSWORD);
    await page.getByTestId('input-confirm-password').fill(PASSWORD);
    await page.getByTestId('btn-register').click();
    await expect(page.getByText('Số điện thoại này đã được dùng cho một tài khoản khác. Hãy đăng nhập hoặc dùng số khác.')).toBeVisible();
    await expect(page.getByTestId('error-message')).toContainText('Số điện thoại này đã có tài khoản tại Nếp.');
    await expect(page).toHaveURL('/dang-ky');
  });

  test('[F8-02] xóa món khỏi giỏ ngay trên thực đơn (khách QR và khách đăng nhập)', async ({ page }) => {
    await page.goto('/qr/QR-BAN-05');
    await qrDish(page, B).getByTestId('btn-add-to-cart').click();
    await expect(page.getByTestId('qr-cart-bar')).toContainText('Giỏ (1)');
    await qrDish(page, B).getByTestId('btn-remove-from-cart').click();
    await expect(page.getByTestId('qr-cart-bar')).toHaveCount(0);
    await expect(qrDish(page, B).getByTestId('btn-remove-from-cart')).toHaveCount(0);

    await loginAs(page, 'khach01');
    await page.goto('/khach/thuc-don');
    const card = page.locator(`[data-testid="dish-card"][data-dish-id="${B}"]`);
    await card.getByTestId('btn-add-to-cart').click();
    await expect(card.getByTestId('dish-in-cart')).toContainText('Đã chọn 1');
    await card.getByTestId('btn-remove-from-cart').click();
    await expect(card.getByTestId('dish-in-cart')).toHaveCount(0);
    await page.goto('/khach/gio-hang');
    await expect(page.getByTestId('cart-line')).toHaveCount(0);
  });

  test('[F8-03] [F8-04] khách tại bàn: sửa số lượng, hủy món còn chờ, hủy đơn; chuyển khoản QR và gọi nhân viên (không còn "thẻ")', async ({ page }) => {
    await page.goto('/qr/QR-BAN-01');
    await page.getByTestId('btn-claim-table').click();
    await expect(page.getByTestId('qr-menu')).toBeVisible();
    await qrDish(page, B).getByTestId('btn-add-to-cart').click();
    await qrDish(page, C).getByTestId('btn-add-to-cart').click();
    await page.getByTestId('qr-cart-bar').click();
    await page.getByTestId('btn-place-order').click();
    await expect(page).toHaveURL('/qr/QR-BAN-01/don');
    const items = page.getByTestId('order-item');
    await expect(items).toHaveCount(2);
    // Sửa số lượng món còn chờ bếp.
    await items.first().getByTestId('btn-item-inc').click();
    await expect(items.first().getByTestId('item-qty')).toHaveText('2');
    // Thanh toán: chuyển khoản bằng mã QR, có đếm ngược; gọi nhân viên.
    await expect(page.getByTestId('table-qr-payment')).toBeVisible();
    await expect(page.getByTestId('table-qr-payment')).not.toContainText('thẻ');
    await page.getByTestId('btn-pay-qr').click();
    await expect(page.getByTestId('table-payment')).toHaveAttribute('data-status', 'PENDING');
    await expect(page.getByTestId('table-pay-countdown')).toHaveText(/0[45]:\d\d/);
    await page.getByTestId('btn-call-staff-pay').click();
    await expect(page.getByTestId('staff-called')).toBeVisible();
    // Hủy một món còn chờ, rồi hủy cả đơn.
    await items.nth(1).getByTestId('btn-guest-cancel-item').click();
    await page.getByTestId('btn-confirm').click();
    await expect(items.nth(1).getByTestId('item-status')).toHaveText('Đã hủy');
    await page.getByTestId('btn-guest-cancel-order').click();
    await page.getByTestId('btn-confirm').click();
    await expect(page.getByTestId('btn-guest-cancel-order')).toHaveCount(0);
  });

  test('[F8-05] khách đăng nhập: gọi thêm món và sửa số lượng trong đơn chờ bếp', async ({ page }) => {
    await loginAs(page, 'khach01');
    await page.goto('/khach/thuc-don');
    const card = page.locator(`[data-testid="dish-card"][data-dish-id="${B}"]`);
    await card.getByTestId('btn-add-to-cart').click();
    await expect(card.getByTestId('dish-in-cart')).toContainText('Đã chọn 1');
    await page.goto('/khach/dat-mon');
    await page.getByTestId('input-customer-name').fill('Lan');
    await page.getByTestId('input-customer-phone').fill('0912345678');
    await page.getByTestId('input-pickup').selectOption({ label: '20:00' });
    await page.getByTestId('btn-place-order').click();
    await expect(page).toHaveURL(/\/khach\/don-hang\/o-/);
    await expect(page.getByTestId('item-status')).toHaveCount(1);
    await page.getByTestId('btn-guest-add-items').click();
    await page.locator(`[data-testid="picker-dish"][data-dish-id="${C}"]`).getByTestId('btn-pick').click();
    await page.getByTestId('btn-guest-send-items').click();
    await expect(page.getByTestId('item-status')).toHaveCount(2);
    await page.getByTestId('btn-item-inc').first().click();
    await expect(page.getByTestId('item-qty').first()).toHaveText('2');
    await expect(page.getByTestId('btn-guest-cancel-order')).toBeVisible();
  });

  test('[F8-06] đặt bàn theo khung giờ: bàn đã đặt bị làm mờ, xem lịch đặt; phục vụ thấy tên khách của từng khung giờ', async ({ page }) => {
    await loginAs(page, 'khach01');
    await page.goto('/khach/dat-ban');
    await page.getByTestId('input-booking-date').fill('2026-10-29');
    await page.getByTestId('select-booking-time').selectOption('19:00');
    await page.getByTestId('input-guests').fill('4');
    await page.getByTestId('btn-check-tables').click();
    const map = page.getByTestId('slot-map');
    await expect(map).toBeVisible();
    const b02 = map.locator('[data-testid="slot-table"][data-table-id="B02"]');
    await expect(b02).toHaveAttribute('data-state', 'BOOKED'); // DB027 cùng khung giờ
    await expect(b02.getByTestId('btn-slot-table')).toBeDisabled();
    await expect(b02.getByTestId('slot-schedule')).toContainText('19:00–21:00');
    await expect(b02).not.toContainText('Nguyễn Linh An'); // khách không thấy tên người đặt
    await expect(map.locator('[data-testid="slot-table"][data-table-id="B01"]')).toHaveAttribute('data-state', 'TOO_SMALL');
    await map.locator('[data-testid="slot-table"][data-table-id="A04"]').getByTestId('btn-slot-table').click();
    await page.getByTestId('btn-confirm-booking').click();
    await expect(page.getByTestId('booking-success')).toContainText('Bàn A04');

    await logoutUI(page);
    await loginAs(page, 'phucvu01');
    await page.goto('/phuc-vu/dat-ban');
    await page.getByTestId('filter-booking-date').fill('2026-10-29');
    const staffMap = page.getByTestId('staff-slot-map');
    await expect(staffMap.locator('[data-testid="slot-table"][data-table-id="B02"]').getByTestId('slot-schedule')).toContainText('0900000000');
    await expect(staffMap.locator('[data-testid="slot-table"][data-table-id="A04"]')).toHaveAttribute('data-state', 'BOOKED');
  });

  test('[F8-07] [F8-08] phục vụ mở bàn, đặt món hộ khách, gửi bếp; thấy mã QR bàn nhưng không đổi được QR', async ({ page }) => {
    await loginAs(page, 'phucvu01');
    await page.goto('/phuc-vu/so-do-ban');
    // Ý 8: mã QR ở màn phục vụ.
    await tableCard(page, 'A03').getByTestId('btn-table-detail').click();
    await expect(page.getByTestId('table-qr-card')).toContainText('QR-BAN-03');
    await expect(page.getByTestId('table-qr-image')).toBeVisible();
    await expect(page.getByTestId('btn-regen-table-qr')).toHaveCount(0);
    await page.getByTestId('btn-order-for-guest').click();
    await expect(page).toHaveURL('/phuc-vu/don-mon/tao?ban=A03');
    await expect(page.getByTestId('select-table')).toHaveValue('A03');
    // Ý 7: mở bàn trống.
    await page.goto('/phuc-vu/so-do-ban');
    await tableCard(page, 'B05').getByTestId('btn-table-detail').click();
    await page.getByTestId('btn-open-table').click();
    await page.getByTestId('input-open-guests').fill('3');
    await page.getByTestId('btn-confirm-open-table').click();
    await expect(page).toHaveURL('/phuc-vu/don-mon/tao?ban=B05');
    await expect(page.getByTestId('select-table')).toHaveValue('B05');
    await page.locator(`[data-testid="picker-dish"][data-dish-id="${B}"]`).getByTestId('btn-pick').click();
    await page.getByTestId('btn-place-order').click();
    await expect(page).toHaveURL(/\/phuc-vu\/don-mon\/o-/);
    await page.goto('/phuc-vu/so-do-ban');
    await expect(tableCard(page, 'B05')).toHaveAttribute('data-status', 'SERVING');
  });
});
