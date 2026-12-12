// Quản lý thực đơn với backend v3 (menu.routes.js, menu.admin.service.js) — cùng nguồn DB với thực đơn khách (GET /menu).
//   GET  /menu/admin/items        (QUAN_LY, DAU_BEP, PHUC_VU; kể cả món AN; có la_combo)   POST /menu/items · PATCH /menu/items/:id
//   PATCH /menu/items/:id/status  { status: CON_BAN | HET_MON | AN }
//   GET  /menu/admin/categories   (QUAN_LY; kể cả danh mục AN, có so_mon)
//   GET  /menu/admin/combos       (QUAN_LY; thanh_phan [{ ma_mon_an, ten_mon_an, so_luong, don_gia }], gia_goc)
//   POST /menu/combos { ten_combo, gia, mo_ta?, thanh_phan: [{ ma_mon_an, so_luong }] } · PATCH /menu/combos/:id { trang_thai_phuc_vu }
import { request, apiBaseUrl } from './http.js';
import { toDish, toVnd, categoryIdOf } from './menuAdapter.js';
import { publish } from '../realtime.js';
import { ApiError } from '../client.js';

const STATUS_TO_BACKEND = { AVAILABLE: 'CON_BAN', SOLD_OUT: 'HET_MON', HIDDEN: 'AN' };
const changed = () => {
  publish('menu-dishes');
  publish('menu-status');
  publish('menu-combos');
};
const categoryNumber = (categoryId) => {
  const n = Number(String(categoryId ?? '').replace(/^dm-/, ''));
  return Number.isInteger(n) && n > 0 ? n : null;
};

/** Món (không gồm combo), kể cả món ẩn — đúng hình dạng món FE (toDish), thêm categoryName, stationName. */
export async function listItems() {
  const rows = await request('GET', '/menu/admin/items');
  return rows
    .filter((r) => !r.la_combo)
    .map((r, i) => ({ ...toDish(r, { base: apiBaseUrl(), index: i }), categoryName: r.ten_danh_muc ?? '', stationId: r.ma_tram ?? null, stationName: r.ten_tram ?? '' }));
}

/** Danh mục (bỏ danh mục "Combo": combo quản lý ở bảng riêng). */
export async function listCategories() {
  return (await request('GET', '/menu/admin/categories'))
    .filter((c) => c.ten_danh_muc !== 'Combo')
    .map((c) => ({ id: categoryIdOf(c.ma_danh_muc), name: c.ten_danh_muc, hidden: String(c.trang_thai_danh_muc).toUpperCase() === 'AN', count: Number(c.so_mon ?? 0) }));
}

/** Combo theo hình dạng bảng combo của màn Quản lý (như comboAsDish ở mô phỏng). */
export async function listCombos() {
  return (await request('GET', '/menu/admin/combos')).map((r) => {
    const st = String(r.trang_thai_phuc_vu ?? '').toUpperCase();
    return {
      id: String(r.ma_mon_an),
      name: r.ten_mon_an,
      price: toVnd(r.don_gia),
      status: st === 'HET_MON' ? 'SOLD_OUT' : st === 'AN' ? 'HIDDEN' : 'AVAILABLE',
      soldOutReason: st === 'HET_MON' ? 'Backend đánh dấu hết món' : '',
      combo: {
        name: r.ten_mon_an,
        purpose: '',
        servings: '',
        parts: (Array.isArray(r.thanh_phan) ? r.thanh_phan : []).map((p) => ({ dishId: String(p.ma_mon_an), name: p.ten_mon_an, qty: Number(p.so_luong ?? 1) })),
        disabled: st === 'AN',
        originalPrice: toVnd(r.gia_goc),
      },
      source: 'backend',
    };
  });
}

