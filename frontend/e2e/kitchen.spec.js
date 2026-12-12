import { test, expect } from './fixtures.js';
import { loginAs, logoutUI, signInDevice } from './helpers.js';

// Nhiều trang cùng lúc trong một trình duyệt: mỗi trang giữ người dùng của mình trong bộ nhớ,
// dữ liệu mô phỏng (localStorage) dùng chung — giống nhiều thiết bị cùng nối một máy chủ.
const tk = (page, code) => page.locator(`[data-testid="kitchen-ticket"][data-order-code="${code}"]`);
const col = (page, name) => page.getByRole('region', { name });

async function openPage(context, width = 1440) {
  const p = await context.newPage();
  await p.setViewportSize({ width, height: width > 500 ? 900 : 740 });
  return p;
}

/** Khách gọi món qua QR (không đăng nhập). Trả về mã đơn. */
async function qrOrder(page, code, dishIds, note) {
  await page.goto(`/qr/${code}`);
  for (const id of dishIds) await page.locator(`[data-testid="dish-card"][data-dish-id="${id}"]`).getByTestId('btn-add-to-cart').click();
  await page.getByTestId('qr-cart-bar').click();
  if (note) {
    await page.getByTestId('cart-line').first().getByTestId('btn-edit-note').click();
    await page.getByTestId('input-item-note').fill(note);
    await page.getByTestId('btn-save-note').click();
  }
  await page.getByTestId('btn-place-order').click();
  await expect(page.getByTestId('order-success')).toBeVisible();
  return (await page.getByTestId('order-code').innerText()).trim();
}

