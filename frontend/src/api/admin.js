// API quản trị (mô phỏng) — chỉ Quản lý. Dự kiến backend:
//   PUT  /config/billing {serviceRate, vatRate}                         (ADMIN-11, TC-ADM-15)
//   POST /vouchers  PATCH /vouchers/:code  POST /vouchers/:code/disable (ADMIN-11, TC-ADM-14)
//   POST /menu/dishes  PATCH /menu/dishes/:id  DELETE /menu/dishes/:id (xóa mềm)  (ADMIN-06, TC-ADM-04/05/10/11/12)
//   POST /menu/combos  PATCH /menu/combos/:id                           (TC-ADM-13)
// Mọi thay đổi lưu người thực hiện và thời điểm (BR-09) trong nhật ký thao tác.
import { ApiError, mockRequest, mockStore } from './client.js';
import { CONFIG_KEY, billingConfigNow } from './config.js';
import { allVouchersNow } from './payments.js';
import { currentDishes, allCombosNow, comboAsDish, DISHES_KEY, COMBOS_KEY } from './menu.js';
import { categories } from '../mock/menu.js';
import { now } from './clock.js';
import { logAction } from './audit.js';
import { isRealApi } from './apiMode.js';
import * as realManager from './real/manager.js';
import * as realMenuAdmin from './real/menuAdmin.js';

function requireManager(actor) {
  if (actor?.role !== 'MANAGER') throw new ApiError(403, 'FORBIDDEN', 'Chỉ Quản lý được thực hiện thao tác này.');
}
const fieldsError = (fields, msg) => new ApiError(400, 'VALIDATION', `${msg} · Có ${Object.keys(fields).length} lỗi cần sửa.`, { fields });

/* ===== Phí dịch vụ, VAT ===== */
export function getBillingConfig() {
  if (isRealApi()) return realManager.getBillingConfig();
  return mockRequest(() => billingConfigNow());
}

/** Nhập theo phần trăm (5 = 5%). Hóa đơn mới tính theo tỷ lệ mới; hóa đơn cũ giữ tỷ lệ đã lưu. */
export function updateBillingConfig({ servicePercent, vatPercent }, actor) {
  const check = () => {
    requireManager(actor);
    const fields = {};
    const sp = Number(servicePercent);
    const vp = Number(vatPercent);
    if (String(servicePercent).trim() === '' || !Number.isFinite(sp) || sp < 0 || sp > 30) fields.service = 'Phí dịch vụ từ 0% đến 30%.';
    if (String(vatPercent).trim() === '' || !Number.isFinite(vp) || vp < 0 || vp > 20) fields.vat = 'VAT từ 0% đến 20%.';
    if (Object.keys(fields).length) throw fieldsError(fields, 'Chưa lưu được cấu hình');
    return { sp, vp };
  };
  if (isRealApi()) return Promise.resolve().then(check).then(({ sp, vp }) => realManager.updateBillingConfig({ servicePercent: sp, vatPercent: vp }));
  return mockRequest(() => {
    const { sp, vp } = check();
    const next = { serviceRate: Math.round(sp * 100) / 10000, vatRate: Math.round(vp * 100) / 10000 };
    mockStore.set(CONFIG_KEY, next);
    logAction(actor, 'CONFIG', `Đổi phí dịch vụ ${sp}%, VAT ${vp}%`);
    return billingConfigNow();
  });
}

/* ===== Voucher ===== */
const VOUCHERS_KEY = 'vouchers';

