import { test, expect } from './fixtures.js';
import { loginAs, signInDevice } from './helpers.js';

// Sơ đồ bàn, trạng thái bàn, chuyển/gộp bàn, quản lý bàn (Đợt 3A). Dữ liệu mô phỏng dùng chung giữa các trang.
const card = (page, id) => page.locator(`[data-testid="table-card"][data-table-id="${id}"]`);
const toast = (page) => page.locator('.toasts');

async function openDetail(page, id) {
  await card(page, id).getByTestId('btn-table-detail').click();
  await expect(page.getByTestId('table-drawer')).toHaveAttribute('data-table-id', id);
}

async function setStatus(page, id, action) {
  // Ngăn chi tiết vẫn mở sau mỗi lần cập nhật để làm tiếp thao tác khác trên cùng bàn.
  const drawer = page.locator(`[data-testid="table-drawer"][data-table-id="${id}"]`);
  if (!(await drawer.isVisible())) await openDetail(page, id);
  await page.getByTestId('btn-update-status').click();
  const option = page.locator(`[data-testid="status-option"][data-action="${action}"]`);
  if (await option.count()) await option.click();
  await page.getByTestId('btn-confirm-status').click();
}

async function cardIds(page) {
  return page.getByTestId('table-card').evaluateAll((els) => els.map((e) => e.dataset.tableId));
}

async function managerBoard(page) {
  await loginAs(page, 'quanly01');
  await page.goto('/quan-ly/ban');
  await expect(card(page, 'A01')).toBeVisible();
}

async function serverBoard(page) {
  await loginAs(page, 'phucvu01');
  await page.goto('/phuc-vu/so-do-ban');
  await expect(card(page, 'A01')).toBeVisible();
}

