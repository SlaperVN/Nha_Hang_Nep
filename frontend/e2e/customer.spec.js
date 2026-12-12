import { test, expect } from './fixtures.js';
import { loginAs, logoutUI } from './helpers.js';

const A = 'm-goi-cuon'; // Gỏi cuốn tôm vườn 128.000đ
const B = 'm-com-nieu'; // Cơm niêu sườn nướng 198.000đ

const card = (page, id) => page.locator(`[data-testid="dish-card"][data-dish-id="${id}"]`);
const cartLine = (page, id) => page.locator(`[data-testid="cart-line"][data-dish-id="${id}"]`);

async function addFromMenu(page, id) {
  const before = Number((await page.getByTestId('cart-summary-count').innerText()).replace(/\D/g, ''));
  await card(page, id).getByTestId('btn-add-to-cart').click();
  await expect(page.getByTestId('cart-summary-count')).toHaveText(`${before + 1} phần`);
}

async function openMenu(page) {
  await loginAs(page, 'khach01');
  await page.getByTestId('menu-item').filter({ hasText: 'Thực đơn / Đặt món' }).click();
  await expect(page).toHaveURL('/khach/thuc-don');
  await expect(card(page, A)).toBeVisible();
}

async function newOrderCount(page) {
  await page.goto('/khach/don-hang');
  await expect(page.getByTestId('orders-count')).toBeVisible();
  return page.locator('[data-testid="order-card"]').filter({ has: page.locator('[data-testid="order-status"][data-status="NEW"]') }).count();
}

async function fillCheckout(page, { phone = '0912345678' } = {}) {
  await page.goto('/khach/dat-mon');
  await page.getByTestId('input-customer-name').fill('Lan');
  await page.getByTestId('input-customer-phone').fill(phone);
  await page.getByTestId('input-pickup').selectOption({ label: '20:00' });
}

test.describe('Thực đơn khách', () => {
  test('[MENU-03] @cross món hết có nhãn "Hết món", nút thêm bị khóa; món ẩn không xuất hiện', async ({ page }) => {
    await openMenu(page);
    await expect(card(page, 'm-goi-ngo-sen').getByTestId('sold-out-label')).toHaveText('Hết món');
    await expect(card(page, 'm-goi-ngo-sen').getByTestId('btn-add-to-cart')).toBeDisabled();
    await expect(card(page, 'm-canh-chua')).toHaveCount(0);
    await expect(page.getByText('Canh chua cá lóc')).toHaveCount(0);
  });

  test('[MENU-04] tìm "Phở": mọi kết quả chứa từ khóa, có ít nhất một; từ khóa không có món thì báo không tìm thấy', async ({ page }) => {
    await openMenu(page);
    await page.getByTestId('menu-search').fill('Phở');
    await page.getByTestId('menu-search').press('Enter');
    await expect(page).toHaveURL(/q=Ph/);
    const names = page.getByTestId('dish-name');
    await expect(names.first()).toBeVisible();
    for (const n of await names.allInnerTexts()) expect(n.toLowerCase()).toContain('phở');
    await page.getByTestId('menu-search').fill('pizza');
    await page.getByTestId('menu-search').press('Enter');
    await expect(page.getByText('Không tìm thấy món phù hợp')).toBeVisible();
    await expect(page.getByTestId('dish-card')).toHaveCount(0);
  });

  test('[MENU-05] chi tiết món: tên, ảnh, mô tả, giá, trạng thái khớp dữ liệu', async ({ page }) => {
    await openMenu(page);
    await card(page, 'm-ca-chem').getByTestId('dish-detail-link').click();
    await expect(page).toHaveURL('/khach/thuc-don/m-ca-chem');
    await expect(page.getByTestId('dish-name')).toHaveText('Cá chẽm nướng lá chuối');
    await expect(page.getByTestId('dish-price')).toHaveText('268.000đ');
    await expect(page.getByTestId('dish-status')).toHaveText('Đang phục vụ');
    await expect(page.getByTestId('dish-description')).toContainText('Cá chẽm tươi ướp riềng sả');
    expect(await page.getByTestId('dish-image').evaluate((img) => img.complete && img.naturalWidth > 0)).toBe(true);
  });

  test('[MENU-06] chọn danh mục chỉ hiện món thuộc danh mục đó', async ({ page }) => {
    await openMenu(page);
    await page.getByRole('button', { name: 'Khai vị', exact: true }).click();
    await expect(page).toHaveURL(/cat=khai-vi/);
    const cats = page.locator('[data-testid="dish-card"] .dish-card__category');
    await expect(cats.first()).toBeVisible();
    for (const c of await cats.allInnerTexts()) expect(c.toLowerCase()).toBe('khai vị');
  });
});