export function validateVoucher(v, { isNew, list = allVouchersNow() } = {}) {
  const f = {};
  const code = String(v.code ?? '').trim().toUpperCase();
  if (!/^[A-Z0-9]{3,20}$/.test(code)) f.code = 'Mã gồm 3–20 chữ in hoa hoặc số.';
  else if (isNew && list.some((x) => x.code === code)) f.code = `Mã ${code} đã tồn tại.`;
  if (!String(v.name ?? '').trim()) f.name = 'Vui lòng nhập tên ưu đãi.';
  if (!['PERCENT', 'FIXED'].includes(v.type)) f.type = 'Chọn loại giảm.';
  const val = Number(v.value);
  if (!Number.isFinite(val) || val <= 0) f.value = 'Giá trị giảm phải lớn hơn 0.';
  else if (v.type === 'PERCENT' && val > 100) f.value = 'Giảm theo % tối đa 100%.';
  if (v.maxDiscount !== '' && v.maxDiscount != null && !(Number(v.maxDiscount) > 0)) f.maxDiscount = 'Mức giảm tối đa phải lớn hơn 0.';
  if (!(Number(v.minOrder ?? 0) >= 0)) f.minOrder = 'Đơn tối thiểu không âm.';
  if (!Number.isInteger(Number(v.usageLimit)) || Number(v.usageLimit) < 1) f.usageLimit = 'Số lượt là số nguyên từ 1.';
  const s = Date.parse(v.startAt);
  const e = Date.parse(v.endAt);
  if (Number.isNaN(s) || Number.isNaN(e)) f.time = 'Chọn ngày bắt đầu và kết thúc.';
  else if (e <= s) f.time = 'Ngày kết thúc phải sau ngày bắt đầu.';
  return f;
}

const normalizeVoucher = (v, prev = {}) => ({
  ...prev,
  code: String(v.code).trim().toUpperCase(),
  name: v.name.trim(),
  type: v.type,
  value: Number(v.value),
  maxDiscount: v.maxDiscount === '' || v.maxDiscount == null ? null : Number(v.maxDiscount),
  minOrder: Number(v.minOrder ?? 0),
  startAt: v.startAt,
  endAt: v.endAt,
  usageLimit: Number(v.usageLimit),
  used: prev.used ?? 0,
  disabled: prev.disabled ?? false,
});

/** Tạo voucher; mã trùng bị từ chối (TC-ADM-14). */
export function createVoucher(v, actor) {
  if (isRealApi()) return realManager.createPromotion(v); /* 2B */
  return mockRequest(() => {
    requireManager(actor);
    const f = validateVoucher(v, { isNew: true });
    if (Object.keys(f).length) throw fieldsError(f, 'Chưa tạo được voucher');
    const created = normalizeVoucher(v);
    mockStore.set(VOUCHERS_KEY, [...allVouchersNow(), created]);
    logAction(actor, 'VOUCHER', `Tạo voucher ${created.code}`);
    return created;
  });
}

export function updateVoucher(code, v, actor) {
  if (isRealApi()) {
    if (actor && actor.role !== 'MANAGER') return Promise.reject(new ApiError(403, 'FORBIDDEN', 'Chỉ Quản lý được sửa voucher.'));
    return realManager.updatePromotionByCode(code, v);
  }
  return mockRequest(() => {
    requireManager(actor);
    const prev = allVouchersNow().find((x) => x.code === code);
    if (!prev) throw new ApiError(404, 'VOUCHER_NOT_FOUND', 'Không tìm thấy voucher.');
    const f = validateVoucher({ ...v, code }, { isNew: false });
    if (Object.keys(f).length) throw fieldsError(f, 'Chưa lưu được voucher');
    const next = normalizeVoucher({ ...v, code }, prev);
    mockStore.set(VOUCHERS_KEY, allVouchersNow().map((x) => (x.code === code ? next : x)));
    logAction(actor, 'VOUCHER', `Sửa voucher ${code}`);
    return next;
  });
}

