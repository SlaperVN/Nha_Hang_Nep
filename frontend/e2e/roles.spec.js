import { test, expect } from './fixtures.js';
import { loginAs } from './helpers.js';

test.describe('Khách hàng', () => {
  test('[MENU-03] @cross món hết có nhãn "Hết món", nút thêm bị khóa; món còn thì thêm được và giỏ tăng', async ({ page }) => {
    await loginAs(page, 'khach01');
    await expect(page.getByTestId('cart-link')).toHaveText(/Giỏ hàng \(0\)/);
    await page.getByTestId('btn-add-to-cart').first().click();
    await expect(page.getByText(/Đã thêm .* vào giỏ/)).toBeVisible();
    await expect(page.getByTestId('cart-link')).toHaveText(/Giỏ hàng \(1\)/);

    await page.getByRole('button', { name: 'Khai vị', exact: true }).click();
    const soldOut = page.getByTestId('dish-card').filter({ has: page.getByTestId('sold-out-label') });
    await expect(soldOut).toHaveCount(1);
    await expect(soldOut.getByTestId('sold-out-label')).toHaveText('Hết món');
    await expect(soldOut.getByTestId('btn-add-to-cart')).toBeDisabled();
    await expect(page.getByTestId('cart-link')).toHaveText(/Giỏ hàng \(1\)/);
  });

  test('[MENU-06] chọn danh mục chỉ hiện món thuộc danh mục đó', async ({ page }) => {
    await loginAs(page, 'khach01');
    await page.getByRole('button', { name: 'Món chính', exact: true }).click();
    const cards = page.getByTestId('dish-card');
    await expect(cards.first()).toBeVisible();
    for (const cat of await cards.locator('.dish-card__category').allInnerTexts()) {
      expect(cat.toLowerCase()).toBe('món chính');
    }
  });

  test('theo dõi đơn: mã đơn và trạng thái order theo quy ước, không còn "giao hàng"', async ({ page }) => {
    await loginAs(page, 'khach01');
    const card = page.getByTestId('active-order');
    await expect(card.getByTestId('order-code')).toHaveText('NEP-M-261028-046');
    await expect(card.getByTestId('order-status')).toHaveText('Đang chế biến');
    await expect(card).toContainText('Mang đi');
    await expect(card).not.toContainText(/giao/i);
  });
});

test.describe('Đầu bếp', () => {
  test('[KIT-13] order chờ quá 15 phút được cảnh báo màu đỏ', async ({ page }) => {
    await loginAs(page, 'daubep01');
    await page.goto('/bep/don-vao-bep');
    const late = page.locator('[data-testid="kitchen-ticket"][data-order-code="#041"]');
    await expect(late).toHaveClass(/ticket--late/);
    await expect(late).toContainText('25 phút · quá 15 phút');
    const color = await late.evaluate((el) => getComputedStyle(el).borderTopColor);
    expect(color).toBe('rgb(147, 78, 62)');
    await expect(page.locator('[data-testid="kitchen-ticket"][data-order-code="#048"]')).not.toHaveClass(/ticket--late/);
  });

  test('[KIT-12] món bị hủy khi đang nấu: phiếu hiện cảnh báo hủy rõ ràng', async ({ page }) => {
    await loginAs(page, 'daubep01');
    await page.goto('/bep/don-vao-bep');
    const t = page.locator('[data-testid="kitchen-ticket"][data-order-code="#044"]');
    await expect(t.getByRole('alert')).toContainText('Quản lý đã hủy 1 Chè sen nhãn lồng · Lý do: Khách đổi ý');
    await expect(t.locator('li.is-cancelled')).toContainText('Đã hủy');
  });

  test('[KIT-03] @cross Nhận món đầu của phiếu 2 món: phiếu sang Đang chế biến, 1 món Đang nấu', async ({ page }) => {
    await loginAs(page, 'daubep01');
    await page.goto('/bep/don-vao-bep');
    const newCol = page.getByRole('region', { name: 'Đơn mới' });
    const cookCol = page.getByRole('region', { name: 'Đang chế biến' });
    await newCol.locator('[data-order-code="#048"]').getByTestId('btn-item-start').first().click();
    const moved = cookCol.locator('[data-order-code="#048"]');
    await expect(moved).toBeVisible();
    await expect(moved.getByTestId('order-status')).toHaveText('Đang chế biến');
    await expect(moved.getByText('Đang nấu')).toHaveCount(1);
    await expect(newCol.locator('[data-order-code="#048"]')).toHaveCount(0);
  });

  test('[KIT-05] Đánh dấu sẵn sàng: phiếu sang Sẵn sàng ra món, có giờ ra món', async ({ page }) => {
    await loginAs(page, 'daubep01');
    await page.goto('/bep/don-vao-bep');
    const readyCol = page.getByRole('region', { name: 'Sẵn sàng ra món' });
    await page.getByRole('region', { name: 'Đang chế biến' }).locator('[data-order-code="#043"]').getByRole('button', { name: 'Đánh dấu sẵn sàng' }).click();
    const t = readyCol.locator('[data-order-code="#043"]');
    await expect(t.getByTestId('order-status')).toHaveText('Sẵn sàng');
    await expect(t).toContainText('Ra món 19:30');
    await expect(page.getByText('#043 đã sẵn sàng · Đã thông báo nhân viên phục vụ')).toBeVisible();
  });
});