test.describe('Giỏ hàng', () => {
  test('[ORD-02] @cross thêm A, B -> tạm tính; tăng A lên 2; xóa B -> chỉ còn A x2', async ({ page }) => {
    await openMenu(page);
    await addFromMenu(page, A);
    await addFromMenu(page, B);
    await expect(page.getByTestId('cart-summary-subtotal')).toHaveText('326.000đ');
    await page.getByTestId('cart-link').click();
    await expect(page).toHaveURL('/khach/gio-hang');
    await cartLine(page, A).getByTestId('qty-inc').click();
    await expect(page.getByTestId('cart-subtotal')).toHaveText('454.000đ');
    await cartLine(page, B).getByTestId('btn-remove').click();
    await page.getByTestId('btn-confirm').click();
    await expect(page.getByTestId('cart-line')).toHaveCount(1);
    await expect(cartLine(page, A).getByTestId('qty-input')).toHaveValue('2');
    await expect(page.getByTestId('cart-subtotal')).toHaveText('256.000đ');
    await expect(page.getByTestId('cart-link')).toHaveText(/Giỏ hàng \(2\)/);
  });

  test('[ORD-07] nhập số lượng 0, -1, 1000 đều bị từ chối, giữ số cũ', async ({ page }) => {
    await openMenu(page);
    await addFromMenu(page, A);
    await page.goto('/khach/gio-hang');
    const qty = cartLine(page, A).getByTestId('qty-input');
    for (const v of ['0', '-1', '1000']) {
      await qty.fill(v);
      await qty.press('Enter');
      await expect(cartLine(page, A).getByTestId('qty-error')).toContainText('từ 1 đến 99');
      await expect(qty).toHaveValue('1');
    }
    await expect(page.getByTestId('cart-subtotal')).toHaveText('128.000đ');
  });

  test('[ORD-08] số lượng 1 và 99 được chấp nhận; 100 bị từ chối', async ({ page }) => {
    await openMenu(page);
    await addFromMenu(page, A);
    await page.goto('/khach/gio-hang');
    const qty = cartLine(page, A).getByTestId('qty-input');
    await qty.fill('99');
    await qty.press('Enter');
    await expect(page.getByTestId('cart-subtotal')).toHaveText('12.672.000đ');
    await expect(cartLine(page, A).getByTestId('qty-error')).toHaveCount(0);
    await qty.fill('100');
    await qty.press('Enter');
    await expect(cartLine(page, A).getByTestId('qty-error')).toContainText('từ 1 đến 99');
    await expect(qty).toHaveValue('99');
    await qty.fill('1');
    await qty.press('Enter');
    await expect(page.getByTestId('cart-subtotal')).toHaveText('128.000đ');
  });

  test('[ORD-13] ghi chú 200 ký tự được lưu; 201 ký tự báo lỗi, không cho lưu', async ({ page }) => {
    await openMenu(page);
    await addFromMenu(page, A);
    await page.goto('/khach/gio-hang');
    await cartLine(page, A).getByTestId('btn-edit-note').click();
    const note = cartLine(page, A).getByTestId('input-item-note');
    await note.fill('a'.repeat(201));
    await expect(cartLine(page, A).getByTestId('note-error')).toContainText('tối đa 200 ký tự');
    await expect(cartLine(page, A).getByTestId('btn-save-note')).toBeDisabled();
    await note.fill('a'.repeat(200));
    await expect(cartLine(page, A).getByTestId('note-error')).toHaveCount(0);
    await cartLine(page, A).getByTestId('btn-save-note').click();
    await expect(cartLine(page, A).getByTestId('cart-line-note')).toHaveText('a'.repeat(200));
  });

  test('[ORD-09] giỏ trống: không đặt được, yêu cầu chọn món', async ({ page }) => {
    await loginAs(page, 'khach01');
    await page.goto('/khach/gio-hang');
    await expect(page.getByText('Giỏ hàng đang trống')).toBeVisible();
    await page.goto('/khach/dat-mon');
    await expect(page.getByTestId('btn-place-order')).toBeDisabled();
    await expect(page.getByTestId('empty-cart-message')).toContainText('Vui lòng chọn món');
  });
});

