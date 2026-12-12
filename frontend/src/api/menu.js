// API thực đơn (mô phỏng). Dự kiến backend:
//   GET /menu/categories
//   GET /menu/dishes?category=&q=&price=&sort=   (không trả món ngừng bán)
//   GET /menu/dishes/:id                          (404 nếu không có hoặc đã ngừng bán)
//   GET /menu/set-menus
import { ApiError, mockRequest, mockStore } from './client.js';
import { categories, dishes, setMenus } from '../mock/menu.js';
import { isRealApi } from './apiMode.js';
import { fetchMenu, fetchDish, realDishFromCache, fetchSetMenus } from './real/menu.js';

export const DISHES_KEY = 'menu-dishes';
export const COMBOS_KEY = 'menu-combos';

/** Danh sách món do Quản lý quản lý (thêm/sửa/ẩn — 4A) + trạng thái ghi đè (bếp báo hết món). */
export function currentDishes() {
  const overrides = mockStore.get('menu-status', {});
  return mockStore.get(DISHES_KEY, dishes).map((d) => (overrides[d.id] ? { ...d, status: overrides[d.id] } : d));
}

export const allCombosNow = () => mockStore.get(COMBOS_KEY, setMenus);

/* ===== Tồn kho theo số phần (so_luong_ton) — null = không giới hạn ===== */
/** Ngưỡng hiện nhãn "Còn X phần" (chỉ khi còn ít). */
export const LOW_STOCK = 5;
export const showStockLabel = (d) => d?.stock != null && Number(d.stock) > 0 && Number(d.stock) <= LOW_STOCK;

/** Mô phỏng: trừ tồn sau khi đặt món; về 0 thì Hết món. Món không theo dõi tồn (stock null) giữ nguyên. */
export function consumeStockNow(lines = []) {
  const need = new Map();
  for (const l of lines) need.set(l.dishId, (need.get(l.dishId) ?? 0) + Number(l.qty || 0));
  const changedIds = [];
  const next = currentDishes().map((d) => {
    if (d.stock == null || !need.has(d.id)) return d;
    changedIds.push(d.id);
    const stock = Math.max(0, Number(d.stock) - need.get(d.id));
    return { ...d, stock, status: stock === 0 && d.status === 'AVAILABLE' ? 'SOLD_OUT' : d.status };
  });
  if (!changedIds.length) return;
  mockStore.set(DISHES_KEY, next);
  const ov = { ...mockStore.get('menu-status', {}) };
  for (const id of changedIds) delete ov[id];
  mockStore.set('menu-status', ov);
}

/**
 * Combo / set menu xem như một "món" giá trọn gói để dùng chung giỏ hàng và đơn (MENU-03).
 * Ngừng bán: HIDDEN. Có món thành phần hết hoặc ngừng bán: SOLD_OUT kèm lý do (TC-MENU-09).
 */
export function comboAsDish(c, list = currentDishes()) {
  const parts = (c.items ?? []).map((it) => ({ ...it, dish: list.find((d) => d.id === it.dishId) }));
  // Món thành phần đã ngừng bán (HIDDEN) hoặc không còn: combo ẩn khỏi thực đơn (không lộ món ẩn); món tạm hết: combo "Hết món" kèm lý do.
  const discontinued = parts.some((p) => !p.dish || p.dish.status === 'HIDDEN');
  const missing = parts.filter((p) => p.dish?.status === 'SOLD_OUT').map((p) => p.dish.name);
  return {
    id: c.id,
    name: `Combo · ${c.name}`,
    categoryId: 'combo',
    price: c.price,
    image: c.image,
    shortDescription: c.description,
    status: c.disabled || discontinued ? 'HIDDEN' : missing.length ? 'SOLD_OUT' : 'AVAILABLE',
    soldOutReason: missing.length ? `Hết món: ${missing.join(', ')}` : '',
    combo: { ...c, parts: parts.map((p) => ({ dishId: p.dishId, qty: p.qty, name: p.dish?.name ?? p.dishId })) },
  };
}

