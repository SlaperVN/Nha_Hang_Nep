import { test, expect } from './fixtures.js';
import { loginAs, signInDevice } from './helpers.js';

// Thanh toán, hóa đơn, voucher, tiền mặt, QR mô phỏng (Đợt 3B). Đơn mẫu #039 (bàn A02, 3 cơm niêu 198.000đ, đã Sẵn sàng):
// Tạm tính 594.000đ · Phí DV 5% 29.700đ · VAT 8% 49.896đ · Tổng 673.596đ.
const toast = (page) => page.locator('.toasts');
const row = (page, code) => page.locator(`[data-testid="pay-row"][data-order-code="${code}"]`);

/** Phục vụ xác nhận đã phục vụ mọi món Sẵn sàng của đơn (để đủ điều kiện thanh toán — BR-15). */
async function serveAll(page, code) {
  await page.goto('/phuc-vu/tien-do-bep');
  const ticket = page.locator(`[data-testid="progress-ticket"][data-order-code="${code}"]`);
  await expect(ticket).toBeVisible();
  const enabled = ticket.getByTestId('btn-serve-item').and(page.locator(':enabled'));
  // Chờ danh sách cập nhật (số nút giảm đúng 1) trước khi bấm tiếp — không dựa vào thông báo, vì thông báo hiện trước khi tải lại.
  for (let n = await enabled.count(); n > 0; n -= 1) {
    await enabled.first().click();
    await expect(enabled).toHaveCount(n - 1);
  }
  await expect(toast(page)).toContainText('Đã phục vụ');
}

async function openPayment(page, code, base = '/phuc-vu/thanh-toan') {
  await page.goto(base);
  await row(page, code).getByTestId('btn-pay-order').click();
  await expect(page.getByTestId('payment-page')).toHaveAttribute('data-order-code', code);
}

async function payCashExact(page) {
  await page.getByTestId('btn-quick-cash').first().click();
  await expect(page.getByTestId('cash-change')).toHaveText('0đ');
  await page.getByTestId('btn-confirm-cash').click();
  await expect(page.getByTestId('btn-confirm-pay')).toBeDisabled();
  await page.getByTestId('check-counted').check();
  await page.getByTestId('btn-confirm-pay').click();
  await expect(page.getByTestId('invoice-page')).toBeVisible();
}