test.describe('Đặt món mang đi', () => {
  test('[ORD-03] @cross đơn mang đi hợp lệ: loại Mang đi, không gắn bàn, trạng thái Mới; bếp nhận order', async ({ page }) => {
    await openMenu(page);
    await addFromMenu(page, A);
    await fillCheckout(page);
    await page.getByTestId('btn-place-order').click();
    await expect(page.getByTestId('order-success')).toContainText('Đặt món thành công');
    const code = (await page.getByTestId('order-code').innerText()).trim();
    expect(code).toMatch(/^NEP-M-261028-\d{3}$/);
    await expect(page.getByTestId('order-type')).toHaveText('Mang đi');
    await expect(page.getByTestId('order-table')).toHaveText('Không gắn bàn');
    await expect(page.getByTestId('order-status')).toHaveText('Mới');
    await expect(page.getByTestId('order-pickup')).toHaveText('20:00');
    await expect(page.getByTestId('cart-link')).toHaveText(/Giỏ hàng \(0\)/);

    await logoutUI(page);
    await loginAs(page, 'daubep01');
    await page.goto('/bep/don-vao-bep');
    const ticket = page.locator(`[data-testid="kitchen-ticket"][data-order-code="${code}"]`);
    await expect(ticket).toContainText('Mang đi · Lan');
    await expect(ticket).toContainText('Gỏi cuốn tôm vườn');
    await expect(ticket.getByTestId('order-status')).toHaveText('Mới');
  });

  test('[ORD-04] thiếu số điện thoại: báo thiếu SĐT, không tạo đơn', async ({ page }) => {
    await openMenu(page);
    const before = await newOrderCount(page);
    await page.goto('/khach/thuc-don');
    await addFromMenu(page, A);
    await fillCheckout(page, { phone: '' });
    await page.getByTestId('btn-place-order').click();
    await expect(page.getByText('Vui lòng nhập số điện thoại để Nếp liên hệ khi món sẵn sàng.')).toBeVisible();
    await expect(page).toHaveURL('/khach/dat-mon');
    expect(await newOrderCount(page)).toBe(before);
  });

  test('[ORD-06] món X hết khi xác nhận: báo món hết, không tạo đơn, giữ giỏ', async ({ page }) => {
    await openMenu(page);
    await addFromMenu(page, A);
    await addFromMenu(page, B);
    // Bếp báo hết Cơm niêu sau khi khách đã cho vào giỏ.
    await page.evaluate((id) => localStorage.setItem('nep.mock.menu-status', JSON.stringify({ [id]: 'SOLD_OUT' })), B);
    await fillCheckout(page);
    await page.getByTestId('btn-place-order').click();
    await expect(page.getByTestId('error-message')).toContainText('Cơm niêu sườn nướng vừa hết món');
    await expect(page).toHaveURL('/khach/dat-mon');
    await expect(page.getByTestId('checkout-line')).toHaveCount(2);
    expect(await newOrderCount(page)).toBe(0);
  });

  test('[ORD-11] tổng tiền món = tổng (số lượng × đơn giá): A x2 + B x1 = 454.000đ', async ({ page }) => {
    await openMenu(page);
    await addFromMenu(page, A);
    await addFromMenu(page, A);
    await addFromMenu(page, B);
    await fillCheckout(page);
    await expect(page.getByTestId('checkout-subtotal')).toHaveText('454.000đ');
    await page.getByTestId('btn-place-order').click();
    await expect(page.getByTestId('order-items-total')).toHaveText('454.000đ');
  });

  test('[ORD-12] @cross bấm "Xác nhận đặt món" 3 lần liên tiếp chỉ tạo một đơn', async ({ page }) => {
    await openMenu(page);
    await addFromMenu(page, A);
    await fillCheckout(page);
    // Gửi 3 cú bấm trong cùng một nhịp, trước khi giao diện kịp khóa nút.
    await page.getByTestId('btn-place-order').evaluate((btn) => {
      btn.click();
      btn.click();
      btn.click();
    });
    await expect(page.getByTestId('order-success')).toBeVisible();
    expect(await newOrderCount(page)).toBe(1);
  });
});

test.describe('Đơn hàng của khách', () => {
  test('[MGMT-04] khách mở đơn của người khác: không tìm thấy, không lộ dữ liệu; danh sách chỉ có đơn của mình', async ({ page }) => {
    await loginAs(page, 'khach01');
    await page.goto('/khach/don-hang/o-261028-050');
    await expect(page.getByTestId('order-not-found')).toContainText('Không tìm thấy đơn hàng');
    await expect(page.getByText('Trần Văn Bình')).toHaveCount(0);
    await page.goto('/khach/don-hang');
    await expect(page.getByTestId('order-card')).toHaveCount(4);
    await expect(page.getByText('NEP-M-261028-050')).toHaveCount(0);
  });

  test('danh sách đơn: lọc trạng thái Đã hủy, xem chi tiết đơn đang chế biến', async ({ page }) => {
    await loginAs(page, 'khach01');
    await page.goto('/khach/don-hang');
    await page.getByTestId('orders-status-filter').selectOption('CANCELLED');
    await expect(page.getByTestId('order-card')).toHaveCount(1);
    await expect(page.getByTestId('order-code')).toHaveText('NEP-M-261021-009');
    await page.getByTestId('orders-status-filter').selectOption('all');
    await page.locator('[data-order-id="o-261028-046"]').getByTestId('btn-order-detail').click();
    await expect(page).toHaveURL('/khach/don-hang/o-261028-046');
    await expect(page.getByTestId('order-status')).toHaveText('Đang chế biến');
    await expect(page.getByTestId('order-items-total')).toHaveText('722.000đ');
  });
});