test.describe('Bếp nhận phiếu', () => {
  test('[KIT-01] @cross order mới qua QR xuất hiện ở bếp ≤3 giây, không tải lại, có thông báo và âm báo', async ({ page, context }) => {
    await loginAs(page, 'daubep01');
    await page.goto('/bep/don-vao-bep');
    await page.evaluate(() => (window.__khongTaiLai = true));
    await expect(page.getByTestId('new-ticket-alert')).toHaveCount(0);
    const guest = await openPage(context, 360);
    const code = await qrOrder(guest, 'QR-BAN-05', ['m-goi-cuon']);
    await expect(tk(page, code)).toBeVisible({ timeout: 3000 });
    await expect(col(page, 'Đơn mới').locator(`[data-order-code="${code}"]`)).toBeVisible();
    await expect(page.getByTestId('new-ticket-alert')).toContainText(`Phiếu mới: ${code}`);
    await expect(page.getByTestId('new-ticket-alert')).toHaveAttribute('data-count', '1');
    expect(await page.evaluate(() => window.__khongTaiLai)).toBe(true);
  });

  test('[KIT-02] phiếu bếp khớp order: tên món, số lượng, bàn, ghi chú', async ({ page, context }) => {
    await loginAs(page, 'daubep01');
    await page.goto('/bep/don-vao-bep');
    const guest = await openPage(context, 360);
    const code = await qrOrder(guest, 'QR-BAN-05', ['m-goi-cuon', 'm-goi-cuon', 'm-com-nieu'], 'Không hành');
    const t = tk(page, code);
    await expect(t).toContainText('Bàn A05');
    await expect(t.getByTestId('ticket-item')).toHaveText([/2×\s*Gỏi cuốn tôm vườn/, /1×\s*Cơm niêu sườn nướng/]);
    await expect(t.getByTestId('ticket-note')).toContainText('Gỏi cuốn tôm vườn: Không hành');
    await expect(guest.getByTestId('order-item')).toHaveText([/2×\s*Gỏi cuốn tôm vườn/, /1×\s*Cơm niêu sườn nướng/]);
  });

  test('[KIT-03] @cross Nhận món đầu của phiếu 2 món: món Đang nấu, món sau chờ tới lượt, ghi giờ bắt đầu và người thực hiện', async ({ page }) => {
    // Đổi 12/12: phiếu từ 2 món nhận TỪNG món (nút "Làm món này"); không còn "Bắt đầu chế biến" cho cả phiếu.
    await loginAs(page, 'daubep01');
    await page.goto('/bep/don-vao-bep');
    await expect(tk(page, '#048').getByTestId('btn-start-ticket')).toHaveCount(0);
    await tk(page, '#048').getByTestId('btn-item-start').first().click();
    const moved = col(page, 'Đang chế biến').locator('[data-order-code="#048"]');
    await expect(moved.getByTestId('order-status')).toHaveText('Đang chế biến');
    await expect(moved.getByTestId('ticket-item-status')).toHaveText(['Đang nấu', 'Mới']);
    await expect(moved.getByTestId('btn-item-start')).toBeDisabled(); // món 2 chờ món 1 xong
    await expect(moved.getByTestId('ticket-cook')).toHaveText('Nhận bởi Lê Hoàng Nam · 19:30');
    await expect(col(page, 'Đơn mới').locator('[data-order-code="#048"]')).toHaveCount(0);
  });

  test('[KIT-04] hai đầu bếp cùng bấm nhận một phiếu: chỉ một người nhận thành công', async ({ page, context }) => {
    await loginAs(page, 'daubep01');
    await page.goto('/bep/don-vao-bep');
    const other = await openPage(context);
    await other.goto('/bep/don-vao-bep');
    await expect(tk(other, '#047').getByTestId('btn-start-ticket')).toBeVisible();
    await expect(tk(page, '#047').getByTestId('btn-start-ticket')).toBeVisible();
    // Cả hai bấm gần như cùng lúc (trước khi trang kia kịp nhận cập nhật).
    const [b1, b2] = await Promise.all([
      tk(page, '#047').getByTestId('btn-start-ticket').elementHandle(),
      tk(other, '#047').getByTestId('btn-start-ticket').elementHandle(),
    ]);
    await Promise.all([b1.evaluate((b) => b.click()), b2.evaluate((b) => b.click())]);
    // Đúng một trang báo nhận thành công, đúng một trang báo bị từ chối.
    const count = async (text) => (await page.getByText(text).count()) + (await other.getByText(text).count());
    await expect.poll(() => count('Đã bắt đầu chế biến #047')).toBe(1);
    // Thông báo từ chối: "đã được … nhận lúc …" (đến sau khi đã nhận xong) hoặc "đang được đầu bếp khác nhận" (trùng thời điểm).
    await expect.poll(() => count(/Phiếu #047 (đã được .* nhận lúc 19:30|đang được đầu bếp khác nhận)/)).toBe(1);
    // Không có trang thứ hai báo thành công muộn.
    await page.waitForTimeout(600);
    expect(await count('Đã bắt đầu chế biến #047')).toBe(1);
    for (const p of [page, other]) {
      await expect(col(p, 'Đang chế biến').locator('[data-order-code="#047"]').getByTestId('ticket-cook')).toHaveCount(1);
    }
  });

  test('[KIT-06] không có thao tác bỏ bước hoặc quay ngược trên phiếu', async ({ page }) => {
    await loginAs(page, 'daubep01');
    await page.goto('/bep/don-vao-bep');
    // Phiếu Mới 2 món: chỉ có "Làm món này" từng món (không có nút nhận cả phiếu), không có "Xong"/"Đánh dấu sẵn sàng".
    await expect(tk(page, '#048').getByTestId('btn-item-start')).toHaveCount(2);
    await expect(tk(page, '#048').getByTestId('btn-start-ticket')).toHaveCount(0);
    await expect(tk(page, '#048').getByTestId('btn-item-done')).toHaveCount(0);
    await expect(tk(page, '#048').getByTestId('btn-ticket-ready')).toHaveCount(0);
    // Phiếu Sẵn sàng: không còn nút quay lại chế biến.
    await expect(tk(page, '#039').getByTestId('btn-start-ticket')).toHaveCount(0);
    await expect(tk(page, '#039').getByTestId('btn-item-done')).toHaveCount(0);
    await expect(tk(page, '#039').getByTestId('btn-ticket-ready')).toHaveCount(0);
    // Món đã xong trong phiếu đang chế biến không có nút "Xong" lần nữa.
    const done = tk(page, '#041').locator('[data-testid="ticket-item"]', { hasText: 'Gỏi cuốn tôm vườn' });
    await expect(done.getByTestId('ticket-item-status')).toHaveText('Sẵn sàng');
    await expect(done.getByTestId('btn-item-done')).toHaveCount(0);
  });

  test('[KIT-15] order 2 món: xong món 1 vẫn Đang chế biến; xong món 2 mới Sẵn sàng', async ({ page, context }) => {
    await loginAs(page, 'daubep01');
    await page.goto('/bep/don-vao-bep');
    const guest = await openPage(context, 360);
    const code = await qrOrder(guest, 'QR-BAN-05', ['m-goi-cuon', 'm-com-nieu']);
    // 2 món: làm từng món. Món 1 xong rồi mới nhận món 2.
    await tk(page, code).locator('[data-testid="ticket-item"]', { hasText: 'Gỏi cuốn' }).getByTestId('btn-item-start').click();
    const t = col(page, 'Đang chế biến').locator(`[data-order-code="${code}"]`);
    await t.locator('[data-testid="ticket-item"]', { hasText: 'Gỏi cuốn' }).getByTestId('btn-item-done').click();
    await t.locator('[data-testid="ticket-item"]', { hasText: 'Cơm niêu' }).getByTestId('btn-item-start').click();
    await expect(t.getByTestId('ticket-item-status')).toHaveText(['Sẵn sàng', 'Đang nấu']);
    await expect(t.getByTestId('order-status')).toHaveText('Đang chế biến');
    await expect(guest.getByTestId('order-status')).toHaveText('Đang chế biến');
    await t.locator('[data-testid="ticket-item"]', { hasText: 'Cơm niêu' }).getByTestId('btn-item-done').click();
    const ready = col(page, 'Sẵn sàng ra món').locator(`[data-order-code="${code}"]`);
    await expect(ready.getByTestId('order-status')).toHaveText('Sẵn sàng');
    await expect(guest.getByTestId('order-status')).toHaveText('Sẵn sàng');
  });
});

test.describe('Thời gian thực giữa khách, bếp và phục vụ', () => {
  test('[ORD-14] @cross bếp chuyển Đang nấu rồi Sẵn sàng: trang khách tự cập nhật ≤3 giây, không tải lại', async ({ page, context }) => {
    await loginAs(page, 'daubep01');
    await page.goto('/bep/don-vao-bep');
    const guest = await openPage(context, 360);
    const code = await qrOrder(guest, 'QR-BAN-05', ['m-goi-cuon']);
    await guest.evaluate(() => (window.__khongTaiLai = true));
    const status = guest.getByTestId('order-item').first().getByTestId('item-status');
    await expect(status).toHaveText('Mới');
    await tk(page, code).getByTestId('btn-start-ticket').click();
    await expect(status).toHaveText('Đang nấu', { timeout: 3000 });
    await col(page, 'Đang chế biến').locator(`[data-order-code="${code}"]`).getByTestId('btn-ticket-ready').click();
    await expect(status).toHaveText('Sẵn sàng', { timeout: 3000 });
    expect(await guest.evaluate(() => window.__khongTaiLai)).toBe(true);
  });

  test('[KIT-05] Đánh dấu sẵn sàng: món Sẵn sàng, phục vụ và khách được thông báo', async ({ page, context }) => {
    const guest = await openPage(context, 360);
    const code = await qrOrder(guest, 'QR-BAN-05', ['m-com-nieu']);
    await loginAs(page, 'phucvu01');
    await page.goto('/phuc-vu/tien-do-bep');
    const kitchen = await openPage(context);
    await signInDevice(kitchen, 'daubep01', '/bep/don-vao-bep');
    await tk(kitchen, code).getByTestId('btn-start-ticket').click();
    await col(kitchen, 'Đang chế biến').locator(`[data-order-code="${code}"]`).getByTestId('btn-ticket-ready').click();
    await expect(kitchen.getByText(`${code} đã sẵn sàng · Đã thông báo nhân viên phục vụ`)).toBeVisible();
    await expect(page.getByTestId('server-notice').first()).toContainText(`${code} · Bàn A05 đã sẵn sàng ra món.`, { timeout: 3000 });
    await expect(guest.getByTestId('order-item').first().getByTestId('item-status')).toHaveText('Sẵn sàng', { timeout: 3000 });
  });

  test('[KIT-07] @cross phục vụ xác nhận Đã phục vụ món Sẵn sàng: lưu trạng thái, khách được thông báo', async ({ page, context }) => {
    const guest = await openPage(context, 360);
    const code = await qrOrder(guest, 'QR-BAN-05', ['m-com-nieu']);
    await loginAs(page, 'phucvu01');
    await page.goto('/phuc-vu/tien-do-bep');
    const kitchen = await openPage(context);
    await signInDevice(kitchen, 'daubep01', '/bep/don-vao-bep');
    await tk(kitchen, code).getByTestId('btn-start-ticket').click();
    await col(kitchen, 'Đang chế biến').locator(`[data-order-code="${code}"]`).getByTestId('btn-ticket-ready').click();
    const card = page.locator(`[data-testid="progress-ticket"][data-order-code="${code}"]`);
    await expect(card.getByTestId('btn-serve-item')).toBeEnabled({ timeout: 3000 });
    await card.getByTestId('btn-serve-item').click();
    await expect(page.getByText('Đã phục vụ 1 Cơm niêu sườn nướng · Bàn A05')).toBeVisible();
    await expect(guest.getByTestId('order-item').first().getByTestId('item-status')).toHaveText('Đã phục vụ', { timeout: 3000 });
    await expect(guest.getByTestId('order-status')).toHaveText('Hoàn tất');
    // Phiếu đã phục vụ hết thì rời bảng bếp.
    await expect(tk(kitchen, code)).toHaveCount(0);
  });

  test('[KIT-08] phục vụ không xác nhận được món chưa sẵn sàng', async ({ page }) => {
    await loginAs(page, 'phucvu01');
    await page.goto('/phuc-vu/tien-do-bep');
    const item = page.locator('[data-testid="progress-ticket"][data-order-code="#041"] [data-testid="progress-item"]', { hasText: 'Cá chẽm' });
    await expect(item.getByTestId('item-status')).toHaveText('Đang nấu');
    await expect(item.getByTestId('btn-serve-item')).toBeDisabled();
    await expect(item.getByTestId('btn-serve-item')).toHaveText(/Chưa sẵn sàng/);
    await expect(item.getByTestId('item-status')).toHaveText('Đang nấu');
  });

  test('[KIT-12] quản lý hủy món đang nấu (bắt buộc lý do): bếp thấy cảnh báo hủy ≤3 giây', async ({ page, context }) => {
    await loginAs(page, 'quanly01');
    await page.goto('/quan-ly/don-hang/o-k041');
    const kitchen = await openPage(context);
    await signInDevice(kitchen, 'daubep01', '/bep/don-vao-bep');
    await expect(tk(kitchen, '#041').getByTestId('cancel-alert')).toHaveCount(0);
    const item = page.locator('[data-testid="editor-item"]', { hasText: 'Cá chẽm nướng lá chuối' });
    await item.getByTestId('btn-cancel-item').click();
    await page.getByTestId('btn-confirm').click();
    await expect(page.getByText('Vui lòng nhập lý do trước khi xác nhận.')).toBeVisible();
    await page.getByTestId('input-cancel-reason').fill('Món lỗi');
    await page.getByTestId('btn-confirm').click();
    await expect(item.getByTestId('item-status')).toHaveText('Đã hủy');
    await expect(tk(kitchen, '#041').getByTestId('cancel-alert')).toHaveText(/Quản lý đã hủy 1 Cá chẽm nướng lá chuối · Lý do: Món lỗi/, { timeout: 3000 });
    await expect(tk(kitchen, '#041').locator('li.is-cancelled')).toContainText('Cá chẽm nướng lá chuối');
  });
});

test.describe('In phiếu bếp và báo hết món', () => {
  test('[KIT-09] xem trước phiếu khổ 80mm: bàn, giờ, tên món, số lượng, ghi chú; in thành công', async ({ page }) => {
    await loginAs(page, 'daubep01');
    await page.goto('/bep/don-vao-bep');
    await tk(page, '#047').getByTestId('btn-print-ticket').click();
    const preview = page.getByTestId('print-preview');
    await expect(preview).toBeVisible();
    await expect(page.getByTestId('print-where')).toHaveText('BÀN B04');
    await expect(page.getByTestId('print-time')).toHaveText('Vào bếp: 28/10/2026 19:25');
    await expect(page.getByTestId('print-item')).toHaveText([/4 x\s*Cơm niêu sườn nướng/]);
    await expect(page.getByTestId('print-note')).toContainText('Sườn chín kỹ, sốt để riêng.');
    const widthMm = await preview.evaluate((el) => el.getBoundingClientRect().width / (96 / 25.4));
    expect(Math.round(widthMm)).toBe(80);
    await page.getByTestId('btn-print').click();
    await expect(page.getByText('Đã in phiếu bếp #047')).toBeVisible();
    await expect(page.getByTestId('print-dialog')).toHaveCount(0);
  });

  test('[KIT-10] máy in lỗi: báo lỗi, cho in lại, không mất order', async ({ page }) => {
    await loginAs(page, 'daubep01');
    await page.goto('/bep/don-vao-bep');
    await page.evaluate(() => localStorage.setItem('nep.mock.printer', JSON.stringify({ status: 'ERROR', reason: 'Hết giấy' })));
    await page.reload();
    await expect(page.getByTestId('printer-status')).toContainText('Lỗi · Hết giấy');
    await tk(page, '#048').getByTestId('btn-print-ticket').click();
    await page.getByTestId('btn-print').click();
    await expect(page.getByTestId('print-error')).toContainText('Máy in lỗi: Hết giấy');
    await expect(page.getByTestId('print-error')).toContainText('Phiếu #048 vẫn được giữ trên bảng bếp');
    await expect(page.getByTestId('btn-reprint')).toHaveText('In lại');
    // Thay giấy xong, in lại thành công; phiếu vẫn còn.
    await page.evaluate(() => localStorage.setItem('nep.mock.printer', JSON.stringify({ status: 'READY', reason: '' })));
    await page.getByTestId('btn-reprint').click();
    await expect(page.getByText('Đã in phiếu bếp #048')).toBeVisible();
    await expect(tk(page, '#048')).toBeVisible();
  });

  test('[KIT-11] báo hết nguyên liệu: món Hết món trên thực đơn khách, phục vụ được thông báo, khách không đặt được', async ({ page, context }) => {
    const server = await openPage(context);
    await loginAs(server, 'phucvu01');
    await server.goto('/phuc-vu/don-mon');
    const guest = await openPage(context, 360);
    await guest.goto('/qr/QR-BAN-05');
    const card = guest.locator('[data-testid="dish-card"][data-dish-id="m-goi-cuon"]');
    await expect(card.getByTestId('btn-add-to-cart')).toBeEnabled();

    await signInDevice(page, 'daubep01', '/bep/tinh-trang-mon');
    const row = page.locator('[data-testid="stock-row"][data-dish-id="m-goi-cuon"]');
    await row.getByTestId('btn-out-of-stock').click();
    await page.getByTestId('btn-confirm').click();
    await expect(row.getByTestId('stock-status')).toHaveText('Hết món');

    await expect(card.getByTestId('sold-out-label')).toHaveText('Hết món', { timeout: 3000 });
    await expect(card.getByTestId('btn-add-to-cart')).toBeDisabled();
    await expect(server.getByTestId('server-notice').first()).toContainText('Bếp báo hết món: Gỏi cuốn tôm vườn', { timeout: 3000 });
  });
});

test.describe('Phục vụ tạo và cập nhật đơn tại chỗ', () => {
  test('[ORD-05] tạo đơn tại bàn khi chưa chọn bàn bị từ chối, báo cần chọn bàn; chọn bàn thì tạo được', async ({ page }) => {
    await loginAs(page, 'phucvu01');
    await page.goto('/phuc-vu/don-mon');
    await page.getByTestId('btn-create-order').click();
    await page.locator('[data-testid="picker-dish"][data-dish-id="m-com-nieu"]').getByTestId('btn-pick').click();
    await page.getByTestId('btn-place-order').click();
    await expect(page.getByTestId('error-message')).toContainText('Đơn tại bàn cần chọn bàn.');
    await expect(page.getByText('Vui lòng chọn bàn trước khi gửi đơn.')).toBeVisible();
    await expect(page).toHaveURL('/phuc-vu/don-mon/tao');
    await page.getByTestId('select-table').selectOption('A05');
    await page.getByTestId('btn-place-order').click();
    await expect(page.getByTestId('order-success')).toContainText('Đã tạo đơn');
    await expect(page.getByTestId('order-code')).toHaveText(/^NEP-T-261028-\d{3}$/);
    await expect(page.getByTestId('order-status')).toHaveText('Mới');
  });

  test('[MGMT-05] nhân viên thêm món vào order đang phục vụ: order có thêm món, bếp nhận món mới', async ({ page, context }) => {
    await loginAs(page, 'phucvu01');
    await page.goto('/phuc-vu/don-mon');
    await page.locator('[data-testid="staff-order-row"][data-order-code="#048"]').getByTestId('btn-open-order').click();
    await expect(page).toHaveURL('/phuc-vu/don-mon/o-k048');
    const kitchen = await openPage(context);
    await signInDevice(kitchen, 'daubep01', '/bep/don-vao-bep');
    await page.locator('[data-testid="picker-dish"][data-dish-id="m-che-sen"]').getByTestId('btn-pick').click();
    await page.getByTestId('btn-add-items').click();
    await expect(page.getByText('Đã gọi thêm đợt 2 · bếp đã nhận phiếu')).toBeVisible();
    await expect(page.locator('[data-testid="editor-batch"][data-batch="2"]')).toContainText('Chè sen nhãn lồng');
    await expect(tk(kitchen, '#048 · Đợt 2')).toContainText('Chè sen nhãn lồng', { timeout: 3000 });
  });

  test('[MGMT-08] phục vụ không giảm được món đang nấu (5 -> 1); Quản lý thì được', async ({ page }) => {
    await loginAs(page, 'phucvu01');
    await page.goto('/phuc-vu/don-mon/o-k043');
    const item = page.locator('[data-testid="editor-item"]', { hasText: 'Cơm niêu sườn nướng' });
    await expect(item.getByTestId('item-status')).toHaveText('Đang nấu');
    await expect(item.getByTestId('qty-input')).toBeDisabled();
    await expect(item.getByTestId('qty-dec')).toBeDisabled();
    await expect(item.getByTestId('qty-locked')).toHaveText('Món đang nấu — chỉ Quản lý được đổi số lượng');
    await expect(item.getByTestId('btn-cancel-item')).toHaveCount(0);
    await logoutUI(page);
    await loginAs(page, 'quanly01');
    await page.goto('/quan-ly/don-hang/o-k043');
    const mItem = page.locator('[data-testid="editor-item"]', { hasText: 'Cơm niêu sườn nướng' });
    await mItem.getByTestId('qty-input').fill('1');
    await mItem.getByTestId('qty-input').press('Enter');
    await expect(page.getByText('Đã đổi số lượng Cơm niêu sườn nướng thành 1')).toBeVisible();
    await expect(mItem.getByTestId('qty-input')).toHaveValue('1');
  });

  test('[MGMT-14] đơn đã thanh toán chỉ xem, không thêm món', async ({ page }) => {
    await loginAs(page, 'phucvu01');
    await page.goto('/phuc-vu/don-mon/o-k037');
    await expect(page.getByTestId('order-closed')).toContainText('Đơn đã thanh toán — chỉ xem');
    await expect(page.getByTestId('btn-add-items')).toBeDisabled();
    await expect(page.locator('[data-testid="picker-dish"]').first().getByTestId('btn-pick')).toBeDisabled();
  });
});