function itemBody(d) {
  const fields = {};
  const name = String(d.name ?? '').trim();
  if (!name) fields.name = 'Vui lòng nhập tên món.';
  const price = Number(d.price);
  if (String(d.price ?? '').trim() === '' || !Number.isInteger(price) || price <= 0) fields.price = 'Giá phải là số nguyên lớn hơn 0.';
  const cat = categoryNumber(d.categoryId);
  if (!cat) fields.categoryId = 'Chọn danh mục.';
  // Tồn kho theo số phần (backend v5): rỗng = không giới hạn (null), còn lại số nguyên >= 0.
  const st = d.stock === undefined ? undefined : String(d.stock ?? '').trim();
  if (st !== undefined && st !== '' && !(Number.isInteger(Number(st)) && Number(st) >= 0)) fields.stock = 'Số phần là số nguyên từ 0 (để trống = không giới hạn).';
  if (Object.keys(fields).length) throw new ApiError(400, 'VALIDATION_ERROR', 'Dữ liệu chưa hợp lệ.', { fields });
  return { ma_danh_muc: cat, ten_mon_an: name, don_gia: price, mo_ta: String(d.description ?? '').trim() || null, ...(st === undefined ? {} : { so_luong_ton: st === '' ? null : Number(st) }) };
}

// Lỗi kiểm tra của backend (zod) -> ô của form món.
const FIELD = { ten_mon_an: 'name', don_gia: 'price', ma_danh_muc: 'categoryId', mo_ta: 'description', so_luong_ton: 'stock' };
const withFields = (e) => {
  if (e.details?.fields) e.details.fields = Object.fromEntries(Object.entries(e.details.fields).map(([k, v]) => [FIELD[k] ?? k, v]));
  return e;
};

export async function createItem(d) {
  const body = itemBody(d);
  try {
    const r = await request('POST', '/menu/items', { body });
    changed();
    return toDish(r, { base: apiBaseUrl() });
  } catch (e) {
    throw withFields(e);
  }
}

export async function updateItem(id, d) {
  const body = itemBody(d);
  try {
    const r = await request('PATCH', `/menu/items/${Number(id)}`, { body });
    changed();
    return toDish(r, { base: apiBaseUrl() });
  } catch (e) {
    throw withFields(e);
  }
}

/** Đổi trạng thái phục vụ: AVAILABLE/SOLD_OUT/HIDDEN -> CON_BAN/HET_MON/AN (ẩn = xóa mềm; mở lại = CON_BAN). */
export async function setItemStatus(id, status) {
  const s = STATUS_TO_BACKEND[status];
  if (!s) throw new ApiError(400, 'STATUS_INVALID', 'Trạng thái món không hợp lệ.');
  await request('PATCH', `/menu/items/${Number(id)}/status`, { body: { status: s } });
  changed();
  return { ok: true, status };
}

export async function createCombo(c) {
  const parts = (c.items ?? []).filter((it) => it.dishId).map((it) => ({ ma_mon_an: Number(it.dishId), so_luong: Math.max(1, Number(it.qty) || 1) }));
  const fields = {};
  if (!String(c.name ?? '').trim()) fields.name = 'Vui lòng nhập tên combo.';
  const price = Number(c.price);
  if (!Number.isInteger(price) || price <= 0) fields.price = 'Giá trọn gói phải là số nguyên lớn hơn 0.';
  if (parts.length < 1) fields.items = 'Combo cần ít nhất 1 món.';
  if (Object.keys(fields).length) throw new ApiError(400, 'VALIDATION_ERROR', 'Dữ liệu chưa hợp lệ.', { fields });
  const r = await request('POST', '/menu/combos', { body: { ten_combo: c.name.trim(), gia: price, ...(c.description ? { mo_ta: String(c.description) } : {}), thanh_phan: parts } });
  changed();
  return r;
}

/** Bật/tắt bán combo: PATCH /menu/combos/:id { trang_thai_phuc_vu: AN | CON_BAN }. */
export async function setComboDisabled(id, disabled) {
  await request('PATCH', `/menu/combos/${Number(id)}`, { body: { trang_thai_phuc_vu: disabled ? 'AN' : 'CON_BAN' } });
  changed();
  return { ok: true };
}