/** Vô hiệu / bật lại voucher — voucher vô hiệu không áp được. */
export function setVoucherDisabled(code, disabled, actor) {
  if (isRealApi()) return realManager.setPromotionStatusByCode(code, disabled); /* 2B */
  return mockRequest(() => {
    requireManager(actor);
    if (!allVouchersNow().some((x) => x.code === code)) throw new ApiError(404, 'VOUCHER_NOT_FOUND', 'Không tìm thấy voucher.');
    mockStore.set(VOUCHERS_KEY, allVouchersNow().map((x) => (x.code === code ? { ...x, disabled } : x)));
    logAction(actor, 'VOUCHER', `${disabled ? 'Vô hiệu' : 'Bật lại'} voucher ${code}`);
    return allVouchersNow().find((x) => x.code === code);
  });
}

/* ===== Món ===== */
const storedDishes = () => currentDishes();
const saveDishes = (list) => {
  // Trạng thái lưu trong danh sách; bỏ ghi đè cũ của các món đã chỉnh để không mâu thuẫn.
  mockStore.set(DISHES_KEY, list);
  const ov = { ...mockStore.get('menu-status', {}) };
  for (const d of list) delete ov[d.id];
  mockStore.set('menu-status', ov);
};

export function validateDish(d, { list = storedDishes(), currentId = null } = {}) {
  const f = {};
  const name = String(d.name ?? '').trim();
  if (!name) f.name = 'Vui lòng nhập tên món.';
  else if (list.some((x) => x.id !== currentId && x.status !== 'HIDDEN' && x.name.toLowerCase() === name.toLowerCase())) f.name = `Món "${name}" đã có trên thực đơn.`;
  const p = Number(d.price);
  if (String(d.price ?? '').trim() === '' || !Number.isInteger(p) || p <= 0) f.price = 'Giá phải là số nguyên lớn hơn 0.';
  if (!categories.some((c) => c.id === d.categoryId)) f.categoryId = 'Chọn danh mục.';
  const st = String(d.stock ?? '').trim();
  if (st !== '' && !(Number.isInteger(Number(st)) && Number(st) >= 0)) f.stock = 'Số phần là số nguyên từ 0 (để trống = không giới hạn).';
  return f;
}
/** Ô "Số phần còn lại": rỗng -> null (không giới hạn), còn lại số nguyên >= 0. */
export const parseStock = (v) => (v == null || String(v).trim() === '' ? null : Number(String(v).trim()));

/** Thêm món (TC-ADM-04); dữ liệu sai: 400 (TC-ADM-10). */
export function createDish(d, actor) {
  if (isRealApi()) return realMenuAdmin.createItem(d); /* v3: POST /menu/items */
  return mockRequest(() => {
    requireManager(actor);
    const f = validateDish(d);
    if (Object.keys(f).length) throw fieldsError(f, 'Chưa thêm được món');
    const dish = {
      id: `m-${Date.now().toString(36)}`,
      name: d.name.trim(),
      categoryId: d.categoryId,
      price: Number(d.price),
      image: '/images/mam-com.jpg',
      shortDescription: String(d.description ?? '').trim(),
      description: String(d.description ?? '').trim(),
      stock: parseStock(d.stock),
      status: parseStock(d.stock) === 0 ? 'SOLD_OUT' : 'AVAILABLE',
      featured: false,
      createdAt: now().toISOString(),
    };
    saveDishes([...storedDishes(), dish]);
    logAction(actor, 'MENU', `Thêm món ${dish.name} (${dish.price}đ)`);
    return dish;
  });
}

