import { test, expect } from './fixtures.js';
import { loginAs } from './helpers.js';

// Bước 2B: ở chế độ thật màn đăng nhập gọi backend (khách không có tài khoản backend), nên đăng nhập khách bằng
// dữ liệu mô phỏng trước rồi mới bật chế độ thật cho phần thực đơn.
const useRealApi = (page) => page.evaluate(() => localStorage.setItem('nep.apiMode', 'real'));

// Bước 2A: chế độ backend thật cho thực đơn của khách. Backend được GIẢ LẬP bằng page.route —
// test KHÔNG gọi backend hay database thật. Bật chế độ bằng lựa chọn lưu trong trình duyệt (nep.apiMode=real).
const row = (id, name, price, cat, catName, extra = {}) => ({
  ma_mon_an: id,
  ten_mon_an: name,
  mo_ta: `Mô tả ${name}`,
  don_gia: price,
  duong_dan_hinh_anh: null,
  trang_thai_phuc_vu: 'CON_BAN',
  con_ban: true,
  la_mon_chay: false,
  thanh_phan: '',
  thong_tin_di_ung: '',
  thoi_gian_che_bien_du_kien: 15,
  ma_danh_muc: cat,
  ten_danh_muc: catName,
  ma_tram: 1,
  thu_tu_hien_thi: id,
  ...extra,
});
const ROWS = [
  row(1, 'Salad rau củ', '40000.00', 1, 'Khai vị'),
  row(2, 'Gỏi cuốn tôm thịt', '45000.00', 1, 'Khai vị', { trang_thai_phuc_vu: 'HET_MON' }),
  row(4, 'Bún chả Hà Nội', '68000.00', 2, 'Món chính'),
  row(9, 'Chè khúc bạch', '35000.00', 4, 'Tráng miệng', { trang_thai_phuc_vu: 'AN' }),
];

async function fakeBackend(page, { down = false } = {}) {
  const calls = [];
  await page.route('**/api/v1/menu**', async (route) => {
    calls.push(route.request().method() + ' ' + new URL(route.request().url()).pathname);
    if (down) return route.abort('connectionrefused');
    const m = new URL(route.request().url()).pathname.match(/\/api\/v1\/menu\/(\d+)$/);
    if (!m) return route.fulfill({ json: { success: true, data: ROWS } });
    const r = ROWS.find((x) => String(x.ma_mon_an) === m[1]);
    return r ? route.fulfill({ json: { success: true, data: r } }) : route.fulfill({ status: 404, json: { success: false, error: { code: 'NOT_FOUND', message: 'Không tìm thấy món ăn' } } });
  });
  return calls;
}

test.describe('Thực đơn từ backend thật (giả lập)', () => {
  test('[MENU-03] [MENU-06] @cross thực đơn lấy từ GET /api/v1/menu: giá đổi từ "40000.00", món hết có nhãn, món ẩn không hiện, lọc danh mục', async ({ page }) => {
    const calls = await fakeBackend(page);
    await loginAs(page, 'khach01');
    await useRealApi(page);
    await page.goto('/khach/thuc-don');
    const cards = page.getByTestId('dish-card');
    await expect(cards).toHaveCount(3);
    await expect(page.locator('[data-testid="dish-card"][data-dish-id="1"]')).toContainText('40.000đ');
    await expect(page.locator('[data-testid="dish-card"][data-dish-id="2"]').getByTestId('sold-out-label')).toHaveText('Hết món');
    await expect(page.getByText('Chè khúc bạch')).toHaveCount(0);
    await page.getByRole('button', { name: /^Món chính/ }).click();
    await expect(cards).toHaveCount(1);
    await expect(cards).toContainText('Bún chả Hà Nội');
    expect(calls.every((c) => c.startsWith('GET '))).toBe(true);
  });

  test('[MENU-05] chi tiết món từ GET /api/v1/menu/:id; món ẩn hoặc không có thì báo không tìm thấy', async ({ page }) => {
    await fakeBackend(page);
    await loginAs(page, 'khach01');
    await useRealApi(page);
    await page.goto('/khach/thuc-don/4');
    await expect(page.getByTestId('dish-name')).toHaveText('Bún chả Hà Nội');
    await expect(page.getByTestId('dish-price')).toHaveText('68.000đ');
    await expect(page.getByTestId('dish-description')).toContainText('Mô tả Bún chả Hà Nội');
    await page.goto('/khach/thuc-don/9');
    await expect(page.getByText('Không tìm thấy món')).toBeVisible();
  });

  test('backend tắt: thông báo thân thiện, trang không sập; bấm "Dùng dữ liệu mô phỏng" thì có lại thực đơn mẫu', async ({ page }) => {
    await fakeBackend(page, { down: true });
    await loginAs(page, 'khach01');
    await useRealApi(page);
    await page.goto('/khach/thuc-don');
    await expect(page.getByTestId('error-message')).toBeVisible();
    await expect(page.getByTestId('backend-fallback')).toContainText('Bạn có thể chuyển sang dữ liệu mô phỏng');
    await page.getByTestId('btn-use-mock').click();
    await expect(page.locator('[data-testid="dish-card"][data-dish-id="m-com-nieu"]')).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('nep.apiMode'))).toBe('mock');
  });
});