/**
 * Sửa combo: PATCH /menu/combos/:id { ten_combo?, gia?, mo_ta?, thanh_phan?: [{ ma_mon_an, so_luong }] }.
 * Backend thay toàn bộ thành phần khi có thanh_phan (setComponents).
 */
export async function updateCombo(id, c) {
  const body = {};
  const fields = {};
  if (c.name != null) {
    if (!String(c.name).trim()) fields.name = 'Vui lòng nhập tên combo.';
    else body.ten_combo = String(c.name).trim();
  }
  if (c.price != null) {
    const price = Number(c.price);
    if (!Number.isInteger(price) || price <= 0) fields.price = 'Giá trọn gói phải là số nguyên lớn hơn 0.';
    else body.gia = price;
  }
  if (c.description != null) body.mo_ta = String(c.description);
  if (c.items) {
    const parts = c.items.filter((it) => it.dishId).map((it) => ({ ma_mon_an: Number(it.dishId), so_luong: Math.max(1, Number(it.qty) || 1) }));
    if (parts.length < 1) fields.items = 'Combo cần ít nhất 1 món.';
    else body.thanh_phan = parts;
  }
  if (c.disabled != null) body.trang_thai_phuc_vu = c.disabled ? 'AN' : 'CON_BAN';
  if (Object.keys(fields).length) throw new ApiError(400, 'VALIDATION_ERROR', 'Dữ liệu chưa hợp lệ.', { fields });
  if (!Object.keys(body).length) throw new ApiError(400, 'NOTHING_TO_UPDATE', 'Không có thay đổi nào để lưu.');
  const r = await request('PATCH', `/menu/combos/${Number(id)}`, { body });
  changed();
  return r;
}

/** Sửa danh mục: PATCH /menu/categories/:id { ten_danh_muc?, mo_ta?, thu_tu_hien_thi?, trang_thai_danh_muc?: HIEN_THI | AN }. */
export async function updateCategory(categoryId, { name, hidden, order } = {}) {
  const id = categoryNumber(categoryId);
  if (!id) throw new ApiError(400, 'ID_INVALID', 'Danh mục không hợp lệ.');
  const body = {};
  if (name != null) {
    if (!String(name).trim()) throw new ApiError(400, 'VALIDATION_ERROR', 'Vui lòng nhập tên danh mục.', { fields: { name: 'Vui lòng nhập tên danh mục.' } });
    body.ten_danh_muc = String(name).trim().slice(0, 100);
  }
  if (hidden != null) body.trang_thai_danh_muc = hidden ? 'AN' : 'HIEN_THI';
  if (order != null && order !== '') body.thu_tu_hien_thi = Number(order);
  const r = await request('PATCH', `/menu/categories/${id}`, { body });
  changed();
  publish('menu-categories');
  return r;
}

/** Ảnh món: PATCH /menu/items/:id/image (multipart, trường "image"); backend lưu /uploads/<tên file>. */
export async function uploadItemImage(id, file) {
  if (!file) throw new ApiError(400, 'IMAGE_REQUIRED', 'Vui lòng chọn file ảnh.');
  if (file.type && !/^image\//.test(file.type)) throw new ApiError(400, 'IMAGE_INVALID', 'Chỉ nhận file ảnh (JPG, PNG, WebP).');
  const form = new FormData();
  form.append('image', file);
  const r = await request('PATCH', `/menu/items/${Number(id)}/image`, { body: form });
  changed();
  return r;
}

/** Thêm danh mục: POST /menu/categories { ten_danh_muc, mo_ta?, thu_tu_hien_thi? }. */
export async function createCategory({ name, order } = {}) {
  const n = String(name ?? '').trim();
  if (!n) throw new ApiError(400, 'VALIDATION_ERROR', 'Vui lòng nhập tên danh mục.', { fields: { name: 'Vui lòng nhập tên danh mục.' } });
  const body = { ten_danh_muc: n.slice(0, 100) };
  if (order != null && order !== '') body.thu_tu_hien_thi = Number(order);
  const r = await request('POST', '/menu/categories', { body });
  changed();
  publish('menu-categories');
  return r;
}