test.describe('Sơ đồ bàn và trạng thái bàn', () => {
  test('[TBL-01] @cross sơ đồ theo tầng, khu vực, màu 5 trạng thái; lọc trạng thái, khu vực, sức chứa, tìm kiếm', async ({ page }) => {
    await managerBoard(page);
    expect(await cardIds(page)).toHaveLength(12);
    await page.getByRole('button', { name: /^Tầng 2/ }).click();
    expect(await cardIds(page)).toEqual(['B01', 'B02', 'B03', 'B04', 'B05', 'B06']);
    await expect(page.getByTestId('floor-section')).toHaveAttribute('data-floor', 'Tầng 2');
    await page.getByRole('button', { name: /^Tầng 1/ }).click();
    expect(await cardIds(page)).toEqual(['A01', 'A02', 'A03', 'A04', 'A05', 'A06']);
    await page.getByRole('button', { name: 'Tất cả tầng' }).click();
    await page.getByTestId('filter-area').selectOption('Khu B');
    expect((await cardIds(page)).every((id) => id.startsWith('B'))).toBe(true);
    await page.getByTestId('btn-reset-filters').click();

    // Màu viền và nhãn phản ánh đúng trạng thái.
    const colors = {
      RESERVED: 'rgb(164, 130, 79)',
      SERVING: 'rgb(24, 61, 50)',
      WAITING_PAYMENT: 'rgb(79, 109, 122)',
      CLEANING: 'rgb(147, 78, 62)',
    };
    const labels = { EMPTY: 'Trống', RESERVED: 'Đã đặt trước', SERVING: 'Đang phục vụ', WAITING_PAYMENT: 'Chờ thanh toán', CLEANING: 'Đang dọn' };
    for (const [status, label] of Object.entries(labels)) {
      await page.getByTestId('filter-status').selectOption(status);
      const cards = page.getByTestId('table-card');
      expect(await cards.count()).toBeGreaterThan(0);
      for (const s of await cards.evaluateAll((els) => els.map((e) => e.dataset.status))) expect(s).toBe(status);
      await expect(cards.first().getByTestId('table-status')).toHaveText(label);
      if (colors[status]) await expect(cards.first()).toHaveCSS('border-top-color', colors[status]);
    }
    await expect(page.getByTestId('table-legend').locator('li')).toHaveText(Object.values(labels));

    await page.getByTestId('btn-reset-filters').click();
    await page.getByTestId('filter-seats').selectOption('6');
    expect(await cardIds(page)).toEqual(['A03', 'A05', 'B05', 'B06']);
    await page.getByTestId('btn-reset-filters').click();
    await page.getByTestId('filter-search').fill('#041');
    expect(await cardIds(page)).toEqual(['A03']);
    await page.getByTestId('filter-search').fill('C01');
    await expect(page.getByTestId('tables-no-result')).toContainText('Không tìm thấy bàn phù hợp');
    await page.getByTestId('btn-clear-filters').click();
    expect(await cardIds(page)).toHaveLength(12);
  });

  test('[TBL-02] tạo order cho bàn Trống: sơ đồ ở trang khác chuyển Đang phục vụ ≤3 giây, không tải lại', async ({ page, context }) => {
    await managerBoard(page);
    await expect(card(page, 'A01')).toHaveAttribute('data-status', 'EMPTY');
    const server = await context.newPage();
    await signInDevice(server, 'phucvu01', '/phuc-vu/don-mon/tao');
    await server.getByTestId('select-table').selectOption('A01');
    await server.locator('[data-testid="picker-dish"][data-dish-id="m-com-nieu"]').getByTestId('btn-pick').click();
    await server.getByTestId('btn-place-order').click();
    await expect(server.getByTestId('order-success')).toBeVisible();
    await expect(card(page, 'A01')).toHaveAttribute('data-status', 'SERVING', { timeout: 3000 });
    await expect(card(page, 'A01').getByTestId('table-line')).toContainText('Đơn NEP-T-');
  });

  test('[TBL-03] chuỗi thủ công: Đặt trước, Nhận bàn, Khách rời đi (Đang dọn)', async ({ page }) => {
    await serverBoard(page);
    await setStatus(page, 'B05', 'RESERVE');
    await expect(toast(page)).toContainText('Bàn B05: Trống → Đã đặt trước');
    await expect(card(page, 'B05')).toHaveAttribute('data-status', 'RESERVED');
    await setStatus(page, 'B05', 'CHECK_IN');
    await expect(card(page, 'B05')).toHaveAttribute('data-status', 'SERVING');
    await setStatus(page, 'B05', 'LEAVE');
    await expect(card(page, 'B05')).toHaveAttribute('data-status', 'CLEANING');
    await expect(page.getByTestId('drawer-status')).toHaveText('Đang dọn');
  });

  test('[TBL-04] bàn còn order chưa thanh toán: Khách rời đi bị từ chối, bàn giữ Đang phục vụ', async ({ page }) => {
    await serverBoard(page);
    await setStatus(page, 'A03', 'LEAVE');
    await expect(page.getByTestId('dialog-error')).toContainText('Bàn A03 còn đơn #041 chưa thanh toán');
    await page.keyboard.press('Escape');
    await expect(card(page, 'A03')).toHaveAttribute('data-status', 'SERVING');
  });

  test('[TBL-09] bàn Đang dọn về Trống sau khi nhân viên xác nhận dọn xong, nhận khách mới được', async ({ page }) => {
    await serverBoard(page);
    await openDetail(page, 'B03');
    await page.getByTestId('btn-update-status').click();
    await expect(page.getByTestId('status-dialog')).toContainText('Xác nhận bàn đã sẵn sàng');
    await expect(page.getByTestId('status-flow')).toContainText('Đang dọn');
    await page.getByTestId('btn-confirm-status').click();
    await expect(card(page, 'B03')).toHaveAttribute('data-status', 'EMPTY');
    await page.goto('/phuc-vu/don-mon/tao');
    await expect(page.getByTestId('select-table').locator('option[value="B03"]')).toHaveCount(1);
  });
});