/** Sửa tên, giá, danh mục, mô tả. Đổi giá: đơn cũ giữ giá đã chốt (BR-02, TC-ADM-05, TC-ORD-10). */
export function updateDish(id, d, actor) {
  if (isRealApi()) return realMenuAdmin.updateItem(id, d); /* v3: PATCH /menu/items/:id */
  return mockRequest(() => {
    requireManager(actor);
    const prev = storedDishes().find((x) => x.id === id);
    if (!prev) throw new ApiError(404, 'DISH_NOT_FOUND', 'Không tìm thấy món.');
    const f = validateDish(d, { currentId: id });
    if (Object.keys(f).length) throw fieldsError(f, 'Chưa lưu được món');
    const stock = 'stock' in d ? parseStock(d.stock) : prev.stock ?? null;
    const status = stock === 0 && prev.status === 'AVAILABLE' ? 'SOLD_OUT' : stock > 0 && prev.status === 'SOLD_OUT' && prev.stock === 0 ? 'AVAILABLE' : prev.status;
    const next = { ...prev, name: d.name.trim(), price: Number(d.price), categoryId: d.categoryId, shortDescription: String(d.description ?? prev.shortDescription ?? '').trim(), stock, status };
    saveDishes(storedDishes().map((x) => (x.id === id ? next : x)));
    logAction(actor, 'MENU', prev.price !== next.price ? `Sửa giá ${next.name}: ${prev.price}đ → ${next.price}đ` : `Sửa món ${next.name}`);
    return next;
  });
}

/** Đổi trạng thái: AVAILABLE (đang bán), SOLD_OUT (Hết món — TC-ADM-11), HIDDEN (xóa mềm — TC-ADM-12). */
export function setDishState(id, status, actor) {
  // v3: PATCH /menu/items/:id/status (CON_BAN | HET_MON | AN) — cùng DB với thực đơn khách.
  if (isRealApi()) return realMenuAdmin.setItemStatus(id, status);
  return mockRequest(() => {
    requireManager(actor);
    if (!['AVAILABLE', 'SOLD_OUT', 'HIDDEN'].includes(status)) throw new ApiError(400, 'STATUS_INVALID', 'Trạng thái món không hợp lệ.');
    const prev = storedDishes().find((x) => x.id === id);
    if (!prev) throw new ApiError(404, 'DISH_NOT_FOUND', 'Không tìm thấy món.');
    saveDishes(storedDishes().map((x) => (x.id === id ? { ...x, status } : x)));
    logAction(actor, 'MENU', `${{ AVAILABLE: 'Mở bán lại', SOLD_OUT: 'Đánh dấu Hết món', HIDDEN: 'Ngừng bán (ẩn)' }[status]} ${prev.name}`);
    return { ...prev, status };
  });
}

export function getAdminDishes() {
  if (isRealApi()) return realMenuAdmin.listItems(); /* v3: GET /menu/admin/items (kể cả món ẩn) */
  return mockRequest(() => storedDishes());
}

/** Danh mục cho màn Quản lý: mô phỏng = danh mục mẫu; thật = GET /menu/admin/categories. */
export function getAdminCategories() {
  if (isRealApi()) return realMenuAdmin.listCategories();
  return mockRequest(() => categories);
}

/** Combo cho màn Quản lý: mô phỏng = combo mẫu; thật = GET /menu/admin/combos. */
export function getAdminCombos() {
  if (isRealApi()) return realMenuAdmin.listCombos();
  return mockRequest(() => allCombosNow().map((c) => comboAsDish(c)));
}

/* ===== Combo / set menu (TC-ADM-13) ===== */
/** Thêm danh mục (chỉ backend thật: POST /menu/categories). */
export function createCategory(c, actor) {
  if (!isRealApi()) return Promise.reject(new ApiError(501, 'MOCK_FIXED_CATEGORIES', 'Chế độ mô phỏng dùng danh mục cố định.'));
  if (actor && actor.role !== 'MANAGER') return Promise.reject(new ApiError(403, 'FORBIDDEN', 'Chỉ Quản lý được thêm danh mục.'));
  return realMenuAdmin.createCategory(c);
}

/** Đổi tên / ẩn-hiện danh mục (chỉ backend thật: PATCH /menu/categories/:id). */
export function updateCategory(id, patch, actor) {
  if (!isRealApi()) return Promise.reject(new ApiError(501, 'MOCK_FIXED_CATEGORIES', 'Chế độ mô phỏng dùng danh mục cố định.'));
  if (actor && actor.role !== 'MANAGER') return Promise.reject(new ApiError(403, 'FORBIDDEN', 'Chỉ Quản lý được sửa danh mục.'));
  return realMenuAdmin.updateCategory(id, patch);
}