test.describe('Trang chủ theo vai trò: trạng thái tải / trống / lỗi', () => {
  const CASES = [
    { user: 'quanly01', path: '/quan-ly', empty: 'Chưa có hoạt động hôm nay', error: 'Chưa tải được tổng quan' },
    { user: 'daubep01', path: '/bep/don-vao-bep', empty: 'Đã xử lý hết đơn trong bếp', error: 'Chưa tải được đơn vào bếp' },
    { user: 'phucvu01', path: '/phuc-vu', empty: 'Chưa có đơn phục vụ', error: 'Chưa tải được tổng quan phục vụ' },
    { user: 'khach01', path: '/khach', empty: 'Chưa có đơn đang xử lý', error: 'Chưa tải được đơn của bạn' },
  ];
  for (const c of CASES) {
    test(`${c.path}: đang tải, trống, lỗi tải`, async ({ page }) => {
      await loginAs(page, c.user);
      await page.goto(`${c.path}?demo=trong`);
      await expect(page.getByText(c.empty)).toBeVisible();
      await page.goto(`${c.path}?demo=loi`);
      await expect(page.getByTestId('error-message')).toBeVisible();
      await expect(page.getByText(c.error)).toBeVisible();
      await expect(page.getByRole('button', { name: 'Thử lại' })).toBeVisible();
      if (c.user !== 'khach01') {
        await page.goto(`${c.path}?demo=dang-tai`);
        await expect(page.locator('[aria-busy="true"]').first()).toBeVisible();
      }
    });
  }
});

test.describe('Định dạng và giao diện điện thoại', () => {
  test('[NFR-11] tiền dạng 226.800đ và ngày giờ dd/MM/yyyy HH:mm, không có ký hiệu ₫', async ({ page }) => {
    await loginAs(page, 'phucvu01');
    await expect(page.getByText('28/10/2026 20:00')).toBeVisible();
    const text = await page.locator('body').innerText();
    expect(text).not.toContain('₫');
    expect(text).toMatch(/\d{1,3}(\.\d{3})+đ/);
    // "đ" là ký hiệu tiền khi KHÔNG đi tiếp một chữ cái (tránh nhầm "4 đã nhận bàn"); không được có khoảng trắng trước nó.
    expect(text).not.toMatch(/\d\s+đ(?!\p{L})/u);
    await page.goto('/');
    expect(await page.locator('body').innerText()).not.toContain('₫');
  });

  test('@cross phông Playfair Display và Inter nạp từ dự án khi không có mạng (không rơi về Georgia/Segoe UI)', async ({ page }) => {
    // Chặn mọi yêu cầu ra ngoài localhost để mô phỏng mất mạng, và ghi lại nếu trang cố tải từ ngoài.
    const external = [];
    await page.route('**/*', (route) => {
      const host = new URL(route.request().url()).hostname;
      if (host === 'localhost' || host === '127.0.0.1') return route.continue();
      external.push(route.request().url());
      return route.abort();
    });
    await page.goto('/dang-nhap');
    await expect(page.getByRole('heading', { name: 'Mừng bạn trở lại.' })).toBeVisible();
    const fonts = await page.evaluate(async () => {
      await document.fonts.ready;
      const loaded = [...document.fonts]
        .filter((f) => f.status === 'loaded')
        .map((f) => `${f.family.replace(/["']/g, '')} ${f.weight} ${f.style}`);
      const h1 = getComputedStyle(document.querySelector('h1')).fontFamily;
      const body = getComputedStyle(document.body).fontFamily;
      return {
        loaded,
        h1,
        body,
        playfairVi: document.fonts.check('400 40px "Playfair Display"', 'Mừng bạn trở lại'),
        interVi: document.fonts.check('400 14px "Inter"', 'Đăng nhập để tiếp tục'),
      };
    });
    expect(external).toEqual([]);
    expect(fonts.h1.startsWith('"Playfair Display"')).toBe(true);
    expect(fonts.body.startsWith('Inter') || fonts.body.startsWith('"Inter"')).toBe(true);
    expect(fonts.loaded).toEqual(expect.arrayContaining(['Playfair Display 400 normal', 'Inter 400 normal']));
    expect(fonts.playfairVi).toBe(true);
    expect(fonts.interVi).toBe(true);
    expect(await page.evaluate(() => [...document.styleSheets].some((s) => (s.href ?? '').includes('googleapis')))).toBe(false);
  });

  test.describe('[NFR-05] màn 360x640 không có thanh cuộn ngang', () => {
    test.use({ viewport: { width: 360, height: 640 } });
    const PUBLIC = ['/', '/dang-nhap', '/dang-ky', '/quen-mat-khau', '/quen-mat-khau/dat-lai'];
    for (const path of PUBLIC) {
      test(`[NFR-05] ${path}`, async ({ page }) => {
        await page.goto(path);
        await page.waitForLoadState('networkidle');
        const { sw, cw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
        expect(sw).toBeLessThanOrEqual(cw);
      });
    }
    for (const [user, path] of [['khach01', '/khach'], ['phucvu01', '/phuc-vu'], ['daubep01', '/bep'], ['quanly01', '/quan-ly'], ['khach01', '/khach/doi-mat-khau']]) {
      test(`[NFR-05] ${path} (${user})`, async ({ page }) => {
        await loginAs(page, user);
        if (path !== new URL(page.url()).pathname) await page.goto(path);
        await page.waitForLoadState('networkidle');
        await page.waitForTimeout(500);
        const { sw, cw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
        expect(sw).toBeLessThanOrEqual(cw);
      });
    }
  });
});
