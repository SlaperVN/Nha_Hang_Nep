// Chuyển dữ liệu thực đơn của backend (tiếng Việt, snake_case) sang đúng hình dạng món mà các màn FE đang dùng.
// Trường backend thiếu so với FE: dùng giá trị mặc định (ghi trong DOCS/DOI-CHIEU-BACKEND.md).
export const DEFAULT_DISH_IMAGE = '/images/mam-com.jpg';

// Món có ảnh chụp thật sẵn trong web; các món còn lại dùng ảnh minh họa public/images/mon/<tên>.svg.
const SAMPLE_PHOTO = { 'goi-cuon': '/images/goi-cuon.jpg' };
export const SAMPLE_DISH_ART = ['cha-gio', 'salad', 'pho-bo', 'com-tam', 'bun-cha', 'ca-phe', 'tra-dao', 'nuoc-cam', 'che-khuc', 'flan', 'kem-dua', 'lau-hai-san', 'bo-wagyu', 'tom-hum', 'ca-chem-hap', 'ga-mat-ong', 'dia-hai-san', 'set-trang-mieng'];

const STATUS = { CON_BAN: 'AVAILABLE', HET_MON: 'SOLD_OUT', HET_HANG: 'SOLD_OUT', AN: 'HIDDEN', NGUNG_BAN: 'HIDDEN' };

/** "40000.00" | 40000 | null -> 40000 (số nguyên đồng). */
export function toVnd(value) {
  const n = Number.parseFloat(String(value ?? '').replace(/,/g, ''));
  return Number.isFinite(n) ? Math.round(n) : 0;
}

export const categoryIdOf = (maDanhMuc) => `dm-${maDanhMuc}`;

/** Trạng thái phục vụ -> AVAILABLE | SOLD_OUT | HIDDEN. Trạng thái lạ: coi như hết món (không cho đặt). */
/**
 * Số phần còn lại: backend v3 CHƯA có cột tồn kho (view v_thuc_don_hien_hanh không có). Web để sẵn chỗ: nếu sau này có
 * so_luong_ton thì đọc (0 = hết món); chưa có -> null (không hiện, không bịa số).
 */
export function toStock(row) {
  const v = row?.so_luong_ton;
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : null;
}

export function toStatus(row) {
  const s = STATUS[String(row.trang_thai_phuc_vu ?? '').toUpperCase()];
  if (s === 'AVAILABLE' && toStock(row) === 0) return 'SOLD_OUT';
  if (s === 'AVAILABLE' && row.con_ban === false) return 'SOLD_OUT';
  return s ?? 'SOLD_OUT';
}

/**
 * Ảnh: backend chỉ phục vụ file tải lên ở /uploads (và link http(s) đầy đủ). Đường dẫn khác — ví dụ /images/mon/salad.jpg
 * có sẵn trong DB nhưng không có file nào phục vụ — hoặc trống: dùng ảnh mặc định để không hiện ảnh vỡ.
 */
export function toImage(path, base = '') {
  const p = String(path ?? '').trim();
  if (/^https?:\/\//i.test(p)) return p;
  if (/^\/?uploads\//i.test(p)) return `${base}${p.startsWith('/') ? '' : '/'}${p}`;
  // Ảnh mẫu theo món: DB mẫu ghi /images/mon/<tên>.jpg; web có ảnh riêng cho từng món (thay bằng ảnh thật qua màn Quản lý thực đơn > tải ảnh).
  const m = /^\/?images\/mon\/([a-z0-9-]+)\.[a-z]+$/i.exec(p);
  if (m) {
    const slug = m[1].toLowerCase();
    if (SAMPLE_PHOTO[slug]) return SAMPLE_PHOTO[slug];
    if (SAMPLE_DISH_ART.includes(slug)) return `/images/mon/${slug}.svg`;
  }
  return DEFAULT_DISH_IMAGE;
}

export function toDish(row, { base = '', index = 0 } = {}) {
  const mins = Number(row.thoi_gian_che_bien_du_kien);
  const desc = String(row.mo_ta ?? '').trim();
  return {
    id: String(row.ma_mon_an),
    name: row.ten_mon_an ?? 'Món chưa đặt tên',
    categoryId: categoryIdOf(row.ma_danh_muc),
    price: toVnd(row.don_gia),
    image: toImage(row.duong_dan_hinh_anh, base),
    shortDescription: desc || 'Món của Nếp.',
    description: desc || 'Chưa có mô tả.',
    ingredients: row.thanh_phan || '',
    allergyNote: row.thong_tin_di_ung || '',
    servings: '',
    prepTime: Number.isFinite(mins) && mins > 0 ? `${mins} phút` : '',
    spicy: '',
    chefNote: '',
    tag: row.la_mon_chay ? 'Món chay' : '',
    status: toStatus(row),
    stock: toStock(row),
    // Backend chưa có "món nổi bật": lấy 4 món đầu theo thu_tu_hien_thi.
    featured: index < 4,
    order: Number(row.thu_tu_hien_thi ?? index),
    source: 'backend',
  };
}

export function toDishes(rows, opts = {}) {
  return [...(rows ?? [])]
    .sort((a, b) => Number(a.thu_tu_hien_thi ?? 0) - Number(b.thu_tu_hien_thi ?? 0) || Number(a.ma_mon_an) - Number(b.ma_mon_an))
    .map((r, i) => toDish(r, { ...opts, index: i }));
}

/** Danh mục ghép từ các món (backend chưa có endpoint danh mục), giữ thứ tự xuất hiện. */
export function toCategories(rows) {
  const seen = new Map();
  for (const r of rows ?? []) {
    if (r.ma_danh_muc != null && !seen.has(r.ma_danh_muc)) seen.set(r.ma_danh_muc, { id: categoryIdOf(r.ma_danh_muc), name: r.ten_danh_muc ?? `Danh mục ${r.ma_danh_muc}` });
  }
  return [...seen.values()];
}
