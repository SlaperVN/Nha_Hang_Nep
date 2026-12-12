// Thực đơn từ backend thật: GET /api/v1/menu và GET /api/v1/menu/:id (công khai, không cần đăng nhập).
import { getJson, apiBaseUrl } from './http.js';
import { toDishes, toDish, toCategories } from './menuAdapter.js';

// Bộ nhớ đệm món thật vừa tải: để giỏ hàng (vẫn mô phỏng) nhận diện được món có mã số từ backend.
const cache = new Map();
export const realDishFromCache = (id) => cache.get(String(id)) ?? null;

export async function fetchMenu() {
  const rows = await getJson('/menu');
  const dishes = toDishes(rows, { base: apiBaseUrl() });
  dishes.forEach((d) => cache.set(d.id, d));
  return { dishes, categories: toCategories(rows) };
}

export async function fetchDish(id) {
  const row = await getJson(`/menu/${encodeURIComponent(id)}`);
  const dish = toDish(row, { base: apiBaseUrl(), index: 99 });
  cache.set(dish.id, dish);
  return dish;
}

/**
 * Combo / set menu công khai: GET /menu/combos (CON_BAN, HET_MON) -> hình dạng set menu của trang chủ.
 * Backend không có "số người phù hợp": để null (trang không hiện câu "dành cho N người").
 */
export async function fetchSetMenus() {
  const rows = await getJson('/menu/combos');
  return (rows ?? [])
    .filter((r) => String(r.trang_thai_phuc_vu ?? '').toUpperCase() !== 'AN')
    .map((r, i) => {
      const d = toDish(r, { base: apiBaseUrl(), index: i });
      return { id: d.id, name: r.ten_mon_an ?? d.name, description: r.mo_ta ?? '', price: d.price, servings: null, image: d.image, disabled: false, source: 'backend' };
    });
}