test.describe('Chuyển bàn, gộp bàn', () => {
  test('[TBL-05] @cross chuyển bàn: order sang bàn Trống, bàn cũ Đang dọn; bếp thấy bàn mới ≤3 giây', async ({ page, context }) => {
    await serverBoard(page);
    const kitchen = await context.newPage();
    await signInDevice(kitchen, 'daubep01', '/bep/don-vao-bep');
    const ticket = kitchen.locator('[data-testid="kitchen-ticket"][data-order-code="#047"]');
    await expect(ticket).toContainText('Bàn B04');
    await openDetail(page, 'B04');
    await page.getByTestId('btn-transfer').click();
    await page.getByTestId('select-target-table').selectOption('B05');
    await page.getByTestId('btn-confirm-transfer').click();
    await expect(toast(page)).toContainText('Đã chuyển đơn #047 từ bàn B04 sang bàn B05');
    await expect(card(page, 'B05')).toHaveAttribute('data-status', 'SERVING');
    await expect(card(page, 'B05').getByTestId('table-line')).toContainText('Đơn #047');
    await expect(card(page, 'B04')).toHaveAttribute('data-status', 'CLEANING');
    await expect(ticket).toContainText('Bàn B05', { timeout: 3000 });
  });

  test('[TBL-06] chuyển sang bàn đang bận bị từ chối, đơn giữ ở bàn cũ', async ({ page }) => {
    await serverBoard(page);
    await openDetail(page, 'B04');
    await page.getByTestId('btn-transfer').click();
    await page.getByTestId('select-target-table').selectOption('B06');
    await page.getByTestId('btn-confirm-transfer').click();
    await expect(page.getByTestId('dialog-error')).toContainText('Bàn B06 đang Đang phục vụ. Chỉ chuyển sang bàn Trống (BR-19).');
    await page.keyboard.press('Escape');
    await expect(card(page, 'B04').getByTestId('table-line')).toContainText('Đơn #047');
    await expect(card(page, 'B06')).toHaveAttribute('data-status', 'SERVING');
  });

  test('[TBL-07] gộp bàn: một order duy nhất, tổng tiền tính lại, bàn chỉ còn một order mở', async ({ page }) => {
    await serverBoard(page);
    await openDetail(page, 'B06');
    await page.getByTestId('btn-merge').click();
    await page.getByTestId('select-source-table').selectOption('B01');
    await expect(page.getByTestId('merge-preview')).toContainText('Tổng tiền món sau khi gộp1.246.000đ');
    await page.getByTestId('btn-confirm-merge').click();
    await expect(toast(page)).toContainText('Đã gộp bàn B01 vào bàn B06 · Đơn #048 · Tổng 1.246.000đ');
    await expect(card(page, 'B06').getByTestId('table-line')).toContainText('Đơn #048 · 1.246.000đ');
    await expect(card(page, 'B01')).toHaveAttribute('data-status', 'CLEANING');
    await page.goto('/phuc-vu/don-mon');
    await expect(page.locator('[data-testid="staff-order-row"][data-order-code="#044"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="staff-order-row"][data-order-code="#048"]')).toContainText('Bàn B06');
  });

  test('[TBL-08] gộp bàn khi một order đã thanh toán bị từ chối (BR-19)', async ({ page }) => {
    await serverBoard(page);
    await openDetail(page, 'A03');
    await page.getByTestId('btn-merge').click();
    await page.getByTestId('select-source-table').selectOption('B05');
    await page.getByTestId('btn-confirm-merge').click();
    await expect(page.getByTestId('dialog-error')).toContainText('Đơn #037 của bàn B05 đã thanh toán, không thể gộp bàn (BR-19).');
    await page.keyboard.press('Escape');
    await expect(card(page, 'A03').getByTestId('table-line')).toContainText('Đơn #041 · 722.000đ');
  });
});