test.describe('Hóa đơn tạm tính và voucher', () => {
  test('[PAY-01] hóa đơn tạm tính: tiền món, phí dịch vụ 5%, VAT 8%, tổng; món đã hủy không tính', async ({ page }) => {
    await loginAs(page, 'phucvu01');
    await openPayment(page, '#039');
    await expect(page.getByTestId('bill-subtotal')).toHaveText('594.000đ');
    await expect(page.getByTestId('bill-discount')).toHaveText('0đ');
    await expect(page.getByTestId('bill-service')).toHaveText('29.700đ');
    await expect(page.getByTestId('bill-vat')).toHaveText('49.896đ');
    await expect(page.getByTestId('bill-total')).toHaveText('673.596đ');
    await openPayment(page, '#044');
    await expect(page.getByTestId('pay-item').filter({ hasText: 'Chè sen nhãn lồng' })).toContainText('Đã hủy, không tính tiền');
    await expect(page.getByTestId('bill-subtotal')).toHaveText('396.000đ');
  });

  test('[PAY-02] [PAY-10] áp mã 10%: giảm 59.400đ; mỗi đơn một mã, gỡ rồi áp mã khác', async ({ page }) => {
    await loginAs(page, 'phucvu01');
    await openPayment(page, '#039');
    await page.getByTestId('input-voucher').fill('nep10');
    await page.getByTestId('btn-apply-voucher').click();
    await expect(page.getByTestId('voucher-applied')).toContainText('NEP10 · Giảm 10%');
    await expect(page.getByTestId('bill-discount')).toHaveText('-59.400đ');
    await expect(page.getByTestId('bill-total')).toHaveText('606.236đ');
    // Đã có mã: ô nhập ẩn, muốn đổi phải gỡ mã trước (BR-14).
    await expect(page.getByTestId('input-voucher')).toHaveCount(0);
    await page.getByTestId('btn-remove-voucher').click();
    await page.getByTestId('input-voucher').fill('SINHNHAT50');
    await page.getByTestId('btn-apply-voucher').click();
    await expect(page.getByTestId('bill-discount')).toHaveText('-30.000đ');
  });

  test('[PAY-04] [PAY-05] [PAY-06] [PAY-09] mã hết hạn, chưa hiệu lực, hết lượt, không tồn tại: báo lỗi, không giảm', async ({ page }) => {
    await loginAs(page, 'phucvu01');
    await openPayment(page, '#039');
    const cases = [
      ['THANG9', 'Mã THANG9 đã hết hạn.'],
      ['TET2027', 'Mã TET2027 chưa có hiệu lực.'],
      ['HETLUOT', 'Mã HETLUOT đã hết lượt sử dụng.'],
      ['ABCXYZ', 'Mã ABCXYZ không hợp lệ.'],
    ];
    for (const [code, msg] of cases) {
      await page.getByTestId('input-voucher').fill(code);
      await page.getByTestId('btn-apply-voucher').click();
      await expect(page.getByTestId('voucher-error')).toHaveText(msg);
      await expect(page.getByTestId('bill-discount')).toHaveText('0đ');
    }
  });

  test('[PAY-03] [PAY-07] [PAY-08] mã cố định không vượt tổng; đơn tối thiểu; giảm tối đa', async ({ page }) => {
    await loginAs(page, 'phucvu01');
    await openPayment(page, '#044');
    await page.getByTestId('input-voucher').fill('GIAM500K');
    await page.getByTestId('btn-apply-voucher').click();
    await expect(page.getByTestId('bill-discount')).toHaveText('-396.000đ');
    await expect(page.getByTestId('bill-total')).toHaveText('0đ');
    await page.getByTestId('btn-remove-voucher').click();
    await page.getByTestId('input-voucher').fill('TOITHIEU300');
    await page.getByTestId('btn-apply-voucher').click();
    await expect(page.getByTestId('bill-discount')).toHaveText('-59.400đ');
    await page.goto('/phuc-vu/thanh-toan');
    await openPayment(page, '#M12');
    await page.getByTestId('input-voucher').fill('TOITHIEU300');
    await page.getByTestId('btn-apply-voucher').click();
    await expect(page.getByTestId('voucher-error')).toContainText('áp dụng cho đơn từ 300.000đ; đơn hiện có 268.000đ');
    await page.getByTestId('input-voucher').fill('SINHNHAT50');
    await page.getByTestId('btn-apply-voucher').click();
    await expect(page.getByTestId('bill-discount')).toHaveText('-30.000đ');
  });

  test('[PAY-22] nhân viên tra cứu mã khuyến mãi: chỉ mã còn hiệu lực, còn lượt, kèm điều kiện', async ({ page }) => {
    await loginAs(page, 'phucvu01');
    await page.goto('/phuc-vu/thanh-toan?tab=voucher');
    const rows = page.getByTestId('voucher-row');
    await expect(rows.first()).toBeVisible();
    const codes = await rows.evaluateAll((els) => els.map((e) => e.dataset.code));
    expect(codes).toEqual(['NEP10', 'GIAM20K', 'GIAM500K', 'SINHNHAT50', 'TOITHIEU300', 'CONMOTLUOT']);
    await expect(page.locator('[data-testid="voucher-row"][data-code="TOITHIEU300"]')).toContainText('Đơn từ 300.000đ');
    await expect(page.locator('[data-testid="voucher-row"][data-code="CONMOTLUOT"]')).toContainText('1 / 100');
    await page.getByTestId('toggle-valid-vouchers').uncheck();
    await expect(page.locator('[data-testid="voucher-row"][data-code="HETLUOT"]')).toContainText('Hết lượt');
    await expect(page.locator('[data-testid="voucher-row"][data-code="THANG9"]')).toContainText('Hết hạn');
    await expect(page.locator('[data-testid="voucher-row"][data-code="TET2027"]')).toContainText('Chưa có hiệu lực');
  });
});