/** Dùng nội bộ ở API khác (giỏ, đơn) để kiểm tra trạng thái món (hoặc combo) hiện tại. */
export function findDishNow(id) {
  const list = currentDishes();
  const dish = list.find((d) => d.id === id);
  if (dish) return dish;
  const combo = allCombosNow().find((c) => c.id === id);
  if (combo) return comboAsDish(combo, list);
  // Món tải từ backend thật (Bước 2A): giỏ và đơn vẫn mô phỏng nhưng nhận diện được món này.
  return realDishFromCache(id);
}

/** Combo / set menu đang bán (kể cả combo tạm hết món, kèm lý do) — TC-MENU-08. */
export function getCombos() {
  return mockRequest(() => {
    const list = currentDishes();
    return allCombosNow()
      .map((c) => comboAsDish(c, list))
      .filter((c) => c.status !== 'HIDDEN');
  });
}

/** Chỉ dùng cho test/mô phỏng: đặt trạng thái món (AVAILABLE | SOLD_OUT | HIDDEN). */
export function setDishStatus(id, status) {
  const overrides = mockStore.get('menu-status', {});
  mockStore.set('menu-status', { ...overrides, [id]: status });
}

export const PRICE_RANGES = {
  all: { label: 'Tất cả', test: () => true },
  lt150: { label: 'Dưới 150.000đ', test: (p) => p < 150000 },
  '150-250': { label: '150.000–250.000đ', test: (p) => p >= 150000 && p <= 250000 },
  gt250: { label: 'Trên 250.000đ', test: (p) => p > 250000 },
};

export const SORTS = {
  suggested: 'Nếp gợi ý',
  'price-asc': 'Giá tăng dần',
  'price-desc': 'Giá giảm dần',
};

const norm = (s) => s.toLowerCase().normalize('NFC').trim();

export function getCategories() {
  if (isRealApi()) return fetchMenu().then((m) => m.categories); /* 2B */
  return mockRequest(() => categories, { delay: 100 });
}

/** Lọc, tìm, sắp xếp danh sách món — dùng chung cho dữ liệu mô phỏng và backend thật. */
export function filterDishes(all, { categoryId, q, featuredOnly, price = 'all', sort = 'suggested' } = {}) {
  const keyword = q ? norm(q) : '';
  const list = all
    .filter((d) => d.status !== 'HIDDEN')
    .filter((d) => (featuredOnly ? d.featured : true))
    .filter((d) => (categoryId ? d.categoryId === categoryId : true))
    .filter((d) => (keyword ? norm(d.name).includes(keyword) : true))
    .filter((d) => (PRICE_RANGES[price] ?? PRICE_RANGES.all).test(d.price));
  if (sort === 'price-asc') list.sort((a, b) => a.price - b.price);
  if (sort === 'price-desc') list.sort((a, b) => b.price - a.price);
  if (sort === 'suggested') list.sort((a, b) => Number(a.status === 'SOLD_OUT') - Number(b.status === 'SOLD_OUT'));
  return list;
}

/* ===== Thực đơn của khách — đi theo công tắc nguồn dữ liệu (apiMode.js) ===== */

export async function getMenuDishes(opts = {}) {
  if (!isRealApi()) return getDishes(opts);
  const { dishes: all } = await fetchMenu();
  return filterDishes(all, opts);
}

export async function getMenuCategories() {
  if (!isRealApi()) return getCategories();
  return (await fetchMenu()).categories;
}

/** Chi tiết món; món ẩn (AN) xem như không có (404) giống chế độ mô phỏng. */
export async function getMenuDish(id) {
  if (!isRealApi()) return getDish(id);
  const d = await fetchDish(id);
  if (d.status === 'HIDDEN') throw new ApiError(404, 'DISH_NOT_FOUND', 'Không tìm thấy món.');
  return d;
}

export function getDishes(opts = {}) {
  if (isRealApi()) return fetchMenu().then((m) => filterDishes(m.dishes, opts)); /* 2B */
  return mockRequest(() => filterDishes(currentDishes(), opts));
}

export function getDish(id) {
  return mockRequest(() => {
    const d = findDishNow(id);
    if (!d || d.status === 'HIDDEN') throw new ApiError(404, 'DISH_NOT_FOUND', 'Không tìm thấy món.');
    return d;
  });
}

export function getSetMenus() {
  if (isRealApi()) return fetchSetMenus();
  return mockRequest(() => allCombosNow().filter((c) => !c.disabled));
}