/** Tải ảnh món (chỉ backend thật: PATCH /menu/items/:id/image, tối đa 2MB). */
export function uploadDishImage(id, file, actor) {
  if (!isRealApi()) return Promise.reject(new ApiError(501, 'MOCK_NO_UPLOAD', 'Chế độ mô phỏng không lưu ảnh món.'));
  if (actor && actor.role !== 'MANAGER') return Promise.reject(new ApiError(403, 'FORBIDDEN', 'Chỉ Quản lý được đổi ảnh món.'));
  return realMenuAdmin.uploadItemImage(id, file);
}

export function validateCombo(c) {
  const f = {};
  if (!String(c.name ?? '').trim()) f.name = 'Vui lòng nhập tên combo.';
  if (!(Number.isInteger(Number(c.price)) && Number(c.price) > 0)) f.price = 'Giá trọn gói phải là số nguyên lớn hơn 0.';
  if (!(Number.isInteger(Number(c.servings)) && Number(c.servings) > 0)) f.servings = 'Số người phù hợp từ 1.';
  const items = (c.items ?? []).filter((i) => i.dishId && Number(i.qty) > 0);
  if (items.length < 2) f.items = 'Combo gồm ít nhất 2 món.';
  return f;
}

export function createCombo(c, actor) {
  if (isRealApi()) return realMenuAdmin.createCombo(c); /* v3: POST /menu/combos */
  return mockRequest(() => {
    requireManager(actor);
    const f = validateCombo(c);
    if (Object.keys(f).length) throw fieldsError(f, 'Chưa tạo được combo');
    const combo = {
      id: `set-${Date.now().toString(36)}`,
      name: c.name.trim(),
      purpose: c.purpose || 'Ăn thường',
      description: String(c.description ?? '').trim(),
      price: Number(c.price),
      servings: Number(c.servings),
      image: '/images/mam-com.jpg',
      items: c.items.filter((i) => i.dishId && Number(i.qty) > 0).map((i) => ({ dishId: i.dishId, qty: Number(i.qty) })),
    };
    mockStore.set(COMBOS_KEY, [...allCombosNow(), combo]);
    logAction(actor, 'MENU', `Tạo combo ${combo.name}`);
    return combo;
  });
}

export function updateCombo(id, c, actor) {
  // Backend: PATCH /menu/combos/:id — bật/tắt bán (trang_thai_phuc_vu) hoặc sửa tên, giá, mô tả, thành phần (thanh_phan).
  if (isRealApi()) {
    if (actor && actor.role !== 'MANAGER') return Promise.reject(new ApiError(403, 'FORBIDDEN', 'Chỉ Quản lý được sửa combo.'));
    if (c && Object.keys(c).length === 1 && 'disabled' in c) return realMenuAdmin.setComboDisabled(id, c.disabled);
    return realMenuAdmin.updateCombo(id, c);
  }
  return mockRequest(() => {
    requireManager(actor);
    const prev = allCombosNow().find((x) => x.id === id);
    if (!prev) throw new ApiError(404, 'COMBO_NOT_FOUND', 'Không tìm thấy combo.');
    const merged = { ...prev, ...c };
    const f = validateCombo(merged);
    if (Object.keys(f).length) throw fieldsError(f, 'Chưa lưu được combo');
    const next = { ...merged, name: merged.name.trim(), price: Number(merged.price), servings: Number(merged.servings) };
    mockStore.set(COMBOS_KEY, allCombosNow().map((x) => (x.id === id ? next : x)));
    logAction(actor, 'MENU', c.disabled === true ? `Ngừng bán combo ${next.name}` : c.disabled === false ? `Mở bán combo ${next.name}` : `Sửa combo ${next.name}`);
    return next;
  });
}