test.describe('Thanh toán tiền mặt', () => {
  test('[PAY-11] [PAY-20] @cross tiền mặt đủ: Đã thanh toán, có hóa đơn; sơ đồ bàn ở trang khác chuyển Đang dọn ≤3 giây', async ({ page, context }) => {
    await loginAs(page, 'phucvu01');
    await serveAll(page, '#039');
    await openPayment(page, '#039');
    // Trang thứ hai (Quản lý) mở sau cùng: trang phục vụ không tải lại nữa nên giữ người dùng của mình.
    const manager = await context.newPage();
    await signInDevice(manager, 'quanly01', '/quan-ly/ban');
    const a02 = manager.locator('[data-testid="table-card"][data-table-id="A02"]');
    await expect(a02).toHaveAttribute('data-status', 'WAITING_PAYMENT');
    await payCashExact(page);
    await expect(page.getByTestId('invoice-summary')).toContainText('Đã ghi nhận thu tiền');
    await expect(page.getByTestId('invoice-total')).toHaveText('673.596đ');
    await expect(page.getByTestId('receipt-change')).toHaveText('0đ');
    await expect(a02).toHaveAttribute('data-status', 'CLEANING', { timeout: 3000 });
    await expect(a02.getByTestId('table-line')).toContainText('Cần vệ sinh');
    await page.goto('/phuc-vu/thanh-toan');
    await expect(row(page, '#039')).toHaveCount(0);
  });

  test('[PAY-12] [PAY-13] khách đưa thiếu bị chặn; đưa dư thì hiện tiền thừa đúng', async ({ page }) => {
    await loginAs(page, 'phucvu01');
    await serveAll(page, '#039');
    await openPayment(page, '#039');
    await page.getByTestId('input-cash').fill('600.000');
    await expect(page.getByTestId('cash-short')).toHaveText('Khách đưa thiếu 73.596đ.');
    await expect(page.getByTestId('btn-confirm-cash')).toBeDisabled();
    await page.getByTestId('input-cash').fill('1000000');
    await expect(page.getByTestId('cash-short')).toHaveCount(0);
    await expect(page.getByTestId('cash-change')).toHaveText('326.404đ');
    await page.getByTestId('btn-confirm-cash').click();
    await page.getByTestId('check-counted').check();
    await page.getByTestId('btn-confirm-pay').click();
    await expect(page.getByTestId('receipt-change')).toHaveText('326.404đ');
  });

  test('[PAY-17] [PAY-18] đơn đã thanh toán không thanh toán lại; mỗi đơn một hóa đơn, số khác nhau', async ({ page }) => {
    await loginAs(page, 'phucvu01');
    await serveAll(page, '#039');
    await openPayment(page, '#039');
    await payCashExact(page);
    const no = await page.getByTestId('invoice-page').getAttribute('data-invoice-no');
    expect(no).toBe('HD20261028-0002');
    await page.goto('/phuc-vu/thanh-toan/o-k039');
    await expect(page.getByTestId('order-paid')).toContainText('Đơn #039 đã thanh toán');
    await expect(page.getByTestId('method-option')).toHaveCount(0);
    await expect(page.getByTestId('btn-confirm-cash')).toHaveCount(0);
    await page.goto('/phuc-vu/thanh-toan?tab=hoa-don');
    await expect(page.getByTestId('invoice-row')).toHaveCount(2);
    const nos = await page.getByTestId('invoice-row').evaluateAll((els) => els.map((e) => e.dataset.invoiceNo));
    expect(nos).toEqual(['HD20261028-0002', 'HD20261028-0001']);
    await expect(page.locator('[data-testid="invoice-row"][data-invoice-no="HD20261028-0001"]')).toContainText('#037');
  });

  test('[PAY-21] còn món chưa phục vụ: cảnh báo, Phục vụ bị chặn; Quản lý duyệt kèm lý do thì thanh toán được', async ({ page }) => {
    await loginAs(page, 'phucvu01');
    await openPayment(page, '#041');
    await expect(page.getByTestId('unserved-warning')).toContainText('Còn 4 phần chưa phục vụ');
    await page.getByTestId('btn-quick-cash').first().click();
    await expect(page.getByTestId('btn-confirm-cash')).toBeDisabled();
    await expect(page.getByTestId('blocked-hint')).toContainText('Gọi Quản lý duyệt');
    await signInDevice(page, 'quanly01', '/quan-ly/thanh-toan/o-k041');
    await expect(page.getByTestId('unserved-warning')).toContainText('Quản lý có thể duyệt thanh toán sớm');
    await page.getByTestId('btn-quick-cash').first().click();
    await expect(page.getByTestId('btn-confirm-cash')).toBeDisabled();
    await page.getByTestId('check-early-approval').check();
    await page.getByTestId('input-approval-reason').fill('Khách cần về sớm');
    await page.getByTestId('btn-confirm-cash').click();
    await page.getByTestId('check-counted').check();
    await page.getByTestId('btn-confirm-pay').click();
    await expect(page.getByTestId('invoice-early')).toContainText('Lý do: Khách cần về sớm');
  });

  test('[PAY-23] @cross hai phiên cùng thanh toán một đơn: chỉ một phiên thành công, phiên kia được báo rõ', async ({ page, context }) => {
    await loginAs(page, 'phucvu01');
    await serveAll(page, '#039');
    await page.goto('/phuc-vu/thanh-toan/o-k039');
    await expect(page.getByTestId('payment-page')).toBeVisible();
    const other = await context.newPage();
    await signInDevice(other, 'quanly01', '/quan-ly/thanh-toan/o-k039');
    for (const p of [page, other]) {
      await p.getByTestId('btn-quick-cash').first().click();
      await p.getByTestId('btn-confirm-cash').click();
      await p.getByTestId('check-counted').check();
    }
    const b1 = await page.getByTestId('btn-confirm-pay').elementHandle();
    const b2 = await other.getByTestId('btn-confirm-pay').elementHandle();
    await Promise.all([b1.click(), b2.click()]);
    const done = async () => (await page.getByTestId('invoice-page').count()) + (await other.getByTestId('invoice-page').count());
    const failed = async () => (await page.getByTestId('pay-error').count()) + (await other.getByTestId('pay-error').count());
    await expect.poll(done).toBe(1);
    await expect.poll(failed).toBe(1);
    const loser = (await page.getByTestId('pay-error').count()) ? page : other;
    await expect(loser.getByTestId('pay-error')).toContainText(/Đơn #039 (đang được thanh toán ở phiên khác|đã thanh toán lúc)/);
    await page.waitForTimeout(600);
    expect(await done()).toBe(1);
    await other.goto('/quan-ly/thanh-toan?tab=hoa-don');
    await expect(other.getByTestId('invoice-row').filter({ hasText: '#039' })).toHaveCount(1);
  });
});

test.describe('QR mô phỏng, hóa đơn, phân quyền', () => {
  test('[PAY-14] [PAY-15] [PAY-16] QR: mã gắn số tiền và mã đơn; thất bại/hết hạn giữ nguyên đơn; thành công thì Đã thanh toán', async ({ page }) => {
    await loginAs(page, 'phucvu01');
    await serveAll(page, '#039');
    await openPayment(page, '#039');
    await page.locator('[data-testid="method-option"][data-method="QR"]').click();
    await page.getByTestId('btn-create-qr').click();
    await expect(page.getByTestId('qr-image')).toHaveAttribute('data-qr-value', /^NEP\|DON:#039\|TIEN:673596\|REF:/);
    await expect(page.getByTestId('qr-amount')).toHaveText('673.596đ');
    await expect(page.getByTestId('qr-order')).toHaveText('#039');
    await expect(page.getByTestId('qr-status')).toHaveText('Đang chờ giao dịch');
    await page.getByTestId('btn-qr-fail').click();
    await expect(page.getByTestId('pay-error')).toContainText('Giao dịch QR cho đơn #039 thất bại. Đơn vẫn chưa thanh toán');
    await page.getByTestId('btn-create-qr').click();
    await page.getByTestId('btn-qr-expire').click();
    await expect(page.getByTestId('pay-error')).toContainText('đã hết hạn');
    await page.locator('[data-testid="method-option"][data-method="CASH"]').click();
    await expect(page.getByTestId('btn-confirm-cash')).toBeVisible();
    await page.locator('[data-testid="method-option"][data-method="QR"]').click();
    await page.getByTestId('btn-create-qr').click();
    await page.getByTestId('btn-qr-success').click();
    await expect(page.getByTestId('invoice-page')).toBeVisible();
    await expect(page.getByTestId('invoice-summary')).toContainText('QR (mô phỏng)');
  });

  test('[PAY-19] [NFR-11] hóa đơn có voucher: đúng món, giảm giá, phí, VAT, tổng; tiền 226.800đ-kiểu, ngày dd/MM/yyyy HH:mm; in khổ 80mm', async ({ page }) => {
    await page.addInitScript(() => {
      window.__prints = 0;
      window.print = () => {
        window.__prints += 1;
      };
    });
    await loginAs(page, 'phucvu01');
    await serveAll(page, '#039');
    await openPayment(page, '#039');
    await page.getByTestId('input-voucher').fill('NEP10');
    await page.getByTestId('btn-apply-voucher').click();
    await expect(page.getByTestId('bill-total')).toHaveText('606.236đ');
    await payCashExact(page);
    const receipt = page.getByTestId('receipt');
    await expect(page.getByTestId('receipt-item')).toHaveText(['3 x Cơm niêu sườn nướng198.000đ594.000đ']);
    await expect(page.getByTestId('receipt-discount')).toHaveText('-59.400đ');
    await expect(receipt).toContainText('Phí dịch vụ 5%26.730đ');
    await expect(receipt).toContainText('VAT 8%44.906đ');
    await expect(page.getByTestId('receipt-total')).toHaveText('606.236đ');
    await expect(page.getByTestId('receipt-time')).toHaveText('Thời gian: 28/10/2026 19:30');
    expect(await receipt.evaluate((el) => Math.round(el.getBoundingClientRect().width))).toBe(302); // 80mm
    expect(await page.locator('main').innerText()).not.toContain('₫');
    await page.getByTestId('btn-print-invoice').click();
    expect(await page.evaluate(() => window.__prints)).toBe(1);
    await page.goto('/phuc-vu/thanh-toan?tab=hoa-don');
    await expect(page.getByTestId('invoice-time').first()).toHaveText('28/10/2026 19:30');
  });

  test('Khách hàng và Đầu bếp không vào được màn thanh toán', async ({ page }) => {
    await loginAs(page, 'khach01');
    await page.goto('/phuc-vu/thanh-toan/o-k039');
    await expect(page).toHaveURL('/khach');
    await page.goto('/quan-ly/thanh-toan');
    await expect(page).toHaveURL('/khach');
    await signInDevice(page, 'daubep01', '/phuc-vu/thanh-toan');
    await expect(page).toHaveURL('/bep');
  });

  test('Quản lý xem và in mã QR gọi món của bàn; mở thanh toán từ bàn Chờ thanh toán', async ({ page }) => {
    await page.addInitScript(() => {
      window.__prints = 0;
      window.print = () => {
        window.__prints += 1;
      };
    });
    await loginAs(page, 'quanly01');
    await page.goto('/quan-ly/ban');
    await page.locator('[data-testid="table-card"][data-table-id="A02"]').getByTestId('btn-table-detail').click();
    await expect(page.getByTestId('table-qr-image')).toHaveAttribute('data-qr-value', /\/qr\/QR-BAN-02$/);
    await page.getByTestId('btn-print-table-qr').click();
    expect(await page.evaluate(() => window.__prints)).toBe(1);
    await page.getByTestId('btn-pay-table').click();
    await expect(page).toHaveURL('/quan-ly/thanh-toan/o-k039');
    await expect(page.getByTestId('bill-total')).toHaveText('673.596đ');
  });
});