test.describe('Quản lý bàn', () => {
  test('[TBL-10] @cross Quản lý thêm bàn 4 chỗ, chọn khu vực: bàn hiện trên sơ đồ, có mã QR riêng', async ({ page, context }) => {
    await managerBoard(page);
    await page.getByTestId('btn-create-table').click();
    await page.getByTestId('input-table-id').fill('a07');
    await page.getByTestId('select-table-area').selectOption('Khu A');
    await page.getByTestId('input-table-seats').fill('4');
    await page.getByTestId('btn-save-table').click();
    await expect(toast(page)).toContainText('Đã tạo bàn A07 · Mã QR QR-BAN-13');
    await expect(card(page, 'A07')).toHaveAttribute('data-status', 'EMPTY');
    await expect(card(page, 'A07')).toContainText('4 chỗ ngồi');
    await expect(page.getByTestId('stat-total')).toContainText('13');
    await expect(page.getByTestId('table-drawer')).toHaveAttribute('data-table-id', 'A07');
    await expect(page.getByTestId('table-qr')).toHaveText(/QR-BAN-13/);
    const guest = await context.newPage();
    await guest.goto('/qr/QR-BAN-13');
    await expect(guest.getByTestId('qr-table-closed')).toContainText('Bàn A07 chưa được mở');
  });

  test('[TBL-10] dữ liệu không hợp lệ: số bàn trùng, chưa chọn khu vực, sức chứa 0', async ({ page }) => {
    await managerBoard(page);
    await page.getByTestId('btn-create-table').click();
    await page.getByTestId('input-table-id').fill('A02');
    await page.getByTestId('input-table-seats').fill('0');
    await page.getByTestId('btn-save-table').click();
    await expect(page.getByTestId('form-errors')).toContainText('Chưa thể tạo bàn · Có 3 lỗi cần sửa.');
    const form = page.getByTestId('table-form');
    await expect(form).toContainText('Số bàn A02 đã tồn tại. Vui lòng nhập số bàn khác.');
    await expect(form).toContainText('Vui lòng chọn khu vực.');
    await expect(form).toContainText('Nhập số nguyên lớn hơn 0.');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('stat-total')).toContainText('12');
  });

  test('[TBL-11] không xóa được bàn đang có order; bàn trống xóa được sau khi xác nhận', async ({ page }) => {
    await managerBoard(page);
    await openDetail(page, 'A03');
    await page.getByTestId('btn-delete-table').click();
    await expect(page.getByTestId('delete-dialog')).toContainText('Không thể xóa bàn A03');
    await expect(page.getByTestId('delete-block')).toContainText('đơn #041 chưa thanh toán (722.000đ)');
    await expect(page.getByTestId('btn-confirm-delete')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await page.getByTestId('btn-close-drawer').click();
    await openDetail(page, 'B05');
    await page.getByTestId('btn-delete-table').click();
    await expect(page.getByTestId('delete-dialog')).toContainText('Xóa bàn B05?');
    await page.getByTestId('btn-confirm-delete').click();
    await expect(toast(page)).toContainText('Đã xóa bàn B05');
    await expect(card(page, 'B05')).toHaveCount(0);
    await expect(card(page, 'A03')).toHaveCount(1);
  });

  test('[TBL-12] Phục vụ không thấy chức năng thêm, sửa, xóa bàn; mở trang quản lý bàn bị chuyển về trang của mình', async ({ page }) => {
    await serverBoard(page);
    await expect(page.getByTestId('btn-create-table')).toHaveCount(0);
    await openDetail(page, 'B05');
    await expect(page.getByTestId('btn-edit-table')).toHaveCount(0);
    await expect(page.getByTestId('btn-delete-table')).toHaveCount(0);
    await page.goto('/quan-ly/ban');
    await expect(page).toHaveURL('/phuc-vu');
    await expect(page.getByRole('link', { name: 'Quản lý bàn' })).toHaveCount(0);
  });

  test('[TBL-13] sửa số chỗ 4 -> 6 và khu vực: thông tin cập nhật, order đang mở giữ nguyên', async ({ page }) => {
    await managerBoard(page);
    await openDetail(page, 'A04');
    await expect(page.getByTestId('drawer-order')).toContainText('#043');
    await page.getByTestId('btn-edit-table').click();
    await page.getByTestId('input-table-seats').fill('6');
    await page.getByTestId('select-table-area').selectOption('Khu B');
    await page.getByTestId('btn-save-table').click();
    await expect(toast(page)).toContainText('Đã lưu thông tin bàn A04');
    await expect(page.locator('[data-testid="area-section"][data-area="Khu B"]').locator('[data-table-id="A04"]')).toContainText('6 chỗ ngồi');
    await expect(page.getByTestId('drawer-order')).toContainText('Đơn món #043');
    await expect(page.getByTestId('drawer-order')).toContainText('990.000đ');
    await page.getByTestId('btn-close-drawer').click();
    await openDetail(page, 'A02');
    await page.getByTestId('btn-edit-table').click();
    await page.getByTestId('input-table-seats').fill('2');
    await page.getByTestId('btn-save-table').click();
    await expect(page.getByTestId('table-form')).toContainText('Tối thiểu 3 chỗ vì bàn đang có 3 khách.');
  });
});

test.describe('Màn bàn trên điện thoại 360px', () => {
  test.use({ viewport: { width: 360, height: 640 } });

  test('[NFR-05] sơ đồ bàn, chi tiết, hộp thoại không cuộn ngang ở 360px', async ({ page }) => {
    const noScroll = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await managerBoard(page);
    await noScroll();
    await openDetail(page, 'A02');
    await noScroll();
    await page.getByTestId('btn-edit-table').click();
    await noScroll();
    await page.keyboard.press('Escape');
    await page.getByTestId('btn-close-drawer').click();
    await page.getByTestId('btn-create-table').click();
    await page.getByTestId('btn-save-table').click();
    await expect(page.getByTestId('form-errors')).toBeVisible();
    await noScroll();
    await page.keyboard.press('Escape');
    await signInDevice(page, 'phucvu01', '/phuc-vu/so-do-ban');
    await expect(card(page, 'B04')).toBeVisible();
    await noScroll();
    await openDetail(page, 'B04');
    await page.getByTestId('btn-transfer').click();
    await noScroll();
  });
});
